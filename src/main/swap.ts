import type { Org } from '../shared/org'
import type { Swap } from '../shared/shared'
import type { Proposal } from '../shared/types'
import { type GitHub, NO_NET } from './github'
import type { Organization } from './org'
import type { Shared } from './shared'

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
/**
 * One administrator in place of another. The new one is let in first and finishes it themselves, on their own computer, so there is never a moment without
 * one. What the other shared is taken over before they step down, because it stops counting the moment GitHub no longer calls them an administrator.
 * Every part is asked of GitHub again each time, and every step is somebody's click. The note that a swap is under way gives nobody any rights.
 */
export class Swaps {
  constructor(private d: { github: GitHub; orgs: Organization; shared: Shared; repo: () => string; me: () => string; org: () => Org | null }) {}

  private async runs() { const { admin, owned } = await this.d.orgs.rightsNow(); if (admin === null) throw new Error(NO_NET); if (!admin) throw new Error('Only an administrator can do this. GitHub decides who is one.'); if (!owned) throw new Error('One person\u2019s own GitHub account holds this Knowledge Base, so only that person can run it. Move it to a GitHub organization first.') }
  private in(login: string) { return this.d.org()?.people.find((p) => same(p.login, login)) }
  private calls(login: string) { const o = this.d.org(); return !!o && (o.people.length ? !!this.in(login)?.admin : true) }

  /** Where it stands. Null when nobody is being swapped. */
  async now(): Promise<Swap | null> {
    await this.runs(); await this.d.shared.again(); const s = this.d.shared.view().swap; if (!s) return null
    const org = this.d.repo().split('/')[0]!, me = this.d.me(), r = await this.d.github.all<{ login: string }>(`orgs/${org}/members?role=admin`), owners = r.status === 200 ? r.data.map((x) => x.login) : null, owns = (l: string) => owners && owners.some((x) => same(x, l))
    const [to, from] = await Promise.all([this.d.shared.right(s.to.login, true), this.d.shared.right(s.from.login, true)]), o = this.d.org()
    return {
      ...s, org, you: same(me, s.to.login) ? 'to' : same(me, s.from.login) ? 'from' : 'other', admin: to === 'admin', named: this.calls(s.to.login), toOwns: owns(s.to.login), fromOwns: owns(s.from.login), keys: this.d.shared.tied(s.from.login, s.to.login),
      computers: this.d.shared.view().people.find((p) => same(p.login, s.to.login))?.computers.map(({ pub, code }) => ({ pub, code })) ?? [], off: !o?.people.length || !this.in(s.from.login)?.admin, done: from !== 'admin'
    }
  }
  private async must(who: 'to' | 'from'): Promise<Swap> {
    const s = await this.now(); if (!s) throw new Error('Nobody is being swapped any more. Look again.')
    if (s.you !== who) throw new Error(`Only ${s[who].name} can do this part`); return s
  }
  /** Lets the new one in, and says so to both. The other keeps everything until it is finished. */
  async start(p: { from: string; to: string }): Promise<Proposal | null> {
    await this.runs(); await this.d.shared.again(); if (this.d.shared.view().swap) throw new Error('A swap is already under way. Finish it or call it off first.')
    if (same(p.from, p.to)) throw new Error('Choose two different people')
    const [from, to] = await Promise.all([this.d.shared.right(p.from, true), this.d.shared.right(p.to, true)])
    if (from !== 'admin') throw new Error('The person stepping down is not an administrator on GitHub'); if (to === 'none') throw new Error('The new administrator has to join first')
    if (to !== 'admin') await this.d.orgs.invite(p.to, true); await this.d.shared.note({ ...p, state: 'open' }, true)
    return this.flag(p.to, true)
  }
  /** Drafts who the file calls an administrator. Like every change to it, it waits for a person's yes. */
  private async flag(login: string, admin: boolean): Promise<Proposal | null> {
    const o = this.d.org(), p = this.in(login); if (!o || !p || p.admin === admin) return null
    return this.d.orgs.change({ people: o.people.map((x) => (x === p ? { ...x, admin } : x)) })
  }
  /** The one stepping down gives the new one every key they share, on exactly the computers they were shown. */
  async give(p: { computers: string[] }): Promise<void> { const s = await this.must('from'); await this.d.shared.hand(s.to.login, p.computers) }
  /** The new one becomes the one who shares, and drafts the change that takes the other off. `leave` names whatever could not come along. */
  async take(p: { leave: string[] }): Promise<Proposal | null> {
    const s = await this.must('to'), lost = s.keys.filter((k) => !k.ready)
    if (!s.named) throw new Error('The organization file does not name you as an administrator yet. That change has to be approved first.')
    if (s.fromOwns !== false && !s.toOwns) throw new Error(`GitHub does not call you an owner of the organization yet. ${s.from.name} has to make you an owner there first.`)
    if (lost.some((k) => !p.leave.includes(k.id))) throw new Error('Something changed about the shared connections just now. Look again.')
    await this.d.shared.take(s.from.login); await this.d.shared.note({ from: s.from.login, to: s.to.login, state: 'open' }); return this.flag(s.from.login, false)
  }
  /** The other one becomes a member like everyone else, and keeps the Knowledge Base and the team chat. */
  async finish(): Promise<void> {
    const s = await this.must('to'); if (!s.named || !s.off || s.keys.some((k) => k.ready)) throw new Error('Something before this is not done yet. Look again.')
    if (s.fromOwns !== false) throw new Error(s.fromOwns ? `${s.from.name} still owns the organization on GitHub. Change them from Owner to Member there, under People, then press this again.` : 'GitHub did not say who owns the organization. It only tells its members.')
    if (!s.done) { await this.d.orgs.invite(s.from.login, false); if (await this.d.shared.right(s.from.login, true) === 'admin') throw new Error(`GitHub still calls ${s.from.name} an administrator. Somebody may have given them a role there, under People.`) }
    await this.d.shared.note({ from: s.from.login, to: s.to.login, state: 'over' })
  }
  /** Nothing is taken back by this. The new one stays an administrator until somebody changes that. */
  async stop(): Promise<void> { await this.runs(); const s = this.d.shared.view().swap; if (s) await this.d.shared.note({ from: s.from.login, to: s.to.login, state: 'over' }) }
}
