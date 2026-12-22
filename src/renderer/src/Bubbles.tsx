import { useEffect, useMemo, useState } from 'react'
import type { SignName } from '../../shared/signs'
import type { TeamState } from '../../shared/types'
import { Icon } from './Icon'
import { Orb } from './Orb'
import { useStore } from './store'
import { Face, Room, Talking } from './Team'

type Talk = { key: string; name: string; sign?: SignName; channel?: number; login?: string; unread: number; at: string }
/** Unread first, then whatever was said last. People nobody has written to yet come at the end. */
export function talks(team: TeamState | null): Talk[] {
  if (team?.status !== 'ready') return []
  const last = new Map<number, string>(); for (const m of team.messages) if (m.at > (last.get(m.channel) ?? '')) last.set(m.channel, m.at)
  const open = team.channels.map((c): Talk => ({ key: `c${c.id}`, name: c.name, sign: c.sign, channel: c.id, login: c.with, unread: c.unread, at: last.get(c.id) ?? '' })).sort((a, b) => Number(!!b.unread) - Number(!!a.unread) || b.at.localeCompare(a.at) || a.name.localeCompare(b.name))
  return [...open, ...team.people.filter((p) => p.login !== team.me && p.canWrite && !team.channels.some((c) => c.with === p.login)).map((p): Talk => ({ key: `p${p.login}`, name: p.card.name, login: p.login, unread: 0, at: '' }))]
}

/** Places around a point, ring by ring, that fit in the window. The first in each ring is straight across, and the rest open out to both sides. */
export function around(count: number, x: number, y: number, w: number, h: number): { x: number; y: number; ring: number }[] {
  const spots: { x: number; y: number; ring: number }[] = []
  for (let ring = 0; ring < 6 && spots.length < count; ring++) { const r = 112 + ring * 98, room = Math.floor(2 * Math.PI * r / 98); for (let i = 0; i < room && spots.length < count; i++) { const a = Math.PI + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 2 * Math.PI / room, X = Math.cos(a) * r, Y = Math.sin(a) * r; if (x + X > 130 && x + X < w - 48 && y + Y > 100 && y + Y < h - 66) spots.push({ x: X, y: Y, ring }) } }
  return spots
}

/** From the window's right edge and top. However few there are, they sit together as one gentle arc, and All chats closes it. */
export const stack = (n: number): (readonly [number, number])[] => ([[[58, 150]], [[56, 142], [64, 236]], [[54, 140], [80, 231], [62, 324]], [[54, 136], [82, 226], [90, 319], [62, 408]]] as const)[Math.min(3, n)]!.map((p) => p)
const EDGE = 175
/** The latest chats, resting in the corner. They step back while someone is working, and return when the pointer comes near. */
export function Bubbles({ team, onOpen }: { team: TeamState | null; onOpen: (channel?: number) => void }) {
  const { api, act, s } = useStore(), look = s.settings.orbs, [all, setAll] = useState(false), [working, setWorking] = useState(false), [near, setNear] = useState(false), [size, setSize] = useState({ w: innerWidth, h: innerHeight }), list = useMemo(() => talks(team), [team]), narrow = size.w < 980
  useEffect(() => {
    let rest: ReturnType<typeof setTimeout>, close = false; const busy = () => { setWorking(true); clearTimeout(rest); rest = setTimeout(() => setWorking(false), 7000) }
    const move = (e: PointerEvent) => { const corner = e.clientX > innerWidth - 64 && e.clientY < 64, strip = e.clientX > innerWidth - EDGE && e.clientY < 480, now = corner || (strip && (close || innerWidth >= 980)); if (now !== close) setNear(close = now) }
    const press = (e: PointerEvent) => { if (e.clientX <= innerWidth - EDGE) busy() }, resize = () => setSize({ w: innerWidth, h: innerHeight }), key = (e: KeyboardEvent) => { if (e.key === 'Escape') setAll(false); else if (e.key !== 'Tab' && !e.metaKey) busy() }
    addEventListener('pointermove', move); addEventListener('pointerdown', press); addEventListener('wheel', busy, { passive: true }); addEventListener('keydown', key); addEventListener('resize', resize)
    return () => { clearTimeout(rest); removeEventListener('pointermove', move); removeEventListener('pointerdown', press); removeEventListener('wheel', busy); removeEventListener('keydown', key); removeEventListener('resize', resize) }
  }, [])
  const open = (t: Talk) => t.channel ? onOpen(t.channel) : void act(async () => { const r = await api.teamPerson({ login: t.login! }); onOpen(r.channel) })
  const bubble = (t: Talk, style: React.CSSProperties) => <button key={t.key} className={t.unread ? 'bubble new-words' : 'bubble'} style={style} title={t.name} aria-label={`Chat: ${t.name}${t.unread ? `, ${t.unread} new` : ''}`} onClick={() => open(t)}>{t.login ? <Face name={t.name} login={t.login} /> : <Room key={t.sign} id={t.channel!} name={t.name} sign={t.sign} />}<span>{t.login ? t.name.split(' ')[0] : t.name}</span>{!!t.unread && <b className="new">{t.unread}</b>}</button>
  const seats = stack(list.length), HUB = seats.at(-1)!, hub = { x: size.w - HUB[0], y: HUB[1] }, spots = all ? around(list.length, hub.x, hub.y, size.w, size.h) : [], more = list.length - spots.length, shown = more > 0 ? spots.slice(0, -1) : spots, end = spots.at(-1), rings = [...new Set(spots.map((p) => p.ring))]
  const from = (p: { x: number; y: number; ring: number }, i: number) => ({ right: HUB[0] - p.x - 42, top: HUB[1] + p.y - 31, '--x': `${-p.x}px`, '--y': `${-p.y}px`, animationDelay: `${p.ring * 70 + i * 16}ms` }) as React.CSSProperties
  return <Talking team={team}><div role="navigation" aria-label="Chats" className={`bubbles${all ? ' all' : ''}${!all && !near && (working || narrow) ? ' away' : ''}${narrow ? ' narrow' : ''}`} onFocus={(e) => { if (e.target.matches(':focus-visible')) setNear(true) }} onBlur={() => setNear(false)}>
    {all ? <><div className="bubble-veil" onClick={() => setAll(false)} />{rings.map((r) => <i key={r} className="bubble-ring" style={{ right: HUB[0], top: HUB[1], '--r': `${224 + r * 196}px`, animationDelay: `${r * 90}ms` } as React.CSSProperties} />)}{shown.map((p, i) => bubble(list[i]!, from(p, i)))}{more > 0 && end && <button className="bubble" style={from(end, shown.length)} onClick={() => onOpen()}><Orb name="more" look={look}><b>+{more + 1}</b></Orb><span>More</span></button>}</>
      : list.slice(0, 3).map((t, i) => bubble(t, { right: seats[i]![0] - 42, top: seats[i]![1] - 31, transitionDelay: `${i * 45}ms` }))}
    <button className="bubble hub" style={{ right: HUB[0] - 42, top: HUB[1] - 31 }} aria-expanded={all} aria-label={all ? 'Close all chats' : 'Open all chats'} onClick={() => (list.length ? setAll(!all) : onOpen())}><Orb name="hub" look={look}><Icon name={all ? 'close' : 'chats'} size={25} /></Orb><span>{all ? 'Close' : 'All chats'}</span></button>
  </div></Talking>
}
