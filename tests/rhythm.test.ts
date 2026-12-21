import { afterEach, beforeEach, expect, it } from 'vitest'
import { Backend } from '../src/main/backend'
import { briefDue, lastSlot } from '../src/main/rhythm'
import type { ChatView, Settings } from '../src/shared/types'
import { fakeClaude, git, makeWorld } from './world'

const at = (h: number, m = 0) => new Date(2026, 11, 22, h, m)
it('finds the latest planned sync, even one from last night', () => {
  const t = ['06:00', '18:00']
  expect(lastSlot(t, at(5, 59))).toBe('2026-12-21 18:00'); expect(lastSlot(t, at(6))).toBe('2026-12-22 06:00'); expect(lastSlot(t, at(17, 59))).toBe('2026-12-22 06:00'); expect(lastSlot(t, at(23))).toBe('2026-12-22 18:00')
})
it('knows when the brief is due, and catches up later the same day', () => {
  const b = { on: true, at: '07:00' }
  expect(briefDue(b, '2026-12-21', at(6, 59))).toBe(false); expect(briefDue(b, '2026-12-21', at(7))).toBe(true); expect(briefDue(b, '2026-12-21', at(15))).toBe(true)
  expect(briefDue(b, '2026-12-22', at(15))).toBe(false); expect(briefDue({ ...b, on: false }, '', at(9))).toBe(false)
})

let w: ReturnType<typeof makeWorld>, claude: Awaited<ReturnType<typeof fakeClaude>>, b: Backend
beforeEach(async () => {
  w = makeWorld(); claude = await fakeClaude(() => [{ type: 'text', text: '## Highlights\n- A quiet day.' }])
  b = new Backend({ dataDir: w.data, phoneDir: w.dir, baseURL: claude.url, emit: () => {}, openExternal: () => {}, secrets: { has: () => true, get: () => 'a-stand-in-key', set: () => {}, remove: () => {} } })
  Object.assign(b.settings.value, { folder: w.clone(), repo: 'test/kb', name: 'Casey Lane', initials: 'cl', github: '1+test-user', setupDone: true, about: { company: 'Four people selling rugs', work: 'Operations' } } satisfies Partial<Settings>); b.settings.save()
})
afterEach(() => { b.stop(); claude.close(); w.done() })

it('writes one brief a day, in order, and changes nothing', async () => {
  const before = git(w.origin, 'rev-parse', 'main')
  await b.rhythm(at(6, 30)); expect(b.settings.value).toMatchObject({ lastSync: '2026-12-22 06:00', briefChat: null })
  await b.rhythm(at(7, 1)); await expect.poll(() => claude.seen.length).toBe(1)
  await b.rhythm(at(7, 30)); await b.rhythm(at(12)); expect(claude.seen.length).toBe(1)
  const asked = JSON.stringify(claude.seen[0]!.messages), order = ['## Highlights', '## Urgent', '## On the horizon', '## What you may be missing', '## Ideas for today'].map((h) => asked.indexOf(h))
  expect(order.every((x, i) => x > (order[i - 1] ?? 0))).toBe(true); expect(claude.seen[0]!.system[1]!.text).toContain('Four people selling rugs')
  const view = await b.handle('chatOpen', { id: b.settings.value.briefChat }, 'phone') as ChatView
  expect(view.title).toBe('Daily brief, Tuesday, December 22'); expect(view.items.some((i) => i.type === 'user')).toBe(false)
  expect(git(w.origin, 'rev-parse', 'main')).toBe(before); expect(git(w.origin, 'branch', '--list', 'kb/*')).toBe('')
})
it('waits for a first brief until the day after setup', async () => {
  b.settings.value.setupDone = false; await b.handle('update', { setupDone: true }, 'mac')
  await b.rhythm(new Date()); expect(claude.seen.length).toBe(0)
})
it('keeps the brief, schedule and dictation settings on the Mac', async () => {
  expect((await import('../src/shared/types')).PHONE_METHODS).not.toEqual(expect.arrayContaining(['briefNow']))
  await expect(b.handle('update', { syncAt: ['25:00'] }, 'mac')).rejects.toThrow()
})
it('plays the new opening once for someone updating', () => {
  const make = () => new Backend({ dataDir: w.data, phoneDir: w.dir, emit: () => {}, openExternal: () => {}, secrets: { has: () => false, get: () => null, set: () => {}, remove: () => {} } })
  b.settings.value.introSeen = true; b.settings.save()
  const first = make(); expect(first.settings.value.introSeen).toBe(false); first.settings.value.introSeen = true; first.settings.save(); first.stop()
  const second = make(); expect(second.settings.value.introSeen).toBe(true); second.stop()
})
