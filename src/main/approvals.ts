import type { Proposal } from '../shared/types'
import { CHIEF } from '../shared/chief'
import { CommandError, run } from './exec'
import type { Proposals, Stored } from './kb/proposals'
import { exclusive } from './kb/repo'

/**
 * The only code in the app that commits, pushes or opens a pull request.
 * It runs from a person's Approve click and nowhere else: the chat code does not import it,
 * and tests/gate.test.ts fails if that ever changes.
 */
export class Approvals {
  constructor(private proposals: Proposals, private who: () => { name: string; email: string }, private onSaved: () => void, private readers: { open: () => Promise<boolean | null>; chosen: () => boolean }) {}

  async approve(input: { id: string; hash: string; rulesConfirmed: boolean }): Promise<Proposal> {
    const p = this.proposals.get(input.id)
    if (!['ready', 'stuck'].includes(p.status)) throw new Error('This has already been sent')
    return exclusive(async () => {
      const now = await this.proposals.snapshot(p)
      if (now.hash !== input.hash || now.hash !== p.hash) {
        this.proposals.update(p, { ...now })
        throw new Error('This draft changed after you opened it. Look it over again, then approve.')
      }
      if (p.problems.length) throw new Error('This draft still has something to fix')
      if (now.rules && !input.rulesConfirmed) throw new Error('This changes the shared rules. Confirm that whoever signs off on rules has agreed first.')
      this.proposals.update(p, { status: 'saving', note: undefined, approved: undefined })
      try { await this.send(p) } catch (e) {
        const note = plain(e)
        this.proposals.update(p, { status: 'stuck', note, approved: note === OFFLINE ? p.hash : undefined })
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
    const { name, email } = this.who()
    const me = ['-c', `user.name=${name}`, '-c', `user.email=${email}`]
    if ((await git('status', '--porcelain')).trim() || (await git('rev-parse', 'HEAD')).trim() === p.base) {
      await git(...me, 'commit', '--quiet', '-m', p.title, '-m', `Why: ${p.summary}`, '-m', `Approved by ${name} in the desktop app. Drafted by the Chief of Staff.`)
    }
    await git('fetch', '--quiet', 'origin')
    try { await git(...me, 'rebase', '--quiet', 'origin/main') } catch {
      await git('rebase', '--abort').catch(() => {})
      throw new Error(`Someone else changed the same file. Have ${CHIEF.name} draft this again from the latest version.`)
    }
    this.proposals.update(p, { base: (await git('rev-parse', 'origin/main')).trim() })
    this.proposals.update(p, await this.proposals.snapshot(p))
    if (!p.url) {
      await git('push', '--quiet', '-u', 'origin', p.branch)
      const url = (await run('gh', ['pr', 'create', '--base', 'main', '--head', p.branch, '--title', p.title, '--body',
        `## What changed and why\n\n${p.summary}\n\n## Checklist\n\n- [x] Approved by ${name} in the desktop app\n${p.rules ? '- [ ] Rules change: sign-off goes here\n' : ''}`],
      { cwd: p.dir })).trim().split('\n').pop()!
      this.proposals.update(p, { url })
    }
    if (p.rules) { this.proposals.update(p, { status: 'needs-founders', note: 'Waiting for sign-off on GitHub.' }); return }
    // GitHub merges by itself where the repository allows that. A private one on a free plan does not, so follow() does it once the checks pass.
    const byItself = await run('gh', ['api', `repos/${p.url!.split('/').slice(3, 5).join('/')}`, '--jq', '.allow_auto_merge'], { cwd: p.dir }).then((t) => t.trim() !== 'false', () => true)
    if (byItself) await run('gh', ['pr', 'merge', p.url!, '--auto', '--squash'], { cwd: p.dir })
    this.proposals.update(p, { status: 'checking', waits: byItself ? undefined : (await git('rev-parse', 'HEAD')).trim() })
  }

  /** Sends again what a person already approved and the connection dropped. A draft that changed since is left alone. */
  async retry() {
    for (const p of this.proposals.raw().filter((x) => x.status === 'stuck' && x.approved && x.approved === x.hash && !x.rules)) await this.approve({ id: p.id, hash: p.hash, rulesConfirmed: false }).catch(() => {})
  }

  /** Follows sent changes until GitHub has merged them. It merges only the exact version a person approved, and only once every check has passed. */
  async follow() {
    for (const p of this.proposals.raw().filter((x) => x.url && ['checking', 'needs-founders'].includes(x.status))) {
      const seen = await run('gh', ['pr', 'view', p.url!, '--json', 'state,statusCheckRollup']).then((s) => JSON.parse(s) as { state: string; statusCheckRollup?: { status?: string; conclusion?: string }[] }, () => null), checks = seen?.statusCheckRollup ?? []
      if (seen?.state === 'MERGED') { await this.proposals.finish(p); this.onSaved() }
      else if (seen?.state === 'CLOSED') this.proposals.update(p, { status: 'stuck', note: 'This was closed on GitHub without being saved.' })
      else if (checks.some((c) => c.conclusion === 'FAILURE')) {
        const note = 'A check on GitHub did not pass. Open it on GitHub to see why.'
        if (p.note !== note) this.proposals.update(p, { note })
      } else if (seen?.state === 'OPEN' && p.waits && !p.rules && checks.length && checks.every((c) => c.status === 'COMPLETED' && ['SUCCESS', 'NEUTRAL', 'SKIPPED'].includes(c.conclusion ?? ''))) {
        try { await run('gh', ['pr', 'merge', p.url!, '--squash', '--match-head-commit', p.waits]) } catch (e) { this.proposals.update(p, { status: 'stuck', note: plain(e) }); continue }
        await this.proposals.finish(p); this.onSaved()
      }
    }
  }
}

const PUBLIC = 'Anyone on the internet can read this Knowledge Base, and nobody here has chosen that. Nothing was sent. Choose who can read it in Settings, under Knowledge Base, then approve again.'
const OFFLINE = 'No connection to GitHub. Your draft is safe, and it will be sent when you are back online.'
function plain(e: unknown): string {
  const text = e instanceof CommandError ? e.output : (e as Error).message
  if (/could not resolve host|network|timed out|unable to access(?!.*returned error: 40)/i.test(text)) return OFFLINE
  if (/permission|403|not found/i.test(text) && e instanceof CommandError) return 'GitHub says this account cannot save here. Ask an admin for access.'
  return (e as Error).message
}
