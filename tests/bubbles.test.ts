import { expect, it } from 'vitest'
import { around, stack, talks } from '../src/renderer/src/Bubbles'
import type { TeamState } from '../src/shared/types'

it('puts unread chats first, then the latest, then people nobody has written to', () => {
  const say = (channel: number, at: string) => ({ id: channel, channel, login: 'sam', card: { name: 'Sam Reed' }, text: 'Hi', at, cheers: {} })
  const team: TeamState = { status: 'ready', offline: false, may: true, waiting: [], repo: 'acme/kb-chat', me: 'casey', channels: [{ id: 1, name: 'general', unread: 0 }, { id: 2, name: 'launch', unread: 0 }, { id: 3, name: 'Sam Reed', unread: 2, with: 'sam' }], people: ['casey', 'sam', 'lee'].map((login, joined) => ({ joined, login, card: { name: login }, here: true, canWrite: true })), messages: [say(1, '2026-01-01'), say(2, '2026-01-03'), say(3, '2026-01-02')] }
  expect(talks(team).map((t) => t.name)).toEqual(['Sam Reed', 'launch', 'general', 'lee']); expect(talks({ ...team, status: 'none' })).toEqual([])
})
it('sits close together however few chats there are, and never overlaps', () => {
  for (const n of [0, 1, 2, 3, 9]) { const seats = stack(n); expect(seats).toHaveLength(Math.min(3, n) + 1); seats.slice(1).forEach((p, i) => { const gap = Math.hypot(p[0] - seats[i]![0], p[1] - seats[i]![1]); expect(gap).toBeGreaterThan(88); expect(gap).toBeLessThan(98) }) }
})
it('opens chats out in rings that stay on screen and never overlap', () => {
  for (const [w, h] of [[860, 620], [1320, 860], [1920, 1080]] as const) for (const n of [1, 2, 3]) { const [right, y] = stack(n).at(-1)!, spots = around(40, w - right, y, w, h); expect(spots.length).toBeGreaterThan(14); for (const [i, a] of spots.entries()) { expect(w - right + a.x).toBeLessThan(w - 30); expect(y + a.y).toBeLessThan(h - 30); for (const b of spots.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(88) } }
})
