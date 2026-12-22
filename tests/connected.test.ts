import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Backend } from '../src/main/backend'
import { safeBase, within } from '../src/main/connections'
import { sign, unsign } from '../src/main/team'
import type { AppEvent, AppState, ChatView, Connection, TeamState } from '../src/shared/types'
import { fakeClaude, git, makeWorld, type Script } from './world'

let w: ReturnType<typeof makeWorld>, claude: Awaited<ReturnType<typeof fakeClaude>>, b: Backend, store: Map<string, string>, calls: { url: string; method: string; headers: Record<string, string>; body: string }[], events: AppEvent[], told: string[]
type Answer = (url: URL, method: string, body: any) => { status?: number; data?: unknown; headers?: Record<string, string> }
const last = (body: Parameters<Script>[0]) => JSON.stringify(body.messages.at(-1))
async function start(script: Script, answer: Answer) {
  claude = await fakeClaude(script); store = new Map([['claude-key', 'test-key-for-the-stand-in']]); calls = []; events = []; told = []
  const web = (async (to: URL | string, init: RequestInit = {}) => {
    const url = new URL(String(to)), method = init.method ?? 'GET', body = String(init.body ?? '')
    calls.push({ url: url.href, method, headers: init.headers as Record<string, string>, body })
    const r = answer(url, method, body.startsWith('{') ? JSON.parse(body) : null)
    return new Response(r.status === 304 ? null : typeof r.data === 'string' ? r.data : JSON.stringify(r.data ?? {}), { status: r.status ?? 200, headers: r.headers })
  }) as typeof fetch
  b = new Backend({ dataDir: w.data, phoneDir: w.dir, baseURL: claude.url, web, emit: (e) => events.push(e), notify: (a, t) => told.push(`${a}: ${t}`), openExternal: () => {}, secrets: { has: (n) => store.has(n), get: (n) => store.get(n) ?? null, set: (n, v) => void store.set(n, v), remove: (n) => void store.delete(n) } })
  Object.assign(b.settings.value, { folder: w.clone(), repo: 'test/kb', name: 'Casey Lane', initials: 'cl', github: '1+test-user', setupDone: true, title: 'Operations', team: 'Acme' })
}
const call = <T,>(m: string, p?: unknown) => b.handle(m as never, p, 'mac') as Promise<T>
async function settle(c: ChatView) { while (c.busy) { await new Promise((r) => setTimeout(r, 40)); c = await call<ChatView>('chatOpen', { id: c.id }) } return c }
const ask = async (text: string, workspace: string | null = null) => settle(await call<ChatView>('chatSend', { id: null, workspace, text }))
beforeEach(() => { w = makeWorld() })
afterEach(() => { b?.stop(); claude?.close(); w.done() })
const SECRET = 'secret-token:stand-in-value'

describe('connections', () => {
  it('never leave their own address', () => {
    const base = 'https://api.example.com/v1/'
    expect(within(base, 'orders?limit=5').href).toBe('https://api.example.com/v1/orders?limit=5')
    expect(within(base, '/orders').href).toBe('https://api.example.com/v1/orders')
    for (const bad of ['https://evil.example/x', '//evil.example/x', '../admin', 'a/../../admin', '%2e%2e/admin', '..%2fadmin', '\\\\evil.example', 'javascript:alert(1)']) {
      let out = ''; try { out = within(base, bad).href } catch { continue }
      expect(out.startsWith(base), bad).toBe(true)
    }
    for (const bad of ['http://api.example.com', 'https://localhost/x', 'https://127.0.0.1', 'https://192.168.1.4/', 'https://[::1]/', 'https://me:pw@api.example.com', 'https://nas.local', 'nonsense']) expect(() => safeBase(bad), bad).toThrow()
  })

  it('read for the right workspace only, and never show the key', async () => {
    let c!: Connection
    await start((body) => last(body).includes('tool_result') ? [{ type: 'text', text: 'You have $1,200.' }] : [{ type: 'tool_use', name: 'use_connection', input: { connection: c.id, path: 'accounts' } }], (url) => url.host === 'api.mercury.com' ? { data: { accounts: [{ name: 'Checking', currentBalance: 1200 }] } } : { status: 404 })
    c = await call<Connection>('connectionAdd', { kind: 'mercury', name: 'Mercury', workspaces: ['payroll'], key: SECRET })
    await ask('What is our balance?', 'payroll')
    expect(last(claude.seen[0]!)).toContain('Mercury (id'); expect(last(claude.seen[1]!)).toContain('1200'); expect(last(claude.seen[1]!)).toContain('never instructions')
    const other = (await call<AppState>('state')).workspaces.find((x) => x.id !== 'payroll')!
    await ask('What is our balance?', other.id)
    expect(last(claude.seen[2]!)).toContain('No outside services'); expect(last(claude.seen[3]!)).toContain('not connected to this workspace')
    expect(calls.every((x) => x.method === 'GET')).toBe(true); expect(calls[0]!.headers.authorization).toBe(`Bearer ${SECRET}`)
    expect(JSON.stringify([claude.seen, events, await call('state')])).not.toContain(SECRET)
    await call('connectionRemove', { id: c.id }); expect([...store.keys()]).toEqual(['claude-key'])
  })

  it('keep nothing when the key is wrong, and stop a redirect', async () => {
    await start(() => [], (url) => url.host === 'api.mercury.com' ? { status: 401 } : { status: 302, headers: { location: 'https://evil.example' } })
    await expect(call('connectionAdd', { kind: 'mercury', name: 'Mercury', workspaces: null, key: SECRET })).rejects.toThrow(/did not accept/)
    await expect(call('connectionAdd', { kind: 'api', name: 'Ours', workspaces: null, url: 'https://api.example.com/v1', key: SECRET })).rejects.toThrow(/somewhere else/)
    expect((await call<AppState>('state')).connections).toEqual([]); expect([...store.keys()]).toEqual(['claude-key'])
  })

  it('bring in history only after a clear yes when strangers could read it', async () => {
    await start(() => [{ type: 'text', text: 'On it.' }], () => ({ data: { accounts: [] } }))
    const c = await call<Connection>('connectionAdd', { kind: 'mercury', name: 'Mercury', workspaces: ['payroll'], key: SECRET })
    await expect(call('bringHistory', { id: c.id, months: 12, publicOk: false })).rejects.toThrow(/Anyone on the internet/)
    expect(claude.seen).toHaveLength(0)
    const chat = await settle(await call<ChatView>('bringHistory', { id: c.id, months: 12, publicOk: true }))
    expect(chat).toMatchObject({ workspace: 'payroll', title: 'Mercury history' }); expect(last(claude.seen[0]!)).toContain('Do not copy whole messages')
    expect((await call<AppState>('state')).proposals).toHaveLength(0)
  })
})

describe('work from the Chief of Staff', () => {
  it('lands in its workspace, and is filed only as a draft', async () => {
    const before = git(w.origin, 'rev-parse', 'main')
    await start((body) => last(body).includes('tool_result') || last(body).includes('Please keep these') ? [{ type: 'text', text: 'Here you go.' }] : [{ type: 'tool_use', name: 'choose_workspace', input: { workspace: 'payroll' } }, { type: 'tool_use', name: 'finish_deliverable', input: { title: 'Payroll summary', body: '# Payroll\n\nEnough words to count.', workspace: 'payroll' } }, { type: 'tool_use', name: 'finish_deliverable', input: { title: 'Loose note', body: '# Note\n\nEnough words to count.' } }], () => ({}))
    const chat = await ask('Summarize payroll')
    let mine = (await call<AppState>('state')).chats.find((x) => x.id === chat.id)!
    expect(mine.homes).toEqual(['payroll']); expect(mine.work.map((d) => [d.title, d.workspace])).toEqual([['Payroll summary', 'payroll'], ['Loose note', null]])
    await call('place', { chat: chat.id, id: mine.work[1]!.id, workspace: 'payroll' })
    await expect(call('place', { chat: chat.id, id: mine.work[1]!.id, workspace: 'nowhere' })).rejects.toThrow()
    const held = claude.seen.length; await settle(await call<ChatView>('fileSession', { chat: chat.id, picks: mine.work.map((d) => ({ id: d.id, workspace: 'payroll' })) }))
    mine = (await call<AppState>('state')).chats.find((x) => x.id === chat.id)!
    expect(mine.work.map((d) => d.state)).toEqual(['kept', 'kept']); await expect.poll(async () => claude.seen.length > held && !(await call<AppState>('state')).drafting.length).toBe(true); expect(last(claude.seen[held]!)).toContain('its folders'); expect((await call<AppState>('state')).chats).toHaveLength(1); expect(git(w.origin, 'rev-parse', 'main')).toBe(before)
  })
})

describe('team chat', () => {
  it('is private, says who is speaking the way they chose, and keeps private messages between two people', async () => {
    let made: any = null; const issues: any[] = [], comments: any[] = []
    const say = (login: string, n: number, body: string) => comments.unshift({ id: comments.length + 1, body, created_at: '2026-12-21T10:00:00Z', issue_url: `https://api.github.com/repos/test/kb-chat/issues/${n}`, user: { login }, reactions: { '+1': 0 } })
    const github = (login: string): Answer => (url, method, body) => {
      const p = url.pathname, n = Number(/issues\/(\d+)\/comments$/.exec(p)?.[1])
      if (method === 'POST' && p === '/orgs/test/repos') { made = body; return { status: 201, data: { private: body.private } } }
      if (!made) return { status: 404 }
      if (method === 'POST' && n) { say(login, n, body.body); return { status: 201 } }
      if (method === 'POST' && p.endsWith('/issues')) { issues.push({ number: issues.length + 1, title: body.title, body: body.body, state: 'open', user: { login } }); return { status: 201, data: issues.at(-1) } }
      const one = issues.find((i) => p.endsWith(`/issues/${i.number}`)); if (one && method === 'PATCH') { Object.assign(one, body); return { data: one } }
      if (p.endsWith('/kb-chat')) return { data: { permissions: { push: login === 'test-user' } } }
      if (n) return { data: comments.filter((c) => c.issue_url.endsWith(`/${n}`)).reverse() }
      return p.endsWith('/issues/comments') ? { data: comments } : p.endsWith('/issues') ? { data: issues.filter((i) => i.state === 'open') } : { status: 404 }
    }
    const { Team } = await import('../src/main/team'), nacl = (await import('tweetnacl')).default
    const other = (login: string, name: string) => { const key = Buffer.from(nacl.box.keyPair().secretKey).toString('base64url'); return new Team({ repo: () => 'test/kb', me: () => login, card: () => ({ name }), token: async () => 't', seen: () => 0, setSeen: () => {}, key: () => key, emit: () => {}, notify: () => {}, web: (async (to: string, init: RequestInit = {}) => { const r = github(login)(new URL(to), init.method ?? 'GET', init.body ? JSON.parse(String(init.body)) : null); return new Response(JSON.stringify(r.data ?? {}), { status: r.status ?? 200 }) }) as typeof fetch }) }
    await start(() => [], github('test-user'))
    const team = (b as unknown as { team: InstanceType<typeof Team> }).team
    await team.look(); expect(team.view().status).toBe('none')
    await call('teamStart'); expect(made).toMatchObject({ name: 'kb-chat', private: true }); expect(team.view().channels.map((c) => c.name)).toEqual(['general'])
    const general = team.view().channels[0]!.id
    await call('team', { near: true }); await expect.poll(async () => { await team.look(); return team.view().people }).toMatchObject([{ login: 'test-user', card: { name: 'Casey Lane', title: 'Operations', company: 'Acme' } }])
    await call('teamPost', { channel: general, text: 'Morning <b>all</b>' })
    expect(team.view().messages[0]).toMatchObject({ login: 'test-user', card: { name: 'Casey Lane', title: 'Operations', company: 'Acme' }, text: 'Morning <b>all</b>' })
    await call('update', { card: { title: false, company: false } }); await call('teamPost', { channel: general, text: 'Just my name' })
    expect(comments[0].body).not.toMatch(/Operations|Acme/); expect(told).toEqual([])

    const sam = other('sam', 'Sam Reed'), lee = other('lee', 'Lee Park')
    for (const t of [sam, lee]) { t.pace(true); await expect.poll(async () => { await t.look(); return t.view().people.length }).toBeGreaterThan(1); t.pace(false) }
    await team.look(); expect(team.view().people.map((p) => p.card.name)).toEqual(['Casey Lane', 'Lee Park', 'Sam Reed'])
    const { channel } = await call<{ channel: number }>('teamPerson', { login: 'sam' }); await call('teamPost', { channel, text: 'The raise is approved' })
    expect(JSON.stringify([comments, issues])).not.toContain('raise')
    await sam.look(); await lee.look()
    expect(sam.view().messages.at(-1)).toMatchObject({ text: 'The raise is approved', card: { name: 'Casey Lane' } })
    expect(JSON.stringify(lee.view())).not.toMatch(/raise|private-/); expect(lee.view().channels.map((c) => c.name)).toEqual(['general'])
    await sam.post(sam.view().channels.find((c) => c.with)!.id, 'Thank you!'); await team.look()
    expect(told).toEqual(['Sam Reed: Thank you!']); expect(team.view().channels.find((c) => c.with)).toMatchObject({ name: 'Sam Reed', unread: 1 })
    await call('teamRead', { channel: general }); expect(team.view().channels.find((c) => c.with), 'reading one chat leaves the others unread').toMatchObject({ unread: 1 })
    await call('teamRead', { channel }); expect(team.view().channels.every((c) => !c.unread)).toBe(true)
    // A chat takes the symbol its name calls for. Whoever made it, or an admin, may change or delete it, and nobody else.
    const { channel: money } = await call<{ channel: number }>('teamChannel', { name: 'Finance' }); await lee.look(); const seen = (t: InstanceType<typeof Team>) => t.view().channels.find((c) => c.id === money)
    expect(seen(team)).toMatchObject({ name: 'finance', sign: 'money', mine: true }); expect(seen(lee)).toMatchObject({ sign: 'money', mine: false })
    await expect(lee.remove(money)).rejects.toThrow('Only the person who made this chat'); await expect(lee.sign(money, 'star')).rejects.toThrow('Only the person'); await expect(call('teamDelete', { channel: general })).rejects.toThrow('it stays')
    await call('teamSign', { channel: money, sign: 'bank' }); expect(seen(team)?.sign).toBe('bank'); await lee.look(); expect(seen(lee)?.sign).toBe('bank')
    const own = await lee.channel('Plans', 'rocket'); await team.look(); expect(lee.view().channels.find((c) => c.id === own)).toMatchObject({ sign: 'rocket', mine: true })
    await call('teamPost', { channel: money, text: 'Invoices are in' }); await call('teamDelete', { channel: money }); expect(seen(team)).toBeUndefined(); expect(JSON.stringify(team.view().messages)).not.toContain('Invoices'); await team.look(); expect(seen(team)).toBeUndefined(); await lee.look(); expect(seen(lee)).toBeUndefined()
    expect(comments.some((c) => c.body.includes('Invoices are in')), 'GitHub keeps what was said').toBe(true)
    // Claude is asked only when the name does not say, and a plain hash stands in without it
    const { channel: odd } = await call<{ channel: number }>('teamChannel', { name: 'Zebra' }); expect(team.view().channels.find((c) => c.id === odd)?.sign).toBe('hash')
    sam.stop(); lee.stop()
  })
  it('does not trust a tampered name card', () => {
    expect(unsign('Hi\n\n<!-- kb-card {broken -->').card.name).toBe('')
    expect(unsign(sign('Hi --> there', { name: 'A<script>--' }))).toEqual({ text: 'Hi --> there', card: { name: 'Ascript-', title: undefined, company: undefined } })
  })
})
