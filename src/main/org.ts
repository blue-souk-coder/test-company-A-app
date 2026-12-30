import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { bindsAll, EMPTY, FORMAT, LOGIN, ORG_FILE, readOrg, writeOrg, type Home, type Joined, type JoinView, type Org, type OrgDraft, type OrgView, type Person, type PersonState, type Trouble } from '../shared/org'
import { fromId } from '../shared/orgid'
import type { Handover } from '../shared/shared'
import type { Proposal, Settings, StepLine } from '../shared/types'
import { run } from './exec'
import { type GitHub, NO_NET, why } from './github'
import type { Proposals } from './kb/proposals'
import { parseRepo, type Setup } from './setup'
import { JsonFile } from './store'
import type { Team } from './team'

type Invite = { id: number; expired?: boolean; created_at?: string; invitee?: { login: string } | null; inviter?: { login: string } | null; repository?: { id: number; full_name: string } }
type Repo = { id: number; full_name: string; private?: boolean; owner?: { login: string; type?: string }; permissions?: { admin?: boolean; push?: boolean } }
const WEEK = 7 * 86_400_000, late = (i: Invite) => i.expired === true || (!!i.created_at && Date.now() - Date.parse(i.created_at) > WEEK), same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))
type Deps = {
  dir: string; github: GitHub; setup: Setup; team: Team; proposals: Proposals; settings: () => Settings; set: (p: Partial<Settings>) => void; root: () => string; changed: () => void; line: (l: StepLine) => void
  /** The public half of this person's chat key. */
  key: () => string | null; moved: (from: string, to: string) => void
  /** Opens a Knowledge Base on this computer, with everything that goes with changing from one to another. */
  open: (job: string | (() => Promise<void>)) => Promise<void>; after: () => Promise<void>
  /** Saves one draft. Only ever called from the Launch click, for the file the person has just looked over. */
  approve: (p: Proposal) => Promise<void>; /** Shares the file from Google with everyone, once there is one. */ share: () => Promise<void>; follow: () => Promise<void>; refresh: () => Promise<unknown>; isPublic: () => Promise<boolean | null>
}

/**
 * Setting up an organization once, joining one by its ID, and looking after it. Whether somebody is an administrator is asked of GitHub every time it
 * matters. Nothing here is within reach of the assistant, and the organization file changes only through a draft that a person approves.
 */
export class Organization {
  private kept: JsonFile<{ draft: OrgDraft | null; /** Whether Google is still to be set up. */ google: '' | 'later'; /** The public Knowledge Base whose people and services may be named. */ namedFor: string }>
  private read: { at: string; org: Org | null; trouble: Trouble | null } = { at: '', org: null, trouble: null }
  private rights: { repo: string; admin: boolean | null; owned: boolean | null } = { repo: '', admin: null, owned: null }
  running = false
  constructor(private d: Deps) { this.kept = new JsonFile(join(d.dir, 'organization.json'), { draft: null as OrgDraft | null, google: '' as '' | 'later', namedFor: '' }); if (this.kept.value.draft) this.kept.value.draft = { ...EMPTY, ...this.kept.value.draft } }

  /** The file in this computer's copy, read again only when it has changed. */
  private file(): { org: Org | null; trouble: Trouble | null } {
    const { folder } = this.d.settings(), at = folder && join(folder, ORG_FILE); if (!at || !existsSync(at)) return { org: null, trouble: null }
    try { const s = statSync(at), tag = `${at}:${s.mtimeMs}:${s.size}`; if (this.read.at !== tag) { const r = readOrg(readFileSync(at, 'utf8')); this.read = { at: tag, org: 'org' in r ? r.org : null, trouble: 'trouble' in r ? r.trouble : null } } return this.read } catch { return { org: null, trouble: 'unreadable' } }
  }
  view(): OrgView {
    const { org, trouble } = this.file(), k = this.kept.value, mine = this.rights.repo === this.d.settings().repo ? this.rights : { admin: null, owned: null }, left: OrgView['left'] = []
    if (org && mine.admin) { if (k.google === 'later') left.push('google'); if (org.people.length < 2) left.push('people'); if (org.people.some((p) => !p.login)) left.push('usernames'); if (org.people.filter((p) => p.admin).length < 2) left.push('second') }
    return { org, trouble, draft: k.draft, admin: mine.admin, owned: mine.owned, left }
  }
  /** Asks GitHub who this person is to the Knowledge Base. */
  async rightsNow(): Promise<{ admin: boolean | null; owned: boolean | null }> {
    const { repo } = this.d.settings(); if (!repo) return { admin: null, owned: null }
    const was = JSON.stringify(this.rights), r = await this.d.github.call<Repo>(`repos/${repo}`).catch(() => null)
    if (r?.status === 200) this.rights = { repo, admin: r.data.permissions?.admin === true, owned: r.data.owner?.type === 'Organization' }
    else if (r && [401, 403, 404].includes(r.status)) this.rights = { repo, admin: false, owned: this.rights.repo === repo ? this.rights.owned : null }
    else return { admin: null, owned: this.rights.repo === repo ? this.rights.owned : null }
    if (JSON.stringify(this.rights) !== was) this.d.changed()
    return this.rights
  }
  private async mustRun() { const { admin } = await this.rightsNow(); if (admin === null) throw new Error(NO_NET); if (!admin) throw new Error('Only an administrator can change this. GitHub decides who is one.') }
  nameFor(repo: string) { this.kept.value.namedFor = repo; this.kept.save() }
  named = () => !!this.kept.value.namedFor && this.kept.value.namedFor === this.d.settings().repo

  // Setting it up. What is filled in stays on this computer, so closing the app loses nothing.
  begin() {
    const s = this.d.settings(); if (this.kept.value.draft) return
    this.kept.value.draft = { ...structuredClone(EMPTY), name: s.team || (s.setupDone ? s.company : ''), about: s.about.company, you: { name: s.name, title: s.title, area: s.path.kind === 'team' ? s.path.seat : 'lead' }, home: { ...EMPTY.home, how: s.setupDone && s.repo ? 'move' : '' } }; this.write()
  }
  private write() { this.kept.save(); this.d.changed() }
  save(p: Partial<OrgDraft>) { if (this.running) throw new Error('Launch is still working'); this.begin(); const d = this.kept.value.draft!, { done: _, began: __, ...rest } = p; Object.assign(d, rest); this.write() }
  drop() { if (this.running) throw new Error('Launch is still working'); this.kept.value.draft = null; this.write() }
  /** Leaves setup for the app. What was put off is remembered. */
  finish() { const d = this.kept.value.draft; if (d) { this.kept.value.google = ['later', 'asked'].includes(d.google) ? 'later' : ''; this.kept.value.draft = null; this.write() } }
  googleDone() { this.kept.value.google = ''; if (this.kept.value.draft) this.kept.value.draft.google = 'done'; this.write() }

  /** The GitHub organizations this person belongs to, and whether each can hold a Knowledge Base. */
  async homes(): Promise<Home[]> {
    const r = await this.d.github.all<{ state: string; role: string; organization: { login: string } }>('user/memberships/orgs?state=active'); if (r.status !== 200) throw new Error(why(r))
    return Promise.all(r.data.slice(0, 30).map(async ({ role, organization: { login } }): Promise<Home> => {
      const o = await this.d.github.call<{ name?: string | null; plan?: { name?: string }; members_can_create_repositories?: boolean | null; members_can_create_private_repositories?: boolean }>(`orgs/${login}`), owner = role === 'admin', plan = o.data?.plan?.name
      return { login, name: o.data?.name || login, owner, may: owner || (o.status !== 200 ? null : o.data.members_can_create_private_repositories ?? o.data.members_can_create_repositories ?? null), plan: plan ? plan === 'free' ? 'free' : 'paid' : '' }
    }))
  }
  async person(login: string): Promise<{ login: string; name: string; picture: string } | null> {
    if (!LOGIN.test(login)) return null
    const r = await this.d.github.call<{ login: string; name?: string | null; type?: string; avatar_url?: string }>(`users/${login}`)
    if (r.status === 404 || (r.status === 200 && r.data.type === 'Organization')) return null; if (r.status !== 200) throw new Error(why(r))
    return { login: r.data.login, name: r.data.name || r.data.login, picture: r.data.avatar_url ? await this.d.github.picture(r.data.avatar_url) : '' }
  }

  /** The file, from what was filled in. In a Knowledge Base anyone can read, people and services stay out of it without a yes of their own. */
  private compose(d: OrgDraft, id: string, open: boolean): Org {
    const me = this.me(), you: Person = { login: me, name: d.you.name, title: d.you.title, area: d.you.area, admin: true }, hidden = open && !d.named
    return { format: FORMAT, id, name: d.name, about: d.about, works: d.works, zones: d.zones, claude: d.claude, connections: hidden ? [] : d.connections.map((kind) => ({ kind })), people: hidden ? [] : [you, ...d.people.filter((p) => !same(p.login, me))], workspaces: d.workspaces ?? [], by: hidden ? null : { name: d.you.name, login: me }, key: this.d.key(), ...(d.logo ? { logo: d.logo } : {}) }
  }
  private me() { return this.d.settings().github.replace(/^\d+\+/, '') }

  /** One click, by the administrator, after looking everything over. Each part is written down as it finishes, so Launch can be pressed again and carries on from there. */
  async launch(): Promise<{ id: string; notes: string[] }> {
    if (this.running) throw new Error('Launch is still working')
    const d = this.kept.value.draft; if (!d) throw new Error('There is nothing to launch yet')
    if (d.name.trim().length < 2 || !d.you.name.trim()) throw new Error('Give the organization a name, and yourself one, before you launch')
    if (!d.home.how || (d.home.how === 'fresh' && (!d.home.owner || !d.home.repoName)) || (d.home.how === 'link' && !d.home.repo)) throw new Error('Choose where it lives on GitHub before you launch')
    this.running = true; const notes: string[] = []
    const part = async (id: string, label: string, job: () => Promise<string | void>) => {
      if (d.done.includes(id)) { this.d.line({ id, label, state: 'done' }); return }
      this.d.line({ id, label, state: 'working' }); try { const said = await job(); if (said) notes.push(said); d.done.push(id); this.write(); this.d.line({ id, label, state: said ? 'note' : 'done', ...(said ? { detail: said } : {}) }) } catch (e) { this.d.line({ id, label, state: 'failed' }); throw e }
    }
    try {
      if (!await this.d.setup.who()) throw new Error('Sign in to GitHub first'); d.at = 'launch'; this.write()
      const initials = d.you.name.trim().split(/\s+/).map((w) => w[0]).join('').replace(/[^A-Za-z]/g, '').slice(0, 3).toLowerCase() || 'me'
      this.d.set({ name: d.you.name, initials, title: d.you.title, team: d.name, path: { ...this.d.settings().path, kind: 'team', seat: d.you.area }, about: { company: d.about, work: this.d.settings().about.work || d.you.title } })
      await part('home', d.home.how === 'fresh' ? 'Creating it on GitHub' : 'Opening it on GitHub', async () => {
        if (d.home.how === 'fresh') {
          const repo = `${d.home.owner}/${d.home.repoName}`, ours = d.began === repo
          if (!ours) { const r = await this.d.github.call(`repos/${repo}`); if (r.status === 200) throw new Error(`${d.home.owner} already has something called ${d.home.repoName}. Go back and choose another name, or use the one that is there.`); if (r.status !== 404) throw new Error(why(r, d.home.owner)) }
          d.began = repo; this.write()
          await this.d.open(() => this.d.setup.create({ company: d.name, repoName: d.home.repoName, founder: d.you.name, isPublic: false, owner: d.home.owner, resume: ours, add: async () => ({ path: ORG_FILE, text: writeOrg(this.compose(d, await this.d.setup.idOf(repo, d.name), false)) }) }))
        } else if (d.home.how === 'link') { if (!d.began) { if (this.d.settings().repo !== d.home.repo || !existsSync(this.d.settings().folder)) await this.d.open(d.home.repo); d.began = d.home.repo; this.write() } if (d.home.owner) await this.move(d.home.owner) } else if (d.home.owner) await this.move(d.home.owner)
      })
      await part('file', 'Saving the organization file', async () => {
        const { repo } = this.d.settings(), open = await this.d.isPublic(); if (open === null) throw new Error(NO_NET)
        if (open && d.named) { this.kept.value.namedFor = repo; this.write() }
        await this.d.refresh(); if (this.file().org) return
        await this.mustRun(); const text = writeOrg(this.compose(d, await this.d.setup.idOf(repo, d.name), open)), p = this.pending() ?? await this.d.proposals.organization({ title: `Set up ${d.name} as an organization`, summary: `${d.you.name} set this up in the desktop app: who is in it, what each person receives, and which Claude key they use.`, content: text })
        await this.d.approve(p); await this.landed(p.id); await this.d.refresh()
      })
      await part('chat', 'Setting up the team chat', () => this.d.team.start())
      await this.rightsNow()
      await part('invite', 'Inviting your people', async () => {
        const all = d.people.filter((p) => p.login && !same(p.login, this.me())), missed: string[] = []
        for (const p of all) { try { await this.send(p) } catch (e) { if ((e as Error).message === NO_NET) throw e; missed.push(`${p.name}: ${(e as Error).message}`) } }
        if (missed.length) return `${missed.length === all.length ? 'No invitation' : `${all.length - missed.length} of ${all.length} invitations`} went out. ${missed[0]} You can send ${missed.length === 1 ? 'it' : 'them'} again on the Organization page.`
      })
      if (d.google === 'done' && this.rights.owned) await part('google', 'Sharing the sign-in for Google', async () => { try { await this.d.share() } catch (e) { return `The file from Google was not shared yet. ${(e as Error).message}` } })
      await this.d.after(); const id = await this.d.setup.idOf(this.d.settings().repo, d.name)
      d.at = 'ready'; this.write(); return { id, notes }
    } finally { this.running = false; this.d.changed() }
  }
  /** Waits until GitHub has let a draft in, for as long as its checks usually take. */
  private async landed(id: string) {
    for (let i = 0; i < 100; i++) {
      const p = this.d.proposals.get(id); if (p.status === 'saved') return
      if (p.status === 'stuck' || p.note) throw new Error(p.note ?? 'GitHub did not take the organization file. Try again.')
      await this.d.follow(); if ((this.d.proposals.get(id) as Proposal).status !== 'saved') await pause(process.env.TCA_TEST_PATH ? 50 : 3000)
    }
    throw new Error('GitHub is still checking the organization file. Wait a minute, then press Launch again. It carries on from here.')
  }
  /** Hands the Knowledge Base, and its chat, from one person's account to an organization. Its ID stays the same. */
  private async move(owner: string) {
    const { repo } = this.d.settings(), [from, name] = repo.split('/') as [string, string]; if (same(from, owner)) return
    for (const x of [name, `${name}-chat`]) {
      const old = await this.d.github.call<Repo>(`repos/${from}/${x}`); if (old.status === 404 && x !== name) continue; if (old.status !== 200) throw new Error(why(old, owner))
      if (same(old.data.full_name.split('/')[0]!, owner)) continue // GitHub already leads from the old address to the new one
      const r = await this.d.github.call(`repos/${from}/${x}/transfer`, { method: 'POST', body: { new_owner: owner } }); if (r.status !== 202) throw new Error(r.status === 422 ? `${owner} could not take it. It may already have something called ${x}.` : why(r, owner))
      for (let i = 0; ; i++) { const now = await this.d.github.call<Repo>(`repositories/${old.data.id}`); if (now.status === 200 && same(now.data.full_name.split('/')[0]!, owner)) break; if (i > 40) throw new Error('GitHub is still moving it. Wait a minute, then press Launch again.'); await pause(process.env.TCA_TEST_PATH ? 20 : 1500) }
    }
    const to = `${owner}/${name}`, cwd = this.d.root(), at = await run('git', ['remote', 'get-url', 'origin'], { cwd }); if (parseRepo(at.trim())?.toLowerCase() === repo.toLowerCase()) await run('git', ['remote', 'set-url', 'origin', `https://github.com/${to}.git`], { cwd })
    const s = this.d.settings(); this.d.moved(repo, to); this.d.set({ repo: to, publicFor: s.publicFor === repo ? to : s.publicFor, guardFor: s.guardFor === repo ? to : s.guardFor })
  }

  // Looking after it
  private get kb() { return this.d.settings().repo }
  private async send(p: Pick<Person, 'login' | 'admin'>) {
    for (const [repo, level] of [[this.kb, p.admin ? 'admin' : 'push'], [`${this.kb}-chat`, p.admin ? 'admin' : 'triage']] as const) {
      const r = await this.d.github.call(`repos/${repo}/collaborators/${encodeURIComponent(p.login)}`, { method: 'PUT', body: this.rights.owned === false ? {} : { permission: level } })
      if (r.status !== 201 && r.status !== 204) throw new Error(r.status === 404 ? 'GitHub knows nobody by that username.' : r.status === 422 ? 'GitHub did not accept this invitation. The organization may only allow its own members.' : why(r, this.kb.split('/')[0]))
    }
  }
  async people(): Promise<PersonState[]> {
    const { org } = this.file(), about = async (repo: string) => {
      const [c, i] = await Promise.all([this.d.github.all<{ login: string; permissions?: { admin?: boolean } }>(`repos/${repo}/collaborators?affiliation=all`), this.d.github.all<Invite>(`repos/${repo}/invitations`)])
      return c.status === 200 && i.status === 200 ? { here: new Map(c.data.map((x) => [x.login.toLowerCase(), x])), asked: new Map(i.data.flatMap((x) => (x.invitee ? [[x.invitee.login.toLowerCase(), x] as const] : []))) } : null
    }
    const [kb, chat] = await Promise.all([about(this.kb), about(`${this.kb}-chat`)]), listed = org?.people ?? []
    const one = (p: Person, on: boolean): PersonState => {
      const k = p.login.toLowerCase(), i = kb?.asked.get(k), here = kb?.here.get(k)
      return { ...p, admin: here ? here.permissions?.admin === true : p.admin, listed: on, chat: !!chat?.here.has(k), state: !p.login ? 'username' : !kb ? 'unknown' : here ? 'joined' : !i ? 'none' : late(i) ? 'expired' : 'asked', ...(i?.created_at ? { since: i.created_at } : {}) }
    }
    const known = new Set(listed.map((p) => p.login.toLowerCase())), more = [...new Set([...(kb?.here.values() ?? []), ...[...(kb?.asked.values() ?? [])].map((i) => i.invitee!)].map((x) => x.login))].filter((x) => !known.has(x.toLowerCase()))
    return [...listed.map((p) => one(p, true)), ...more.map((login) => one({ login, name: login, title: '', area: 'other', admin: false }, false))]
  }
  /** Sends both invitations, from a click. One that ran out is taken back first, because GitHub would not send it twice. */
  async invite(login: string, admin?: boolean): Promise<void> {
    await this.mustRun(); if (!LOGIN.test(login)) throw new Error('That is not a GitHub username')
    for (const repo of [this.kb, `${this.kb}-chat`]) { const all = await this.d.github.all<Invite>(`repos/${repo}/invitations`); for (const i of all.data.filter((x) => x.invitee && same(x.invitee.login, login) && late(x))) await this.d.github.call(`repos/${repo}/invitations/${i.id}`, { method: 'DELETE' }) }
    await this.send({ login, admin: admin ?? !!this.file().org?.people.find((p) => same(p.login, login))?.admin })
  }
  /** Takes away what GitHub gives. It cannot take back what someone has already copied. */
  async shut(login: string): Promise<void> {
    await this.mustRun(); if (!LOGIN.test(login)) throw new Error('That is not a GitHub username'); if (same(login, this.me())) throw new Error('You cannot remove yourself. Ask another administrator.')
    if (same(login, this.kb.split('/')[0]!)) throw new Error('This person\u2019s own GitHub account holds the Knowledge Base, so they cannot be removed from it.')
    for (const repo of [`${this.kb}-chat`, this.kb]) {
      const asked = await this.d.github.all<Invite>(`repos/${repo}/invitations`); for (const i of asked.data.filter((x) => x.invitee && same(x.invitee.login, login))) await this.d.github.call(`repos/${repo}/invitations/${i.id}`, { method: 'DELETE' })
      const r = await this.d.github.call(`repos/${repo}/collaborators/${encodeURIComponent(login)}`, { method: 'DELETE' }); if (r.status !== 204 && r.status !== 404) throw new Error(why(r))
    }
    const still = await Promise.all([this.kb, `${this.kb}-chat`].map((repo) => this.d.github.call(`repos/${repo}/collaborators/${encodeURIComponent(login)}`)))
    if (still.some((r) => r.status === 204)) throw new Error('They can still open it, because they belong to the organization on GitHub. An owner can remove them there, under People.')
  }

  /**
   * Who can still get in, for somebody handing an organization over. Every part is GitHub's answer at this moment. Where it does not answer, that part is
   * null, and nobody is told that something is finished.
   */
  async handover(): Promise<Handover> {
    await this.mustRun(); if (!this.rights.owned) throw new Error('One person\u2019s own GitHub account holds this Knowledge Base, so it cannot be handed over yet. Move it to a GitHub organization first.')
    const org = this.kb.split('/')[0]!, me = this.me(), gh = this.d.github, chat = `${this.kb}-chat`, { org: file } = this.file(), listed = file?.people ?? []
    const mine = await gh.all<{ state?: string; role?: string; organization: { login: string } }>('user/memberships/orgs'), here = mine.status === 200 ? mine.data.find((m) => same(m.organization.login, org) && m.state !== 'pending') : undefined
    const get = async <T,>(path: string) => { const r = await gh.all<T>(path); return r.status === 200 ? r.data : null }, inside = !!here // GitHub tells an outsider only about members who show themselves
    type Who = { login: string; permissions?: { admin?: boolean } }
    const [admins, all, joining, kb, room, asked, invited, keys] = await Promise.all([inside ? get<Who>(`orgs/${org}/members?role=admin`) : null, inside ? get<Who>(`orgs/${org}/members`) : null, here?.role === 'admin' ? get<{ login: string | null; email?: string | null; role?: string }>(`orgs/${org}/invitations`) : null, get<Who>(`repos/${this.kb}/collaborators?affiliation=all`), get<Who>(`repos/${chat}/collaborators?affiliation=all`), get<Invite>(`repos/${this.kb}/invitations`), get<Invite>(`repos/${chat}/invitations`), get<{ title: string }>(`repos/${this.kb}/keys`)])
    const known = (x: string) => listed.some((p) => same(p.login, x)), owns = (x: string) => !!admins?.some((a) => same(a.login, x)), others = new Map<string, NonNullable<Handover['others']>[number]>()
    const add = (login: string, how: 'member' | 'guest' | 'invited', admin = false) => { const k = login.toLowerCase(), old = others.get(k); if (same(login, me) || owns(login) || known(login)) return; others.set(k, old ? { ...old, admin: old.admin || admin } : { login, how, admin }) }
    for (const m of all ?? []) add(m.login, 'member'); for (const p of [...kb ?? [], ...room ?? []]) add(p.login, 'guest', p.permissions?.admin === true); for (const i of [...asked ?? [], ...invited ?? []]) if (i.invitee) add(i.invitee.login, 'invited')
    return {
      org, owner: mine.status !== 200 ? null : here?.role === 'admin', inside: listed.filter((p) => p.login && kb?.some((c) => same(c.login, p.login))).length,
      owners: admins && admins.map(({ login }) => ({ login, name: listed.find((p) => same(p.login, login))?.name ?? login, you: same(login, me), listed: known(login) })),
      others: all && kb && room && asked && invited ? [...others.values()] : null, machines: keys && keys.map((k) => k.title || 'A key without a name'), pending: joining && joining.map((i) => ({ login: i.login ?? i.email ?? 'Somebody', admin: i.role === 'admin' }))
    }
  }

  private pending() { return this.d.proposals.raw().find((p) => ['ready', 'stuck'].includes(p.status) && !p.url && p.files.some((f) => f.path === ORG_FILE)) ?? null }
  /** Drafts a change to the file. It waits, like everything else, for a person to approve it. */
  async change(edit: Partial<Pick<Org, 'about' | 'works' | 'zones' | 'claude' | 'connections' | 'people' | 'workspaces' | 'logo'>>, named = false): Promise<Proposal> {
    await this.mustRun(); await this.d.refresh(); const old = this.pending()
    if (this.d.proposals.raw().some((p) => ['saving', 'checking'].includes(p.status) && p.files.some((f) => f.path === ORG_FILE))) throw new Error('Your last change is still on its way to GitHub. Try again in a minute.')
    const read = old ? readOrg(this.d.proposals.pages(old.id).find((f) => f.path === ORG_FILE)?.content ?? '') : null, now = read && 'org' in read ? read.org : this.file().org
    if (!now) throw new Error(this.file().trouble === 'newer' ? 'This organization was changed with a newer version of the app. Update this one first.' : 'The organization file cannot be read, so it cannot be changed here.')
    const next: Org = { ...now, ...edit }, open = await this.d.isPublic(); if (open === null) throw new Error(NO_NET)
    if (open && (next.people.length || next.connections.length)) { if (!named && !this.named()) throw new Error('Anyone on the internet can read this Knowledge Base. Say yes to naming people and services in it first.'); this.kept.value.namedFor = this.kb; this.kept.save() }
    const about = Object.keys(edit), what = about.length === 1 ? { about: 'the description', works: 'how we work', zones: 'our time zones', claude: 'the Claude policy', connections: 'the connections', people: 'the people', workspaces: 'the suggested workspaces', logo: 'the logo' }[about[0] as keyof typeof edit] : 'the organization'
    return this.d.proposals.organization({ title: `Change ${what}`, summary: `${this.d.settings().name} changed this on the Organization page.${bindsAll(now, next) ? ' It binds everyone, so it asks for a second yes.' : ''}`, content: writeOrg(next), ...(old ? { id: old.id } : {}) })
  }

  // Joining one
  private async mine(): Promise<Invite[] | null> { const r = await this.d.github.all<Invite>('user/repository_invitations'); return r.status === 200 ? r.data : null }
  /** Where an ID leads for the person signed in. When GitHub has not let them in, the answer is the same whether or not it exists. */
  async look(id: string): Promise<JoinView> {
    const number = fromId(id); if (!number) return { state: 'wrong' }
    try {
      const u = await this.d.github.call<{ login: string; id: number }>('user'); if (u.status !== 200) return { state: u.status === 401 ? 'signed-out' : 'offline' }
      const login = u.data.login, r = await this.d.github.call<Repo>(`repositories/${number}`); if (r.status >= 500 || r.status === 429) return { state: 'offline' }
      if (this.d.settings().github !== `${u.data.id}+${login}`) this.d.set({ github: `${u.data.id}+${login}` })
      if (r.status === 200 && r.data.permissions?.push) return { state: 'ready', login, repo: r.data.full_name }
      const all = await this.mine(); if (!all) return { state: 'offline' }
      const kb = all.filter((i) => i.repository?.id === number), i = kb.find((x) => !late(x)) ?? kb[0]
      if (!i) return r.status === 200 ? { state: 'ready', login, repo: r.data.full_name } : { state: 'none', login }
      const by = i.inviter?.login ?? '', name = by && LOGIN.test(by) ? await this.d.github.call<{ name?: string | null }>(`users/${by}`).then((x) => x.data?.name || by, () => by) : ''
      if (late(i)) return { state: 'expired', login, by: name }
      return { state: 'invited', login, by: { login: by, name: name || 'Your administrator' }, chat: this.chatOf(all, i.repository!.full_name).length > 0, days: Math.max(1, Math.ceil((WEEK - (Date.now() - Date.parse(i.created_at ?? new Date().toISOString()))) / 86_400_000)) }
    } catch { return { state: 'offline' } }
  }
  private chatOf(all: Invite[], repo: string) { return all.filter((i) => i.repository && same(i.repository.full_name, `${repo}-chat`) && !late(i)) }
  /** Says yes to the two invitations that go with this ID, and to no others. */
  async accept(id: string): Promise<void> {
    const number = fromId(id), all = await this.mine(); if (!number || !all) throw new Error(NO_NET)
    const kb = all.find((i) => i.repository?.id === number && !late(i)); if (!kb) return
    for (const i of [kb, ...this.chatOf(all, kb.repository!.full_name)]) { const r = await this.d.github.call(`user/repository_invitations/${i.id}`, { method: 'PATCH' }); if (r.status !== 204 && r.status !== 304 && i === kb) throw new Error('GitHub did not take your yes. Try again in a minute.') }
  }
  /** Opens it on this computer, and says what the administrator already filled in for this person. */
  async enter(id: string): Promise<Joined> {
    const at = await this.look(id); if (at.state !== 'ready') throw new Error(at.state === 'offline' ? NO_NET : 'GitHub has not let this account in yet')
    for (const i of this.chatOf(await this.mine() ?? [], at.repo)) await this.d.github.call(`user/repository_invitations/${i.id}`, { method: 'PATCH' })
    const s = this.d.settings(); if (!same(s.repo, at.repo) || !existsSync(s.folder)) await this.d.open(at.repo); await this.d.refresh()
    return this.joined()
  }
  async joined(): Promise<Joined> {
    const { org, trouble } = this.file(), me = this.me(), r = await this.d.github.call<Repo>(`repos/${this.kb}`).catch(() => null), c = await this.d.github.call(`repos/${this.kb}-chat`).catch(() => null)
    return { state: trouble ?? (org ? 'set' : 'unfinished'), org, you: org?.people.find((p) => same(p.login, me)) ?? null, chat: c?.status === 200, canSave: r?.data?.permissions?.push === true }
  }
}
