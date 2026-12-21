import { afterEach, beforeEach, expect, it } from 'vitest'
import { Backend } from '../src/main/backend'
import { plain, toDrafts } from '../src/main/suggest'
import { produces, requests, writeNotes } from '../src/shared/notes'
import type { AppState, Proposal, Workspace } from '../src/shared/types'
import { fakeClaude, git, makeWorld, type Script } from './world'

export const reply = (names: string[]) => JSON.stringify({ workspaces: names.map((name) => ({ name, purpose: `Handle ${name.toLowerCase()} \u2014 well.`, symbol: 'chart', folders: ['finance', 'finance', 'strategy'], deliverables: ['Monthly update'], always: ['Show the source.'], never: ['Guess a figure.'], requests: ['Draft this month'] })) })
let w: ReturnType<typeof makeWorld>, claude: Awaited<ReturnType<typeof fakeClaude>>, b: Backend
const start = async (script: Script, key = true) => {
  claude = await fakeClaude(script)
  const make = () => new Backend({ dataDir: w.data, phoneDir: w.dir, baseURL: claude.url, emit: () => {}, openExternal: () => {}, secrets: { has: () => key, get: () => (key ? 'a-stand-in-key' : null), set: () => {}, remove: () => {} } })
  b = make(); Object.assign(b.settings.value, { folder: w.clone(), repo: 'test/kb', name: 'Casey Lane', initials: 'cl', github: '1+test-user', setupDone: true }); b.settings.save()
  return make
}
type Suggested = { drafts: Omit<Workspace, 'id'>[]; ai: boolean; note?: string }
const suggest = (tasks: string[]) => b.handle('suggest', { role: 'Founder', tasks }, 'mac') as Promise<Suggested>
const state = async (where: 'mac' | 'phone' = 'mac') => await b.handle('state', undefined, where) as AppState
beforeEach(() => { w = makeWorld() })
afterEach(() => { b?.stop(); claude?.close(); w.done() })

it('drafts one workspace per task, and creates nothing by itself', async () => {
  await start(() => [{ type: 'text', text: reply(['Investor updates', 'Proposals', 'Runway']) }])
  const before = git(w.origin, 'rev-parse', 'main'), r = await suggest(['Investor update', 'Proposals', 'Runway'])
  expect(r).toMatchObject({ ai: true }); expect(r.drafts.map((d) => d.name)).toEqual(['Investor updates', 'Proposals', 'Runway'])
  expect(r.drafts[0]).toMatchObject({ reads: ['finance/', 'strategy/'], purpose: 'Handle investor updates, well.' })
  expect(new Set(r.drafts.map((d) => d.stone)).size).toBe(3)
  expect(claude.seen[0]!.output_config?.format).toBeTruthy(); expect(claude.seen[0]!.tools).toBeUndefined()
  const s = await state(); expect(s.workspaces.some((x) => x.mine)).toBe(false); expect(s.spent).toBeGreaterThan(0)
  expect(git(w.origin, 'rev-parse', 'main')).toBe(before)
})
it('still gives a start when the reply is broken or there is no key', async () => {
  await start(() => [{ type: 'text', text: '{"workspaces": [' }])
  expect(await suggest(['Plan the week'])).toMatchObject({ ai: false, note: expect.stringMatching(/did not come through/), drafts: [{ name: 'Plan the week' }] })
  b.stop(); claude.close(); w.done(); w = makeWorld(); await start(() => [], false)
  expect(await suggest(['Plan the week'])).toMatchObject({ ai: false, note: expect.stringMatching(/not connected/) })
})
it('keeps own workspaces on this Mac, usable at once, and through a restart', async () => {
  const make = await start((x) => (x.output_config?.format ? [{ type: 'text', text: reply(['Payroll', 'Runway']) }] : [{ type: 'text', text: 'Hello.' }]))
  const { drafts } = await suggest(['a task', 'b task'])
  await b.handle('addMine', { workspaces: drafts }, 'mac')
  const ids = (await state()).workspaces.map((x) => x.id)
  expect(ids).toContain('my-runway'); expect(ids).toContain('my-payroll-2'); expect(ids).toContain('payroll')
  await b.handle('chatSend', { id: null, workspace: 'my-runway', text: 'Hi' }, 'mac')
  await expect.poll(() => claude.seen.length).toBe(2)
  expect(claude.seen[1]!.system[1]!.text).toContain('Workspace: Runway'); expect(claude.seen[1]!.system[1]!.text).toContain('Monthly update')
  expect(git(w.origin, 'branch', '--list', 'kb/*')).toBe('')
  b.stop(); b = make(); expect((await state()).workspaces.some((x) => x.id === 'my-runway')).toBe(true)
})
it('shares one only through approval, then shows it once', async () => {
  await start(() => [{ type: 'text', text: reply(['Runway']) }])
  await b.handle('addMine', { workspaces: (await suggest(['Runway'])).drafts }, 'mac')
  const { id: _i, mine: _m, ...own } = (await state()).workspaces.find((x) => x.mine)!
  const p = await b.handle('saveWorkspace', { id: null, workspace: own }, 'mac') as Proposal
  expect(p).toMatchObject({ rules: true, problems: [] })
  await expect(b.handle('approve', { id: p.id, hash: p.hash, rulesConfirmed: false }, 'mac')).rejects.toThrow(/both founders/)
  await b.handle('removeMine', { id: 'my-runway' }, 'mac'); expect((await state()).workspaces.some((x) => x.mine)).toBe(false)
})
it('writes and reads its lists', () => {
  const n = writeNotes('Runway', ['Update', 'Forecast'], ['Draft it'])
  expect(produces(n)).toEqual(['Update', 'Forecast']); expect(requests(n)).toEqual(['Draft it']); expect(produces('')).toEqual([])
  expect(() => toDrafts(reply(['One']), 2)).toThrow(/missing/); expect(plain({ role: '', tasks: ['x'.repeat(200)] })[0]!.name.length).toBeLessThanOrEqual(40)
})
