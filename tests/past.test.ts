import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Backend } from '../src/main/backend'
import { Google, readClient } from '../src/main/google'
import { events, letter } from '../src/main/google-words'
import { doing, holds, tidy } from '../src/main/past'
import type { AppState, Connection, PastView } from '../src/shared/types'
import { fakeClaude, git, makeWorld, type Block, type Script } from './world'

let w: ReturnType<typeof makeWorld>, claude: Awaited<ReturnType<typeof fakeClaude>>, b: Backend, store: Map<string, string>, calls: { url: string; method: string; body: string; auth: string }[], opened: string[]
type Answer = (url: URL, method: string, body: string, auth: string) => { status?: number; data?: unknown } | undefined
const CLIENT = JSON.stringify({ installed: { client_id: '1-stand.apps.googleusercontent.com', client_secret: 'stand-in' } })
/** The person, signing in on the service's own page: the browser comes straight back to this Mac. */
let person: (page: URL) => Record<string, string> = () => ({ code: 'yes' })
const visit = (url: string) => { opened.push(url); const u = new URL(url), back = new URL(u.searchParams.get('redirect_uri')!); for (const [k, v] of Object.entries({ state: u.searchParams.get('state')!, ...person(u) })) back.searchParams.set(k, v); void fetch(back) }
async function start(script: Script, answer: Answer) {
  claude = await fakeClaude(script); store = new Map([['claude-key', 'test-key-for-the-stand-in']]); calls = []; opened = []; person = () => ({ code: 'yes' })
  const web = (async (to: URL | string, init: RequestInit = {}) => {
    const url = new URL(String(to)), method = init.method ?? 'GET', body = String(init.body ?? ''), auth = new Headers(init.headers).get('authorization') ?? ''; calls.push({ url: url.href, method, body, auth })
    const r = answer(url, method, body, auth) ?? { status: 404 }
    return new Response(typeof r.data === 'string' ? r.data : r.data === undefined ? null : JSON.stringify(r.data), { status: r.status ?? 200, headers: { 'content-type': 'application/json' } })
  }) as typeof fetch
  b = make(web)
}
let web_: typeof fetch, folder = ''
const make = (web: typeof fetch) => { web_ = web; const x = new Backend({ dataDir: w.data, phoneDir: w.dir, baseURL: claude.url, web, emit: () => {}, openExternal: visit, secrets: { has: (n) => store.has(n), get: (n) => store.get(n) ?? null, set: (n, v) => void store.set(n, v), remove: (n) => void store.delete(n) } }); Object.assign(x.settings.value, { folder: folder ||= w.clone(), repo: 'test/kb', publicFor: 'test/kb', name: 'Casey Lane', initials: 'cl', github: '1+test-user', setupDone: true, team: 'Acme' }); return x }
const call = <T,>(m: string, p?: unknown) => b.handle(m as never, p, 'mac') as Promise<T>, state = () => call<AppState>('state')
beforeEach(() => { w = makeWorld(); writeFileSync(join(w.dir, 'public'), ''); folder = '' })
afterEach(() => { b?.stop(); claude?.close(); w.done() })
const SCOPE = 'https://www.googleapis.com/auth/'
const google = (allow: string[], more: Answer = () => undefined): Answer => (url, method, body, auth) => url.host === 'oauth2.googleapis.com' ? { data: url.pathname === '/revoke' ? {} : { access_token: 'short', refresh_token: 'lasting-google-token', expires_in: 3600, scope: allow.map((s) => SCOPE + s).join(' ') } } : more(url, method, body, auth) ?? (url.host.endsWith('googleapis.com') ? { data: { items: [], files: [], emailAddress: 'x' } } : undefined)

describe('Google, in one sign-in', () => {
  it('opens several parts, keeps only what was allowed, and asks only to read', async () => {
    await start(() => [], google(['gmail.readonly', 'calendar.readonly']))
    await expect(call('connectionGoogle', { kinds: ['gmail'], workspaces: null })).rejects.toThrow(/not been introduced/)
    store.set('google-client', 'damaged'); expect((await state()).googleReady).toBe(false); await call('googleClient', { file: CLIENT }); expect((await state()).googleReady).toBe(true)
    const made = await call<Connection[]>('connectionGoogle', { kinds: ['gmail', 'calendar', 'drive'], workspaces: null })
    expect(made.map((c) => c.name)).toEqual(['Gmail', 'Google Calendar']); const asked = new URL(opened[0]!).searchParams
    expect(asked.get('scope')!.split(' ').every((s) => s.endsWith('.readonly'))).toBe(true); expect(asked.get('code_challenge_method')).toBe('S256')
    expect(JSON.stringify(await state())).not.toMatch(/lasting-google|stand-in/)
    // Connecting again renews what is there. The last one to go hands the permission back.
    expect((await call<Connection[]>('connectionGoogle', { kinds: ['gmail'], workspaces: null }))[0]!.id).toBe(made[0]!.id); expect((await state()).connections).toHaveLength(2)
    await call('connectionRemove', { id: made[0]!.id }); expect(calls.some((c) => c.url.endsWith('/revoke'))).toBe(false)
    await call('connectionRemove', { id: made[1]!.id }); expect(calls.some((c) => c.url.endsWith('/revoke'))).toBe(true)
  })
  it('keeps nothing when the person says no, or ticks nothing', async () => {
    await start(() => [], google([])); await call('googleClient', { file: CLIENT })
    await expect(call('connectionGoogle', { kinds: ['gmail'], workspaces: null })).rejects.toThrow(/Nothing was ticked/)
    person = () => ({ error: 'access_denied' }); await expect(call('connectionGoogle', { kinds: ['gmail'], workspaces: null })).rejects.toThrow(/cancelled/)
    expect((await state()).connections).toEqual([]); expect([...store.keys()].sort()).toEqual(['claude-key', 'google-client'])
    expect(() => readClient('{"web":{}}')).toThrow(/website/); expect(() => readClient('hello')).toThrow(/not the file/)
  })
  it('says what stopped it, and keeps the sign-in when Google is only busy', async () => {
    await start(() => [], google([])); await call('googleClient', { file: CLIENT }); person = () => ({ error: 'admin_policy_enforced' }); await expect(call('connectionGoogle', { kinds: ['gmail'], workspaces: null })).rejects.toThrow(/Your company has to allow this app first/)
    person = () => ({ error: '__proto__' }); await expect(call('connectionGoogle', { kinds: ['gmail'], workspaces: null })).rejects.toThrow(/cancelled/)
    const kept = JSON.stringify({ client: '1-stand.apps.googleusercontent.com', secret: 'hush', refresh: 'hush-too' }), says = (status: number, error: string) => new Google({ get: () => kept, set: () => {}, remove: () => {} }, () => {}, (async () => new Response(JSON.stringify({ error, error_description: 'hush' }), { status })) as typeof fetch).access('x').then(() => '', (e: Error) => e.message)
    expect(await says(400, 'invalid_grant')).toMatch(/has run out\. Sign in with Google again/); expect(await says(401, 'deleted_client')).toMatch(/no longer knows this app, so your sign-in has run out/); for (const n of [429, 500, 503]) expect(await says(n, 'x')).toBe('Google is busy just now. Try again in a minute.')
    expect(await says(400, 'invalid_grant')).not.toContain('hush')
  })
  it('opens meeting notes and nothing else in Drive', async () => {
    const NOTE = 'note-document-id-000001', OTHER = 'payroll-document-id-0001'
    await start(() => [], google(['drive.readonly', 'meetings.space.readonly'], (url) => url.pathname.endsWith('/files') ? { data: { files: [{ id: NOTE, name: 'Rates - Notes by Gemini' }] } } : url.pathname.includes('/export') ? { data: 'We agreed the rates.' } : undefined))
    await call('googleClient', { file: CLIENT }); const [c] = await call<Connection[]>('connectionGoogle', { kinds: ['meet'], workspaces: null }), all = (b as unknown as { connections: { read(w: null, a: object): Promise<{ text: string }> } }).connections, read = (path: string) => all.read(null, { connection: c!.id, path })
    await read('drive/files?q=modifiedTime > \'2026-01-01T00:00:00\''); expect(new URL(calls.at(-1)!.url).searchParams.get('q')).toMatch(/^\(name contains 'Notes by Gemini'.+\) and \(modifiedTime/)
    expect((await read(`drive/files/${NOTE}/export?mimeType=text/plain`)).text).toContain('We agreed the rates')
    await expect(read(`drive/files/${OTHER}/export?mimeType=text/plain`)).rejects.toThrow(/not a meeting note/)
    await expect(read('drive/files?q=trashed=false) or (name contains \'pay\'')).rejects.toThrow(/brackets/); await expect(read('drive/drives')).rejects.toThrow(/Only meeting notes/); await expect(read('gmail/messages')).rejects.toThrow(/Start the path/)
  })
  it('says each answer in few words', () => {
    const b64 = (t: string) => Buffer.from(t).toString('base64url')
    const m = JSON.parse(letter(JSON.stringify({ id: '1', threadId: '2', payload: { headers: [{ name: 'Subject', value: 'Rates' }, { name: 'X-Other', value: 'no' }], parts: [{ mimeType: 'text/html', body: { data: b64('<style>p{}</style><p>We agree &amp; sign.</p><br>On Mon, Dana Reed wrote:<p>older</p>') } }] } })))
    expect(m).toMatchObject({ subject: 'Rates', text: 'We agree & sign.' }); expect(JSON.stringify(m)).not.toMatch(/older|X-Other/)
    expect(events(JSON.stringify({ items: [{ id: 'a', summary: 'Weekly', start: { dateTime: '2026-10-05T09:00:00Z' }, recurringEventId: 'r1', attendees: [{ displayName: 'Dana Reed' }] }, { id: 'b', status: 'cancelled' }], nextPageToken: 'n' }))).toBe('2026-10-05T09:00 | Weekly | with Dana Reed | repeats (r1)\nMore: ask again with pageToken=n')
    expect(doing({ path: 'gmail/digest?q=after:2026/10/01 before:2026/11/01' })).toBe('Looking through October 2026'); expect(doing({ tool: 'search_pages' })).toBe('Search pages')
  })
})

/** Stands in for a service with a sign-in page of its own, and one tool that only reads. */
const service = (o: { readOnly: boolean }) => { let good = 'opening-token', turns = 0; const answer: Answer = (url, method, body, auth) => {
  const host = 'https://mcp.notion.com'
  if (url.host !== 'mcp.notion.com') return
  if (url.pathname.startsWith('/.well-known/oauth-protected-resource')) return { data: { resource: `${host}/mcp`, authorization_servers: [host] } }
  if (url.pathname.startsWith('/.well-known/')) return { data: { issuer: host, authorization_endpoint: `${host}/authorize`, token_endpoint: `${host}/token`, registration_endpoint: `${host}/register`, response_types_supported: ['code'], code_challenge_methods_supported: ['S256'], token_endpoint_auth_methods_supported: ['none'] } }
  if (url.pathname === '/register') return { status: 201, data: { ...JSON.parse(body), client_id: 'made-for-this-mac' } }
  if (url.pathname === '/token') { const q = new URLSearchParams(body); if (q.get('grant_type') === 'refresh_token') { turns++; good = `renewed-${turns}` } return { data: { access_token: good, refresh_token: `lasting-${turns}`, token_type: 'bearer', expires_in: 3600 } } }
  if (auth !== `Bearer ${good}`) return { status: 401, data: {} }
  if (method !== 'POST') return { status: 405 }
  const m = JSON.parse(body) as { id?: number; method: string; params?: { name: string; protocolVersion?: string } }; if (m.id === undefined) return { status: 202 }
  const result = m.method === 'initialize' ? { protocolVersion: m.params!.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 's', version: '1' } } : m.method === 'tools/list' ? { tools: [{ name: 'search', description: 'Finds pages', inputSchema: { type: 'object' }, annotations: { readOnlyHint: o.readOnly } }, { name: 'delete_page', inputSchema: { type: 'object' } }] } : { content: [{ type: 'text', text: 'The plan for spring' }] }
  return { data: { jsonrpc: '2.0', id: m.id, result } }
}; return { answer, expire: () => { good = 'something else' }, turns: () => turns } }
describe('a service with its own sign-in page', () => {
  it('connects with nothing to paste, renews itself once, and only ever reads', async () => {
    const s = service({ readOnly: true }); await start(() => [], s.answer); const c = await call<Connection>('connectionAdd', { kind: 'notion', name: 'Notion', workspaces: null })
    expect(opened).toHaveLength(1); expect(JSON.stringify(await state())).not.toMatch(/lasting|opening-token|made-for/)
    const all = (b as unknown as { connections: { read(w: null, a: object): Promise<{ text: string }> } }).connections, read = (tool?: string) => all.read(null, { connection: c.id, tool })
    expect((await read()).text).toContain('search: Finds pages'); expect((await read()).text).not.toContain('delete_page'); await expect(read('delete_page')).rejects.toThrow(/not marked as read-only/)
    s.expire(); const both = await Promise.all([read('search'), read('search')]); expect(both.every((x) => x.text.includes('The plan for spring'))).toBe(true); expect(s.turns()).toBe(1)
  })
  it('is refused when nothing it offers is read-only', async () => {
    await start(() => [], service({ readOnly: false }).answer)
    await expect(call('connectionAdd', { kind: 'notion', name: 'Notion', workspaces: null })).rejects.toThrow(/none of its tools as read-only/); expect((await state()).connections).toEqual([]); expect([...store.keys()]).toEqual(['claude-key'])
  })
})

const F = (title: string, kind = 'partner', more = {}) => ({ kind, title, detail: `${title}, as agreed with Dana Reed.`, when: '2026-10-04', who: ['Dana Reed'], source: 'email from Dana Reed, 2026-10-04', link: '', document: '', sure: 'high', standing: 'current', ...more })
const PLANNED = (over = {}) => ({ area: 'operations', title: 'Working with Harbor Freight', date: '', attendees: [], meeting_type: 'none', about: 'What was agreed with Harbor', findings: [1], first: true, ...over })
/** Plays every part: the readers, the librarian, the writer and the two who check. */
const crew = (o: { reader?: (system: string, text: string, turn: number) => Block[]; body?: string; files?: object[]; issues?: object[] } = {}): Script => (body) => {
  const system = body.system.map((s) => s.text).join('\n'), props = body.output_config?.format?.schema?.properties, say = (x: unknown): Block[] => [{ type: 'text', text: JSON.stringify(x) }], text = JSON.stringify(body.messages), turn = body.messages.filter((m) => m.role === 'assistant').length
  if (props?.picture) return say({ picture: 'You sell goods \u2014 and Harbor carries them.', files: o.files ?? [PLANNED(), PLANNED({ area: 'decision', title: 'Move the West Coast to Harbor', date: '2026-10-04', findings: [2], first: false })], questions: ['Does the spring rate still hold?'], asks: ['What did we agree with Harbor?', 'What is due next?'] })
  if (props?.issues) return say({ issues: system.includes('Consistency') ? o.issues ?? [] : [] })
  if (props?.files) return say({ files: [1, 2, 3].filter((n) => text.includes(`File ${n}:`) || text.includes(`in file ${n},`)).map((n) => ({ n, summary: 'Harbor carries it.', tags: ['Carriers'], body: text.includes('Put these points right') ? '## Agreed\n\nPut right after the check, with care.' : o.body ?? `## Agreed\n\nHarbor carries every order \u2014 see [the decision](file:${n === 1 ? 2 : 1}) and [this](https://evil.example/x). Write to dana@harbor.example or call 555-010-0199 1.\n\n#### Rates\n\n* Fixed until spring. Account 123456789012.` })) })
  return o.reader ? o.reader(system, text, turn) : turn === 0 ? [{ type: 'tool_use', name: 'read_service', input: { path: 'user/repos' } }] : turn === 1 ? [{ type: 'tool_use', name: 'note_findings', input: { findings: [F('Harbor carries every order'), F('West Coast moves to Harbor', 'decision'), { kind: 'nonsense', title: 'x' }] } }] : [{ type: 'tool_use', name: 'finish_reading', input: { covered: 'Everything from June to December', left_out: '' } }]
}
const hub: Answer = (url) => url.host === 'api.github.com' ? { data: [{ name: 'shop' }] } : undefined, GITHUB = { kind: 'github', name: 'GitHub', workspaces: null }
const until = async (...stages: PastView['stage'][]) => { await expect.poll(async () => (await state()).past?.stage, { timeout: 50_000 }).toSatisfy((x: string) => stages.includes(x as never)); return (await state()).past! }

describe('bringing the past together', () => {
  it('reads, sorts, writes and checks, and saves only what the person keeps', async () => {
    const before = git(w.origin, 'rev-parse', 'main'); await start(crew({ issues: [{ n: 2, problem: 'The date is not in the findings.', fix: 'Take it out.' }] }), hub); const c = await call<Connection>('connectionAdd', GITHUB)
    await expect(call('bringHistory', { ids: [c.id], months: 6, publicOk: false })).rejects.toThrow(/Anyone on the internet/); expect(claude.seen).toHaveLength(0)
    await call('bringHistory', { ids: [c.id], months: 6, publicOk: true }); await expect(call('bringHistory', { ids: [c.id], months: 6, publicOk: true })).rejects.toThrow(/already being read/)
    const p = await until('ready', 'stopped'); expect(p.note).toBe(''); expect(p).toMatchObject({ stage: 'ready', picture: 'You sell goods, and Harbor carries them.', counts: [{ what: 'partner', n: 1 }, { what: 'decision', n: 1 }] })
    expect(p.sources[0]).toMatchObject({ state: 'done', found: 2, covered: 'Everything from June to December' }); expect(p.files.map((f) => f.path)).toEqual(['operations/working-with-harbor-freight.md', 'governance/decisions/2026-10-04-move-the-west-coast-to-harbor.md'])
    // Whoever reads has no way to save, and the finding that made no sense was sent back
    const readers = claude.seen.filter((x) => x.tools?.length); expect(new Set(readers.flatMap((x) => x.tools.map((t) => t.name)))).toEqual(new Set(['read_service', 'note_findings', 'finish_reading'])); expect(JSON.stringify(readers.at(-1)!.messages)).toContain('were not noted')
    const d = (await state()).proposals[0]!, first = d.files.find((f) => f.path.startsWith('operations/'))!.body
    expect(d.problems).toEqual([]); expect(first).toContain('[the decision](../governance/decisions/2026-10-04-move-the-west-coast-to-harbor.md)'); expect(first).toContain('### Rates'); expect(first).not.toMatch(/evil|harbor\.example|555-010|123456789012|\u2014/); expect(d.files[0]!.body + d.files[1]!.body).toContain('Put right after the check')
    expect(git(w.origin, 'rev-parse', 'main')).toBe(before); expect(readFileSync(join(w.data, 'past.json'), 'utf8')).not.toContain('as agreed with Dana Reed')
    // Only the version the person was looking at can be kept
    await expect(call('pastKeep', { hash: 'a'.repeat(64), keep: [p.files[0]!.path] })).rejects.toThrow(/changed after you opened it/); expect(git(w.origin, 'rev-parse', 'main')).toBe(before)
    await call('pastKeep', { hash: d.hash, keep: [p.files[0]!.path] }); await (b as unknown as { approvals: { follow(): Promise<void> } }).approvals.follow(); await b.refresh()
    const files = git(w.origin, 'show', '--name-only', '--format=', 'main'); expect(files).toBe('operations/working-with-harbor-freight.md'); expect(git(w.origin, 'show', `main:${p.files[0]!.path}`)).toContain('see the decision and')
    expect((await state()).past).toMatchObject({ stage: 'kept', here: true, files: [{ path: p.files[0]!.path }] })
  })
  it('carries on after a stop without reading the same thing twice', async () => {
    let ok = false; await start((body) => { const props = body.output_config?.format?.schema?.properties; return props?.picture && !ok ? [{ type: 'text', text: 'not what was asked' }] : crew()(body) }, hub); const c = await call<Connection>('connectionAdd', GITHUB)
    await call('bringHistory', { ids: [c.id], months: 0, publicOk: true }); expect((await until('stopped', 'ready')).stage).toBe('stopped'); const read = () => claude.seen.filter((x) => x.tools?.length).length, n = read()
    b.stop(); b = make(web_); ok = true; expect((await state()).past).toMatchObject({ stage: 'stopped', sources: [{ state: 'done' }] })
    await call('pastAgain'); expect((await until('ready')).files).toHaveLength(2); expect(read()).toBe(n)
    await call('pastClear', { drop: true }); expect((await state()).past).toBeNull(); expect((await state()).proposals).toEqual([])
  })
  it('says so when a service cannot be read, and when there is nothing to keep', async () => {
    let up = true; await start(crew({ reader: (_s, _t, turn) => turn ? [{ type: 'tool_use', name: 'finish_reading', input: { covered: 'All of it', left_out: '' } }] : [{ type: 'tool_use', name: 'read_service', input: { path: 'user/repos' } }] }), (url, ...r) => up ? hub(url, ...r) : { status: 500 }); const c = await call<Connection>('connectionAdd', GITHUB); up = false
    await call('bringHistory', { ids: [c.id], months: 6, publicOk: true }); expect((await until('empty')).note).toMatch(/nothing yet/); expect(JSON.stringify(claude.seen.at(-1)!.messages)).toContain('answered with an error')
    b.settings.value.monthlyLimit = 0; await expect(call('bringHistory', { ids: [c.id], months: 6, publicOk: true })).rejects.toThrow(/Less than \$1/)
  })
  it('asks a reader to finish before there is more than Claude can hold', async () => {
    const big = 'x'.repeat(24_000), many = Math.ceil(holds / 24_000 / 12) + 1
    await start(crew({ reader: (_s, text) => text.includes('nearly out of room') ? [{ type: 'tool_use', name: 'finish_reading', input: { covered: 'June to December', left_out: 'January to May' } }] : Array.from({ length: 12 }, () => ({ type: 'tool_use' as const, name: 'read_service', input: { path: 'user/repos' } })) }), (url) => url.host === 'api.github.com' ? { data: [{ name: big }] } : undefined); const c = await call<Connection>('connectionAdd', GITHUB)
    await call('bringHistory', { ids: [c.id], months: 0, publicOk: true }); expect((await until('empty')).sources[0]).toMatchObject({ state: 'partly', covered: 'June to December', left: 'January to May' }); expect(claude.seen.length).toBeLessThanOrEqual(many + 1)
  })
  it('holds writing to the house rules by itself', () => {
    const t = (x: string) => tidy(x, { path: 'a/b.md', paths: ['a/b.md', 'c/d.md'], links: new Set(['https://docs.example/1']) })
    expect(t('# Title\n\nHello [x](file:2) [me](file:1) https://docs.example/1. And https://bad.example/2.')).toBe('Hello [x](../c/d.md) me <https://docs.example/1>. And .')
    expect(t('| a | \u2014 | 2026-10-04 2026-10-05 |')).toBe('| a | none | 2026-10-04 2026-10-05 |'); expect(t('Card 4111 1111 1111 1111, $1,200,000 and 2026-10-04.')).toBe('Card [number left out], $1,200,000 and 2026-10-04.')
  })
})
