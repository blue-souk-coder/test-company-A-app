import { createHash, randomBytes } from 'node:crypto'
import { CHIEF } from '../../shared/chief'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { z } from 'zod'
import { bindsAll, ORG_FILE, readOrg, type Org } from '../../shared/org'
import { inWords as orgWords, turns } from '../../shared/orgwords'
import type { Proposal } from '../../shared/types'
import { run } from '../exec'
import { JsonFile } from '../store'
import { split, titleOf } from './pages'
import { inScope, isRules, safePath, writablePath } from './paths'
import { checkFolder } from './checks'
import { exclusive, trunk } from './repo'
import { style } from './style'
import { weave, type Clash } from './weave'

export type Stored = Proposal & { branch: string; dir: string; base: string; approved?: string; repo?: string; waits?: string; /** When it reached GitHub. */ sentAt?: string; /** Approved, and goes up when the commit ahead of it is in. */ queued?: true; /** Where an earlier form of it waits on GitHub, to be closed when this one is sent. */ old?: string }
export const ProposeInput = z.object({
  title: z.string().trim().min(3).max(120), summary: z.string().trim().min(3).max(1200),
  files: z.array(z.object({ path: z.string().min(1).max(300), content: z.string().min(1).max(200_000) })).min(1).max(12),
  proposal_id: z.string().optional()
})

/** The one line that holds a picture, where letters fall in any order */
const LOGO = /^\+ {2}"logo": "data:image\/png;base64,[A-Za-z0-9+/]+={0,2}",?$/
const SECRET = /(?<![A-Za-z0-9])(?:(?:ghp_|gho_|github_pat_|AKIA)[A-Za-z0-9_]{12,}|sk-[A-Za-z0-9_-]{16,}|xox[abp]-[A-Za-z0-9-]{10,})/
const orgIn = (text: string): Org | null => { const r = readOrg(text); return 'org' in r ? r.org : null }
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'change'
/** A file written on Windows may end its lines another way. It keeps them, so only what changed shows as changed. */
const put = (full: string, text: string) => writeFileSync(full, existsSync(full) && /\r\n/.test(readFileSync(full, 'utf8')) ? text.replace(/\r?\n/g, '\r\n') : text)

/** What a draft says when what it changes was changed again before it was sent. */
export const BEHIND = 'Another commit changed the same part of a file first. Your draft is safe. Bring it up to date, and you see it again before anything is sent.'
const SAID = 'Everything in this draft is already in your Knowledge Base, so there is nothing left to commit. You can reject it'

/** Drafts live in their own folders, so the copy people read never leaves main. This class cannot commit. */
export class Proposals {
  private file: JsonFile<Stored[]>
  constructor(private dataDir: string, private root: () => string, private initials: () => string, private changed: () => void, private repo: () => string = () => '') {
    this.file = new JsonFile<Stored[]>(join(dataDir, 'proposals.json'), [])
    for (const p of this.file.value) if (p.status === 'saving') { p.status = 'stuck'; p.note = 'The app closed while saving. Try again.' }
    for (const p of this.file.value) if (p.status === 'stuck' && /^Someone else changed the same file/.test(p.note ?? '')) { p.behind = true; p.note = BEHIND } // From before a draft could be brought up to date
  }

  get(id: string): Stored {
    const p = this.file.value.find((x) => x.id === id)
    if (!p) throw new Error('That draft is no longer here')
    return p
  }
  list(): Proposal[] {
    return this.raw().filter((p) => p.status !== 'discarded').slice(-60).map(({ branch: _b, dir: _d, base: _a, repo: _r, queued, old: _o, ...p }) => (queued && p.status === 'stuck' && p.approved === p.hash ? { ...p, status: 'checking' as const } : p)).reverse()
  }
  /** Drafts for another company wait until that company is connected again. */
  raw() { return this.file.value.filter((p) => !p.repo || p.repo === this.repo()) }
  moved(from: string, to: string) { for (const p of this.file.value) if (p.repo === from) p.repo = to; this.file.save() }
  belong(repo: string) { for (const p of this.file.value) p.repo ??= repo; this.file.save() }
  update(p: Stored, patch: Partial<Stored>) { Object.assign(p, patch); this.file.save(); this.changed() }

  /** The one file that is not words. Only the Organization page and setup call this, never a chat, and it still waits for a person's yes like any draft. */
  organization(x: { title: string; summary: string; content: string; id?: string }): Promise<Stored> { return this.make({ title: x.title, summary: x.summary, files: [{ path: ORG_FILE, content: x.content }], ...(x.id ? { proposal_id: x.id } : {}) }, null, null, true) }
  draft(input: z.infer<typeof ProposeInput>, chatId: string | null, reads: string[] | null): Promise<Stored> { return this.make(input, chatId, reads, false) }
  private async make(input: z.infer<typeof ProposeInput>, chatId: string | null, reads: string[] | null, own: boolean): Promise<Stored> {
    return exclusive(async () => {
      const root = this.root()
      const old = input.proposal_id ? this.get(input.proposal_id) : null
      // A chat for the whole company may put any draft right. One inside a workspace keeps to its own.
      if (old && ((old.chatId !== chatId && reads !== null) || old.url || !['ready', 'stuck'].includes(old.status))) throw new Error('That draft can no longer be changed. Start a new one')
      const place = (at: string, path: string) => (own && path === ORG_FILE ? safePath(at, path) : writablePath(at, path))
      for (const f of input.files) {
        const { rel, full } = place(root, f.path)
        if (existsSync(full) && !inScope(rel, reads)) throw new Error(`${rel} is outside this workspace. Suggest choosing ${CHIEF.name} in the side menu and asking there`)
      }
      let p = old
      if (!p) {
        await run('git', ['fetch', '--quiet', 'origin'], { cwd: root }).catch(() => {})
        const id = randomBytes(4).toString('hex')
        const branch = `kb/${slug(this.initials() || 'me')}/${slug(input.title)}-${id}`
        const dir = join(this.dataDir, 'drafts', id)
        mkdirSync(dirname(dir), { recursive: true })
        await run('git', ['worktree', 'add', '--quiet', '-b', branch, dir, `origin/${await trunk(root)}`], { cwd: root })
        const base = (await run('git', ['rev-parse', 'HEAD'], { cwd: dir })).trim()
        p = { id, branch, dir, base, title: '', summary: '', chatId, files: [], diff: '', hash: '', rules: false, problems: [], status: 'ready', createdAt: new Date().toISOString() }
        this.file.value.push(p)
      }
      try {
        for (const f of input.files) {
          const { full } = place(p.dir, f.path)
          mkdirSync(dirname(full), { recursive: true })
          put(full, f.content.endsWith('\n') ? f.content : `${f.content}\n`)
        }
        const snap = await this.snapshot(p)
        if (!snap.diff) throw new Error('Nothing would change')
        this.update(p, { title: input.title, summary: input.summary, status: 'ready', note: undefined, first: undefined, ...snap, problems: await this.check(p, snap.files.map((f) => f.path), snap.diff) })
      } catch (e) {
        if (!old) { await this.remove(p); this.file.value = this.file.value.filter((x) => x !== p); this.file.save() }
        throw e
      }
      return p
    })
  }

  /** Exactly what would be saved right now, and its fingerprint. */
  async snapshot(p: Stored) {
    await run('git', ['add', '-A'], { cwd: p.dir })
    const diff = await run('git', ['diff', '--cached', '--no-ext-diff', '--no-color', '--full-index', '--no-renames', p.base], { cwd: p.dir })
    const names = (await run('git', ['diff', '--cached', '--name-status', '--no-renames', '-z', p.base], { cwd: p.dir })).split('\0').filter(Boolean)
    const files: Proposal['files'] = []; let policy = false
    for (let i = 0; i + 1 < names.length; i += 2) {
      const path = names[i + 1]!
      const raw = existsSync(join(p.dir, path)) ? readFileSync(join(p.dir, path), 'utf8') : ''
      if (path === ORG_FILE) { const now = orgIn(raw), was = orgIn(await run('git', ['show', `${p.base}:${path}`], { cwd: p.dir }).catch(() => '')); policy = bindsAll(was, now); files.push({ path, title: 'Your organization', isNew: names[i] === 'A', body: now ? orgWords(now) : 'This file cannot be read.', ...(was && now ? { turns: turns(was, now) } : {}) }); continue }
      const { meta, body } = split(raw)
      files.push({ path, title: titleOf(path, meta, body), isNew: names[i] === 'A', body })
    }
    return { diff, files, rules: files.some((f) => isRules(f.path)), policy, hash: createHash('sha256').update(diff).digest('hex') }
  }

  /** Holds a draft to the rules, with the app's own checks. The files are only read. */
  private async check(p: Stored, paths: string[], diff: string): Promise<string[]> {
    if (!diff) return [SAID]
    const root = this.root(), out: string[] = [], pages = paths.filter((f) => f.endsWith('.md') && existsSync(join(p.dir, f))), about = (l: string) => paths.some((f) => l.includes(f))
    await Promise.all([
      (async () => {
        const found = await checkFolder(root, p.dir)
        // What was already wrong before this draft is not this draft's to fix
        const before = found.every(about) ? [] : await checkFolder(root, root); out.push(...found.filter((l) => about(l) || !before.includes(l)))
      })().catch((e) => { console.error(e); out.push('The files could not be checked') }),
      style(p.dir, this.dataDir, pages).then((l) => { out.push(...l.slice(0, 12)) }, (e) => { console.error(e); out.push('The formatting check could not run') })
    ])
    if (paths.includes(ORG_FILE) && !(existsSync(join(p.dir, ORG_FILE)) && orgIn(readFileSync(join(p.dir, ORG_FILE), 'utf8')))) out.push('The organization file would not be readable')
    for (const f of pages) {
      const mine = diff.split(/^diff --git /m).find((d) => d.includes(` b/${f}\n`)) ?? ''
      if (/^\+(?!\+\+).*\u2014/m.test(mine)) out.push(`${f}: replace the em-dashes`)
    }
    if (pages.some((f) => SECRET.test(readFileSync(join(p.dir, f), 'utf8'))) || diff.split('\n').some((l) => l.startsWith('+') && !LOGO.test(l) && SECRET.test(l))) out.push('This looks like it contains a password or key. Remove it')
    return [...new Set(out)]
  }

  /** Looks again at drafts that were held up, in case the reason is gone. */
  async recheck(id: string): Promise<Stored> {
    const p = this.get(id); if (!['ready', 'stuck'].includes(p.status) || p.url || !existsSync(p.dir)) return p
    return exclusive(async () => { const snap = await this.snapshot(p); this.update(p, { ...snap, problems: await this.check(p, snap.files.map((f) => f.path), snap.diff) }); return p })
  }
  /**
   * Puts a draft on top of what was saved after it was written. Where both changed the same words, `settle` says what belongs there.
   * It is built beside the old one, which goes only once the new one stands. Nothing is sent, and a person looks it over again.
   */
  async freshen(id: string, settle: (title: string, now: string, clashes: Clash[]) => Promise<string[]>): Promise<Stored> {
    const p = this.get(id); if (p.status !== 'stuck' || !p.behind) throw new Error('This draft is up to date')
    const root = this.root(), git = (...a: string[]) => run('git', a, { cwd: root }), show = (at: string, path: string) => git('show', `${at}:${path}`).catch(() => null)
    await git('fetch', '--quiet', 'origin'); const at = (await git('rev-parse', `origin/${await trunk(root)}`)).trim(), from = p.hash, made: { path: string; content: string }[] = []
    for (const f of p.files) {
      const mine = readFileSync(join(p.dir, f.path), 'utf8'), now = await show(at, f.path)
      if (now === null) { made.push({ path: f.path, content: mine }); continue }
      const parts = await weave(await show(p.base, f.path) ?? '', now, mine), clashes = parts.filter((x): x is Clash => typeof x !== 'string'), said = clashes.length ? await settle(f.title, now, clashes) : []
      let n = 0; made.push({ path: f.path, content: parts.map((x) => (typeof x === 'string' ? x : said[n++]!)).join('') })
    }
    return exclusive(async () => {
      if (p.hash !== from || p.status !== 'stuck') throw new Error('This draft changed meanwhile. Try again.')
      const mark = randomBytes(2).toString('hex'), dir = join(this.dataDir, 'drafts', `${p.id}-${mark}`), branch = `${p.branch.replace(/\+[0-9a-f]{4}$/, '')}+${mark}`, next: Stored = { ...p, dir, branch, base: at }, before = { ...p }
      try {
        await git('worktree', 'add', '--quiet', '-b', branch, dir, at)
        for (const f of made) { const { full } = safePath(dir, f.path); mkdirSync(dirname(full), { recursive: true }); put(full, f.content) }
        const snap = await this.snapshot(next), problems = snap.diff ? await this.check(next, snap.files.map((f) => f.path), snap.diff) : [SAID]
        this.update(p, { ...snap, problems, dir, branch, base: at, status: 'ready', note: snap.diff ? 'Brought up to date with what was saved meanwhile. Look it over again, then approve.' : undefined, old: p.url ?? p.old, url: undefined, waits: undefined, sentAt: undefined, behind: undefined, queued: undefined, approved: undefined, first: undefined })
      } catch (e) { await this.remove(next); throw e }
      await this.remove(before); return p
    })
  }
  /** The files of a draft as they stand, whole. */
  pages(id: string): { path: string; content: string }[] { const p = this.get(id); return p.files.flatMap((f) => { const at = join(p.dir, f.path); return existsSync(at) ? [{ path: f.path, content: readFileSync(at, 'utf8') }] : [] }) }
  /** Puts corrected files into a draft that was not approved yet. */
  async replace(id: string, pages: { path: string; content: string }[]): Promise<Stored> {
    const p = this.get(id); if (!['ready', 'stuck'].includes(p.status) || p.url) throw new Error('This has already been sent')
    return exclusive(async () => {
      for (const f of pages) if (p.files.some((x) => x.path === f.path)) put(writablePath(p.dir, f.path).full, f.content)
      const snap = await this.snapshot(p); this.update(p, { ...snap, first: undefined, problems: await this.check(p, snap.files.map((f) => f.path), snap.diff) }); return p
    })
  }

  /** Puts plain formatting right by itself: blank lines, spacing, list marks. Words are never touched. */
  async neaten(id: string): Promise<Stored> {
    const p = this.get(id)
    return exclusive(async () => {
      await style(p.dir, this.dataDir, p.files.filter((f) => f.path.endsWith('.md') && existsSync(join(p.dir, f.path))).map((f) => f.path), true).catch(() => {})
      const snap = await this.snapshot(p); this.update(p, { ...snap, problems: await this.check(p, snap.files.map((f) => f.path), snap.diff) }); return p
    })
  }
  /** Takes new files back out of a draft, before anyone has approved it. Links to them become plain words. */
  async without(id: string, paths: string[]): Promise<Stored> {
    const p = this.get(id); if (!['ready', 'stuck'].includes(p.status) || p.url) throw new Error('This has already been sent')
    return exclusive(async () => {
      for (const f of p.files.filter((x) => x.isNew && paths.includes(x.path))) rmSync(writablePath(p.dir, f.path).full, { force: true })
      for (const f of p.files.filter((x) => !paths.includes(x.path))) { const at = join(p.dir, f.path), was = readFileSync(at, 'utf8'), now = was.replace(/\[([^\]\n]+)\]\((?!https?:)([^)#\s]+)(#[^)\s]*)?\)/g, (all, words: string, to: string) => (existsSync(join(dirname(at), to)) ? all : words)); if (now !== was) writeFileSync(at, now) }
      const snap = await this.snapshot(p); if (!snap.files.length) throw new Error('Keep at least one file')
      this.update(p, { ...snap, problems: await this.check(p, snap.files.map((f) => f.path), snap.diff) }); return p
    })
  }

  private async remove(p: Stored) {
    await run('git', ['worktree', 'remove', '--force', p.dir], { cwd: this.root() }).catch(() => {})
    await run('git', ['branch', '-D', p.branch], { cwd: this.root() }).catch(() => {})
  }
  async discard(id: string) {
    const p = this.get(id)
    if (!['ready', 'stuck'].includes(p.status)) throw new Error('This has already been sent')
    await exclusive(() => this.remove(p))
    this.update(p, { status: 'discarded' })
  }
  async finish(p: Stored) {
    await exclusive(() => this.remove(p))
    this.update(p, { status: 'saved', note: undefined })
  }
}
