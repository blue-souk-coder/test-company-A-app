import nacl from 'tweetnacl'
import type { Card, TeamMessage, TeamState } from '../shared/types'

type Issue = { number: number; title: string; state: string; pull_request?: unknown }
type Comment = { id: number; body: string; created_at: string; issue_url: string; user: { login: string } | null; reactions?: Record<string, number | string> }
export const CHEERS = ['+1', 'heart', 'hooray', 'rocket', 'laugh', 'eyes'] as const
const API = 'https://api.github.com/', PEOPLE = 'people', LOCK = /^kb-private ([\w-]+)\.([\w-]+)$/
const b64 = (u: Uint8Array) => Buffer.from(u).toString('base64url'), un64 = (s: string) => new Uint8Array(Buffer.from(s, 'base64url'))
const pair = (a: string, b: string) => `private-${[a.toLowerCase(), b.toLowerCase()].sort().join('+')}`
const MARK = /\n*<!-- kb-card (\{.*\}) -->\s*$/s
const short = (v: unknown) => (typeof v === 'string' ? v.replace(/[<>\n]/g, '').trim().slice(0, 60) : '')

export const sign = (text: string, card: Card) => `${text}\n\n<!-- kb-card ${JSON.stringify(card).replace(/[<>]/g, '').replace(/--/g, '-')} -->`
export function unsign(body: string): { text: string; card: Card } {
  const m = MARK.exec(body)
  let card: Card = { name: '' }
  if (m) try { const c = JSON.parse(m[1]!) as Card; card = { name: short(c.name), title: short(c.title) || undefined, company: short(c.company) || undefined } } catch { /* shown by GitHub name */ }
  return { text: body.replace(MARK, '').trim(), card }
}

/**
 * Team chat, kept in a private GitHub repository beside the Knowledge Base. A channel is an issue and a message is a comment,
 * so GitHub decides who may read it and proves who wrote each message. Nothing here touches the Knowledge Base itself.
 */
export class Team {
  private channels: TeamState['channels'] = []
  private messages: TeamMessage[] = []
  private status: TeamState['status'] = 'unknown'
  private tags = new Map<string, { tag: string; data: unknown }>()
  private timer: NodeJS.Timeout | null = null
  private people = new Map<string, { card: Card; key: string }>()
  private hall = 0; private told_ = ''
  private busy = false; private near = false; private rest = 0; private first = true; private for = ''
  constructor(private d: { repo: () => string; me: () => string; card: () => Card; token: () => Promise<string>; seen: (channel: number) => number; setSeen: (channel: number, id: number) => void; key: () => string; emit: () => void; notify: (from: string, text: string) => void; web?: typeof fetch }) {}

  private get repo() { return `${this.d.repo()}-chat` }
  view(): TeamState {
    const me = this.d.me()
    return { status: this.status, repo: this.d.repo() ? this.repo : '', me, channels: this.channels.map((c) => ({ ...c, unread: this.messages.filter((m) => m.channel === c.id && m.id > this.d.seen(c.id) && m.login !== me).length })), people: [...this.people].map(([login, p], joined) => ({ joined, login, card: { ...p.card, name: p.card.name || login }, canWrite: !!p.key })).sort((a, b) => a.card.name.localeCompare(b.card.name)), messages: this.messages }
  }
  private async call(path: string, init: { method?: string; body?: unknown } = {}): Promise<{ status: number; data: unknown; same: boolean }> {
    const get = !init.method, old = get ? this.tags.get(path) : undefined
    const r = await (this.d.web ?? fetch)(API + path, { method: init.method ?? 'GET', redirect: 'follow', signal: AbortSignal.timeout(20_000), body: init.body ? JSON.stringify(init.body) : undefined, headers: { accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'knowledge-base-app', authorization: `Bearer ${await this.d.token()}`, ...(old ? { 'if-none-match': old.tag } : {}) } })
    const wait = Number(r.headers.get('retry-after')); if (wait) this.rest = Date.now() + wait * 1000
    if (r.status === 304 && old) return { status: 200, data: old.data, same: true }
    const data = await r.json().catch(() => null), tag = r.headers.get('etag')
    if (get && r.ok && tag) this.tags.set(path, { tag, data })
    return { status: r.status, data, same: false }
  }

  private get pairKeys() { return nacl.box.keyPair.fromSecretKey(un64(this.d.key())) }
  private lock(to: string, text: string) { const nonce = nacl.randomBytes(nacl.box.nonceLength); return `kb-private ${b64(nonce)}.${b64(nacl.box(new TextEncoder().encode(text), nonce, un64(to), this.pairKeys.secretKey))}` }
  private unlock(other: string, body: string): string {
    const m = LOCK.exec(body.trim()), key = this.people.get(other)?.key
    try { const open = m && key ? nacl.box.open(un64(m[2]!), un64(m[1]!), un64(key), this.pairKeys.secretKey) : null; if (open) return new TextDecoder().decode(open) } catch { /* said below */ }
    return sign('This private message cannot be opened on this Mac.', { name: '' })
  }
  /** Everyone who has opened the app, from the cards they posted. GitHub says who posted each one, so nobody can pose as someone else. */
  private async meet(issues: Issue[]): Promise<boolean> {
    this.hall = issues.find((i) => i.title === PEOPLE)?.number ?? 0
    if (!this.hall) return false
    const r = await this.call(`repos/${this.repo}/issues/${this.hall}/comments?per_page=100`)
    if (r.status !== 200) throw new Error()
    if (r.same && this.people.size) return true
    const next = new Map<string, { card: Card; key: string }>()
    for (const c of r.data as Comment[]) if (c.user) next.set(c.user.login, { card: unsign(c.body).card, key: /^kb-key ([\w-]{43})$/m.exec(c.body)?.[1] ?? '' })
    this.people = next
    return false
  }
  /** Adds or refreshes this person's own card, once they have opened the chat. */
  private async introduce(): Promise<void> {
    const body = sign(`kb-key ${b64(this.pairKeys.publicKey)}`, this.d.card())
    if (!this.near || !this.hall || this.told_ === `${this.repo}${body}`) return
    const me = this.d.me(), mine = this.people.get(me)
    if (mine && sign(`kb-key ${mine.key}`, mine.card) === body) { this.told_ = `${this.repo}${body}`; return }
    const r = await this.call(`repos/${this.repo}/issues/${this.hall}/comments`, { method: 'POST', body: { body } })
    if (r.status === 201) { this.told_ = `${this.repo}${body}`; this.people.set(me, { card: this.d.card(), key: b64(this.pairKeys.publicKey) }) }
  }

  /** Looks for anything new. GitHub does not count a look that finds nothing. */
  async look(): Promise<void> {
    if (this.busy || !this.d.repo() || Date.now() < this.rest) return
    this.busy = true
    try {
      if (this.for !== this.repo) { this.for = this.repo; this.tags.clear(); this.channels = []; this.messages = []; this.people.clear(); this.first = true; this.status = 'unknown' }
      const issues = await this.call(`repos/${this.repo}/issues?state=open&sort=created&direction=asc&per_page=100`)
      if (issues.status === 404) { if (this.status !== 'none') { this.status = 'none'; this.d.emit() } return }
      if (issues.status !== 200) throw new Error()
      const comments = await this.call(`repos/${this.repo}/issues/comments?sort=created&direction=desc&per_page=100`)
      if (comments.status !== 200) throw new Error()
      const list = (issues.data as Issue[]).filter((i) => !i.pull_request), known = await this.meet(list)
      await this.introduce()
      if (issues.same && comments.same && known && this.status === 'ready') return
      const newest = Math.max(0, ...this.messages.map((m) => m.id)), me = this.d.me()
      // Other people's private conversations are left out altogether
      this.channels = list.filter((i) => i.title !== PEOPLE).flatMap((i) => {
        if (!i.title.startsWith('private-')) return [{ id: i.number, name: i.title.slice(0, 60), unread: 0 }]
        const other = [...this.people.keys()].find((x) => x !== me && pair(x, me) === i.title)
        return other ? [{ id: i.number, name: this.people.get(other)!.card.name || other, unread: 0, with: other }] : []
      })
      const at = (c: Comment) => this.channels.find((x) => x.id === Number(c.issue_url.split('/').pop()))
      this.messages = (comments.data as Comment[]).filter(at).map((c) => {
        const other = at(c)!.with, { text, card } = unsign(other ? this.unlock(other, c.body ?? '') : c.body ?? ''), login = c.user?.login ?? 'someone'
        return { id: c.id, channel: Number(c.issue_url.split('/').pop()), login, card: { ...card, name: card.name || login }, text, at: c.created_at, cheers: Object.fromEntries(CHEERS.flatMap((k) => (Number(c.reactions?.[k]) > 0 ? [[k, Number(c.reactions![k])]] : []))) }
      }).sort((a, b) => a.id - b.id)
      if (!this.first) for (const m of this.messages.filter((x) => x.id > newest && x.login !== me).slice(-3)) this.d.notify(m.card.name, m.text)
      this.first = false; this.status = 'ready'; this.d.emit()
    } catch { if (this.status !== 'offline') { this.status = 'offline'; this.d.emit() } } finally { this.busy = false }
  }
  /** Every few seconds while the chat is open, and gently otherwise. */
  pace(near = this.near) { this.near = near; if (this.timer) clearTimeout(this.timer); const next = () => { this.timer = setTimeout(() => void this.look().finally(next), this.near ? 3000 : 20_000) }; next(); if (near) void this.look() }
  stop() { if (this.timer) clearTimeout(this.timer); this.timer = null }

  /** Only from a person's click. Always private, whatever the Knowledge Base is. */
  async start(): Promise<void> {
    const [owner, name] = this.repo.split('/') as [string, string]
    const body = { name, private: true, has_wiki: false, has_projects: false, description: 'Team chat for the Knowledge Base app' }
    const r = await this.call(owner.toLowerCase() === this.d.me().toLowerCase() ? 'user/repos' : `orgs/${owner}/repos`, { method: 'POST', body })
    if (r.status === 422) throw new Error('A team chat already exists, but this GitHub account cannot open it. Ask whoever set it up to invite you.')
    if (r.status !== 201) throw new Error('GitHub did not allow this account to set up the team chat. Ask your admin to do it.')
    if (!(r.data as { private?: boolean }).private) throw new Error('GitHub did not make it private, so nothing was set up')
    await this.channel(PEOPLE); await this.channel('general'); await this.look()
  }
  /** People who can already save to the Knowledge Base but cannot open the chat yet. */
  async missing(): Promise<string[]> {
    const who = async (repo: string) => { const r = await this.call(`repos/${repo}/collaborators?per_page=100`); if (r.status !== 200) throw new Error('Only an admin can invite people to the team chat'); return (r.data as { login: string }[]).map((x) => x.login) }
    const [all, here] = [await who(this.d.repo()), await who(this.repo)]
    return all.filter((x) => !here.includes(x))
  }
  async invite(login: string): Promise<void> {
    if (!(await this.missing()).includes(login)) throw new Error('That person is not part of this Knowledge Base')
    const r = await this.call(`repos/${this.repo}/collaborators/${encodeURIComponent(login)}`, { method: 'PUT', body: { permission: 'triage' } })
    if (r.status >= 300) throw new Error('GitHub did not send the invitation')
  }
  async channel(name: string): Promise<void> {
    if (/^(people|private)\b/i.test(name.trim()) && this.channels.length) throw new Error('Choose another name for that channel')
    const r = await this.call(`repos/${this.repo}/issues`, { method: 'POST', body: { title: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'channel' } })
    if (r.status !== 201) throw new Error('The channel could not be added')
    await this.look()
  }
  async person(login: string): Promise<{ channel: number }> {
    const me = this.d.me()
    if (login === me || !this.people.get(login)?.key) throw new Error('That person has not opened the app yet')
    const find = () => this.channels.find((c) => c.with === login)
    if (!find()) { const r = await this.call(`repos/${this.repo}/issues`, { method: 'POST', body: { title: pair(login, me) } }); if (r.status !== 201) throw new Error('That conversation could not be opened'); await this.look() }
    const c = find(); if (!c) throw new Error('GitHub is a little slow. Try again in a moment.')
    return { channel: c.id }
  }
  async post(channel: number, text: string): Promise<void> {
    const c = this.channels.find((x) => x.id === channel)
    if (!c) throw new Error('That channel is no longer here')
    const to = c.with ? this.people.get(c.with)?.key : '', words = sign(text, this.d.card())
    if (c.with && !to) throw new Error('That person has not opened the app yet')
    const r = await this.call(`repos/${this.repo}/issues/${channel}/comments`, { method: 'POST', body: { body: to ? this.lock(to, words) : words } }).catch(() => null)
    if (r?.status !== 201) throw new Error('Your message was not sent. Check the connection and try again.')
    await this.look()
  }
  async cheer(id: number, kind: string): Promise<void> {
    const r = await this.call(`repos/${this.repo}/issues/comments/${id}/reactions`, { method: 'POST', body: { content: kind } })
    if (r.status >= 300) throw new Error('That did not go through')
    await this.look()
  }
  /** Only the chat that is open counts as read. */
  read(channel: number) { const last = Math.max(0, ...this.messages.filter((m) => m.channel === channel).map((m) => m.id)); if (last > this.d.seen(channel)) { this.d.setSeen(channel, last); this.d.emit() } }
}
