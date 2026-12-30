import nacl from 'tweetnacl'
import { SIGNS, signFor, type SignName } from '../shared/signs'
import type { Org } from '../shared/org'
import type { Card, TeamMessage, TeamState, Unsent } from '../shared/types'

type Issue = { number: number; title: string; state: string; locked?: boolean; body?: string | null; user?: { login: string } | null; pull_request?: unknown }
type Comment = { id: number; body: string; created_at: string; updated_at?: string; issue_url: string; user: { login: string } | null; reactions?: Record<string, number | string> }
type Invite = { id: number; expired?: boolean; repository?: { full_name: string } }
type Seat = { card: Card; /** Every key this person has posted, the newest last. Each computer has its own. */ keys: string[]; cards: Map<string, Card>; /** When each key was posted. */ since: Map<string, string> }
/** Something posted in the closed conversation, exactly as its writer left it. */
export type Post = { id: number; login: string; body: string; at: string }
/** What was read last time, so the chat is there at once and without a connection. Private messages stay locked in it. */
export type Saved = { repo: string; me: string; issues: Issue[]; comments: Comment[]; cards: Comment[] }
type Waiting = { id: string; repo: string; me: string; channel: number; text: string; at: string; /** When it last left this computer without a clear answer. 0 when it certainly did not arrive. */ tried: number; why?: string }
export type Outbox = { waiting: Waiting[] }
export const CHEERS = ['+1', 'heart', 'hooray', 'rocket', 'laugh', 'eyes'] as const
const API = 'https://api.github.com/', PEOPLE = 'people', GENERAL = 'general', /** Where each person's app says that somebody is at the computer. Hidden in every version, like the next one. */ DESK = 'private-here', /** Where administrators leave locked copies of shared keys. No version of the app shows a chat with this name. */ CLOSET = 'private-shared-connections', ABOUT = 'Team chat for the Knowledge Base app', LOCK = /^kb-private ([\w-]+)\.([\w-]+)$/, LOCK2 = /^kb-private-2 ([\w-]{43})\.([\w-]+)\.([\w-]+)((?:\n[\w-]{43}\.[\w-]+\.[\w-]+)+)$/
/** Computers a new message is locked for, for each person. The newest ones count. */
const COMPUTERS = 8
/** How often GitHub is asked, in milliseconds. With the chat open, only for new messages; the slower round also asks about channels and people. Counted in tests/team.test.ts. */
const NEAR = 2000, FAR = 10_000, ROUND = 10_000, MEMBERS = 60_000, /** How often an app says that its person is here, and how long that is believed. */ BEAT = 4 * 60_000, HERE = 6 * 60_000
const b64 = (u: Uint8Array) => Buffer.from(u).toString('base64url'), un64 = (s: string) => new Uint8Array(Buffer.from(s, 'base64url')), low = (s: string) => s.toLowerCase(), pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms))
const pair = (a: string, b: string) => `private-${[low(a), low(b)].sort().join('+')}`
const MARK = /\n*<!-- kb-card (\{.*\}) -->\s*$/s
/** Someone changed it after it was posted. This app never does. */
const touched = (c: Comment) => !!c.updated_at && Date.parse(c.updated_at) - Date.parse(c.created_at) > 2000
const short = (v: unknown) => (typeof v === 'string' ? v.replace(/[<>\n]/g, '').trim().slice(0, 60) : '')

/** A chat's symbol, kept in the body of its issue. */
const worn = (body?: string | null) => { const s = /<!-- kb-symbol ([a-z]+) -->/.exec(body ?? '')?.[1] as SignName | undefined; return s && SIGNS.includes(s) ? s : null }, wear = (s: SignName) => `<!-- kb-symbol ${s} -->`
/** The most history read back: 3,000 messages. GitHub keeps all of it. */
const PAGES = 30
/** `id` is given to a message where it is written, so it can be recognized if it ever arrives twice. */
export const sign = (text: string, card: Card, id?: string) => `${text}\n\n<!-- kb-card ${JSON.stringify({ ...card, ...(id ? { id } : {}) }).replace(/[<>]/g, '').replace(/--/g, '-')} -->`
export function unsign(body: string): { text: string; card: Card; id?: string } {
  const m = MARK.exec(body)
  let card: Card = { name: '' }, id: string | undefined
  if (m) try { const c = JSON.parse(m[1]!) as Card & { id?: unknown }; card = { name: short(c.name), title: short(c.title) || undefined, company: short(c.company) || undefined }; if (typeof c.id === 'string' && /^\w{8,40}$/.test(c.id)) id = c.id } catch { /* shown by GitHub name */ }
  return { text: body.replace(MARK, '').trim(), card, ...(id ? { id } : {}) }
}
/** The app moved to another Knowledge Base, or another account, while GitHub was answering. The answer is thrown away. */
class Moved extends Error {}
/** Requests an hour that looking for messages never uses up. */
const KEEP = 500
/** GitHub asked for a rest. */
class Busy extends Error {}
/** The request certainly never left. */
const NEVER = new Set(['ENOTFOUND', 'ECONNREFUSED', 'EAI_AGAIN', 'ENETUNREACH', 'EHOSTUNREACH', 'ENETDOWN'])
type Reply = { status: number; data: unknown; same: boolean }

/**
 * Team chat, kept in a private GitHub repository beside the Knowledge Base. A channel is an issue and a message is a comment,
 * so GitHub decides who may read it and proves who wrote each message. Nothing here touches the Knowledge Base itself.
 */
export class Team {
  private channels: TeamState['channels'] = []
  private messages: TeamMessage[] = []
  private status: TeamState['status'] = 'unknown'
  private away = false
  private tags = new Map<string, { tag: string; data: unknown }>()
  private timer: NodeJS.Timeout | null = null
  private people = new Map<string, Seat>()
  /** Everyone GitHub lets into the Knowledge Base, or null when it would not say. */
  private members: Set<string> | null = null; private countedAt = 0; private askedAt = 0; private roundAt = 0; private readAt = 0; private shutAt = 0
  private issues: Issue[] = []; private cards: Comment[] = []; private closet: Comment[] = []
  private hall = 0; private told_ = ''
  /** What this person just changed, until GitHub's own list says the same. */
  private gone = new Set<number>(); private dressed = new Map<number, SignName>(); private runs: boolean | null = null; private owned: boolean | null = null
  /** What each person's app said last about being here, by GitHub's own clock, and how far this computer's clock is from it. */
  private marks: Comment[] = []; private desk = 0; private beatAt = 0; private ahead = 0; private sight_ = ''
  /** When each person last saved to the Knowledge Base, and never when null. */
  private saved = new Map<string, string | null>(); private savedFor: string | null = null
  private near = false; private rest = 0; private gap = 0; private first = true; private for = ''; private at = ''; private who = ''
  constructor(private d: {
    repo: () => string; me: () => string; card: () => Card; token: () => Promise<string>; seen: (channel: number) => number; setSeen: (channel: number, id: number) => void
    /** This computer's own key. Null when it is there but cannot be read just now, so that it is never replaced by accident. */
    key: () => string | null
    emit: () => void; notify: (from: string, text: string, channel: number) => void; web?: typeof fetch
    /** The organization, when there is one, and whether this person looks after it. */
    org?: () => Org | null; admin?: () => boolean | null
    outbox?: { value: Outbox; save: () => void }; saved?: { load: () => Saved | null; save: (s: Saved | null) => void }
    /** How long GitHub is given to finish with a message whose answer was lost, before anyone decides that it never arrived. */
    patience?: number
    /** Whether somebody is at this computer now, whether they would rather not show it, and the latest version of the Knowledge Base this computer has. */
    awake?: () => boolean; hide?: () => boolean; head?: () => string
    /** After every look: whether this person has a chat here at all. */
    looked?: (open: boolean) => void
  }) { this.outbox = d.outbox ?? { value: { waiting: [] }, save: () => {} } }
  private outbox: { value: Outbox; save: () => void }

  private get repo() { return `${this.d.repo()}-chat` }
  private isMe(login: string) { return low(login) === low(this.d.me()) }
  private seat(login: string) { return this.people.get(low(login)) }
  /** Whether this person may still be written to: GitHub lets them in, as far as it says. */
  private inside(login: string) { return !this.members || this.members.has(low(login)) }
  private keysOf(login: string) { return this.seat(login)?.keys.slice(-COMPUTERS) ?? [] }
  view(): TeamState {
    const here = this.for === `${this.repo} ${this.d.me()}`, me = this.d.me(), org = this.d.org?.() ?? null, messages = here ? this.messages : []
    return {
      status: here ? this.status : 'unknown', repo: this.d.repo() ? this.repo : '', me, offline: here && this.away, may: !org || this.d.admin?.() === true, ...(org ? { of: { name: org.name, by: org.by?.name ?? '' } } : {}),
      channels: here ? this.channels.map((c) => ({ ...c, unread: messages.filter((m) => m.channel === c.id && m.id > this.d.seen(c.id) && !this.isMe(m.login)).length })) : [],
      people: here ? this.everyone(org) : [], messages, waiting: here ? this.mine().map(({ id, channel, text, at, tried, why }): Unsent => ({ id, channel, text, at, ...(why ? { why } : {}), ...(tried ? { sent: true } : {}) })) : []
    }
  }
  /** The administrator's list, together with everyone GitHub lets in. Those who have not opened the chat yet are in it too. */
  private everyone(org: Org | null): TeamState['people'] {
    const order = [...this.people.keys()], all = new Map<string, TeamState['people'][number]>(), add = (login: string, name = '', title = '') => {
      const k = low(login); if (!login || all.has(k)) return
      const p = this.seat(login), here = this.isMe(login) || (!!p && this.inside(login)), at = order.indexOf(k)
      all.set(k, { login, card: here && p ? { ...p.card, name: p.card.name || name || login } : { name: name || login, ...(title ? { title } : {}) }, here, canWrite: here && !!p?.keys.length && !this.isMe(login), joined: at < 0 ? order.length + all.size : at, ...this.lately(login) })
    }
    for (const [k, p] of this.people) if (this.inside(k)) add(this.names.get(k) ?? k, p.card.name)
    for (const p of org?.people ?? []) add(this.names.get(low(p.login)) ?? p.login, p.name, p.title)
    if (!org) for (const m of this.members ?? []) add(this.names.get(m) ?? m)
    return [...all.values()].sort((a, b) => a.card.name.localeCompare(b.card.name))
  }
  /** Whether somebody is here now, when they last were, and when they last saved. Nothing is said about someone who has not shown it. */
  private lately(login: string): { online?: true; seen?: string; saved?: string | null } {
    const now = Date.now() + this.ahead, last = Math.max(0, ...this.marks.filter((c) => c.user && low(c.user.login) === low(login) && c.body.startsWith('kb-here')).map((c) => Date.parse(c.updated_at ?? c.created_at) || 0)), saved = this.saved.get(low(login))
    return { ...(last ? { seen: new Date(Math.min(last, now)).toISOString() } : {}), ...(last && !this.away && now - last < HERE ? { online: true } : {}), ...(saved === undefined ? {} : { saved }) }
  }
  /** Says that this person is here, by refreshing the one mark that is theirs. Hiding erases it. */
  private async beat(): Promise<void> {
    if (!this.d.awake || !this.seat(this.d.me())) return
    const mine = this.marks.filter((c) => c.user && this.isMe(c.user.login)), drop = (id: number) => { this.marks = this.marks.filter((c) => c.id !== id) }
    if (this.d.hide?.()) { for (const c of mine) if ([204, 404].includes((await this.call(`repos/${this.at}/issues/comments/${c.id}`, { method: 'DELETE' })).status)) drop(c.id); this.beatAt = 0; return }
    if (!this.d.awake() || Date.now() - this.beatAt < BEAT) return
    this.beatAt = Date.now()
    if (!this.desk) { const r = await this.call(`repos/${this.at}/issues`, { method: 'POST', body: { title: DESK } }); if (r.status !== 201) return; this.desk = (r.data as Issue).number; this.issues = [...this.issues, r.data as Issue] }
    const body = { body: `kb-here ${new Date(this.beatAt + this.ahead).toISOString()}` }, old = mine.at(-1), r = await this.call(old ? `repos/${this.at}/issues/comments/${old.id}` : `repos/${this.at}/issues/${this.desk}/comments`, { method: old ? 'PATCH' : 'POST', body })
    if (old) drop(old.id); if (r.status === 200 || r.status === 201) this.marks.push(r.data as Comment); else if (r.status === 404) this.beatAt = 0
  }
  /** When people last saved, from the Knowledge Base's own history on GitHub. Asked again only when there is something new in it. */
  private async whoSaved(): Promise<void> {
    if (!this.d.head) return; type Saved = { author?: { login: string } | null; commit?: { committer?: { date?: string } | null } }
    const head = this.d.head(), ask = async (q: string) => { const r = await this.call(`repos/${this.d.repo()}/commits?${q}`); return r.status === 200 && Array.isArray(r.data) ? (r.data as Saved[]).flatMap((c) => (c.author && c.commit?.committer?.date ? [{ k: low(c.author.login), at: c.commit.committer.date }] : [])) : null }
    if (this.savedFor !== head) { const all = await ask('per_page=100'); for (const c of all?.reverse() ?? []) this.saved.set(c.k, c.at); this.savedFor = head }
    // Whoever is not among the latest is asked about once, a few at a time
    const others = [...new Set([...(this.d.org?.()?.people ?? []).map((p) => low(p.login)), ...this.members ?? []])].filter((k) => k && !this.saved.has(k)).slice(0, 10)
    for (const k of others) { const one = await ask(`author=${encodeURIComponent(k)}&per_page=1`); if (one) this.saved.set(k, one[0]?.at ?? null) }
  }
  /** How GitHub writes each name. */
  private names = new Map<string, string>()

  private async call(path: string, init: { method?: string; body?: unknown } = {}): Promise<Reply> {
    const get = !init.method, old = get ? this.tags.get(path) : undefined, token = await this.d.token(), at = this.for
    const r = await (this.d.web ?? fetch)(API + path, { method: init.method ?? 'GET', redirect: 'follow', signal: AbortSignal.timeout(20_000), body: init.body ? JSON.stringify(init.body) : undefined, headers: { accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'knowledge-base-app', authorization: `Bearer ${token}`, ...(old ? { 'if-none-match': old.tag } : {}) } })
    const data = r.status === 304 ? null : await r.json().catch(() => null)
    if (get && at && at !== `${this.repo} ${this.d.me()}`) throw new Moved()
    const clock = Date.parse(r.headers.get('date') ?? ''); if (clock) this.ahead = clock - Date.now()
    const wait = Number(r.headers.get('retry-after')), left = r.headers.get('x-ratelimit-remaining')
    // Two computers, and the rest of the app, share one allowance. What is left is spread over the time left, with some kept back for sending.
    const until = Number(r.headers.get('x-ratelimit-reset')) * 1000 - Date.now(); if (left !== null && until > 0) this.gap = Math.min(60_000, 2 * until / Math.max(1, Number(left) - KEEP))
    if (wait || ([403, 429].includes(r.status) && (left === '0' || r.status === 429))) { this.rest = Date.now() + Math.min(3_600_000, wait ? wait * 1000 : Math.max(60_000, Number(r.headers.get('x-ratelimit-reset') ?? 0) * 1000 - Date.now())); if (!r.ok) throw new Busy() }
    if (r.status === 304 && old) return { status: 200, data: old.data, same: true }
    const tag = r.headers.get('etag')
    if (get && r.ok && tag) this.tags.set(path, { tag, data })
    return { status: r.status, data, same: false }
  }
  /** Every page of a list. A page that has not changed costs nothing. */
  private async all<T>(path: string, most = PAGES): Promise<{ status: number; data: T[]; same: boolean }> {
    const out: T[] = []; let same = true
    for (let page = 1; page <= most; page++) { const r = await this.call(`${path}${path.includes('?') ? '&' : '?'}per_page=100${page > 1 ? `&page=${page}` : ''}`); if (r.status !== 200 || !Array.isArray(r.data)) return { status: r.status === 200 ? 502 : r.status, data: [], same: false }; same &&= r.same; out.push(...r.data as T[]); if (r.data.length < 100) break }
    return { status: 200, data: out, same }
  }

  // Private messages. Each is locked for every computer the two people have, and GitHub only ever holds the locked form.
  private get own() { const k = this.d.key(); return k ? nacl.box.keyPair.fromSecretKey(un64(k)) : null }
  private lock(to: string, text: string) {
    const own = this.own, theirs = this.keysOf(to); if (!own) throw new Error('This computer could not read its chat key. Close the app and open it again.')
    const pub = b64(own.publicKey), ours = [...new Set([...this.keysOf(this.d.me()), pub])], words = new TextEncoder().encode(text)
    // One computer each: the way every version reads
    if (ours.length === 1 && theirs.length === 1) { const n = nacl.randomBytes(nacl.box.nonceLength); return `kb-private ${b64(n)}.${b64(nacl.box(words, n, un64(theirs[0]!), own.secretKey))}` }
    const key = nacl.randomBytes(nacl.secretbox.keyLength), n = nacl.randomBytes(nacl.secretbox.nonceLength)
    return [`kb-private-2 ${pub}.${b64(n)}.${b64(nacl.secretbox(words, n, key))}`, ...[...new Set([...theirs, ...ours])].map((k) => { const m = nacl.randomBytes(nacl.box.nonceLength); return `${k}.${b64(m)}.${b64(nacl.box(key, m, un64(k), own.secretKey))}` })].join('\n')
  }
  private unlock(other: string, author: string, body: string): string | null {
    const own = this.own; if (!own) return null; const open = (box: Uint8Array | null) => (box ? new TextDecoder().decode(box) : null)
    try {
      const one = LOCK.exec(body.trim())
      if (one) { for (const k of this.seat(other)?.keys ?? []) { const t = open(nacl.box.open(un64(one[2]!), un64(one[1]!), un64(k), own.secretKey)); if (t !== null) return t } return null }
      // The key it was locked with has to be one its writer posted themselves
      const two = LOCK2.exec(body.trim()); if (!two || !this.seat(author)?.keys.includes(two[1]!)) return null
      const [, m, box] = two[4]!.trim().split('\n').map((l) => l.split('.')).find((l) => l[0] === b64(own.publicKey)) ?? []; if (!m || !box) return null
      const key = nacl.box.open(un64(box), un64(m), un64(two[1]!), own.secretKey); return key ? open(nacl.secretbox.open(un64(two[3]!), un64(two[2]!), key)) : null
    } catch { return null }
  }
  /**
   * Everyone who has opened the app, from the cards they posted. GitHub says who posted each one, so nobody can pose as someone else.
   * A card is never edited by this app, so an edited one was changed by somebody else and its key is not used.
   */
  private meet() {
    this.people = new Map()
    for (const c of this.cards) {
      if (!c.user) continue; const k = low(c.user.login), p = this.people.get(k) ?? { card: { name: '' }, keys: [], cards: new Map(), since: new Map() }, key = /^kb-key ([\w-]{43})$/m.exec(c.body)?.[1], edited = touched(c)
      this.names.set(k, c.user.login); p.card = unsign(c.body).card; if (key && !edited) { p.keys = [...p.keys.filter((x) => x !== key), key]; p.cards.set(key, p.card); if (!p.since.has(key)) p.since.set(key, c.created_at) } this.people.set(k, p)
    }
  }
  /** Adds or refreshes this computer's own card: when the chat is opened, or as soon as someone has joined an organization. */
  private async introduce(): Promise<void> {
    const own = this.own; if (!own || !this.hall || (!this.near && !this.d.org?.())) return
    const pub = b64(own.publicKey), body = sign(`kb-key ${pub}`, this.d.card()), told = `${this.repo}${body}`; if (this.told_ === told) return
    const me = this.d.me(), had = this.seat(me)?.cards.get(pub)
    if (had && this.keysOf(me).includes(pub) && sign(`kb-key ${pub}`, had) === body) { this.told_ = told; return }
    const r = await this.call(`repos/${this.at}/issues/${this.hall}/comments`, { method: 'POST', body: { body } })
    if (r.status !== 201) return
    this.told_ = told; const c = r.data as Comment | null; this.cards.push(c?.id && c.user ? c : { id: 0, body, created_at: new Date().toISOString(), issue_url: `/${this.hall}`, user: { login: me } }); this.meet()
  }

  /** Everything said, not only the latest page. The first look reads back through the history, and later ones only until they meet what is already here. */
  private history = new Map<number, Comment>()
  private async remember(latest: Comment[], same: boolean): Promise<void> {
    if (same && this.history.size) return
    const met = latest.some((c) => this.history.has(c.id)), from = latest.length < 100 ? 0 : Math.min(...latest.map((c) => c.id)), now = new Set(latest.map((c) => c.id)), next = new Map(this.history)
    // What was deleted on GitHub leaves here too
    for (const id of next.keys()) if (id >= from && !now.has(id)) next.delete(id)
    for (const c of latest) next.set(c.id, c)
    for (let page = 2, more = latest.length === 100 && !met; more && page <= PAGES; page++) {
      const r = await this.call(`repos/${this.at}/issues/comments?sort=created&direction=desc&per_page=100&page=${page}`); if (r.status !== 200) throw new Error()
      const older = r.data as Comment[]; more = older.length === 100 && !older.some((c) => next.has(c.id)); for (const c of older) next.set(c.id, c)
    }
    this.history = next
  }

  /** Begins again when the Knowledge Base or the account is another one. What was read there last time is shown straight away. */
  private turn() {
    const now = `${this.repo} ${this.d.me()}`; if (this.for === now) return
    this.for = now; this.at = this.repo; this.who = this.d.me(); this.clear(); this.status = 'unknown'; this.away = false; this.rest = 0; this.gap = 0
    const s = this.d.saved?.load(); if (!s || s.repo !== this.at || s.me !== this.who) return
    this.issues = s.issues; this.cards = s.cards; this.history = new Map(s.comments.map((c) => [c.id, c])); this.meet(); this.arrange(); this.status = 'ready'; this.d.emit()
  }
  private clear() { this.tags.clear(); this.channels = []; this.messages = []; this.issues = []; this.cards = []; this.closet = []; this.marks = []; this.desk = this.beatAt = 0; this.saved.clear(); this.savedFor = null; this.people.clear(); this.names.clear(); this.members = null; this.gone.clear(); this.dressed.clear(); this.history.clear(); this.runs = this.owned = null; this.first = true; this.hall = 0; this.countedAt = this.roundAt = this.readAt = this.askedAt = 0 }
  private keeping: NodeJS.Timeout | null = null
  private keep() { this.keeping ??= setTimeout(() => this.write(), 4000); this.keeping.unref?.() }
  private write() {
    if (this.keeping) clearTimeout(this.keeping); this.keeping = null; if (this.status !== 'ready' || this.for !== `${this.repo} ${this.d.me()}`) return
    const lean = ({ id, body, created_at, updated_at, issue_url, user, reactions }: Comment): Comment => ({ id, body, created_at, ...(updated_at ? { updated_at } : {}), issue_url, user: user && { login: user.login }, reactions: Object.fromEntries(CHEERS.flatMap((k) => (Number(reactions?.[k]) > 0 ? [[k, Number(reactions![k])]] : []))) })
    this.d.saved?.save({ repo: this.at, me: this.who, issues: this.issues.map(({ number, title, state, body, user }) => ({ number, title, state, body, user: user && { login: user.login } })), comments: [...this.history.values()].map(lean), cards: this.cards.map(lean) })
  }

  /** Looks for anything new. GitHub does not count a look that finds nothing. `quick` asks only about messages. */
  async look(quick = false): Promise<void> {
    // Asked for during a look, it takes its turn, so what someone just did is always seen
    while (this.looking) await this.looking
    this.looking = this.once(quick); try { await this.looking } finally { this.looking = null }
  }
  private looking: Promise<void> | null = null
  private async once(quick: boolean): Promise<void> {
    if (!this.d.repo()) { this.for = ''; this.clear(); return }
    this.turn(); if (Date.now() < this.rest || (quick && this.status === 'none' && Date.now() - this.shutAt < FAR)) return
    const was = JSON.stringify([this.status, this.away]); let fresh = false
    try {
      const began = Date.now(), comments = await this.call(`repos/${this.at}/issues/comments?sort=created&direction=desc&per_page=100`)
      if (comments.status === 404) { if (await this.answered()) { this.roundAt = 0; this.tags.clear(); return void await this.once(false) } return this.shut() }
      if (comments.status !== 200) throw new Error()
      await this.remember(comments.data as Comment[], comments.same); this.readAt = began; fresh = !comments.same
      const unknown = [...this.history.values()].some((c) => !this.issues.some((i) => i.number === this.of(c)))
      if (!quick || unknown || this.status !== 'ready' || began - this.roundAt > ROUND) {
        const issues = await this.all<Issue>(`repos/${this.at}/issues?state=all&sort=created&direction=asc`, 10); if (issues.status !== 200) throw new Error()
        fresh ||= !issues.same; this.issues = issues.data.filter((i) => !i.pull_request); this.hall = this.issues.find((i) => i.title === PEOPLE)?.number ?? 0
        if (this.hall) { const cards = await this.all<Comment>(`repos/${this.at}/issues/${this.hall}/comments`); if (cards.status !== 200) throw new Error(); if (!cards.same || !this.people.size) { this.cards = cards.data; this.meet(); fresh = true } }
        const kept: Comment[] = []; let still = true
        for (const i of this.issues.filter((x) => x.title === CLOSET).sort((a, b) => Number(b.locked ?? false) - Number(a.locked ?? false)).slice(0, 3)) { const r = await this.all<Comment>(`repos/${this.at}/issues/${i.number}/comments`); if (r.status !== 200) throw new Error(); still &&= r.same; kept.push(...r.data) }
        if (!still || kept.length !== this.closet.length) this.closet = kept
        const desks = this.issues.filter((i) => i.title === DESK).slice(0, 3), marks: Comment[] = []; for (const i of desks) { const r = await this.all<Comment>(`repos/${this.at}/issues/${i.number}/comments`); if (r.status === 200) marks.push(...r.data) } this.desk = desks[0]?.number ?? 0; this.marks = marks
        if (this.runs === null || began - this.countedAt > MEMBERS) fresh = await this.count() || fresh
        this.roundAt = began
      }
      const cards = this.cards.length; await this.introduce(); fresh ||= cards !== this.cards.length
      if (this.roundAt === began) { await this.beat(); await this.whoSaved() }
      const before = new Set(this.messages.map((m) => m.id))
      if (fresh || this.status !== 'ready') {
        this.arrange(); if (!this.first) for (const m of this.messages.filter((x) => !before.has(x.id) && !this.isMe(x.login)).slice(-3)) this.d.notify(m.card.name, m.text, m.channel)
        this.keep()
      }
      this.first = false; this.status = 'ready'; this.away = false
    } catch (e) {
      if (e instanceof Moved) return void this.turn()
      if (!(e instanceof Busy)) { this.away = true; if (this.status !== 'ready') this.status = 'offline' }
    }
    // Somebody can stop being here without anything new arriving
    const sight = JSON.stringify(this.view().people.map((p) => [p.login, p.online, p.saved, p.online ? '' : p.seen])), moved = sight !== this.sight_; this.sight_ = sight
    if (fresh || moved || was !== JSON.stringify([this.status, this.away])) this.d.emit()
    if (this.status === 'ready' && !this.away) { this.d.looked?.(true); await this.flush() }
  }
  private of(c: Comment) { return Number(c.issue_url.split('/').pop()) }
  /** Who GitHub lets into the Knowledge Base, and what this person may do in the chat. */
  private async count(): Promise<boolean> {
    const was = JSON.stringify([this.runs, this.owned, [...this.members ?? []]])
    const r = await this.call(`repos/${this.at}`); if (r.status < 500) { const d = r.data as { permissions?: { push?: boolean }; owner?: { type?: string } } | null; this.runs = r.status === 200 && !!d?.permissions?.push; this.owned = d?.owner?.type ? d.owner.type === 'Organization' : null }
    const m = await this.all<{ login: string }>(`repos/${this.d.repo()}/collaborators?affiliation=all`, 10); if (m.status === 200) { this.members = new Set(m.data.map((x) => low(x.login))); for (const x of m.data) this.names.set(low(x.login), x.login) } else if (m.status < 500) this.members = null
    this.countedAt = Date.now(); return was !== JSON.stringify([this.runs, this.owned, [...this.members ?? []]])
  }
  /** Sorts what was read into channels and messages. */
  private arrange() {
    const me = this.d.me(), list = this.issues.filter((i) => i.state !== 'closed' || i.title === GENERAL), general = list.find((i) => i.title === GENERAL)?.number
    for (const id of this.gone) if (!list.some((i) => i.number === id)) this.gone.delete(id)
    // Other people's private conversations are left out altogether
    this.channels = list.filter((i) => i.title !== PEOPLE && !this.gone.has(i.number) && (i.title !== GENERAL || i.number === general)).flatMap((i): TeamState['channels'] => {
      if (!i.title.startsWith('private-')) { const own = worn(i.body), new_ = this.dressed.get(i.number); if (new_ && own === new_) this.dressed.delete(i.number); return [{ id: i.number, name: i.title.slice(0, 60), unread: 0, sign: new_ ?? own ?? signFor(i.title) ?? 'hash', mine: !!this.runs || (!!i.user && this.isMe(i.user.login)) }] }
      const k = [...this.people.keys()].find((x) => x !== low(me) && pair(x, me) === i.title), other = k && (this.names.get(k) ?? k)
      return other ? [{ id: i.number, name: this.seat(other)!.card.name || other, unread: 0, with: other, mine: true, ...(this.inside(other) ? {} : { left: true }) }] : []
    })
    const rooms = new Map(this.channels.map((c) => [c.id, c])), once = new Set<string>()
    this.messages = [...this.history.values()].sort((a, b) => a.id - b.id).flatMap((c): TeamMessage[] => {
      const room = rooms.get(this.of(c)); if (!room) return []
      const login = c.user?.login ?? 'someone', plain = room.with ? this.unlock(room.with, login, c.body ?? '') : c.body ?? '', { text, card, id } = unsign(plain ?? '')
      // The same message, arrived twice, is shown once
      if (id) { const k = `${low(login)} ${room.id} ${id}`; if (once.has(k)) return []; once.add(k) }
      return [{ id: c.id, channel: room.id, login, card: { ...card, name: card.name || this.seat(login)?.card.name || login }, text: plain === null ? 'This private message cannot be opened on this computer.' : text, at: c.created_at, ...(plain === null ? { lost: true } : {}), ...(id ? { own: id } : {}), cheers: Object.fromEntries(CHEERS.flatMap((k) => (Number(c.reactions?.[k]) > 0 ? [[k, Number(c.reactions![k])]] : []))) }]
    })
  }
  /** GitHub says this person has no chat to open: not made yet, not let in yet, or taken out. Nothing read before stays on this computer. */
  private shut() {
    const had = this.status !== 'none' || this.history.size > 0; if (this.keeping) clearTimeout(this.keeping); this.keeping = null
    if (had) { this.clear(); this.d.saved?.save(null) } this.status = 'none'; this.away = false; this.shutAt = Date.now(); if (had) this.d.emit(); this.d.looked?.(false)
  }
  /** Says yes to an invitation to this Knowledge Base's own chat, so nobody has to find it on GitHub. Never to any other. */
  private async answered(): Promise<boolean> {
    if (Date.now() - this.askedAt < 25_000) return false; this.askedAt = Date.now()
    const all = await this.all<Invite>('user/repository_invitations', 3), i = all.data.find((x) => !x.expired && low(x.repository?.full_name ?? '') === low(this.at)); if (!i) return false
    return (await this.call(`user/repository_invitations/${i.id}`, { method: 'PATCH' })).status === 204
  }
  /** Every few seconds while the chat is open, and gently otherwise. */
  pace(near = this.near) {
    this.near = near; if (this.timer) clearTimeout(this.timer)
    const next = () => { this.timer = setTimeout(() => void this.look(true).finally(next), Math.max(this.gap, this.near ? NEAR : FAR)); this.timer.unref?.() }; next(); if (near) void this.look()
  }
  stop() { if (this.timer) clearTimeout(this.timer); this.timer = null; if (this.keeping) this.write() }
  /** The Knowledge Base has a new address on GitHub. What waits goes there. */
  moved(from: string, to: string) { for (const w of this.outbox.value.waiting) if (low(w.repo) === low(`${from}-chat`)) w.repo = `${to}-chat`; this.outbox.save() }

  // Sending. A message is written down here first, and leaves only when GitHub is known to have it.
  private mine() { return this.outbox.value.waiting.filter((w) => w.repo === this.repo && low(w.me) === low(this.d.me())) }
  private drop(id: string) { this.outbox.value.waiting = this.outbox.value.waiting.filter((w) => w.id !== id); this.outbox.save() }
  async post(channel: number, text: string): Promise<void> {
    this.turn(); const c = this.channels.find((x) => x.id === channel)
    if (!c) throw new Error('That channel is no longer here'); if (c.left) throw new Error(`${c.name} is no longer in this team, so nothing can be sent`)
    if (this.mine().length >= 200) throw new Error('Too many messages are waiting already. Connect to the internet first.')
    this.outbox.value.waiting.push({ id: b64(nacl.randomBytes(12)).replace(/\W/g, 'x'), repo: this.at, me: this.d.me(), channel, text, at: new Date().toISOString(), tried: 0 }); this.outbox.save(); this.d.emit()
    await this.flush()
  }
  /** Tries a message again that GitHub turned away. */
  async again(id: string): Promise<void> { const w = this.mine().find((x) => x.id === id); if (!w) return; delete w.why; this.outbox.save(); this.d.emit(); await this.look() }
  /** Takes back a message that has not left, and hands over its words. */
  take(id: string): string { const w = this.mine().find((x) => x.id === id); if (!w) return ''; if (w.tried || this.leaving === id) throw new Error('That one may already be on its way. Wait a moment.'); this.drop(id); this.d.emit(); return w.text }
  private sending: Promise<void> | null = null; private leaving = ''
  private flush(): Promise<void> { const go = async () => { if (this.sending) await this.sending; await this.send() }; const p = go().finally(() => { if (this.sending === p) this.sending = null }); return (this.sending = p) }
  /** In the order they were written. One that GitHub refuses waits for its writer, and the rest go on. */
  private async send(): Promise<void> {
    for (const w of this.mine().filter((x) => !x.why)) {
      if (Date.now() < this.rest || this.for !== `${this.repo} ${this.d.me()}`) return
      if (w.tried) {
        // It may have arrived although the answer never did. Only a look that began well after can tell.
        if (this.messages.some((m) => m.own === w.id && this.isMe(m.login))) { this.drop(w.id); this.d.emit(); continue }
        if (this.readAt < w.tried + (this.d.patience ?? 20_000)) return
        w.tried = 0
      }
      const c = this.channels.find((x) => x.id === w.channel), no = (why: string) => { w.why = why; w.tried = 0; this.outbox.save(); this.d.emit() }
      if (!c) { no('This chat is no longer here.'); continue } if (c.left || (c.with && !this.keysOf(c.with).length)) { no(`${c.name} is no longer in this team.`); continue }
      let r: Reply; this.leaving = w.id
      try {
        const words = sign(w.text, this.d.card(), w.id), body = c.with ? this.lock(c.with, words) : words; try { await this.d.token() } catch { no('Sign in to GitHub first.'); return }
        w.tried = Date.now(); this.outbox.save(); r = await this.call(`repos/${w.repo}/issues/${w.channel}/comments`, { method: 'POST', body: { body } })
      } catch (e) {
        const code = ((e as { cause?: { code?: string } }).cause?.code ?? (e as { code?: string }).code) ?? ''; if (e instanceof Busy || NEVER.has(code)) w.tried = 0
        if (!w.tried && !(e instanceof Busy) && !code) no((e as Error).message); this.outbox.save(); if (!(e instanceof Busy)) { this.away = true } this.d.emit(); return
      } finally { this.leaving = '' }
      if (r.status === 201) { const m = r.data as Comment | null; this.drop(w.id); if (m?.id) { this.history.set(m.id, m); this.arrange(); this.keep() } this.d.emit(); continue }
      if (r.status >= 500) return
      no(r.status === 401 ? 'GitHub needs you to sign in again.' : [404, 410].includes(r.status) ? 'GitHub no longer lets you write here.' : 'GitHub did not take it.')
    }
  }

  /** Only from a person's click. Always private, whatever the Knowledge Base is. Whatever an earlier try left half made is finished, never made again. */
  async start(): Promise<void> {
    this.turn(); const repo = this.at, [owner, name] = repo.split('/') as [string, string], there = () => this.call(`repos/${repo}`)
    let old = await there()
    if (old.status !== 200) {
      const r = await this.call(low(owner) === low(this.d.me()) ? 'user/repos' : `orgs/${owner}/repos`, { method: 'POST', body: { name, private: true, has_issues: true, has_wiki: false, has_projects: false, description: ABOUT } })
      if (r.status === 422) {
        // GitHub can be a moment behind what it made itself
        for (let i = 0; i < 3 && old.status !== 200; i++) { if (i) await pause(this.d.patience ?? 1500); old = await there() }
        if (old.status !== 200) throw new Error('A team chat already exists, but this GitHub account cannot open it. Ask whoever set it up to invite you.')
      } else if (r.status !== 201) throw new Error('GitHub did not allow this account to set up the team chat. Ask your admin to do it.')
      else if (!(r.data as { private?: boolean }).private) throw new Error('GitHub did not make it private, so nothing was set up')
    }
    let issues: Issue[] = []
    if (old.status === 200) {
      const d = old.data as { private?: boolean; description?: string | null }
      if (!d.private) throw new Error('There is already a public repository where the team chat would go, so nothing was set up')
      const all = await this.all<Issue>(`repos/${repo}/issues?state=all&sort=created&direction=asc`, 10); if (all.status !== 200) throw new Error('GitHub is slow to answer. Try again in a minute.'); issues = all.data
      if (d.description !== ABOUT && !issues.some((i) => i.title === PEOPLE)) throw new Error(`${owner} already keeps something else called ${name}, so nothing was set up. Rename that on GitHub, then try again.`)
    }
    for (const title of [PEOPLE, GENERAL]) {
      const i = issues.find((x) => x.title === title)
      if (!i) { const r = await this.call(`repos/${repo}/issues`, { method: 'POST', body: { title } }); if (r.status !== 201) throw new Error('GitHub stopped partway. Press it again to carry on.') }
      else if (i.state === 'closed') await this.call(`repos/${repo}/issues/${i.number}`, { method: 'PATCH', body: { state: 'open' } })
    }
    this.countedAt = 0; await this.look()
  }
  // What administrators share. This only carries it: who may, and what is in it, is decided in shared.ts.
  /** Everything in the closed conversation, oldest first. What somebody changed afterwards is left out. */
  posts(): Post[] { return this.closet.flatMap((c) => (c.user && !touched(c) ? [{ id: c.id, login: c.user.login, body: c.body ?? '', at: c.created_at }] : [])).sort((a, b) => a.id - b.id) }
  /** Each person's computers that can be given something, as they introduced themselves. */
  computers(): { login: string; name: string; keys: { pub: string; at: string }[] }[] { return this.for !== `${this.repo} ${this.d.me()}` ? [] : [...this.people].map(([k, p]) => ({ login: this.names.get(k) ?? k, name: p.card.name, keys: p.keys.slice(-COMPUTERS).map((pub) => ({ pub, at: p.since.get(pub) ?? '' })) })) }
  /** Only from an administrator's click. It is closed to everyone else before anything is put in it. */
  async leave(bodies: string[]): Promise<void> {
    this.turn(); const at = this.at, all = await this.all<Issue>(`repos/${at}/issues?state=all&sort=created&direction=asc`, 10); if (all.status !== 200) throw new Error('GitHub is slow to answer. Try again in a minute.')
    let n = all.data.find((i) => i.title === CLOSET && i.locked)?.number
    if (!n) {
      const r = await this.call(`repos/${at}/issues`, { method: 'POST', body: { title: CLOSET } }); if (r.status !== 201) throw new Error('GitHub did not make a place for shared connections. Nothing was shared.'); n = (r.data as Issue).number
      if ((await this.call(`repos/${at}/issues/${n}/lock`, { method: 'PUT' })).status !== 204) throw new Error('GitHub did not close that place to other people, so nothing was shared.')
    }
    for (const body of bodies) { if (this.at !== at) throw new Moved(); const r = await this.call(`repos/${at}/issues/${n}/comments`, { method: 'POST', body: { body } }); if (r.status !== 201) throw new Error('GitHub did not take it. Try again in a moment.') }
    this.roundAt = 0; await this.look()
  }
  /** People who can already save to the Knowledge Base but cannot open the chat yet. */
  async missing(): Promise<string[]> {
    const who = async (repo: string) => { const r = await this.all<{ login: string }>(`repos/${repo}/collaborators?affiliation=all`, 10); if (r.status !== 200) throw new Error('Only an admin can invite people to the team chat'); return r.data.map((x) => x.login) }
    const [all, here] = [await who(this.d.repo()), await who(this.repo)]
    return all.filter((x) => !here.includes(x))
  }
  async invite(login: string): Promise<void> {
    if (!(await this.missing()).includes(login)) throw new Error('That person is not part of this Knowledge Base')
    // GitHub offers a choice of access only where an organization owns it. In a person's own account everyone invited may also change what others wrote.
    const r = await this.call(`repos/${this.repo}`), limited = (r.data as { owner?: { type?: string } } | null)?.owner?.type !== 'User'
    const sent = await this.call(`repos/${this.repo}/collaborators/${encodeURIComponent(login)}`, { method: 'PUT', body: limited ? { permission: 'triage' } : {} })
    if (sent.status >= 300) throw new Error('GitHub did not send the invitation')
  }
  async channel(name: string, symbol?: SignName): Promise<number> {
    if (/^(people|private)\b/i.test(name.trim())) throw new Error('Choose another name for that channel')
    const title = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'channel'; if (title === GENERAL) throw new Error('There is a General already')
    this.turn(); const r = await this.call(`repos/${this.at}/issues`, { method: 'POST', body: { title, ...(symbol ? { body: wear(symbol) } : {}) } })
    if (r.status !== 201) throw new Error('The chat could not be added')
    await this.look()
    return (r.data as { number?: number } | null)?.number ?? 0
  }
  private yours(channel: number) { const c = this.channels.find((x) => x.id === channel); if (!c) throw new Error('That chat is no longer here'); if (!c.mine) throw new Error('Only the person who made this chat, or an admin, can change it'); return c }
  async sign(channel: number, symbol: SignName): Promise<void> {
    const c = this.yours(channel); if (c.with) throw new Error('A private chat wears the other person\'s icon')
    const r = await this.call(`repos/${this.repo}/issues/${channel}`, { method: 'PATCH', body: { body: wear(symbol) } })
    if (r.status !== 200) throw new Error('The symbol was not changed. Try again in a moment.')
    this.dressed.set(channel, symbol); this.channels = this.channels.map((x) => (x.id === channel ? { ...x, sign: symbol } : x)); this.d.emit()
  }
  /** Only from a person's click. The issue is closed, not erased, so an admin can open it again on GitHub. */
  async remove(channel: number): Promise<void> {
    if (this.yours(channel).name === 'general' && !this.yours(channel).with) throw new Error('General is where everyone meets, so it stays')
    const r = await this.call(`repos/${this.repo}/issues/${channel}`, { method: 'PATCH', body: { state: 'closed', state_reason: 'not_planned' } })
    if (r.status !== 200) throw new Error('The chat was not deleted. Try again in a moment.')
    this.gone.add(channel); this.channels = this.channels.filter((x) => x.id !== channel); this.messages = this.messages.filter((m) => m.channel !== channel); this.d.emit()
  }
  async person(login: string): Promise<{ channel: number }> {
    this.turn(); const me = this.d.me()
    if (this.isMe(login) || !this.keysOf(login).length || !this.inside(login)) throw new Error('That person has not opened the app yet')
    const find = () => this.channels.find((c) => low(c.with ?? '') === low(login))
    if (!find()) await this.look(); if (!find()) { const r = await this.call(`repos/${this.at}/issues`, { method: 'POST', body: { title: pair(login, me) } }); if (r.status !== 201) throw new Error('That conversation could not be opened'); await this.look() }
    const c = find(); if (!c) throw new Error('GitHub is a little slow. Try again in a moment.')
    return { channel: c.id }
  }
  async cheer(id: number, kind: string): Promise<void> {
    const r = await this.call(`repos/${this.repo}/issues/comments/${id}/reactions`, { method: 'POST', body: { content: kind } })
    if (r.status >= 300) throw new Error('That did not go through')
    // A new one is counted here at once, because GitHub's list of the latest messages may not reach back this far
    const c = this.history.get(id); if (c && r.status === 201) { this.history.set(id, { ...c, reactions: { ...c.reactions, [kind]: Number(c.reactions?.[kind] ?? 0) + 1 } }); this.arrange(); this.d.emit() }
    await this.look()
  }
  /** Only the chat that is open counts as read. */
  read(channel: number) { const last = Math.max(0, ...this.messages.filter((m) => m.channel === channel).map((m) => m.id)); if (last > this.d.seen(channel)) { this.d.setSeen(channel, last); this.d.emit() } }
}
