import { createHash, randomBytes } from 'node:crypto'
import { CHIEF } from '../../shared/chief'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { z } from 'zod'
import type { Proposal } from '../../shared/types'
import { CommandError, run } from '../exec'
import { JsonFile } from '../store'
import { split, titleOf } from './pages'
import { inScope, isRules, writablePath } from './paths'
import { checkFolder, exclusive, trunk } from './repo'

export const LINT = 'markdownlint-cli2@0.18.1'
export type Stored = Proposal & { branch: string; dir: string; base: string; approved?: string; repo?: string; waits?: string; /** When it reached GitHub. */ sentAt?: string; }
export const ProposeInput = z.object({
  title: z.string().trim().min(3).max(120), summary: z.string().trim().min(3).max(1200),
  files: z.array(z.object({ path: z.string().min(1).max(300), content: z.string().min(1).max(200_000) })).min(1).max(12),
  proposal_id: z.string().optional()
})

const SECRET = /(?<![A-Za-z0-9])(?:(?:ghp_|gho_|github_pat_|AKIA)[A-Za-z0-9_]{12,}|sk-[A-Za-z0-9_-]{16,}|xox[abp]-[A-Za-z0-9-]{10,})/
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'change'

/** What a checker says is wrong. Its warnings, its tally and its good news are not problems, and never hold anything up. */
export function faults(output: string): string[] {
  const said = output.split('\n').map((l) => l.trim()).filter(Boolean)
  const wrong = said.filter((l) => !/^\W*(warn(ing)?|ok|info|note|pass(ed)?)\b/i.test(l) && !/^\d+ (error|problem|warning|file)/i.test(l)).map((l) => l.replace(/^(fail(ed)?|error)\b[:\s]+/i, ''))
  return wrong.length ? wrong : ['The checker in this Knowledge Base stopped before it finished']
}

/** Drafts live in their own folders, so the copy people read never leaves main. This class cannot commit. */
export class Proposals {
  private file: JsonFile<Stored[]>
  constructor(private dataDir: string, private root: () => string, private initials: () => string, private changed: () => void, private repo: () => string = () => '') {
    this.file = new JsonFile<Stored[]>(join(dataDir, 'proposals.json'), [])
    for (const p of this.file.value) if (p.status === 'saving') { p.status = 'stuck'; p.note = 'The app closed while saving. Try again.' }
  }

  get(id: string): Stored {
    const p = this.file.value.find((x) => x.id === id)
    if (!p) throw new Error('That draft is no longer here')
    return p
  }
  list(): Proposal[] {
    return this.raw().filter((p) => p.status !== 'discarded').slice(-60).map(({ branch: _b, dir: _d, base: _a, repo: _r, ...p }) => p).reverse()
  }
  /** Drafts for another company wait until that company is connected again. */
  raw() { return this.file.value.filter((p) => !p.repo || p.repo === this.repo()) }
  belong(repo: string) { for (const p of this.file.value) p.repo ??= repo; this.file.save() }
  update(p: Stored, patch: Partial<Stored>) { Object.assign(p, patch); this.file.save(); this.changed() }

  async draft(input: z.infer<typeof ProposeInput>, chatId: string | null, reads: string[] | null): Promise<Stored> {
    return exclusive(async () => {
      const root = this.root()
      const old = input.proposal_id ? this.get(input.proposal_id) : null
      // A chat for the whole company may put any draft right. One inside a workspace keeps to its own.
      if (old && ((old.chatId !== chatId && reads !== null) || old.url || !['ready', 'stuck'].includes(old.status))) throw new Error('That draft can no longer be changed. Start a new one')
      for (const f of input.files) {
        const { rel, full } = writablePath(root, f.path)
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
          const { full } = writablePath(p.dir, f.path)
          mkdirSync(dirname(full), { recursive: true })
          writeFileSync(full, f.content.endsWith('\n') ? f.content : `${f.content}\n`)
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
    const files: Proposal['files'] = []
    for (let i = 0; i + 1 < names.length; i += 2) {
      const path = names[i + 1]!
      const raw = existsSync(join(p.dir, path)) ? readFileSync(join(p.dir, path), 'utf8') : ''
      const { meta, body } = split(raw)
      files.push({ path, title: titleOf(path, meta, body), isNew: names[i] === 'A', body })
    }
    return { diff, files, rules: files.some((f) => isRules(f.path)), hash: createHash('sha256').update(diff).digest('hex') }
  }

  /** Runs the checker that is already on main, never one from the draft. */
  private async check(p: Stored, paths: string[], diff: string): Promise<string[]> {
    const root = this.root()
    const out: string[] = []
    const lines = (e: unknown): string[] => (e instanceof CommandError ? e.output : String(e)).split('\n').map((l) => l.trim()).filter(Boolean)
    const pages = paths.filter((f) => f.endsWith('.md') && existsSync(join(p.dir, f)))
    await Promise.all([
      checkFolder(root, p.dir).catch(async (e) => {
        const found = e instanceof CommandError ? faults(e.output) : lines(e), about = (l: string) => paths.some((f) => l.includes(f))
        // What was already wrong before this draft is not this draft's to fix
        const before = found.every(about) ? [] : await checkFolder(root, root).then(() => [], (x) => (x instanceof CommandError ? faults(x.output) : []))
        out.push(...found.filter((l) => about(l) || !before.includes(l)))
      }),
      run('npx', ['--yes', LINT, ...this.style(p.dir), ...pages.map((f) => `:${f}`)], { cwd: p.dir, timeout: 90_000 }).catch((e) => out.push(...lines(e).filter((l) => /MD\d{3}/.test(l) || !(e instanceof CommandError)).slice(0, 12), ...(lines(e).some((l) => /MD\d{3}/.test(l)) ? [] : ['The formatting check could not run'])))
    ])
    for (const f of pages) {
      const mine = diff.split(/^diff --git /m).find((d) => d.includes(` b/${f}\n`)) ?? ''
      if (/^\+(?!\+\+).*\u2014/m.test(mine)) out.push(`${f}: replace the em-dashes`)
    }
    if (pages.some((f) => SECRET.test(readFileSync(join(p.dir, f), 'utf8')))) out.push('This looks like it contains a password or key. Remove it')
    return [...new Set(out)]
  }

  /** Looks again at drafts that were held up, in case the reason is gone. */
  async recheck(id: string): Promise<Stored> {
    const p = this.get(id); if (!['ready', 'stuck'].includes(p.status) || p.url || !existsSync(p.dir)) return p
    return exclusive(async () => { const snap = await this.snapshot(p); this.update(p, { ...snap, problems: await this.check(p, snap.files.map((f) => f.path), snap.diff) }); return p })
  }
  /** The files of a draft as they stand, whole. */
  pages(id: string): { path: string; content: string }[] { const p = this.get(id); return p.files.flatMap((f) => { const at = join(p.dir, f.path); return existsSync(at) ? [{ path: f.path, content: readFileSync(at, 'utf8') }] : [] }) }
  /** Puts corrected files into a draft that was not approved yet. */
  async replace(id: string, pages: { path: string; content: string }[]): Promise<Stored> {
    const p = this.get(id); if (!['ready', 'stuck'].includes(p.status) || p.url) throw new Error('This has already been sent')
    return exclusive(async () => {
      for (const f of pages) if (p.files.some((x) => x.path === f.path)) writeFileSync(writablePath(p.dir, f.path).full, f.content)
      const snap = await this.snapshot(p); this.update(p, { ...snap, first: undefined, problems: await this.check(p, snap.files.map((f) => f.path), snap.diff) }); return p
    })
  }

  /** A repository that never chose formatting rules is held to the plain ones every new Knowledge Base starts with, and not to line lengths nobody asked for. */
  private style(dir: string): string[] {
    if (readdirSync(dir).some((f) => /^\.markdownlint(-cli2)?\.(jsonc?|ya?ml|[cm]js)$/.test(f))) return []
    const at = join(this.dataDir, '.markdownlint-cli2.jsonc'); writeFileSync(at, JSON.stringify({ config: { MD013: false, MD025: { front_matter_title: '' }, MD041: { front_matter_title: '' }, MD024: { siblings_only: true }, MD060: false } }))
    return ['--config', at]
  }
  /** Puts plain formatting right by itself: blank lines, spacing, list marks. Words are never touched. */
  async neaten(id: string): Promise<Stored> {
    const p = this.get(id)
    return exclusive(async () => {
      await run('npx', ['--yes', LINT, ...this.style(p.dir), '--fix', ...p.files.filter((f) => existsSync(join(p.dir, f.path))).map((f) => `:${f.path}`)], { cwd: p.dir, timeout: 90_000 }).catch(() => {})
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
