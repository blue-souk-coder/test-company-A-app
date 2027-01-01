import type { Proposal } from '../shared/types'
import { ORG_FILE, readOrg } from '../shared/org'
import { CommandError, locked, run } from './exec'
import { BEHIND, type Proposals, type Stored } from './kb/proposals'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { exclusive, trunk } from './kb/repo'

/**
 * The only code in the app that commits, pushes or opens a pull request.
 * It runs from a person's Approve click and nowhere else: the chat code does not import it,
 * and tests/gate.test.ts fails if that ever changes.
 */
export class Approvals {
  constructor(private proposals: Proposals, private who: () => { name: string; email: string }, private onSaved: () => void, private readers: { open: () => Promise<boolean | null>; chosen: () => boolean; /** GitHub's answer to whether this person runs the organization. */ admin: () => Promise<boolean | null>; /** Said yes to naming people and services where anyone can read them. */ named: () => boolean }) {}

  async approve(input: { id: string; hash: string; rulesConfirmed: boolean }): Promise<Proposal> {
    const p = this.proposals.get(input.id)
    if (!['ready', 'stuck'].includes(p.status)) throw new Error('This has already been sent')
    if (p.behind) throw new Error('Bring this up to date first, then look it over again')
    return exclusive(async () => {
      const now = await this.proposals.snapshot(p)
      if (now.hash !== input.hash || now.hash !== p.hash) {
        this.proposals.update(p, { ...now })
        throw new Error('This draft changed after you opened it. Look it over again, then approve.')
      }
      if (p.problems.length) throw new Error('This draft still has something to fix')
      if (now.rules && !input.rulesConfirmed) throw new Error('This changes the shared rules. Confirm that whoever signs off on rules has agreed first.')
      if (now.policy && !input.rulesConfirmed) throw new Error('This changes a rule for everyone in the organization. Confirm it first.')
      this.proposals.update(p, { status: 'saving', note: undefined, approved: undefined, queued: undefined })
      try { await this.send(p) } catch (e) {
        const note = plain(e)
        this.proposals.update(p, { status: 'stuck', note, behind: e instanceof Behind || undefined, queued: e instanceof Next || undefined, approved: note === OFFLINE || e instanceof Next ? p.hash : undefined })
      }
      return p
    })
  }

  private async send(p: Stored) {
    const git = (...args: string[]) => run('git', args, { cwd: p.dir, timeout: 180_000 })
    // Asked fresh every time, before anything leaves this Mac. Someone may have changed it on GitHub since.
    const open = await this.readers.open()
    if (open === null) throw new Error(OFFLINE)
    if (open && !this.readers.chosen()) throw new Error(PUBLIC)
    if (p.files.some((f) => f.path === ORG_FILE)) await this.organization(p, open)
    // Two commits that touch one file go one after the other, so the second is held against what the first one saved
    const ahead = this.proposals.raw().find((x) => x !== p && x.status === 'checking' && !x.note && x.files.some((f) => p.files.some((g) => g.path === f.path)))
    if (ahead) throw p.rules || p.policy ? new Error(`"${ahead.title}" changes the same file and is still on its way. Approve this again once it is in.`) : new Next(`Approved. It goes up by itself as soon as "${ahead.title}" is in, because both change the same file.`)
    const { name, email } = this.who(), main = await trunk(p.dir)
    const me = ['-c', `user.name=${name}`, '-c', `user.email=${email}`]
    if ((await git('status', '--porcelain')).trim() || (await git('rev-parse', 'HEAD')).trim() === p.base) {
      await git(...me, 'commit', '--quiet', '-m', p.title, '-m', `Why: ${p.summary}`, '-m', `Approved by ${name} in the desktop app. ${p.files.some((f) => f.path === ORG_FILE) ? 'Changed on the Organization page.' : p.first ? 'The first files, as they come with the app.' : 'Drafted by the Chief of Staff.'}`)
    }
    await git('fetch', '--quiet', 'origin')
    try { await git(...me, 'rebase', '--quiet', `origin/${main}`) } catch {
      await git('rebase', '--abort').catch(() => {})
      throw p.files.some((f) => f.path === ORG_FILE) ? new Error('The organization was changed meanwhile. Reject this, and make your change again on the Organization page.') : new Behind(BEHIND)
    }
    const top = (await git('rev-parse', `origin/${main}`)).trim(); if (!p.url && (await git('rev-parse', 'HEAD')).trim() === top) throw new Behind(BEHIND) // All of it was saved meanwhile, and bringing it up to date says so
    this.proposals.update(p, { base: top })
    this.proposals.update(p, await this.proposals.snapshot(p))
    if (!p.url) {
      if (p.old) { await this.close(p.old, p.dir); this.proposals.update(p, { old: undefined }) }
      await git('push', '--quiet', '-u', 'origin', p.branch)
      const url = (await run('gh', ['pr', 'create', '--base', main, '--head', p.branch, '--title', p.title, '--body',
        `## What changed and why\n\n${p.summary}\n\n## Checklist\n\n- [x] Approved by ${name} in the desktop app\n${p.rules && !p.first ? '- [ ] Rules change: sign-off goes here\n' : ''}`],
      { cwd: p.dir })).trim().split('\n').pop()!
      this.proposals.update(p, { url })
    }
    // A repository that had no rules yet has nobody to sign off on them. Everywhere else, the people who look after the rules do.
    if (p.rules && !p.first) { this.proposals.update(p, { status: 'needs-founders', note: 'Waiting for sign-off on GitHub.' }); return }
    // GitHub merges by itself where the repository allows that. A private one on a free plan does not, so follow() does it once the checks pass.
    const byItself = await run('gh', ['api', `repos/${p.url!.split('/').slice(3, 5).join('/')}`, '--jq', '.allow_auto_merge'], { cwd: p.dir }).then((t) => t.trim() !== 'false', () => true)
    // With no checks to wait for, GitHub has nothing to do by itself and says so
    const left = byItself && await run('gh', ['pr', 'merge', p.url!, '--auto', '--squash'], { cwd: p.dir }).then(() => true, (e) => { if (/clean status|protected branch rules not configured|auto.?merge is not allowed/i.test(String((e as CommandError).output))) return false; throw e })
    this.proposals.update(p, { status: 'checking', sentAt: new Date().toISOString(), waits: left ? undefined : (await git('rev-parse', 'HEAD')).trim() })
  }

  /** The organization file is an administrator's to change, and GitHub says who that is, at the moment it is sent. */
  private async organization(p: Stored, open: boolean) {
    const admin = await this.readers.admin(); if (admin === null) throw new Error(OFFLINE)
    if (!admin) throw new Error('Only an administrator can change the organization. Nothing was sent.')
    const r = readOrg(readFileSync(join(p.dir, ORG_FILE), 'utf8')); if (!('org' in r)) throw new Error('The organization file would not be readable. Nothing was sent.')
    if (open && (r.org.people.length || r.org.connections.length) && !this.readers.named()) throw new Error('Anyone on the internet can read this Knowledge Base, and nobody here has agreed to name people and services in it. Nothing was sent.')
  }

  /** Sends again what a person already approved and the connection dropped. A draft that changed since is left alone. */
  async retry() {
    for (const p of this.proposals.raw().filter((x) => x.status === 'stuck' && x.approved && x.approved === x.hash && !x.rules && !x.policy)) await this.approve({ id: p.id, hash: p.hash, rulesConfirmed: false }).catch(() => {})
  }

  /** Takes back a form of a draft that waits on GitHub and can no longer go in. Its branch stays there. */
  async close(url: string, cwd?: string) {
    const state = (await run('gh', ['pr', 'view', url, '--json', 'state', '--jq', '.state'], { cwd })).trim()
    if (state === 'OPEN') await run('gh', ['pr', 'close', url], { cwd })
  }
  /** A person's no, to a draft that may already have been sent once. */
  async drop(id: string) { const p = this.proposals.get(id); for (const url of [p.behind ? p.url : undefined, p.old]) if (url) await this.close(url); await this.proposals.discard(id) }

  /** Follows sent changes until GitHub has merged them. It merges only the exact version a person approved, and only once every check has passed. */
  async follow() {
    let went = false
    for (const p of this.proposals.raw().filter((x) => x.url && ['checking', 'needs-founders'].includes(x.status))) {
      const seen = await run('gh', ['pr', 'view', p.url!, '--json', 'state,statusCheckRollup,mergeStateStatus']).then((s) => JSON.parse(s) as { state: string; mergeStateStatus?: string; statusCheckRollup?: Check[] }, () => null), checks = seen?.statusCheckRollup ?? []
      if (seen?.state === 'MERGED') { await this.proposals.finish(p); went = true; this.onSaved() }
      else if (seen?.state === 'CLOSED') this.proposals.update(p, { status: 'stuck', note: 'This was closed on GitHub without being saved.' })
      else if (seen?.state === 'OPEN' && seen.mergeStateStatus === 'DIRTY') this.proposals.update(p, { status: 'stuck', note: BEHIND, behind: true, waits: undefined })
      else if (checks.some(bad)) {
        const note = 'A check on GitHub did not pass. Open it on GitHub to see why.'
        if (p.note !== note) this.proposals.update(p, { note })
      } else if (seen?.state === 'OPEN' && p.waits && (!p.rules || p.first) && (checks.length ? checks.every(good) : unchecked(p, seen.mergeStateStatus))) {
        try { await run('gh', ['pr', 'merge', p.url!, '--squash', '--match-head-commit', p.waits]) } catch (e) { this.proposals.update(p, { status: 'stuck', note: plain(e) }); continue }
        await this.proposals.finish(p); went = true; this.onSaved()
      }
    }
    if (went) await this.retry()
  }
}

/** Something saved meanwhile changed the same words. */ class Behind extends Error {}
/** Approved, and waiting for the commit ahead of it. */ class Next extends Error {}
/** GitHub's own checks, and the ones other services report. */
type Check = { status?: string; conclusion?: string; state?: string }
const good = (c: Check) => c.state === 'SUCCESS' || (c.status === 'COMPLETED' && ['SUCCESS', 'NEUTRAL', 'SKIPPED'].includes(c.conclusion ?? ''))
const bad = (c: Check) => ['FAILURE', 'ERROR'].includes(c.state ?? '') || ['FAILURE', 'TIMED_OUT', 'STARTUP_FAILURE', 'ACTION_REQUIRED'].includes(c.conclusion ?? '')
/** A repository without checks of its own has nothing to wait for. One that has some gets time to start them, and GitHub still has to call it clean. */
function unchecked(p: Stored, state?: string): boolean {
  const at = join(p.dir, '.github/workflows'); if (!existsSync(at) || !readdirSync(at).some((f) => /\.ya?ml$/.test(f))) return state === undefined || ['CLEAN', 'UNSTABLE', 'HAS_HOOKS'].includes(state)
  return state === 'CLEAN' && Date.now() - Date.parse(p.sentAt ?? '') > 3 * 60_000
}

const PUBLIC = 'Anyone on the internet can read this Knowledge Base, and nobody here has chosen that. Nothing was sent. Choose who can read it in Settings, under Knowledge Base, then approve again.'
const OFFLINE = 'No connection to GitHub. Your draft is safe, and it will be sent when you are back online.'
function plain(e: unknown): string {
  const text = e instanceof CommandError ? e.output : (e as Error).message
  if (/could not resolve host|network|timed out|unable to access(?!.*returned error: 40)/i.test(text)) return OFFLINE
  if (locked(text)) return 'Another program was using one of the files. Your draft is safe. Approve it again in a minute.'
  if (/permission|403|not found/i.test(text) && e instanceof CommandError) return 'GitHub says this account cannot save here. Ask an admin for access.'
  return (e as Error).message
}
