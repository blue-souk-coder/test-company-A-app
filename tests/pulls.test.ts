import { afterEach, beforeEach, expect, it } from 'vitest'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Backend } from '../src/main/backend'
import { plainPlan, toPlan } from '../src/main/advise'
import { newPull, pullDue, pullsAt, shareOut } from '../src/main/pulls'
import type { AppState, ChatView, Connection, Plan, Workspace } from '../src/shared/types'
import { fakeClaude, git, makeWorld, type Script } from './world'

let w: ReturnType<typeof makeWorld>, claude: Awaited<ReturnType<typeof fakeClaude>>, b: Backend, store: Map<string, string>
const at = (h: number, m = 0, d = 22) => new Date(2026, 11, d, h, m), text = (body: unknown) => JSON.stringify(body)
const space = (name: string, purpose = `Look after ${name}`): Omit<Workspace, 'id'> => ({ name, purpose, symbol: 'rocket', stone: 'tide', members: ['everyone'], reads: ['operations/'], always: [], never: [], recurring: [], save_prompts: 'when-finished', notes: `# ${name}` })
async function start(script: Script) {
  claude = await fakeClaude(script); store = new Map([['claude-key', 'test-key-for-the-stand-in']])
  const web = (async () => new Response(JSON.stringify({ accounts: [{ name: 'Checking', currentBalance: 1200 }] }), { status: 200 })) as typeof fetch
  b = new Backend({ dataDir: w.data, phoneDir: w.dir, baseURL: claude.url, web, every: 1e9, emit: () => {}, openExternal: () => {}, secrets: { has: (n) => store.has(n), get: (n) => store.get(n) ?? null, set: (n, v) => void store.set(n, v), remove: (n) => void store.delete(n) } })
  Object.assign(b.settings.value, { folder: w.clone(), repo: 'test/kb', publicFor: 'test/kb', name: 'Casey Lane', initials: 'cl', github: '1+test-user', setupDone: false, about: { company: 'Four people selling rugs.', work: 'I run money and client calls.' } })
}
const call = <T,>(m: string, p?: unknown) => b.handle(m as never, p, 'mac') as Promise<T>, state = () => call<AppState>('state')
beforeEach(() => { w = makeWorld(); writeFileSync(join(w.dir, 'public'), '') })
afterEach(() => { b?.stop(); claude?.close(); w.done() })

it('starts the pulls ahead of the brief, once a day, and the first one at once', () => {
  const p = { ...newPull('x'), day: '2026-12-21' }
  expect(pullsAt('07:00')).toBe('06:15'); expect(pullsAt('00:20')).toBe('00:00')
  expect(pullDue(newPull('x'), '07:00', at(2))).toBe(true); expect(pullDue(p, '07:00', at(6, 14))).toBe(false); expect(pullDue(p, '07:00', at(6, 15))).toBe(true); expect(pullDue(p, '07:00', at(14))).toBe(true)
  expect(pullDue({ ...p, day: '2026-12-22' }, '07:00', at(14))).toBe(false); expect(pullDue({ ...p, on: false }, '07:00', at(14))).toBe(false); expect(pullDue(undefined, '07:00', at(14))).toBe(false)
  expect(pullDue({ ...p, days: 'weekday' }, '07:00', at(9, 0, 26))).toBe(false); expect(pullDue({ ...p, days: 'weekly' }, '07:00', at(9, 0, 28))).toBe(true); expect(pullDue({ ...p, days: 'weekly' }, '07:00', at(9))).toBe(false)
})

it('recommends only what really exists, and matches by name without Claude', () => {
  const workspaces = [{ ...space('Call Prep'), id: 'my-call' }, { ...space('Cash & Investors'), id: 'my-cash' }], c = (id: string, kind: Connection['kind'], name: string): Connection => ({ id, kind, name, workspaces: null, ok: true, checkedAt: '' }), connections = [c('m', 'mercury', 'Mercury'), c('g', 'google', 'Google Workspace')]
  const plain = plainPlan({ workspaces, connections }); expect(plain.places.map((p) => [p.connection, p.workspace])).toEqual([['m', 'my-cash'], ['g', 'my-call']]); expect(plain.pulls).toHaveLength(2)
  const plan = toPlan(JSON.stringify({ places: [{ connection: 'm', workspace: 'my-cash', why: 'You see \u2014 cash.' }, { connection: 'm', workspace: 'invented', why: 'x' }, { connection: 'nope', workspace: 'my-cash', why: 'x' }], pulls: [{ workspace: 'my-cash', look: 'Balances.' }], fresh: [{ name: 'hiring', purpose: 'Track candidates.', why: 'You wrote about candidates.', about: 'x', symbol: 'hire', folders: ['people', 'nonsense'], connections: ['g', 'nope'], look: '' }], missing: [{ workspace: 'my-call', service: 'Mercury', why: 'already there' }, { workspace: 'my-call', service: 'Zoho CRM', why: 'It keeps your deals.' }] }), { workspaces, connections })
  expect(plan.places).toEqual([{ connection: 'm', workspace: 'my-cash', why: 'You see, cash.' }]); expect(plan.pulls).toEqual([{ workspace: 'my-cash', look: 'Balances.' }]); expect(plan.missing.map((m) => m.service)).toEqual(['Zoho CRM'])
  expect(plan.fresh[0]).toMatchObject({ connections: ['g'], workspace: { name: 'Hiring', symbol: 'hire', reads: ['people/'] } })
})

it('places each service, pulls into the workspaces, and gives the brief the highlights', async () => {
  let ids: string[] = [], service = ''; const saved = git(w.origin, 'rev-parse', 'main')
  await start((body) => {
    const all = text(body.messages), last = text(body.messages.at(-1))
    if ((body as any).output_config?.format) return [{ type: 'text', text: JSON.stringify({ places: [{ connection: service, workspace: ids[1], why: 'Brings in your balance.' }], pulls: [{ workspace: ids[1], look: 'Balances and large payments.' }], fresh: [{ name: 'Hiring', purpose: 'Track candidates.', why: 'You asked about candidates.', about: 'You hire.', symbol: 'hire', folders: ['people'], connections: [], look: '' }], missing: [] }) }]
    if (all.includes('Write my daily brief')) return [{ type: 'text', text: '## Highlights\n- Cash is steady.' }]
    if (last.includes('tool_result')) return [{ type: 'text', text: '## What is new\nChecking holds $1,200 as of today.' }]
    return [{ type: 'tool_use', name: 'use_connection', input: { connection: service, path: 'accounts' } }]
  })
  await call('addMine', { workspaces: [space('Call Prep'), space('Cash & Investors')] }); ids = (await state()).workspaces.filter((x) => x.mine).map((x) => x.id)
  service = (await call<Connection>('connectionAdd', { kind: 'mercury', name: 'Mercury', workspaces: null, key: 'read-only-token-stand-in' })).id
  const plan = await call<Plan>('advise', {}); expect(plan.ai).toBe(true); expect(text(claude.seen[0]!.messages)).toMatch(/Cash & Investors.*bank balances/); expect((await state()).connections[0]!.workspaces, 'asking changes nothing').toBeNull()
  // Strangers may be able to read this one, so it takes a plain yes
  const chosen = { places: [{ connection: service, workspaces: [ids[1]!, 'invented'] }], pulls: plan.pulls }
  await expect(call('arrange', { ...chosen, publicOk: false })).rejects.toThrow(/Confirm/); await call('arrange', { ...chosen, publicOk: true })
  expect((await state()).connections[0]!.workspaces).toEqual([ids[1]]); expect(b.settings.value.pulls[ids[1]!]).toMatchObject({ on: true, look: 'Balances and large payments.', day: '' })
  expect((await call<{ id: string }>('grow', { ...plan.fresh[0]!, pull: true, publicOk: true })).id).toBe('my-hiring'); expect(b.settings.value.pulls['my-hiring'], 'nothing to pull from').toBeUndefined()
  // Morning: the pull goes first, and the brief waits for it
  const before = claude.seen.length; b.settings.value.setupDone = true; b.settings.value.lastBrief = '2026-12-21'
  await b.rhythm(at(7, 0)); expect(b.settings.value.lastBrief, 'the brief waits').toBe('2026-12-21')
  await expect.poll(async () => (await state()).pulling.length, { timeout: 10_000 }).toBe(0);
  const pull = b.settings.value.pulls[ids[1]!]!, chat = await call<ChatView>('chatOpen', { id: pull.chat }); expect(pull).toMatchObject({ day: '2026-12-22' }); expect(pull.since).toContain('2026-12-22'); expect(chat).toMatchObject({ workspace: ids[1], title: 'What is new, December 22' }); expect(text(chat.items)).toContain('$1,200')
  expect(text(claude.seen[before]!.messages)).toContain('Balances and large payments.'); expect(text(claude.seen[before]!.messages)).toContain('Mercury')
  await b.rhythm(at(7, 6)); await expect.poll(() => b.settings.value.lastBrief).toBe('2026-12-22'); expect((await state()).updates).toMatchObject([{ workspace: ids[1], chat: pull.chat, text: expect.stringContaining('$1,200') }]); await expect.poll(() => claude.seen.some((x) => /Write my daily brief.*update from each workspace.*Cash & Investors.*\$1,200/.test(text(x.messages)))).toBe(true)
  // Once a day, never saved by itself, and not counted as the person's own unsaved work
  const seen = claude.seen.length; await b.rhythm(at(7, 30)); expect(claude.seen.length).toBe(seen); expect(git(w.origin, 'rev-parse', 'main')).toBe(saved); expect((await state()).uncommitted).toBe(0)
  await call('removeMine', { id: ids[1] }); expect(b.settings.value.pulls[ids[1]!]).toBeUndefined()
})

it('tries a failed update again, keeps the last one on show, and gives up for the day after three', async () => {
  let broken = false; await start(() => { if (broken) throw new Error('down'); return [{ type: 'text', text: 'All quiet.' }] }); b.settings.value.setupDone = true; b.settings.value.brief.on = false
  await call('addMine', { workspaces: [space('Cash')] }); const id = 'my-cash', m = await call<Connection>('connectionAdd', { kind: 'mercury', name: 'Mercury', workspaces: null, key: 'read-only-token-stand-in' })
  // Placed without the morning update is a no, and stays one
  await call('arrange', { places: [{ connection: m.id, workspaces: [id] }], pulls: [], publicOk: false }); expect(b.settings.value.pulls[id]).toMatchObject({ on: false })
  const tick = (d: Date) => (b as unknown as { pulls(d: Date): boolean }).pulls(d), rest = () => expect.poll(async () => (await state()).pulling.length, { timeout: 20_000 }).toBe(0), now = () => b.settings.value.pulls[id]!
  tick(at(7)); expect((await state()).pulling).toEqual([])
  await call('pullSet', { workspace: id, on: true, days: 'day', look: 'Balances.', publicOk: true }); tick(at(7)); await rest(); expect(now().day).toBe('2026-12-22'); const good = now().chat
  broken = true; for (const [h, m_] of [[7, 0], [7, 11], [7, 40]] as const) { expect(now().day).toBe('2026-12-22'); tick(at(h, m_, 23)); expect((await state()).pulling, `${h}:${m_}`).toEqual([id]); await rest(); expect((await state()).updates[0]!.text).toBe('All quiet.') }
  expect(now()).toMatchObject({ day: '2026-12-23', chat: good }); expect((await state()).chats.filter((c) => c.title.startsWith('What is new'))).toHaveLength(1)
}, 60_000)

it('gives each workspace its own part, and drops a point another one has already made', () => {
  const stops = [{ id: 'my-prep', name: 'Call Prep' }, { id: 'my-cash', name: 'Cash' }, { id: 'my-hire', name: 'Hiring' }]
  const out = shareOut('Here you go.\n## my-cash\nCash is steady.\n- **Balance:** Checking holds $1,200 as of today, per Mercury.\n\n## **Call Prep**\nOne call today.\n- **Cash:** Checking holds $1,200 today, per Mercury.\n- **Today:** Birch calls at 2 pm about the spring order.\n## invented\nNo.', stops)
  expect([...out.keys()].sort()).toEqual(['my-cash', 'my-prep']); expect(out.get('my-cash')).toContain('$1,200'); expect(out.get('my-prep')).not.toContain('$1,200'); expect(out.get('my-prep')).toContain('Birch calls at 2 pm')
  // Another figure for the same thing is news, and what was said earlier in the day is not
  const same = '## my-prep\n- **Payroll:** Birch owes $900 for the March rugs order.\n- **Late:** Fernhill owes $450 for a cushion repair job.'; expect(shareOut(same, stops, ['- **Birch:** Birch owes $900 for the March rugs order.']).get('my-prep')).toBe('- **Late:** Fernhill owes $450 for a cushion repair job.')
})

it('reads a shared service once for every workspace, and tells each thing in one place', async () => {
  let service = '', reads = 0, skip = false
  await start((body) => {
    const all = text(body.messages), last = text(body.messages.at(-1))
    if (!all.includes('in one round')) return [{ type: 'text', text: 'All quiet.' }]
    if (!last.includes('tool_result')) { reads++; return [{ type: 'tool_use', name: 'use_connection', input: { connection: service, path: 'accounts' } }] }
    return [{ type: 'text', text: `## my-cash\nCash is steady.\n- **Balance:** Checking holds $1,200 as of today, per Mercury.\n${skip ? '' : '## my-overview\nNothing needs you.\n- **Balance:** Checking holds $1,200 as of today, per Mercury.\n'}## my-investors\nNothing new here today.` }]
  })
  b.settings.value.setupDone = true; b.settings.value.brief.on = false
  await call('addMine', { workspaces: [space('Overview'), space('Cash'), space('Investors')] }); const ids = ['my-overview', 'my-cash', 'my-investors']
  service = (await call<Connection>('connectionAdd', { kind: 'mercury', name: 'Mercury', workspaces: null, key: 'read-only-token-stand-in' })).id
  await call('arrange', { places: [{ connection: service, workspaces: ids }], pulls: ids.map((workspace) => ({ workspace, look: 'Balances.' })), publicOk: true })
  const rest = () => expect.poll(async () => (await state()).pulling.length, { timeout: 20_000 }).toBe(0), tick = (d: Date) => (b as unknown as { pulls(d: Date): boolean }).pulls(d)
  tick(new Date()); await rest(); expect(reads, 'one reading for three').toBe(1); expect(claude.seen.filter((x) => text(x.messages).includes('up to date from'))).toHaveLength(2)
  const s = await state(); expect(s.updates.map((u) => u.workspace).sort()).toEqual([...ids].sort()); expect(s.updates.filter((u) => u.text.includes('$1,200')).map((u) => u.workspace)).toEqual(['my-cash'])
  // Each opens as a chat of its own, and the round itself is gone
  await expect.poll(async () => (await state()).chats.filter((c) => c.title.includes('everywhere')).length).toBe(0)
  const chat = s.updates.find((u) => u.workspace === 'my-cash')!.chat, seen = claude.seen.length; await call('chatSend', { id: chat, workspace: 'my-cash', text: 'Which account?' }); await expect.poll(async () => (await call<ChatView>('chatOpen', { id: chat })).busy).toBe(false); expect(text(claude.seen[seen]!.messages)).toContain('$1,200')
  expect((await state()).updates.find((u) => u.workspace === 'my-cash')!.text, 'an answer does not replace the update').toContain('$1,200')
  // One brought up to date by hand is told what the others said today
  const n = claude.seen.length; await call('pullNow', { workspace: 'my-overview' }); await rest(); const asked = text(claude.seen[n]!.messages); expect(asked).toContain('Already told today'); expect(asked).toContain('$1,200'); expect(asked).not.toContain('in one round')
  // A part left out is tried again by itself, and the others keep theirs
  skip = true; const next = new Date(); next.setDate(next.getDate() + 1); next.setHours(8, 0, 0, 0); tick(next); await rest(); const p = b.settings.value.pulls; expect(p['my-cash']!.day).not.toBe(p['my-overview']!.day); expect(p['my-investors']!.day).toBe(p['my-cash']!.day)
}, 60_000)

it('lets the Chief of Staff read everything, and a workspace only its own', async () => {
  await start(() => [{ type: 'text', text: 'Yes.' }]); b.settings.value.setupDone = true
  await call('addMine', { workspaces: [space('Call Prep'), space('Cash')] }); const [prep, cash] = (await state()).workspaces.filter((x) => x.mine).map((x) => x.id), m = await call<Connection>('connectionAdd', { kind: 'mercury', name: 'Mercury', workspaces: null, key: 'read-only-token-stand-in' })
  await call('connectionAssign', { id: m.id, workspaces: [cash] }); const said = async (workspace: string | null) => { const n = claude.seen.length, c = await call<ChatView>('chatSend', { id: null, workspace, text: 'Hello' }); await expect.poll(async () => (await call<ChatView>('chatOpen', { id: c.id })).busy).toBe(false); return text(claude.seen[n]!.messages) }
  expect(await said(null)).toContain('Mercury (id'); expect(await said(cash!)).toContain('Mercury (id'); expect(await said(prep!)).toContain('No outside services')
  await expect(call('pullNow', { workspace: prep })).rejects.toThrow('Switch on')
})

it('shares a workspace with a symbol the Knowledge Base knows', async () => {
  await start(() => []); b.settings.value.setupDone = true
  const p = await call<{ diff: string }>('saveWorkspace', { id: null, workspace: { ...space('Launch Room'), symbol: 'money' } }); expect(p.diff).toMatch(/symbol: card/)
})
