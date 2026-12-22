import { expect, it } from 'vitest'
import { around, talks } from '../src/renderer/src/Bubbles'
import type { TeamState } from '../src/shared/types'

it('puts unread chats first, then the latest, then people nobody has written to', () => {
  const say = (channel: number, at: string) => ({ id: channel, channel, login: 'sam', card: { name: 'Sam Reed' }, text: 'Hi', at, cheers: {} })
  const team: TeamState = { status: 'ready', repo: 'acme/kb-chat', me: 'casey', channels: [{ id: 1, name: 'general', unread: 0 }, { id: 2, name: 'launch', unread: 0 }, { id: 3, name: 'Sam Reed', unread: 2, with: 'sam' }], people: ['casey', 'sam', 'lee'].map((login) => ({ login, card: { name: login }, canWrite: true })), messages: [say(1, '2026-01-01'), say(2, '2026-01-03'), say(3, '2026-01-02')] }
  expect(talks(team).map((t) => t.name)).toEqual(['Sam Reed', 'launch', 'general', 'lee']); expect(talks({ ...team, status: 'none' })).toEqual([])
})
it('opens chats out in rings that stay on screen and never overlap', () => {
  for (const [w, h] of [[860, 620], [1320, 860], [1920, 1080]] as const) { const spots = around(40, w - 58, 355, w, h); expect(spots.length).toBeGreaterThan(14); for (const [i, a] of spots.entries()) { expect(w - 58 + a.x).toBeLessThan(w - 30); expect(355 + a.y).toBeLessThan(h - 30); for (const b of spots.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(62) } }
})
