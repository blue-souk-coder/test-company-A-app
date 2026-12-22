import { afterEach, beforeEach, expect, it } from 'vitest'
import { Backend } from '../src/main/backend'
import type { AppState, ChatView, EarlierSetup, Workspace } from '../src/shared/types'
import { fakeClaude, git, makeWorld, PAGE, type Script } from './world'

const SLOW = { timeout: 15_000 }
let w: ReturnType<typeof makeWorld>, claude: Awaited<ReturnType<typeof fakeClaude>>, b: Backend
const call = <T,>(m: string, p?: unknown) => b.handle(m as never, p, 'mac') as Promise<T>, state = () => call<AppState>('state'), setups = () => call<EarlierSetup[]>('setups')
const make = () => new Backend({ dataDir: w.data, phoneDir: w.dir, baseURL: claude.url, emit: () => {}, openExternal: () => {}, secrets: { has: () => true, get: () => 'a-stand-in-key', set: () => {}, remove: () => {} } })
const start = async (script: Script) => { claude = await fakeClaude(script); b = make(); Object.assign(b.settings.value, { folder: w.clone(), repo: 'acme/kb', company: 'Acme', team: 'Acme', name: 'Casey Lane', initials: 'cl', github: '1+casey', setupDone: true }); b.settings.save() }
const space = (name: string): Omit<Workspace, 'id'> => ({ name, purpose: 'One part of the week', symbol: 'chart', stone: 'tide', members: ['Casey Lane'], reads: ['finance/'], always: [], never: [], notes: '', save_prompts: 'when-finished', recurring: [] })
const say = async (text: string, workspace: string | null = null, id: string | null = null) => { let c = await call<ChatView>('chatSend', { id, workspace, text }); await expect.poll(async () => { c = await call<ChatView>('chatOpen', { id: c.id }); return c.busy }, SLOW).toBe(false); return c }
const names = async () => (await state()).workspaces.filter((x) => x.mine).map((x) => x.name)
beforeEach(() => { w = makeWorld() }); afterEach(() => { b?.stop(); claude?.close(); w.done() })
const again = async (bring: boolean) => { await call('update', { setupDone: false }); await call('setAside', { bring }); await call('addMine', { workspaces: [space('Wages'), space('Press')], replace: true }); await call('update', { setupDone: true }) }

it('archives the old setup, and its chats wait there until they are wanted', async () => {
  await start(() => [{ type: 'text', text: 'Hello.' }]); await call('addMine', { workspaces: [space('Wages'), space('Runway')] }); await call('setLook', { workspace: 'my-runway', look: { stone: 'moss', symbol: 'leaf' } })
  const chief = await say('What changed?'), runway = await say('How long do we last?', 'my-runway'); await again(false)
  expect(await names()).toEqual(['Wages', 'Press']); let s = await state(); expect(s.chats).toEqual([]); expect(s.earlier).toBe(1); expect(s.settings.before).toBeNull()
  const [k] = await setups(); expect(k).toMatchObject({ company: 'Acme', here: true }); expect(k!.workspaces.map((x) => x.name)).toEqual(['Wages', 'Runway']); expect(k!.chats.map((c) => c.id).sort()).toEqual([chief.id, runway.id].sort())
  // Reading leaves it there. Writing brings that one chat over, even though its workspace is gone.
  expect((await call<ChatView>('chatOpen', { id: runway.id })).earlier).toBe('Acme'); expect((await state()).chats).toHaveLength(0)
  const on = await say('And with one more hire?', null, runway.id); expect(on.items.filter((i) => i.type === 'user')).toHaveLength(2); expect(on.workspace).toBeNull(); expect(on.earlier).toBeUndefined(); expect((await state()).chats.map((c) => c.id)).toEqual([runway.id])
  // A workspace comes back with its look, and a name that is taken stays apart
  await call('workspaceReturn', { id: k!.id, workspace: 'my-runway' }); await call('workspaceReturn', { id: k!.id, workspace: 'my-wages' }); expect(await names()).toEqual(['Wages', 'Press', 'Runway', 'Wages (earlier)']); expect((await state()).settings.looks['my-runway']?.stone).toBe('moss')
  await call('setupJoin', { id: k!.id }); s = await state(); expect(s.chats).toHaveLength(2); expect((await setups())[0]!.chats).toEqual([])
  b.stop(); b = make(); expect((await state()).earlier).toBe(1); expect((await state()).chats).toHaveLength(2)
})
it('brings the chats along when asked, and can trade places without losing anything', async () => {
  await start(() => [{ type: 'text', text: 'Hello.' }]); await call('addMine', { workspaces: [space('Wages'), space('Runway')] }); await call('update', { about: { company: 'Rugs', work: 'I run operations.' } })
  const old = await say('Pay day?', 'my-wages'); await again(true); expect((await state()).chats.map((c) => c.id)).toEqual([old.id]); await call('update', { about: { company: 'Rugs', work: 'I run press.' } })
  const recent = await say('Any press?', 'my-press'); await call('setupReturn', { id: (await setups())[0]!.id })
  let s = await state(); expect(await names()).toEqual(['Wages', 'Runway']); expect(s.chats.map((c) => c.id)).toEqual([old.id]); expect(s.settings.about.work).toBe('I run operations.')
  await call('setupReturn', { id: (await setups())[0]!.id }); s = await state(); expect(await names()).toEqual(['Wages', 'Press']); expect(s.chats.map((c) => c.id)).toEqual([recent.id]); expect((await setups())[0]!.chats.map((c) => c.id)).toEqual([old.id])
})
it('never piles up workspaces, however often setup is run, and moves chats to the closest new one', async () => {
  await start(() => [{ type: 'text', text: 'Hello.' }]); const made = (name: string, purpose: string, reads: string[]) => ({ ...space(name), purpose, reads })
  await call('addMine', { workspaces: [made('Payroll and Wages', 'Pay everyone on time.', ['finance/']), made('Press', 'Answer reporters.', ['market/'])] })
  const pay = await say('Pay day?', 'my-payroll-and-wages'), press = await say('Any press?', 'my-press'), chief = await say('What changed?')
  await call('update', { setupDone: false }); await call('setAside', { bring: true }); await call('addMine', { workspaces: [made('Payroll', 'Get wages out each month.', ['finance/']), made('Shipping', 'Follow every parcel.', ['operations/'])], replace: true }); await call('update', { setupDone: true })
  const at = Object.fromEntries((await state()).chats.map((c) => [c.id, c.workspace])); expect(at).toEqual({ [pay.id]: 'my-payroll-2', [press.id]: null, [chief.id]: null })
  expect((await say('And bonuses?', null, pay.id)).workspace).toBe('my-payroll-2')
  // Twelve more times: always the two just chosen, never a second copy, and everything older is in the archive
  for (let i = 0; i < 12; i++) await again(i % 2 === 0)
  const s = await state(); expect(await names()).toEqual(['Wages', 'Press']); expect(new Set(s.workspaces.map((x) => x.id)).size).toBe(s.workspaces.length); expect(s.earlier).toBe(13)
  // Every chat is still somewhere, exactly once
  const kept = [...s.chats.map((c) => c.id), ...(await setups()).flatMap((k) => k.chats.map((c) => c.id))]; expect(kept.sort()).toEqual([pay.id, press.id, chief.id].sort())
})
it('changes nothing when setup is called off, or run for the first time', async () => {
  await start(() => [{ type: 'text', text: 'Hello.' }]); await call('setAside', { bring: false }); expect((await state()).earlier).toBe(0)
  await call('addMine', { workspaces: [space('Wages')] }); await call('update', { setupDone: false }); expect((await state()).settings.before).toMatchObject({ repo: 'acme/kb', team: 'Acme' }); await call('update', { setupDone: true }); expect((await state()).settings.before).toBeNull(); expect(await names()).toEqual(['Wages'])
})

const last = (body: Parameters<Script>[0]) => JSON.stringify(body.messages.at(-1))
const propose = (words: string, id?: string) => [{ type: 'tool_use' as const, name: 'propose_change', input: { title: 'Payroll dates', summary: 'Records the dates. Source: the chat.', ...(id ? { proposal_id: id } : {}), files: [{ path: 'finance/payroll-dates.md', content: PAGE('payroll-dates', 'Payroll dates', words) }] } }]
const finish = [{ type: 'tool_use' as const, name: 'finish_deliverable', input: { title: 'Payroll dates', body: '# Payroll dates\n\nPaid on the 15th.' } }]
it('drafts a commit behind the scenes, and redrafts it in words, but never commits', async () => {
  let id = ''
  await start((body) => last(body).includes('tool_result') ? [{ type: 'text', text: 'Done.' }] : last(body).includes('Please keep') ? propose('Paid on the 15th.') : last(body).includes('please change this') ? propose('Paid on the 20th.', id) : finish)
  const before = git(w.origin, 'rev-parse', 'main'), c = await say('When do we pay?'), piece = c.items.flatMap((i) => (i.type === 'deliverable' ? [i.deliverable] : []))[0]!
  const now = await call<ChatView>('deliverable', { chat: c.id, id: piece.id, keep: true }); expect(now.busy).toBe(false) // The chat stays free
  expect((await state()).drafting).toEqual([expect.objectContaining({ title: 'Payroll dates', pieces: [piece.id] })])
  await expect.poll(async () => { const s = await state(); return [s.drafting.length, s.proposals[0]?.status] }, SLOW).toEqual([0, 'ready'])
  let p = (await state()).proposals[0]!; id = p.id; expect(p.files[0]!.body).toContain('15th'); expect((await state()).chats).toHaveLength(1)
  await call('revise', { id, text: 'It is the 20th now.' }); expect((await state()).drafting).toHaveLength(1); await expect.poll(async () => { p = (await state()).proposals[0]!; return p.files[0]!.body }, SLOW).toContain('20th'); await expect.poll(async () => (await state()).drafting.length, SLOW).toBe(0)
  expect((await state()).proposals).toHaveLength(1); expect(git(w.origin, 'rev-parse', 'main')).toBe(before)
  await call('discard', { id }); expect((await state()).proposals).toEqual([]); await expect(call('revise', { id, text: 'Once more' })).rejects.toThrow(/no longer be changed/)
})
it('asks again, and says why, when no draft came of it', async () => {
  await start((body) => last(body).includes('Please keep') ? [{ type: 'text', text: 'The Knowledge Base already says this.' }] : last(body).includes('tool_result') ? [{ type: 'text', text: 'Done.' }] : finish)
  let c = await say('When do we pay?'); const piece = () => c.items.flatMap((i) => (i.type === 'deliverable' ? [i.deliverable] : []))[0]!
  await call('deliverable', { chat: c.id, id: piece().id, keep: true }); await expect.poll(async () => { c = await call<ChatView>('chatOpen', { id: c.id }); return piece().state }, SLOW).toBe('asking'); expect(piece().said).toBe('The Knowledge Base already says this.')
})
