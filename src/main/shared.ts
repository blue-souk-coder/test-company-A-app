import nacl from 'tweetnacl'
import { join } from 'node:path'
import { z } from 'zod'
import type { Org } from '../shared/org'
import { NOTHING, type SharedView } from '../shared/shared'
import { LENT, type Connections, type Lent } from './connections'
import { type GitHub, NO_NET, why } from './github'
import type { Google } from './google'
import { JsonFile } from './store'
import type { Post, Team } from './team'

const b64 = (b: Uint8Array) => Buffer.from(b).toString('base64url'), un64 = (s: string) => new Uint8Array(Buffer.from(s, 'base64url')), low = (s: string) => s.toLowerCase(), same = (a: string, b: string) => low(a) === low(b)
const TAG = 'kb-shared-1', SWAP = 'kb-swap-1', KEY = /^[\w-]{43}$/, FILE = 'google-file' as const, FILE_ID = 'google-file', MINUTE = 60_000
const login = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/), at = z.number().int().positive().max(Number.MAX_SAFE_INTEGER)
/** Everything about a shared connection except how to open it. It is written in the clear, and sealed inside every locked copy as well, so neither can be changed alone. */
const Head = z.strictObject({ org: at, c: z.string().regex(/^[a-z0-9-]{1,40}$/), /** Goes up with every change. An older one is never believed again. */ v: at, /** The version its present key came with. */ made: at, name: z.string().min(1).max(40).regex(/^[^<>\n"]+$/), kind: z.enum([...LENT, FILE]), all: z.boolean(), to: z.array(login).max(500), /** People it was stopped for, when it goes to everyone else. */ not: z.array(login).max(500) })
const Stop = z.strictObject({ org: at, c: z.string().regex(/^[a-z0-9-]{1,40}$/), v: at, /** Null stops it for everyone. */ out: z.array(login).max(500).nullable() })
const Inside = z.strictObject({ url: z.string().max(500), header: z.string().max(60), key: z.string().min(1).max(4000) })
/** Says that one administrator is taking another's place. It is only a note: what each may do is asked of GitHub. */
const Note = z.strictObject({ org: at, v: at, from: login, to: login, state: z.enum(['open', 'over']) })
type Head = z.infer<typeof Head>
type Line = { login: string; pub: string; nonce: string; box: string }
type Give = { head: Head; from: string; nonce: string; cipher: string; lines: Line[]; seal: Uint8Array; by: string }
type Read = Give | { stop: z.infer<typeof Stop>; by: string }
type Now = { give: Give; out: Set<string>; ended: boolean; /** The version of the last word about it, whether it shared or stopped. */ last: number; /** Everyone who was ever given the key it uses now. */ had: Set<string> }

/** What ties a locked copy to the words around it. */
const sealOf = (first: string, second: string) => nacl.hash(new TextEncoder().encode(`${first}\n${second}`)).slice(0, 32)
/** Twelve letters and digits that stand for one computer, to read out over the phone. */
export const codeOf = (pub: string) => { const L = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; return [...nacl.hash(un64(pub)).slice(0, 12)].map((n) => L[n % 32]).join('').replace(/(.{4})(?=.)/g, '$1-') }

/** Locks a connection once for each computer. Nobody else can open it, and nobody can change a word of it. */
export function wrap(head: Head, x: Pick<Lent, 'url' | 'header' | 'key'>, to: { login: string; pub: string }[], own: nacl.BoxKeyPair): string {
  const key = nacl.randomBytes(nacl.secretbox.keyLength), n = nacl.randomBytes(nacl.secretbox.nonceLength), first = `${TAG} ${b64(new TextEncoder().encode(JSON.stringify(Head.parse(head))))}`
  const second = `${b64(own.publicKey)}.${b64(n)}.${b64(nacl.secretbox(new TextEncoder().encode(JSON.stringify(Inside.parse({ url: x.url, header: x.header, key: x.key }))), n, key))}`, seal = sealOf(first, second), both = new Uint8Array(64); both.set(key); both.set(seal, 32)
  const text = [first, second, ...to.map(({ login, pub }) => { const m = nacl.randomBytes(nacl.box.nonceLength); return `${login} ${pub}.${b64(m)}.${b64(nacl.box(both, m, un64(pub), own.secretKey))}` })].join('\n')
  if (text.length > 60_000) throw new Error('That is more computers than one connection can be shared with')
  return text
}
export const halt = (s: z.infer<typeof Stop>) => `${TAG} ${b64(new TextEncoder().encode(JSON.stringify(Stop.parse(s))))}`
export function read(body: string, by: string): Read | null {
  const [first = '', second, ...rest] = body.trim().split(/\r?\n/); if (!first.startsWith(`${TAG} `)) return null
  try {
    const v: unknown = JSON.parse(Buffer.from(first.slice(TAG.length + 1), 'base64url').toString('utf8'))
    if (second === undefined) { const s = Stop.safeParse(v); return s.success ? { stop: s.data, by } : null }
    const h = Head.safeParse(v), [from = '', nonce = '', cipher = ''] = second.split('.'); if (!h.success || !KEY.test(from) || !nonce || !cipher) return null
    const lines = rest.flatMap((l): Line[] => { const m = /^([A-Za-z0-9-]{1,39}) ([\w-]{43})\.([\w-]+)\.([\w-]+)$/.exec(l); return m ? [{ login: m[1]!, pub: m[2]!, nonce: m[3]!, box: m[4]! }] : [] })
    return { head: h.data, from, nonce, cipher, lines, seal: sealOf(first, second), by }
  } catch { return null }
}
/** Opens the copy meant for this computer. Null when there is none, or when anything at all does not fit together. */
export function unwrap(g: Give, own: nacl.BoxKeyPair): z.infer<typeof Inside> | null {
  try {
    const l = g.lines.find((x) => x.pub === b64(own.publicKey)); if (!l) return null
    const both = nacl.box.open(un64(l.box), un64(l.nonce), un64(g.from), own.secretKey); if (both?.length !== 64 || !nacl.verify(both.slice(32), g.seal)) return null
    const text = nacl.secretbox.open(un64(g.cipher), un64(g.nonce), both.slice(0, 32)), r = text && Inside.safeParse(JSON.parse(new TextDecoder().decode(text))); return r && r.success ? r.data : null
  } catch { return null }
}

const noteOf = (body: string): z.infer<typeof Note> | null => { if (!body.startsWith(`${SWAP} `)) return null; try { const r = Note.safeParse(JSON.parse(Buffer.from(body.slice(SWAP.length + 1).trim(), 'base64url').toString('utf8'))); return r.success ? r.data : null } catch { return null } }

/**
 * Connections an administrator gives to the people they choose. Every key is locked separately for each computer, and the locked copies lie in a part of the
 * private team chat that GitHub keeps closed to everyone but administrators. A computer takes one in only when all of it fits: GitHub says its writer is an
 * administrator now, the organization file names them too, nobody changed it, and it is newer than what is here. The assistant has no way to reach any of this.
 */
export class Shared {
  private kept: JsonFile<{ /** The newest version believed, for each connection. Nothing older is ever believed again. */ seen: Record<string, number>; /** Which organization the Google file here came from, when it did. */ file: { org: number; v: number } | null; /** The number GitHub gave each Knowledge Base opened here. */ places: Record<string, number> }>
  private rights = new Map<string, { is: string; at: number }>(); private place = { repo: '', n: 0, owned: null as boolean | null, admin: false, at: 0 }
  private state = new Map<string, Now>(); private shown = ''; private last: SharedView = NOTHING
  constructor(private d: { dir: string; github: GitHub; team: Team; connections: Connections; google: Google; repo: () => string; me: () => string; org: () => Org | null; key: () => string | null; changed: () => void }) { this.kept = new JsonFile(join(d.dir, 'shared.json'), { seen: {} as Record<string, number>, file: null as { org: number; v: number } | null, places: {} as Record<string, number> }) }

  private get own() { const k = this.d.key(); return k ? nacl.box.keyPair.fromSecretKey(un64(k)) : null }
  /** The number GitHub gave this Knowledge Base. It never changes, and it is known without a connection once it has been asked for. */
  number = (): number => this.kept.value.places[low(this.d.repo())] ?? 0
  private slot = (c: string) => `${this.number()} ${c}`
  private login(who: string) { return this.d.org()?.people.find((p) => same(p.login, who))?.login ?? who }
  private name(who: string) { return this.d.org()?.people.find((p) => same(p.login, who))?.name || this.d.team.computers().find((p) => same(p.login, who))?.name || who }
  private named(who: string) { const o = this.d.org(); return !!o && (o.people.some((p) => p.admin && same(p.login, who)) || (!!o.by && same(o.by.login, who)) || !o.people.length) }

  private async where(fresh = false) {
    const repo = this.d.repo(); if (!repo) return this.place = { repo: '', n: 0, owned: null, admin: false, at: 0 }
    if (this.place.repo === repo && Date.now() - this.place.at < (fresh ? 0 : 5 * MINUTE)) return this.place
    const r = await this.d.github.call<{ id: number; owner?: { type?: string }; permissions?: { admin?: boolean } }>(`repos/${repo}`); if (r.status !== 200) throw new Error(why(r))
    if (this.kept.value.places[low(repo)] !== r.data.id) { this.kept.value.places[low(repo)] = r.data.id; this.kept.save() }
    return this.place = { repo, n: r.data.id, owned: r.data.owner?.type === 'Organization', admin: r.data.permissions?.admin === true, at: Date.now() }
  }
  /** GitHub's own answer about one person, asked again whenever something would be believed because of it. */
  async right(who: string, fresh = false): Promise<string> {
    const k = `${low(this.d.repo())} ${low(who)}`, had = this.rights.get(k); if (had && !fresh && Date.now() - had.at < 5 * MINUTE) return had.is
    const r = await this.d.github.call<{ permission?: string }>(`repos/${this.d.repo()}/collaborators/${encodeURIComponent(who)}/permission`); if (r.status !== 200 && r.status !== 404) throw new Error(why(r))
    const is = r.status === 200 && typeof r.data?.permission === 'string' ? r.data.permission : 'none'; this.rights.set(k, { is, at: Date.now() }); return is
  }

  /** People the organization file calls administrators, and GitHub does not. */
  private doubt: string[] = []
  private posts = ''; private busy: Promise<void> | null = null; private more = false
  /** After each look at the chat. Something new is taken in, and what was taken back is removed, without anyone pressing anything. */
  look(open: boolean): Promise<void> {
    this.open = open; if (this.busy) { this.more = true; return this.busy }
    return this.busy = (async () => { do { this.more = false; try { await this.turn(this.open); this.wrong = null } catch (e) { this.wrong = e as Error } } while (this.more) })().finally(() => { this.busy = null })
  }
  private open = false; private wrong: Error | null = null
  /** The same, for a click: it reads GitHub again first, and says so when it could not. */
  private async fresh() { await this.d.team.look(); await this.look(true); if (this.wrong) throw this.wrong; if (this.d.team.view().status !== 'ready' || this.d.team.view().offline) throw new Error(NO_NET) }
  private async turn(open: boolean): Promise<void> {
    const repo = this.d.repo(); if (!repo) return
    if (!open) { this.empty(); this.state.clear(); this.swap = null; this.doubt = []; this.posts = ''; return this.show() }
    const posts = this.d.team.posts(), sign = JSON.stringify([repo, this.d.me(), posts.map((p) => p.id), this.d.org()?.people.map((p) => [p.login, p.admin]), this.d.team.computers().map((p) => p.keys.length)]); if (sign === this.posts && this.place.repo === repo && Date.now() - this.place.at < 5 * MINUTE) return this.show()
    const { owned } = await this.where(sign !== this.posts); if (owned) { this.state = await this.fold(posts); this.swap = await this.passing(posts); await this.settle() } else { this.state.clear(); this.swap = null }
    this.doubt = []; if (owned) for (const p of this.d.org()?.people ?? []) if (p.admin && p.login && await this.right(p.login) === 'write') this.doubt.push(p.name)
    if (this.d.repo() === repo) this.posts = sign; this.show()
  }
  /** What stands now, for each connection, from what administrators posted. Everyone else's words are passed over, and so is anything old that comes round again. */
  private async fold(posts: Post[]): Promise<Map<string, Now>> {
    const n = this.number(), out = new Map<string, Now>(), all = posts.flatMap((p) => { const r = read(p.body, p.login); return r ? [r] : [] }), of = (r: Read) => ('head' in r ? r.head.v : r.stop.v)
    for (const r of all.sort((a, b) => of(a) - of(b))) {
      const h = 'head' in r ? r.head : r.stop, was = out.get(h.c); if (h.org !== n || !this.named(r.by) || await this.right(r.by) !== 'admin') continue
      if (was && h.v <= was.last) continue
      if ('head' in r) { const had = new Set(was && was.give.head.made === r.head.made ? [...was.had, low(was.give.by)] : []); for (const l of r.lines) had.add(low(l.login)); out.set(h.c, { give: r, out: new Set(r.head.not.map(low)), ended: false, last: h.v, had }) }
      else if (was) { if (r.stop.out) for (const l of r.stop.out) was.out.add(low(l)); else was.ended = true; was.last = h.v }
    }
    return out
  }
  private swap: { from: string; to: string; v: number } | null = null
  /** The last word about a swap, from somebody who runs the organization now. */
  private async passing(posts: Post[]) {
    const n = this.number(); let last: z.infer<typeof Note> | null = null
    for (const p of posts) { const x = noteOf(p.body); if (x && x.org === n && x.v > (last?.v ?? 0) && this.named(p.login) && await this.right(p.login) === 'admin') last = x }
    return last?.state === 'open' ? { from: last.from, to: last.to, v: last.v } : null
  }
  private top = (c: string) => this.state.get(c)?.last ?? 0
  private chosen(x: Now, who: string) { return !x.ended && !x.out.has(low(who)) && (x.give.head.all || same(x.give.by, who) || x.give.head.to.some((l) => same(l, who))) }

  /** Brings this computer in line with what stands. */
  private async settle(): Promise<void> {
    const own = this.own, me = this.d.me(), { seen } = this.kept.value
    for (const [c, x] of this.state) {
      const g = x.give, slot = this.slot(c); if (x.last < (seen[slot] ?? 0)) continue // Something older has come round again. What is here stays as it is.
      if (x.last > (seen[slot] ?? 0)) { seen[slot] = x.last; this.kept.save() }
      const here = this.version(c), line = !!own && g.lines.some((l) => l.pub === b64(own.publicKey) && same(l.login, me))
      if (!this.chosen(x, me) || !line) { if (here) this.drop(c); continue }
      if (!own || here === g.head.v || this.holds(c)) continue
      // Asked of GitHub at this moment, not remembered: a key is taken in only from somebody who runs the organization now
      const keys = this.d.team.computers().find((p) => same(p.login, g.by))?.keys ?? []; if (!keys.some((k) => k.pub === g.from) || await this.right(g.by, true) !== 'admin') continue
      const inside = unwrap(g, own); if (!inside) continue
      try {
        if (g.head.kind === FILE) { this.d.google.accept(inside.key); this.kept.value.file = { org: this.number(), v: g.head.v }; this.kept.save(); this.d.changed() }
        else { this.d.connections.receive(c, { ...inside, kind: g.head.kind, name: g.head.name }, { org: this.number(), v: g.head.v, by: this.name(g.by) }); void this.d.connections.again(c).catch(() => {}) }
      } catch { /* Something in it is not allowed here, such as an address on somebody's own network. It is never used. */ }
    }
  }
  /** Which version is on this computer, or 0. */
  private version(c: string): number { const n = this.number(), at = c === FILE_ID ? (this.d.google.file() ? this.kept.value.file : null) : this.d.connections.received(c); return at && at.org === n ? at.v : 0 }
  private drop(c: string) { if (c === FILE_ID) { this.d.google.dismiss(); this.kept.value.file = null; this.kept.save(); this.d.changed() } else this.d.connections.withdraw(c) }
  /** GitHub no longer lets this person in. What the organization shared goes from this computer. It comes back by itself if they do. */
  private empty() { const n = this.number(); if (!n) return; for (const c of this.d.connections.given(n)) this.drop(c); if (this.kept.value.file?.org === n) this.drop(FILE_ID) }
  /** A file somebody chose on this computer is their own from then on. */
  ownFile(): void { this.kept.value.file = null; this.kept.save() }
  /** The Knowledge Base has a new address on GitHub, and is the same one. */
  moved(from: string, to: string): void { const { places } = this.kept.value; if (places[low(from)]) { places[low(to)] = places[low(from)]!; this.kept.save() } }

  view = (): SharedView => this.last
  private show() { const v = this.see(), s = JSON.stringify(v); this.last = v; if (s !== this.shown) { this.shown = s; this.d.changed() } }
  private see(): SharedView {
    const { repo, owned, admin } = this.place, own = this.own, me = this.d.me(), code = own ? codeOf(b64(own.publicKey)) : ''; if (!repo || repo !== this.d.repo()) return { ...NOTHING, code }
    const machines = this.d.team.computers(), standing = [...this.state].filter(([, x]) => !x.ended)
    const waiting = standing.flatMap(([c, x]) => (this.chosen(x, me) && !same(x.give.by, me) && !this.version(c) && !this.holds(c) ? [{ id: c, name: x.give.head.name, by: this.name(x.give.by) }] : []))
    if (!admin) return { ...NOTHING, can: owned ? 'no' : 'person', waiting, code, doubt: this.doubt }
    const mine = (c: string, x: Now) => same(x.give.by, me) && this.holds(c)
    const items = standing.map(([c, x]) => ({ id: c, name: x.give.head.name, kind: x.give.head.kind, by: { login: x.give.by, name: this.name(x.give.by) }, all: x.give.head.all, to: x.give.head.to.filter((l) => !x.out.has(low(l))), not: x.give.head.all ? [...x.out].map((l) => this.login(l)) : [], has: [...new Set(x.give.lines.map((l) => l.login))].filter((l) => this.chosen(x, l)), mine: mine(c, x), had: x.give.head.kind === FILE ? [] : [...x.had].filter((l) => !this.chosen(x, l) && !same(l, x.give.by)).map((l) => this.login(l)) }))
    const people = machines.filter((p) => p.keys.length).map((p) => ({ login: p.login, name: this.name(p.login), computers: p.keys.filter((k) => !own || k.pub !== b64(own.publicKey)).map(({ pub, at }) => ({ pub, at, code: codeOf(pub) })) }))
    const asks = people.flatMap((p) => { const got = new Set(standing.flatMap(([, x]) => x.give.lines.filter((l) => same(l.login, p.login)).map((l) => l.pub)))
      return p.computers.flatMap(({ pub, at, code }) => { const wants = standing.filter(([c, x]) => mine(c, x) && this.chosen(x, p.login) && !x.give.lines.some((l) => l.pub === pub)).map(([id, x]) => ({ id, name: x.give.head.name })); return wants.length ? [{ login: p.login, name: p.name, pub, code, at, again: same(p.login, me) || [...got].some((k) => k !== pub), items: wants }] : [] }) })
    return { can: owned ? 'yes' : 'person', items, asks, people: people.filter((p) => !same(p.login, me)), waiting, google: this.holds(FILE_ID) && !standing.some(([c]) => c === FILE_ID), code, doubt: this.doubt, swap: this.swap && { from: { login: this.swap.from, name: this.name(this.swap.from) }, to: { login: this.swap.to, name: this.name(this.swap.to) } } }
  }
  private holds(c: string) { return c === FILE_ID ? !!this.d.google.file() && !this.kept.value.file : this.d.connections.held(c) }
  /** Whether other people rely on a connection of this person's. */
  gives(c: string) { const x = this.state.get(c); return !!x && !x.ended && same(x.give.by, this.d.me()) }

  // What an administrator does, always from a click
  /** Everything that has to be true before a key may leave this computer. */
  private async may(): Promise<Map<string, string>> {
    const at = await this.where(true).catch(() => { throw new Error(NO_NET) }), chat = `${at.repo}-chat`, me = this.d.me()
    if (!at.admin) throw new Error('Only an administrator can share a connection. GitHub decides who is one.')
    if (!at.owned) throw new Error('One person\u2019s own GitHub account holds this Knowledge Base, and there everyone who is invited can change what others post. Move it to a GitHub organization first, and connections can be shared safely.')
    if (!this.named(me)) throw new Error('The organization file does not name you as an administrator yet. Approve that change first.')
    // Someone who can change other people's posts could put their own computer in a colleague's place
    const r = await this.d.github.all<{ login: string; role_name?: string; permissions?: { admin?: boolean; push?: boolean } }>(`repos/${chat}/collaborators?affiliation=all`)
    if (r.status !== 200) throw new Error('GitHub did not say who can change messages in the team chat, so nothing was shared. It only tells members of your organization there. An owner can add you on GitHub, under People.')
    const strong = r.data.filter((p) => !p.permissions?.admin && (p.permissions?.push || !['read', 'triage'].includes(p.role_name ?? 'read')))
    if (strong.length) throw new Error(`On GitHub, ${strong.slice(0, 3).map((p) => this.name(p.login)).join(', ')} can change what others post in the team chat, so nothing was shared. An owner can set their role in ${chat} to Triage there. If your organization gives every member Write, set its base permission to Read.`)
    await this.fresh(); return new Map(r.data.map((p) => [low(p.login), p.login]))
  }
  /** Which computers a new copy is locked for: those already approved that still belong, and those just approved. */
  private lines(c: string, x: Now | undefined, inside: Map<string, string>, fits: (who: string) => boolean, plus: { login: string; pub: string }[]) {
    const has = (l: { login: string; pub: string }) => inside.has(low(l.login)) && this.d.team.computers().some((p) => same(p.login, l.login) && p.keys.some((k) => k.pub === l.pub)), out = new Map<string, { login: string; pub: string }>()
    for (const l of plus) if (!has(l)) throw new Error(`Something changed about ${this.name(l.login)}\u2019s computer just now, so nothing was shared. Look again, and check with them.`)
    for (const l of [...(x && !x.ended ? x.give.lines : []), ...plus]) if (has(l) && fits(l.login)) out.set(l.pub, { login: l.login, pub: l.pub })
    return [...out.values()]
  }
  private what(c: string): Lent | { kind: typeof FILE; name: string; url: string; header: string; key: string } {
    if (c !== FILE_ID) return this.d.connections.lend(c)
    const key = this.holds(c) ? this.d.google.file() : null; if (!key) throw new Error('The file from Google is not on this computer. Whoever added it can share it.'); return { kind: FILE, name: 'Google sign-in', url: '', header: '', key }
  }
  private async put(jobs: { c: string; body: (v: number) => string }[]) {
    const made = jobs.map(({ c, body }) => { const v = Math.max(Date.now(), this.top(c) + 1, (this.kept.value.seen[this.slot(c)] ?? 0) + 1); return { c, v, text: body(v) } })
    await this.d.team.leave(made.map((m) => m.text)); await this.look(true)
    if (made.some((m) => this.top(m.c) !== m.v)) throw new Error('Another administrator changed this at the same moment. Look at it again.')
  }
  /** Who it goes to, with everyone it was stopped for left out. */
  private who(x: Now) { const h = x.give.head; return { to: h.to.filter((l) => !x.out.has(low(l))), not: h.all ? [...x.out] : [] } }
  private mine(c: string): Now { const x = this.state.get(c); if (!x || x.ended) throw new Error('That is not shared any more'); if (!same(x.give.by, this.d.me())) throw new Error(`${this.name(x.give.by)} shares this one. Only they have its key to give.`); return x }
  /** Shares a connection, or changes who receives it. `computers` are exactly the ones this administrator was shown. */
  async set(p: { id: string; all: boolean; to: string[]; computers: { login: string; pub: string }[] }): Promise<void> {
    const inside = await this.may(), own = this.own, x = this.state.get(p.id), thing = this.what(p.id); if (!own) throw new Error('This computer could not read its chat key. Close the app and open it again.')
    if (x && !x.ended) this.mine(p.id); if (!p.all && !p.to.length) throw new Error('Choose who gets it first')
    const fits = (who: string) => p.all || p.to.some((l) => same(l, who)), to = this.lines(p.id, x, inside, fits, p.computers.filter((l) => fits(l.login)))
    await this.put([{ c: p.id, body: (v) => wrap({ org: this.number(), c: p.id, v, made: x && !x.ended ? x.give.head.made : v, name: thing.name, kind: thing.kind, all: p.all, to: p.all ? [] : p.to, not: [] }, thing, to, own) }])
  }
  /** One computer that asked, and the connections waiting for it. */
  async approve(p: { login: string; pub: string; ids: string[] }): Promise<void> {
    const inside = await this.may(), own = this.own; if (!own) throw new Error('This computer could not read its chat key. Close the app and open it again.')
    await this.put(p.ids.map((c) => { const x = this.mine(c), thing = this.what(c); if (!this.chosen(x, p.login)) throw new Error(`${this.name(p.login)} is not among the people chosen for ${thing.name}`); const to = this.lines(c, x, inside, (who) => this.chosen(x, who), [p]), h = x.give.head
      return { c, body: (v) => wrap({ ...h, v, name: thing.name, ...this.who(x) }, thing, to, own) } }))
  }
  /** Stops sharing with one person, or with everyone. It asks for no key, so any administrator can. */
  async stop(p: { id?: string; login?: string }): Promise<void> {
    const at = await this.where(true).catch(() => { throw new Error(NO_NET) }); if (!at.owned) return; if (!at.admin || !this.named(this.d.me())) throw new Error('Only an administrator can stop sharing. GitHub decides who is one.')
    await this.fresh(); const jobs = [...this.state].filter(([c, x]) => !x.ended && (p.id ? c === p.id : true) && (!p.login || x.give.head.all || x.give.head.to.some((l) => same(l, p.login!)) || x.give.lines.some((l) => same(l.login, p.login!)))).filter(([, x]) => !p.login || !x.out.has(low(p.login)))
    if (jobs.length) await this.put(jobs.map(([c]) => ({ c, body: (v) => halt({ org: at.n, c, v, out: p.login ? [p.login] : null }) })))
  }
  /** Puts a new key in place of one that somebody should no longer have. It goes to the same computers as before. */
  async replace(p: { id: string; key: string }): Promise<void> {
    const inside = await this.may(), x = this.mine(p.id), own = this.own; if (!own) throw new Error('This computer could not read its chat key. Close the app and open it again.'); await this.d.connections.rekey(p.id, p.key)
    const thing = this.what(p.id), to = this.lines(p.id, x, inside, (who) => this.chosen(x, who), []), h = x.give.head
    await this.put([{ c: p.id, body: (v) => wrap({ ...h, v, made: v, name: thing.name, ...this.who(x) }, thing, to, own) }])
  }

  // One administrator in place of another. Swaps decides when each of these may happen.
  again = (): Promise<void> => this.fresh()
  /** What still depends on somebody, and whether the other has its key. On the other's own computer, that means it is really there. */
  tied(from: string, to: string) { const here = same(to, this.d.me()); return [...this.state].filter(([, x]) => !x.ended && same(x.give.by, from)).map(([id, x]) => ({ id, name: x.give.head.name, ready: here ? this.version(id) === x.give.head.v : this.chosen(x, to) && x.give.lines.some((l) => same(l.login, to)) })) }
  /** Leaves word of it, where only administrators can write. */
  async note(p: { from: string; to: string; state: 'open' | 'over' }, first = false): Promise<void> {
    const at = await this.where(true).catch(() => { throw new Error(NO_NET) }); if (!at.admin || !at.owned) throw new Error('Only an administrator can do this. GitHub decides who is one.')
    if (!this.named(this.d.me())) throw new Error('The organization file does not name you as an administrator yet. Approve that change first.')
    const v = Math.max(Date.now(), (this.swap?.v ?? 0) + 1); await this.d.team.leave([`${SWAP} ${b64(new TextEncoder().encode(JSON.stringify(Note.parse({ org: at.n, v, ...p }))))}`]); await this.look(true)
    if (first && this.swap?.v !== v) throw new Error('Another administrator changed this at the same moment. Look at it again.')
  }
  /** Gives one person every key this administrator shares. */
  async hand(to: string, pubs: string[]): Promise<void> {
    const inside = await this.may(), own = this.own; if (!own) throw new Error('This computer could not read its chat key. Close the app and open it again.'); if (!pubs.length) throw new Error(`${this.name(to)} has no computer here yet`)
    const jobs = [...this.state].filter(([c, x]) => !x.ended && same(x.give.by, this.d.me()) && this.holds(c) && !(this.chosen(x, to) && pubs.every((pub) => x.give.lines.some((l) => l.pub === pub)))).map(([c, x]) => {
      const thing = this.what(c), h = x.give.head, who = this.who(x), lines = this.lines(c, x, inside, (l) => same(l, to) || this.chosen(x, l), pubs.map((pub) => ({ login: to, pub })))
      return { c, body: (v: number) => wrap({ ...h, v, name: thing.name, to: h.all || who.to.some((l) => same(l, to)) ? who.to : [...who.to, to], not: who.not.filter((l) => !same(l, to)) }, thing, lines, own) }
    })
    if (jobs.length) await this.put(jobs)
  }
  /** Shares in somebody else's place, with the keys that are already here. The same people keep the same connections. */
  async take(from: string): Promise<void> {
    const inside = await this.may(), own = this.own, me = this.d.me(); if (!own) throw new Error('This computer could not read its chat key. Close the app and open it again.')
    const all = [...this.state].filter(([c, x]) => !x.ended && same(x.give.by, from) && this.version(c) === x.give.head.v), back: (() => void)[] = []; if (!all.length) return
    try {
      const jobs = all.map(([c, x]) => {
        if (c === FILE_ID) { const was = this.kept.value.file; this.kept.value.file = null; this.kept.save(); back.push(() => { this.kept.value.file = was; this.kept.save() }) } else back.push(this.d.connections.adopt(c))
        // Whoever shared it until now has it already, on the computer it came from
        const thing = this.what(c), h = x.give.head, who = this.who(x), stays = inside.has(low(from)) && !x.out.has(low(from)), theirs = stays && this.d.team.computers().some((p) => same(p.login, from) && p.keys.some((k) => k.pub === x.give.from)) ? [{ login: this.login(from), pub: x.give.from }] : []
        const lines = this.lines(c, x, inside, (l) => same(l, from) || this.chosen(x, l), theirs).filter((l) => l.pub !== b64(own.publicKey)), to = [...who.to.filter((l) => !same(l, me)), ...(stays && !who.to.some((l) => same(l, from)) ? [this.login(from)] : [])]
        return { c, body: (v: number) => wrap({ ...h, v, name: thing.name, to: h.all ? [] : to, not: who.not }, thing, lines, own) }
      })
      await this.put(jobs)
    } catch (e) { for (const [i, [c]] of all.entries()) if (!this.gives(c)) back[i]?.(); this.d.changed(); throw e }
    this.d.changed()
  }
  /** The file from Google goes to everyone. Each computer is still said yes to, one at a time. A newer file goes to the same ones. */
  async file(): Promise<void> { const x = this.state.get(FILE_ID); if (!this.holds(FILE_ID)) return; if (x && !x.ended && !this.gives(FILE_ID)) return; await this.set({ id: FILE_ID, all: true, to: [], computers: [] }) }
}
