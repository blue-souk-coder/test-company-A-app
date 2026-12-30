import { mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import nacl from 'tweetnacl'
import { afterEach, beforeEach } from 'vitest'
import { Backend } from '../src/main/backend'
import type { Team } from '../src/main/team'
import type { OrgDraft } from '../src/shared/org'
import type { AppState, Connection, Method } from '../src/shared/types'
import { FERNHILL, hub } from './hub'
import { fakeClaude, makeWorld } from './world'

/** A made-up organization of several people, each with a computer of their own, for the tests of what administrators share. Each test begins with a new one. */
export const b64 = (b: Uint8Array) => Buffer.from(b).toString('base64url')
// Made up, and planted so they can be searched for wherever they should never be
export const KEY = 'planted-orders-key-6f1d', NEW_KEY = 'planted-orders-key-new-91ab', PAY = 'planted-payroll-key-77e0', CLAUDE = 'planted-claude-key-3c55-aaaaaaaa', GOOGLE = 'GOCSPX-planted0google0file', FILE = JSON.stringify({ installed: { client_id: '1234-planted.apps.googleusercontent.com', client_secret: GOOGLE } })
export const PLANTED = [KEY, NEW_KEY, PAY, CLAUDE, GOOGLE]

export let w: ReturnType<typeof makeWorld>, g: Awaited<ReturnType<typeof hub>>, claude: Awaited<ReturnType<typeof fakeClaude>>, open: Backend[], asked: { url: string; key: string }[], accepts: Set<string>, noise: string[], quiet: (() => void)[]
beforeEach(async () => {
  w = makeWorld({ shared: false }); w.instead({}); g = await hub(w.dir, structuredClone(FERNHILL)); claude = await fakeClaude(() => [{ type: 'text', text: 'ok' }]); open = []; asked = []; accepts = new Set([KEY, PAY]); noise = []; quiet = []
  for (const k of ['log', 'warn', 'error', 'info', 'debug'] as const) { const was = console[k]; console[k] = (...a: unknown[]) => { noise.push(a.map(String).join(' ')) }; quiet.push(() => { console[k] = was }) }
})
afterEach(() => { quiet.forEach((f) => f()); open.forEach((b) => b.stop()); g.close(); claude.close(); delete process.env.TCA_WHO; process.env.TCA_TEST_HOME = w.home; w.done() })

export const web = ((to: string | URL, init?: RequestInit) => {
  const url = String(to); if (url.startsWith('https://api.github.com')) return fetch(url.replace('https://api.github.com', g.url), init)
  const h = new Headers(init?.headers), key = (h.get('authorization') ?? '').replace('Bearer ', ''); asked.push({ url, key }); return Promise.resolve(accepts.has(key) ? new Response('{"orders":[]}', { status: 200, headers: { 'content-type': 'application/json' } }) : new Response('{}', { status: 401 }))
}) as typeof fetch
/** One person's own computer. `tag` is for a second one of the same person's. */
export function computer(login: string, tag = '', again?: Map<string, string>) {
  const data = join(w.dir, `data-${login}${tag}`), home = join(w.dir, `home-${login}${tag}`); if (!again) { mkdirSync(data); mkdirSync(home) }
  const store = again ?? new Map<string, string>(), events: string[] = [], here = () => { process.env.TCA_WHO = login; process.env.TCA_TEST_HOME = home }; here()
  const b = new Backend({ dataDir: data, phoneDir: w.dir, baseURL: claude.url, starter: join(import.meta.dirname, '../resources/starter.tar.gz'), emit: (e) => { events.push(JSON.stringify(e)) }, openExternal: () => {}, web, secrets: { has: (n) => store.has(n), get: (n) => store.get(n) ?? null, set: (n, v) => void store.set(n, v), remove: (n) => void store.delete(n) } }); open.push(b)
  const call = async <T = unknown>(m: Method, p?: unknown) => { here(); return await b.handle(m, p, 'mac') as T }, team = (b as unknown as { team: Team }).team, shared = (b as unknown as { shared: { look: (o: boolean) => Promise<void>; rights: Map<string, unknown>; posts: string } }).shared
  return { b, store, data, home, events, call, me: () => JSON.parse(store.get('chat-key') ? JSON.stringify(b64(nacl.box.keyPair.fromSecretKey(Buffer.from(store.get('chat-key')!, 'base64url')).publicKey)) : '""') as string,
    /** What happens by itself every few seconds. `later` is as if five minutes had gone by. */
    tick: async (later = false) => { here(); if (later) { shared.rights.clear(); shared.posts = '' } await team.look(); await shared.look(team.view().status === 'ready') },
    view: async () => (await call<AppState>('state')).shared, list: async () => (await call<AppState>('state')).connections, org: async () => (await call<AppState>('state')).org.org }
}
export type Computer = ReturnType<typeof computer>
export const PEOPLE = [['theo-lind', 'Theo Lind', false], ['priya-raman', 'Priya Raman', true], ['jonah-vale', 'Jonah Vale', false]].map(([login, name, admin]) => ({ login, name, title: '', area: 'other', admin })) as OrgDraft['people']
export const DRAFT: Partial<OrgDraft> = { name: 'Fernhill Supply', about: 'We sell garden tools.', home: { how: 'fresh', owner: 'fernhill', repoName: 'fernhill-kb', repo: '' }, you: { name: 'Nadia Osei', title: 'Owner', area: 'lead' }, claude: 'company', google: 'later', connections: [], people: PEOPLE, workspaces: [] }
export async function launched(more: Partial<OrgDraft> = {}, before?: (c: Computer) => Promise<unknown>) { const nadia = computer('nadia-osei'); await nadia.call('orgSave', { ...DRAFT, ...more }); await before?.(nadia); const { id } = await nadia.call<{ id: string }>('orgLaunch'); await nadia.call('orgFinish'); await nadia.call('update', { setupDone: true }); await nadia.tick(); return { nadia, id } }
export async function joins(id: string, login: string, tag = '') { const c = computer(login, tag); if (!tag) await c.call('joinAccept', { id }); await c.call('joinEnter', { id }); await c.call('joinDone', { name: PEOPLE.find((p) => p.login === login)!.name, title: '', area: 'other' }); await c.call('update', { setupDone: true }); await c.tick(); return c }
export const orders = (c: Computer) => c.call<Connection>('connectionAdd', { kind: 'api', name: 'Shop orders', workspaces: null, url: 'https://orders.example/v1', key: KEY })
export const chat = () => g.repo('fernhill/fernhill-kb-chat')!, closet = () => g.issues.find((i) => i.title === 'private-shared-connections')!
export const everything = (dir: string): string => readdirSync(dir).map((f) => { const at = join(dir, f); return statSync(at).isDirectory() ? everything(at) : `${at}\n${readFileSync(at, 'latin1')}` }).join('\n')
/** Nadia shares with the people named, and says yes to the computers they have. */
export async function share(nadia: Computer, id: string, to: string[]) { await nadia.tick(); const v = await nadia.view(); await nadia.call('shareSet', { id, all: false, to, computers: v.people.filter((p) => to.includes(p.login)).flatMap((p) => p.computers.map(({ pub }) => ({ login: p.login, pub }))) }) }
