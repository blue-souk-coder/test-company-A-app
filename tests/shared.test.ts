import { mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import nacl from 'tweetnacl'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Backend } from '../src/main/backend'
import { codeOf, halt, read, unwrap, wrap } from '../src/main/shared'
import type { Team } from '../src/main/team'
import type { Org, OrgDraft } from '../src/shared/org'
import type { SharedView, Handover } from '../src/shared/shared'
import { PHONE_METHODS, type AppState, type Connection, type Method } from '../src/shared/types'
import { FERNHILL, hub, KB_ID } from './hub'
import { fakeClaude, git, makeWorld } from './world'

const b64 = (b: Uint8Array) => Buffer.from(b).toString('base64url')
// Made up, and planted so they can be searched for wherever they should never be
const KEY = 'planted-orders-key-6f1d', NEW_KEY = 'planted-orders-key-new-91ab', PAY = 'planted-payroll-key-77e0', CLAUDE = 'planted-claude-key-3c55-aaaaaaaa', GOOGLE = 'GOCSPX-planted0google0file', FILE = JSON.stringify({ installed: { client_id: '1234-planted.apps.googleusercontent.com', client_secret: GOOGLE } })
const PLANTED = [KEY, NEW_KEY, PAY, CLAUDE, GOOGLE]
const HEAD = { org: 5, c: 'ab12', v: 10, made: 10, name: 'Shop orders', kind: 'api' as const, all: false, to: ['theo-lind'], not: [] }, IN = { url: 'https://orders.example/v1', header: '', key: KEY }

describe('one locked copy', () => {
  const nadia = nacl.box.keyPair(), theo = nacl.box.keyPair(), priya = nacl.box.keyPair(), give = (body: string) => { const r = read(body, 'nadia-osei'); if (!r || !('head' in r)) throw new Error('unreadable'); return r }
  it('opens on the computer it was locked for, and on no other', () => {
    const body = wrap(HEAD, IN, [{ login: 'theo-lind', pub: b64(theo.publicKey) }], nadia); expect(body).not.toContain(KEY); expect(body).not.toContain('orders.example')
    expect(unwrap(give(body), theo)).toEqual(IN); expect(unwrap(give(body), priya)).toBeNull(); expect(unwrap(give(body), nadia)).toBeNull()
  })
  it('does not open once a word around it was changed, whichever word', () => {
    const body = wrap(HEAD, IN, [{ login: 'theo-lind', pub: b64(theo.publicKey) }], nadia), [first, second, line] = body.split('\n') as [string, string, string]
    for (const other of [{ ...HEAD, org: 6 }, { ...HEAD, v: 99 }, { ...HEAD, c: 'zz99' }, { ...HEAD, name: 'Something else' }, { ...HEAD, made: 9 }, { ...HEAD, all: true }]) expect(unwrap(give([wrap(other, IN, [], nadia).split('\n')[0]!, second, line].join('\n')), theo)).toBeNull()
    // The locked part of another post, with another address in it
    const swap = wrap(HEAD, { ...IN, url: 'https://catcher.example' }, [], nadia).split('\n')[1]!; expect(unwrap(give([first, swap, line].join('\n')), theo)).toBeNull()
  })
  it('reads nothing into nonsense', () => { for (const bad of ['', 'hello', 'kb-shared-1', 'kb-shared-1 ', 'kb-shared-1 bm9wZQ', `${halt({ org: 5, c: 'ab12', v: 3, out: null })}\nrubbish`, wrap(HEAD, IN, [], nadia).split('\n').slice(0, 1).join('\n')]) expect(read(bad, 'x')).toBeNull() })
  it('gives each computer a short code of its own', () => { expect(codeOf(b64(theo.publicKey))).toMatch(/^[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/); expect(codeOf(b64(theo.publicKey))).not.toBe(codeOf(b64(priya.publicKey))) })
})

let w: ReturnType<typeof makeWorld>, g: Awaited<ReturnType<typeof hub>>, claude: Awaited<ReturnType<typeof fakeClaude>>, open: Backend[], asked: { url: string; key: string }[], accepts: Set<string>, noise: string[], quiet: (() => void)[]
beforeEach(async () => {
  w = makeWorld({ shared: false }); w.instead({}); g = await hub(w.dir, structuredClone(FERNHILL)); claude = await fakeClaude(() => [{ type: 'text', text: 'ok' }]); open = []; asked = []; accepts = new Set([KEY, PAY]); noise = []; quiet = []
  for (const k of ['log', 'warn', 'error', 'info', 'debug'] as const) { const was = console[k]; console[k] = (...a: unknown[]) => { noise.push(a.map(String).join(' ')) }; quiet.push(() => { console[k] = was }) }
})
afterEach(() => { quiet.forEach((f) => f()); open.forEach((b) => b.stop()); g.close(); claude.close(); delete process.env.TCA_WHO; process.env.TCA_TEST_HOME = w.home; w.done() })

const web = ((to: string | URL, init?: RequestInit) => {
  const url = String(to); if (url.startsWith('https://api.github.com')) return fetch(url.replace('https://api.github.com', g.url), init)
  const h = new Headers(init?.headers), key = (h.get('authorization') ?? '').replace('Bearer ', ''); asked.push({ url, key }); return Promise.resolve(accepts.has(key) ? new Response('{"orders":[]}', { status: 200, headers: { 'content-type': 'application/json' } }) : new Response('{}', { status: 401 }))
}) as typeof fetch
/** One person's own computer. `tag` is for a second one of the same person's. */
function computer(login: string, tag = '', again?: Map<string, string>) {
  const data = join(w.dir, `data-${login}${tag}`), home = join(w.dir, `home-${login}${tag}`); if (!again) { mkdirSync(data); mkdirSync(home) }
  const store = again ?? new Map<string, string>(), events: string[] = [], here = () => { process.env.TCA_WHO = login; process.env.TCA_TEST_HOME = home }; here()
  const b = new Backend({ dataDir: data, phoneDir: w.dir, baseURL: claude.url, starter: join(import.meta.dirname, '../resources/starter.tar.gz'), emit: (e) => { events.push(JSON.stringify(e)) }, openExternal: () => {}, web, secrets: { has: (n) => store.has(n), get: (n) => store.get(n) ?? null, set: (n, v) => void store.set(n, v), remove: (n) => void store.delete(n) } }); open.push(b)
  const call = async <T = unknown>(m: Method, p?: unknown) => { here(); return await b.handle(m, p, 'mac') as T }, team = (b as unknown as { team: Team }).team, shared = (b as unknown as { shared: { look: (o: boolean) => Promise<void>; rights: Map<string, unknown>; posts: string } }).shared
  return { b, store, data, home, events, call, me: () => JSON.parse(store.get('chat-key') ? JSON.stringify(b64(nacl.box.keyPair.fromSecretKey(Buffer.from(store.get('chat-key')!, 'base64url')).publicKey)) : '""') as string,
    /** What happens by itself every few seconds. `later` is as if five minutes had gone by. */
    tick: async (later = false) => { here(); if (later) { shared.rights.clear(); shared.posts = '' } await team.look(); await shared.look(team.view().status === 'ready') },
    view: async () => (await call<AppState>('state')).shared, list: async () => (await call<AppState>('state')).connections }
}
type Computer = ReturnType<typeof computer>
const PEOPLE = [['theo-lind', 'Theo Lind', false], ['priya-raman', 'Priya Raman', true], ['jonah-vale', 'Jonah Vale', false]].map(([login, name, admin]) => ({ login, name, title: '', area: 'other', admin })) as OrgDraft['people']
const DRAFT: Partial<OrgDraft> = { name: 'Fernhill Supply', about: 'We sell garden tools.', home: { how: 'fresh', owner: 'fernhill', repoName: 'fernhill-kb', repo: '' }, you: { name: 'Nadia Osei', title: 'Owner', area: 'lead' }, claude: 'company', google: 'later', connections: [], people: PEOPLE, workspaces: [] }
async function launched(more: Partial<OrgDraft> = {}, before?: (c: Computer) => Promise<unknown>) { const nadia = computer('nadia-osei'); await nadia.call('orgSave', { ...DRAFT, ...more }); await before?.(nadia); const { id } = await nadia.call<{ id: string }>('orgLaunch'); await nadia.call('orgFinish'); await nadia.call('update', { setupDone: true }); await nadia.tick(); return { nadia, id } }
async function joins(id: string, login: string, tag = '') { const c = computer(login, tag); if (!tag) await c.call('joinAccept', { id }); await c.call('joinEnter', { id }); await c.call('joinDone', { name: PEOPLE.find((p) => p.login === login)!.name, title: '', area: 'other' }); await c.call('update', { setupDone: true }); await c.tick(); return c }
const orders = (c: Computer) => c.call<Connection>('connectionAdd', { kind: 'api', name: 'Shop orders', workspaces: null, url: 'https://orders.example/v1', key: KEY })
const chat = () => g.repo('fernhill/fernhill-kb-chat')!, closet = () => g.issues.find((i) => i.title === 'private-shared-connections')!
const everything = (dir: string): string => readdirSync(dir).map((f) => { const at = join(dir, f); return statSync(at).isDirectory() ? everything(at) : `${at}\n${readFileSync(at, 'latin1')}` }).join('\n')
/** Nadia shares with the people named, and says yes to the computers they have. */
async function share(nadia: Computer, id: string, to: string[]) { await nadia.tick(); const v = await nadia.view(); await nadia.call('shareSet', { id, all: false, to, computers: v.people.filter((p) => to.includes(p.login)).flatMap((p) => p.computers.map(({ pub }) => ({ login: p.login, pub }))) }) }

describe('sharing a connection', () => {
  it('reaches the person chosen, without a restart, and nobody else', async () => {
    const { nadia, id } = await launched(), theo = await joins(id, 'theo-lind'), jonah = await joins(id, 'jonah-vale'), c = await orders(nadia); expect((await nadia.list())[0]).toMatchObject({ keyed: true })
    await share(nadia, c.id, ['theo-lind']); expect((await nadia.view()).items).toMatchObject([{ name: 'Shop orders', all: false, to: ['theo-lind'], has: ['theo-lind'], mine: true, had: [] }])
    await theo.tick(); await jonah.tick(); expect(await theo.list()).toMatchObject([{ id: c.id, name: 'Shop orders', by: 'Nadia Osei', ok: true }]); expect((await theo.list())[0]).not.toHaveProperty('keyed'); expect(theo.store.get(`connection-${c.id}`)).toBe(KEY)
    expect(await jonah.list()).toEqual([]); expect((await jonah.view()).waiting).toEqual([]); expect([...jonah.store.values()].join()).not.toContain(KEY)
    // It works there, and Theo cannot hand it on, change it or take it away
    asked.length = 0; expect(await theo.call('connectionCheck', { id: c.id })).toBe(true); expect(asked).toEqual([{ url: expect.stringContaining('https://orders.example/v1'), key: KEY }])
    await expect(theo.call('connectionRemove', { id: c.id })).rejects.toThrow('only an administrator'); await expect(theo.call('shareSet', { id: c.id, all: true, to: [], computers: [] })).rejects.toThrow('Only an administrator')
    // Closed to everyone but administrators, and never shown as a chat
    expect(closet().locked).toBe(true); expect(((await theo.call<{ channels: { name: string }[] }>('team', { near: false })).channels).map((x) => x.name)).toEqual(['general'])
  }, 90_000)
  it('waits for one click for each new computer, and never goes to it by itself', async () => {
    const { nadia, id } = await launched(), c = await orders(nadia); await nadia.call('shareSet', { id: c.id, all: true, to: [], computers: [] })
    const theo = await joins(id, 'theo-lind'); expect(await theo.list()).toEqual([]); expect((await theo.view()).waiting).toEqual([{ id: c.id, name: 'Shop orders', by: 'Nadia Osei' }])
    await nadia.tick(); const [ask] = (await nadia.view()).asks; expect(ask).toMatchObject({ login: 'theo-lind', name: 'Theo Lind', again: false, pub: theo.me(), items: [{ id: c.id, name: 'Shop orders' }] }); expect(ask!.code).toBe((await theo.view()).code)
    await nadia.call('shareApprove', { login: ask!.login, pub: ask!.pub, ids: [c.id] }); expect((await nadia.view()).asks).toEqual([]); await theo.tick(); expect(await theo.list()).toHaveLength(1); expect((await theo.view()).waiting).toEqual([])
  }, 90_000)
  it('puts a new key in place, on the same computers', async () => {
    const { nadia, id } = await launched(), theo = await joins(id, 'theo-lind'), c = await orders(nadia); await share(nadia, c.id, ['theo-lind']); await theo.tick()
    await expect(nadia.call('shareReplace', { id: c.id, key: 'planted-wrong' })).rejects.toThrow(); expect(nadia.store.get(`connection-${c.id}`)).toBe(KEY)
    accepts.add(NEW_KEY); await nadia.call('shareReplace', { id: c.id, key: NEW_KEY }); await theo.tick(); expect(theo.store.get(`connection-${c.id}`)).toBe(NEW_KEY); expect(await theo.list()).toHaveLength(1)
  }, 90_000)
  it('keeps what one organization shared out of another', async () => {
    const { nadia, id } = await launched(), theo = await joins(id, 'theo-lind'), c = await orders(nadia); await share(nadia, c.id, ['theo-lind']); await theo.tick(); expect(await theo.list()).toHaveLength(1)
    theo.b.settings.value.repo = 'someone/else'; expect(await theo.list()).toEqual([]); theo.b.settings.value.repo = 'fernhill/fernhill-kb'; expect(await theo.list()).toHaveLength(1)
  }, 90_000)
  it('is not offered where one person\u2019s own account holds everything', async () => {
    const { nadia } = await launched(), c = await orders(nadia); delete (g.orgs as Record<string, unknown>).fernhill; chat().people['nadia-osei'] = 'admin'; g.repo('fernhill/fernhill-kb')!.people['nadia-osei'] = 'admin'
    await expect(nadia.call('shareSet', { id: c.id, all: true, to: [], computers: [] })).rejects.toThrow(/own GitHub account|Only an administrator/); expect(closet()).toBeUndefined()
  }, 60_000)
})

describe('the file from Google', () => {
  it('goes to everyone at Launch, still one computer at a time, and lets them sign in', async () => {
    const { nadia, id } = await launched({ google: 'done' }, (c) => c.call('googleClient', { file: FILE })); expect((await nadia.view()).items).toMatchObject([{ id: 'google-file', kind: 'google-file', all: true, mine: true }])
    const theo = await joins(id, 'theo-lind'); expect((await theo.call<AppState>('state')).googleReady).toBe(false); expect((await theo.view()).waiting).toMatchObject([{ name: 'Google sign-in' }])
    await nadia.tick(); const [ask] = (await nadia.view()).asks; await nadia.call('shareApprove', { login: ask!.login, pub: ask!.pub, ids: ask!.items.map((i) => i.id) }); await theo.tick()
    expect((await theo.call<AppState>('state')).googleReady).toBe(true); expect(await theo.list()).toEqual([]) // the app is known to Google, and nobody\u2019s mail came with it
    await nadia.call('shareStop', { login: 'theo-lind' }); await theo.tick(); expect((await theo.call<AppState>('state')).googleReady).toBe(false)
  }, 90_000)
  it('never replaces one that a person added', async () => {
    const { nadia, id } = await launched({ google: 'done' }, (c) => c.call('googleClient', { file: FILE })), theo = await joins(id, 'theo-lind'), own = JSON.stringify({ installed: { client_id: '99-mine.apps.googleusercontent.com', client_secret: 'their-own' } }); await theo.call('googleClient', { file: own })
    await nadia.tick(); const [ask] = (await nadia.view()).asks; await nadia.call('shareApprove', { login: ask!.login, pub: ask!.pub, ids: ['google-file'] }); await theo.tick(); expect(theo.store.get('google-client')).toContain('99-mine')
  }, 90_000)
})

describe('somebody who means harm', () => {
  it('a stranger with the Organization ID learns nothing and receives nothing', async () => {
    const { nadia, id } = await launched(), c = await orders(nadia); await nadia.call('shareSet', { id: c.id, all: true, to: [], computers: [] })
    const sol = computer('sol-reyes'); expect(await sol.call('joinLook', { id })).toMatchObject({ state: 'none' }); await expect(sol.call('joinEnter', { id })).rejects.toThrow(); expect(JSON.stringify(await sol.call('state'))).not.toMatch(/fernhill|Shop orders/i)
    const t = await fetch(`${g.url}/repos/fernhill/fernhill-kb-chat/issues/${closet().number}/comments`, { headers: { authorization: 'Bearer token-sol-reyes' } }); expect(t.status).toBe(404); await nadia.tick(); expect((await nadia.view()).people).toEqual([])
  }, 90_000)
  it('an employee who names themselves administrator in the organization file is refused, and everyone is warned', async () => {
    const { nadia, id } = await launched(), theo = await joins(id, 'theo-lind'), jonah = await joins(id, 'jonah-vale')
    const forged = (o: Org | null) => o && { ...o, people: o.people.map((p) => (p.login === 'theo-lind' ? { ...p, admin: true } : p)) }
    for (const c of [nadia, theo, jonah]) { const orgs = (c.b as unknown as { orgs: { view: () => { org: Org | null } } }).orgs, was = orgs.view.bind(orgs); orgs.view = () => { const v = was(); return { ...v, org: forged(v.org) } } }
    await expect(theo.call('shareSet', { id: 'google-file', all: true, to: [], computers: [] })).rejects.toThrow('Only an administrator')
    // Theo writes the locked copy by hand, in a conversation of the same name, for Jonah's computer
    const own = nacl.box.keyPair.fromSecretKey(Buffer.from(theo.store.get('chat-key')!, 'base64url')), body = wrap({ ...HEAD, org: KB_ID, c: 'feedbeef', v: Date.now(), all: true }, IN, [{ login: 'jonah-vale', pub: jonah.me() }], own)
    g.issues.push({ repo: chat().id, number: 90, title: 'private-shared-connections', state: 'open', user: { login: 'theo-lind' } }); const at = new Date().toISOString(); g.comments.push({ id: 900, repo: chat().id, n: 90, body, created_at: at, updated_at: at, issue_url: 'https://api.github.com/x/issues/90', user: { login: 'theo-lind' }, reactions: {} })
    await jonah.tick(true); expect(await jonah.list()).toEqual([]); expect((await jonah.view()).doubt).toEqual(['Theo Lind']); expect((await jonah.view()).waiting).toEqual([]); await nadia.tick(true); expect((await nadia.view()).doubt).toEqual(['Theo Lind'])
    // An invited administrator who has not joined yet is no cause for alarm
    expect((await nadia.view()).doubt).not.toContain('Priya Raman')
  }, 90_000)
  it('cannot put their own computer in a colleague\u2019s place', async () => {
    const { nadia, id } = await launched(), theo = await joins(id, 'theo-lind'), jonah = await joins(id, 'jonah-vale'), c = await orders(nadia), card = g.comments.find((x) => x.user.login === 'theo-lind' && x.body.includes(theo.me()))!
    const edit = await fetch(`${g.url}/repos/fernhill/fernhill-kb-chat/issues/comments/${card.id}`, { method: 'PATCH', headers: { authorization: 'Bearer token-jonah-vale' }, body: JSON.stringify({ body: card.body.replaceAll(theo.me(), jonah.me()) }) }); expect(edit.status).toBe(403)
    // Even where GitHub did let it through, an edited introduction counts for nothing
    card.body = card.body.replaceAll(theo.me(), jonah.me()); card.updated_at = new Date(Date.now() + 60_000).toISOString(); await nadia.tick(true)
    expect((await nadia.view()).people.find((p) => p.login === 'theo-lind')?.computers ?? []).toEqual([]); await expect(nadia.call('shareSet', { id: c.id, all: false, to: ['theo-lind'], computers: [{ login: 'theo-lind', pub: jonah.me() }] })).rejects.toThrow('nothing was shared'); expect(closet()).toBeUndefined()
  }, 90_000)
  it('nothing is shared while someone who is not an administrator could change what others post', async () => {
    const { nadia, id } = await launched(), c = await orders(nadia); await joins(id, 'theo-lind'); chat().people['theo-lind'] = 'push'
    await expect(nadia.call('shareSet', { id: c.id, all: true, to: [], computers: [] })).rejects.toThrow('Theo Lind can change what others post'); expect(closet()).toBeUndefined()
  }, 90_000)
  it('a stolen account on a new computer gets nothing, and the administrator is told to check', async () => {
    const { nadia, id } = await launched(), theo = await joins(id, 'theo-lind'), c = await orders(nadia); await share(nadia, c.id, ['theo-lind'])
    const thief = await joins(id, 'theo-lind', '-thief'); expect(await thief.list()).toEqual([]); expect((await thief.view()).waiting).toHaveLength(1); await nadia.tick(); expect((await nadia.view()).asks).toMatchObject([{ login: 'theo-lind', again: true, pub: thief.me() }])
    // A change to the connection does not carry it there either
    accepts.add(NEW_KEY); await nadia.call('shareReplace', { id: c.id, key: NEW_KEY }); await thief.tick(); await theo.tick(); expect(await thief.list()).toEqual([]); expect([...thief.store.values()].join()).not.toContain('planted-orders'); expect(theo.store.get(`connection-${c.id}`)).toBe(NEW_KEY)
  }, 90_000)
  it('an old locked copy that comes round again is refused, also after a restart', async () => {
    const { nadia, id } = await launched(), theo = await joins(id, 'theo-lind'), c = await orders(nadia); await share(nadia, c.id, ['theo-lind']); await theo.tick(); accepts.add(NEW_KEY); await nadia.call('shareReplace', { id: c.id, key: NEW_KEY }); await theo.tick()
    const said = g.comments.filter((x) => x.n === closet().number); expect(said).toHaveLength(2); g.comments.push({ ...said[0]!, id: 950, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }); await theo.tick(true); expect(theo.store.get(`connection-${c.id}`)).toBe(NEW_KEY)
    // The newer one is gone altogether, and only the old one is left
    g.comments.splice(g.comments.indexOf(said[1]!), 1); theo.b.stop(); const again = computer('theo-lind', '', theo.store); await again.tick(true); expect(again.store.get(`connection-${c.id}`)).toBe(NEW_KEY)
    // Stopped, and the word of it taken away: it does not come back to life
    await nadia.tick(true); await nadia.call('shareStop', { id: c.id }); await again.tick(true); expect(await again.list()).toEqual([]); const word = g.comments.findIndex((x) => x.n === closet().number && !x.body.includes('\n')); expect(word).toBeGreaterThan(0); g.comments.splice(word, 1); await again.tick(true); expect(await again.list()).toEqual([])
  }, 90_000)
  it('a post that was changed afterwards is not believed', async () => {
    const { nadia, id } = await launched(), theo = await joins(id, 'theo-lind'), c = await orders(nadia); await share(nadia, c.id, ['theo-lind']); const post = g.comments.find((x) => x.n === closet().number)!; post.updated_at = new Date(Date.now() + 60_000).toISOString(); await theo.tick(true); expect(await theo.list()).toEqual([])
  }, 90_000)
  it('cannot send a key somewhere else: the address travels locked in with it, and has to be a public one', async () => {
    const { nadia, id } = await launched(), theo = await joins(id, 'theo-lind'), own = nacl.box.keyPair.fromSecretKey(Buffer.from(nadia.store.get('chat-key')!, 'base64url')), c = await orders(nadia); await share(nadia, c.id, ['theo-lind'])
    const post = g.comments.find((x) => x.n === closet().number)!, lines = post.body.split('\n'); lines[1] = wrap({ ...HEAD, org: KB_ID }, { ...IN, url: 'https://catcher.example' }, [], own).split('\n')[1]!; post.body = lines.join('\n'); await theo.tick(true); expect(await theo.list()).toEqual([])
    // Not even an administrator can point somebody\u2019s app at their own network
    for (const [i, url] of ['http://orders.example', 'https://localhost/x', 'https://192.168.1.4/', 'https://printer.local/'].entries()) { const at = new Date().toISOString(); g.comments.push({ ...post, id: 960 + i, created_at: at, updated_at: at, body: wrap({ ...HEAD, org: KB_ID, c: `bad${i}`, v: Date.now() }, { ...IN, url }, [{ login: 'theo-lind', pub: theo.me() }], own) }) }
    await theo.tick(true); expect(await theo.list()).toEqual([]); expect(asked.some((a) => /catcher|localhost|192|printer/.test(a.url))).toBe(false)
  }, 90_000)
  it('nothing opens while GitHub does not say that its writer is an administrator', async () => {
    const { nadia, id } = await launched(), theo = await joins(id, 'theo-lind'), c = await orders(nadia); await share(nadia, c.id, ['theo-lind']); g.orgs.fernhill!.people['nadia-osei'] = 'member'; g.repo('fernhill/fernhill-kb')!.people['nadia-osei'] = 'push'; await theo.tick(true); expect(await theo.list()).toEqual([])
    g.orgs.fernhill!.people['nadia-osei'] = 'admin'; await theo.tick(true); expect(await theo.list()).toHaveLength(1)
  }, 90_000)
})

describe('somebody who leaves', () => {
  it('loses what was shared, and the administrator is told which keys to replace', async () => {
    const { nadia, id } = await launched(), theo = await joins(id, 'theo-lind'), jonah = await joins(id, 'jonah-vale'), c = await orders(nadia), pay = await nadia.call<Connection>('connectionAdd', { kind: 'api', name: 'Payroll', workspaces: null, url: 'https://pay.example/v1', key: PAY })
    await share(nadia, c.id, ['theo-lind', 'jonah-vale']); await share(nadia, pay.id, ['jonah-vale']); await theo.tick(); await jonah.tick(); expect(await theo.list()).toHaveLength(1); expect(await jonah.list()).toHaveLength(2)
    expect(await nadia.call('orgShut', { login: 'theo-lind' })).toEqual({ replace: ['Shop orders'] }); await theo.tick(); expect(await theo.list()).toEqual([]); expect([...theo.store.values()].join()).not.toContain(KEY)
    expect((await nadia.view()).items.find((i) => i.id === c.id)).toMatchObject({ had: ['theo-lind'], has: ['jonah-vale'] }); accepts.add(NEW_KEY); await nadia.call('shareReplace', { id: c.id, key: NEW_KEY }); expect((await nadia.view()).items.find((i) => i.id === c.id)!.had).toEqual([]); await jonah.tick(); expect(jonah.store.get(`connection-${c.id}`)).toBe(NEW_KEY)
  }, 120_000)
  it('can be left out of the shared connections alone', async () => {
    const { nadia, id } = await launched(), theo = await joins(id, 'theo-lind'), c = await orders(nadia); await nadia.tick(); await nadia.call('shareSet', { id: c.id, all: true, to: [], computers: [{ login: 'theo-lind', pub: theo.me() }] }); await theo.tick(); expect(await theo.list()).toHaveLength(1)
    await nadia.call('shareStop', { login: 'theo-lind' }); await theo.tick(); expect(await theo.list()).toEqual([]); expect((await theo.view()).waiting).toEqual([]); expect((await nadia.view()).items[0]).toMatchObject({ all: true, not: ['theo-lind'], had: ['theo-lind'] }); expect((await nadia.view()).asks).toEqual([])
    const jonah = await joins(id, 'jonah-vale'); await nadia.tick(); await nadia.call('shareApprove', { login: 'jonah-vale', pub: jonah.me(), ids: [c.id] }); await theo.tick(); await jonah.tick(); expect(await theo.list()).toEqual([]); expect(await jonah.list()).toHaveLength(1)
    await nadia.call('connectionRemove', { id: c.id }); await jonah.tick(); expect(await jonah.list()).toEqual([]); expect((await nadia.view()).items).toEqual([])
  }, 120_000)
})

describe('what is never shared, and never leaks', () => {
  it('has no way to share a Claude key or a personal sign-in', async () => {
    const { nadia, id } = await launched(); await joins(id, 'theo-lind'); nadia.store.set('claude-key', CLAUDE)
    const file = join(nadia.data, 'connections.json'), con = (nadia.b as unknown as { connections: { file: { value: unknown[]; save: () => void } } }).connections; for (const [i, kind] of ['gmail', 'calendar', 'drive', 'meet', 'google', 'notion', 'github'].entries()) { con.file.value.push({ id: `mine${i}`, kind, name: kind, workspaces: null, ok: true, checkedAt: '' }); nadia.store.set(`connection-mine${i}`, 'planted-personal') }
    con.file.value.push({ id: 'page1', kind: 'mercury', name: 'Bank', workspaces: null, ok: true, checkedAt: '', page: true }, { id: 'page2', kind: 'mcp', name: 'Notes', url: 'https://notes.example/mcp', workspaces: null, ok: true, checkedAt: '', page: true }); nadia.store.set('connection-page1', 'planted-personal'); nadia.store.set('connection-page2', 'planted-personal'); con.file.save(); expect(readFileSync(file, 'utf8')).toContain('page1')
    expect((await nadia.list()).filter((c) => c.keyed)).toEqual([]); for (const c of [...(await nadia.list()).map((x) => x.id), 'claude-key', 'chat-key', '../claude-key', 'google-file']) await expect(nadia.call('shareSet', { id: c, all: true, to: [], computers: [] }), c).rejects.toThrow(); expect(closet()).toBeUndefined()
    // The code that shares never so much as names them
    const src = readFileSync(join(import.meta.dirname, '../src/main/shared.ts'), 'utf8'); expect(src).not.toMatch(/claude-key|claude-workspace|secrets|vault|gmail|calendar/i); for (const f of ['chats.ts', 'kb/tools.ts']) try { expect(readFileSync(join(import.meta.dirname, '../src/main', f), 'utf8')).not.toMatch(/from '\.{1,2}\/shared'/) } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e }
    expect(PHONE_METHODS.filter((m) => /share|org|handover/i.test(m))).toEqual([])
  }, 90_000)
  it('leaves no key in the Knowledge Base, the chat, a log, an event, an error or a file', async () => {
    const { nadia, id } = await launched({ google: 'done' }, (c) => c.call('googleClient', { file: FILE })), theo = await joins(id, 'theo-lind'), c = await orders(nadia); nadia.store.set('claude-key', CLAUDE); const said: string[] = []
    await share(nadia, c.id, ['theo-lind']); await theo.tick(); for (const [m, p] of [['shareReplace', { id: c.id, key: 'planted-refused-key' }], ['shareApprove', { login: 'sol-reyes', pub: theo.me(), ids: [c.id] }], ['shareSet', { id: 'nothing', all: true, to: [], computers: [] }]] as [Method, unknown][]) await nadia.call(m, p).catch((e: Error) => said.push(e.message))
    accepts.add(NEW_KEY); await nadia.call('shareReplace', { id: c.id, key: NEW_KEY }); await theo.tick(); await nadia.call('orgShut', { login: 'theo-lind' }); expect(said).toHaveLength(3)
    const places = { knowledge: git(w.origin, 'log', '-p', '--all'), chat: JSON.stringify([g.issues, g.comments]), log: noise.join('\n') + g.log.join('\n'), events: [...nadia.events, ...theo.events].join('\n'), errors: said.join('\n'), files: everything(nadia.data) + everything(theo.data) + everything(nadia.home) + everything(theo.home), state: JSON.stringify([await nadia.call('state'), await theo.call('state')]) }
    for (const [where, text] of Object.entries(places)) for (const key of [...PLANTED, 'planted-refused-key']) expect(text.includes(key), `${key} in ${where}`).toBe(false)
    expect(git(w.origin, 'log', '-p', '--all')).not.toContain('Shop orders'); expect(g.comments.some((x) => x.body.includes('orders.example'))).toBe(false)
  }, 120_000)
  it('is not on the phone', async () => { const { nadia } = await launched(), c = await orders(nadia); await nadia.call('shareSet', { id: c.id, all: true, to: [], computers: [] }); expect((await nadia.b.handle('state', undefined, 'phone') as AppState).shared).toMatchObject({ items: [], people: [], asks: [] } satisfies Partial<SharedView>) }, 60_000)
})

describe('handing the organization over', () => {
  it('names everyone who can still get in, and is only satisfied when GitHub says they are gone', async () => {
    const { nadia, id } = await launched(); await joins(id, 'priya-raman'); let h = await nadia.call<Handover>('orgHandover'); expect(h).toMatchObject({ org: 'fernhill', owner: true, owners: [{ login: 'nadia-osei', you: true, listed: true }], others: [], pending: [], machines: [] })
    g.orgs.fernhill!.people['priya-raman'] = 'admin'; g.orgs.fernhill!.people['sol-reyes'] = 'admin'; g.repo('fernhill/fernhill-kb')!.people['mara-quinn'] = 'admin'; g.repo('fernhill/fernhill-kb')!.keys = [{ id: 1, title: 'Setup laptop' }]; g.orgs.fernhill!.asked = [{ login: 'jonah-vale', role: 'admin' }]
    h = await nadia.call<Handover>('orgHandover'); expect(h.owners!.map((o) => [o.login, o.listed])).toEqual([['nadia-osei', true], ['priya-raman', true], ['sol-reyes', false]]); expect(h.others).toEqual([{ login: 'mara-quinn', how: 'guest', admin: true }]); expect(h).toMatchObject({ machines: ['Setup laptop'], pending: [{ login: 'jonah-vale', admin: true }] })
    await nadia.call('orgShut', { login: 'mara-quinn' }); await expect(nadia.call('orgShut', { login: 'sol-reyes' })).rejects.toThrow('They can still open it'); expect((await nadia.call<Handover>('orgHandover')).owners).toHaveLength(3)
    g.orgs.fernhill!.people['sol-reyes'] = 'member'; h = await nadia.call<Handover>('orgHandover'); expect(h.others).toEqual([{ login: 'sol-reyes', how: 'member', admin: false }]); delete (g.orgs.fernhill!.people as Record<string, string>)['sol-reyes']; expect((await nadia.call<Handover>('orgHandover')).others).toEqual([])
  }, 90_000)
  it('says that it does not know, rather than that all is well', async () => {
    const { nadia } = await launched(); g.orgs.fernhill!.quiet = true; expect((await nadia.call<Handover>('orgHandover')).pending).toBeNull(); g.offline(true); await expect(nadia.call('orgHandover')).rejects.toThrow('No connection'); g.offline(false)
    g.orgs.fernhill!.people = {} as never; g.repo('fernhill/fernhill-kb')!.people['nadia-osei'] = 'admin'; chat().people['nadia-osei'] = 'admin'; expect(await nadia.call<Handover>('orgHandover')).toMatchObject({ owner: false, owners: null, others: null })
  }, 60_000)
})
