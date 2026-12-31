import { afterEach, beforeEach, expect, it } from 'vitest'
import { Backend } from '../src/main/backend'
import { neat, plain, toDrafts } from '../src/main/suggest'
import { about, produces, putPart, requests, tools, watches, writeNotes } from '../src/shared/notes'
import { PHONE_METHODS, type AppState, type Proposal, type Workspace } from '../src/shared/types'
import { fakeClaude, git, makeWorld, type Script } from './world'

export const reply = (names: string[]) => JSON.stringify({ workspaces: names.map((name) => ({ name, purpose: `Handle ${name.toLowerCase()} \u2014 well.`, about: `You keep ${name} in order.`, tools: ['QuickBooks', 'Salesforce'], symbol: 'chart', folders: ['finance', 'finance', 'strategy'], deliverables: ['Monthly update'], watches: ['Due dates'], always: ['Show the source.'], never: ['Guess a figure.'], requests: ['Draft this month'] })) })
let w: ReturnType<typeof makeWorld>, claude: Awaited<ReturnType<typeof fakeClaude>>, b: Backend
const start = async (script: Script, key = true) => {
  claude = await fakeClaude(script)
  const make = () => new Backend({ dataDir: w.data, phoneDir: w.dir, baseURL: claude.url, emit: () => {}, openExternal: () => {}, secrets: { has: () => key, get: () => (key ? 'a-stand-in-key' : null), set: () => {}, remove: () => {} } })
  b = make(); Object.assign(b.settings.value, { folder: w.clone(), repo: 'test/kb', name: 'Casey Lane', initials: 'cl', github: '1+test-user', setupDone: true }); b.settings.save()
  return make
}
type Suggested = { drafts: Omit<Workspace, 'id'>[]; ai: boolean; note?: string }
const suggest = (work: string) => b.handle('suggest', { company: 'Four people selling handmade rugs.', work }, 'mac') as Promise<Suggested>
const state = async (where: 'mac' | 'phone' = 'mac') => await b.handle('state', undefined, where) as AppState
beforeEach(() => { w = makeWorld() })
afterEach(() => { b?.stop(); claude?.close(); w.done() })

it('recommends workspaces from two paragraphs, and creates nothing by itself', async () => {
  await start(() => [{ type: 'text', text: reply(['investor relations', 'Proposals', 'Finance and Accounting']) }])
  const before = git(w.origin, 'rev-parse', 'main'), r = await suggest('I write investor updates and proposals, and use quickbooks.')
  expect(r).toMatchObject({ ai: true }); expect(r.drafts.map((d) => d.name)).toEqual(['Investor Relations', 'Proposals', 'Finance & Accounting'])
  expect(r.drafts[0]).toMatchObject({ reads: ['finance/', 'strategy/'], purpose: 'Handle investor relations, well.' })
  expect(new Set(r.drafts.map((d) => d.stone)).size).toBe(3)
  expect(JSON.stringify(claude.seen[0]!.messages)).toContain('handmade rugs'); expect(JSON.stringify(claude.seen[0]!.messages)).toContain('<role>'); expect(watches(r.drafts[0]!.notes)).toEqual(['Due dates'])
  expect(about(r.drafts[0]!.notes)).toBe('You keep investor relations in order.'); expect(tools(r.drafts[0]!.notes)).toEqual(['QuickBooks']) // Never one the person did not name
  expect(claude.seen[0]!.output_config?.format).toBeTruthy(); expect(claude.seen[0]!.tools).toBeUndefined()
  const s = await state(); expect(s.workspaces.some((x) => x.mine)).toBe(false); expect(s.spent).toBeGreaterThan(0)
  expect(git(w.origin, 'rev-parse', 'main')).toBe(before)
})
it('still gives a start when the reply is broken or there is no key', async () => {
  await start(() => [{ type: 'text', text: '{"workspaces": [' }])
  expect(await suggest('I plan the week.')).toMatchObject({ ai: false, note: expect.stringMatching(/did not come through/), drafts: [{ name: 'Strategic Planning' }, { name: 'Client Relations' }, { name: 'Finance & Accounting' }] })
  b.stop(); claude.close(); w.done(); w = makeWorld(); await start(() => [], false)
  expect(await suggest('I plan the week.')).toMatchObject({ ai: false, note: expect.stringMatching(/not connected/) })
})
it('reads the finished answer when an unfinished one came first, and asks once more when it did not fit', async () => {
  let n = 0; const good = reply(['Payroll']), odd = () => Object.assign([{ type: 'text' as const, text: '{"workspaces": [' }], { stop: 'schema_enforcement_failed' })
  await start(() => (n++ ? [{ type: 'text', text: '{"workspaces": [{"na' }, { type: 'text', text: good }] : odd()))
  const r = await suggest('I run payroll.'); expect(r).toMatchObject({ ai: true }); expect(r.drafts.map((d) => d.name)).toEqual(['Payroll']); expect(claude.seen).toHaveLength(2); const twice = (await state()).spent
  b.stop(); claude.close(); w.done(); w = makeWorld(); await start(odd); expect(await suggest('I run payroll.')).toMatchObject({ ai: false }); expect(claude.seen, 'never a third time').toHaveLength(2); expect((await state()).spent, 'both are counted').toBeCloseTo(twice)
})
it('keeps own workspaces on this Mac, usable at once, and through a restart', async () => {
  const make = await start((x) => (x.output_config?.format ? [{ type: 'text', text: reply(['Payroll', 'Runway']) }] : [{ type: 'text', text: 'Hello.' }]))
  const { drafts } = await suggest('Payroll and runway.')
  await b.handle('addMine', { workspaces: drafts }, 'mac')
  const ids = (await state()).workspaces.map((x) => x.id)
  expect(ids).toContain('my-runway'); expect(ids).toContain('my-payroll-2'); expect(ids).toContain('payroll')
  await b.handle('chatSend', { id: null, workspace: 'my-runway', text: 'Hi' }, 'mac')
  await expect.poll(() => claude.seen.length).toBe(2)
  expect(claude.seen[1]!.system[1]!.text).toContain('Workspace: Runway'); expect(claude.seen[1]!.system[1]!.text).toContain('Monthly update')
  expect(git(w.origin, 'branch', '--list', 'kb/*')).toBe('')
  b.stop(); b = make(); expect((await state()).workspaces.some((x) => x.id === 'my-runway')).toBe(true)
})
it('replaces the earlier ones when setup is run again, and keeps the chats', async () => {
  let names = ['Payroll', 'Runway', 'Suppliers']
  await start((x) => (x.output_config?.format ? [{ type: 'text', text: reply(names) }] : [{ type: 'text', text: 'Hello.' }]))
  const mine = async () => (await state()).workspaces.filter((x) => x.mine).map((x) => x.id)
  await b.handle('addMine', { workspaces: (await suggest('Payroll and runway.')).drafts, replace: true }, 'mac'); expect(await mine()).toHaveLength(3)
  for (const workspace of ['my-runway', 'my-suppliers']) await b.handle('setLook', { workspace, look: { stone: 'moss', symbol: 'leaf' } }, 'mac')
  await b.handle('chatSend', { id: null, workspace: 'my-suppliers', text: 'Hi' }, 'mac'); await expect.poll(() => claude.seen.length).toBe(2)
  names = ['Runway', 'Hiring', 'Press']; await b.handle('addMine', { workspaces: (await suggest('Runway and hiring.')).drafts, replace: true }, 'mac')
  expect((await mine()).sort()).toEqual(['my-hiring', 'my-press', 'my-runway'])
  const s = await state(); expect(Object.keys(s.settings.looks)).toContain('my-runway'); expect(Object.keys(s.settings.looks)).not.toContain('my-suppliers'); expect(s.chats).toHaveLength(1)
  // Adding from the menu still adds
  names = ['Events']; await b.handle('addMine', { workspaces: (await suggest('Events all year.')).drafts.slice(0, 1) }, 'mac'); expect(await mine()).toHaveLength(4)
})
it('shares one only through approval, then shows it once', async () => {
  await start(() => [{ type: 'text', text: reply(['Runway']) }])
  await b.handle('addMine', { workspaces: (await suggest('Watching the runway.')).drafts }, 'mac')
  const { id: _i, mine: _m, ...own } = (await state()).workspaces.find((x) => x.mine)!
  const p = await b.handle('saveWorkspace', { id: null, workspace: own }, 'mac') as Proposal
  expect(p).toMatchObject({ rules: true, problems: [] })
  await expect(b.handle('approve', { id: p.id, hash: p.hash, rulesConfirmed: false }, 'mac')).rejects.toThrow(/signs off/)
  await b.handle('removeMine', { id: 'my-runway' }, 'mac'); expect((await state()).workspaces.some((x) => x.mine)).toBe(false)
})
it('writes and reads its lists', () => {
  const n = writeNotes('Runway', { items: ['Update', 'Forecast'], asks: ['Draft it'] })
  expect(produces(n)).toEqual(['Update', 'Forecast']); expect(requests(n)).toEqual(['Draft it']); expect(produces('')).toEqual([])
  expect(toDrafts(reply(['A1', 'B1', 'C1', 'D1', 'E1', 'F1']), '')).toHaveLength(5); expect(plain()).toHaveLength(3)
})
it('keeps the suggestions that come from the role, and leaves out the ones that do not', () => {
  const role = 'I chase suppliers, write the monthly investor update, and forget deadlines.', from: Record<string, string[]> = { 'Supplier Care': ['Chase  suppliers'], 'Investor Relations': ['the monthly investor update,'], 'People & Culture': ['hiring and culture'], 'Brand Studio': [] }
  const raw = (names: string[]) => { const r = JSON.parse(reply(names)) as { workspaces: { name: string; from?: string[] }[] }; r.workspaces.forEach((x) => { x.from = from[x.name]! }); return JSON.stringify(r) }
  expect(toDrafts(raw(Object.keys(from)), role, role).map((d) => d.name)).toEqual(['Supplier Care', 'Investor Relations'])
  // Never fewer than two because of this, so a short answer still gets a full set
  expect(toDrafts(raw(['Supplier Care', 'Brand Studio']), role, role)).toHaveLength(2)
})
it('holds names to one or two capitalized words', () => {
  expect(['finance and accounting', 'Finance & Accounting', 'Spending', 'HR', 'supply chain management', 'Planning for growth', 'R&D', 'Client Relations and Sales', 'Growth + Marketing'].map(neat)).toEqual(['Finance & Accounting', 'Finance & Accounting', 'Spending', 'HR', 'Supply Chain', 'Planning Growth', 'R&D', 'Client Relations', 'Growth & Marketing'])
  expect(toDrafts(reply(['Finance and accounting', 'Finance & Accounting']), '')).toHaveLength(1)
})
it('changes one part of the notes and leaves the rest', () => {
  const n = `${writeNotes('Runway', { about: 'Old.', tools: ['Xero'], items: ['Update'], asks: ['Draft it'] })}\n\n## My own rules\n\nKeep this.`
  const next = putPart(putPart(n, 'about', 'New words.\n\nTwo paragraphs.'), 'watches', ['Cash'])
  expect(about(next)).toBe('New words.\n\nTwo paragraphs.'); expect(watches(next)).toEqual(['Cash']); expect(tools(next)).toEqual(['Xero']); expect(produces(next)).toEqual(['Update']); expect(next).toContain('## My own rules\n\nKeep this.')
  expect(putPart(next, 'tools', [])).not.toContain('Xero'); expect(putPart(next, 'about', 'New words.\n\nTwo paragraphs.')).toBe(next); expect(about(putPart('', 'about', 'Hi.'))).toBe('Hi.')
})
it('writes a description again without saving it, then keeps the edit for chats', async () => {
  await start((x) => (x.output_config?.format ? [{ type: 'text', text: reply(['Finance']) }] : JSON.stringify(x.messages).includes('Write the description') ? [{ type: 'text', text: 'You **track** cash \u2014 weekly.' }] : [{ type: 'text', text: 'Hello.' }]))
  await b.handle('addMine', { workspaces: (await suggest('Watching the money.')).drafts }, 'mac')
  expect(await b.handle('describe', { name: 'Finance', purpose: 'Money', about: '', tools: ['Xero'], items: [], watch: [] }, 'mac')).toEqual({ about: 'You track cash, weekly.' })
  const own = (await state()).workspaces.find((x) => x.mine)!; expect(about(own.notes)).toBe('You keep Finance in order.')
  const { id, mine: _m, ...rest } = own; await b.handle('saveMine', { id, workspace: { ...rest, name: 'Treasury', notes: putPart(rest.notes, 'about', 'You track cash weekly.') } }, 'mac')
  await b.handle('chatSend', { id: null, workspace: id, text: 'Hi' }, 'mac'); await expect.poll(() => claude.seen.length).toBe(3)
  expect(claude.seen[2]!.system[1]!.text).toContain('Workspace: Treasury'); expect(claude.seen[2]!.system[1]!.text).toContain('You track cash weekly.')
  expect(PHONE_METHODS).not.toContain('describe')
})
