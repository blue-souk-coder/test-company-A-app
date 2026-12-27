import { Fragment, useEffect, useRef, useState } from 'react'
import { CHIEF } from '../../shared/chief'
import type { Look } from '../../shared/types'
import { contours, land, world, type Lines } from './atlas'
import { DESKLAND, joins, MERGE, VALLEY, FIGURE, FOLDERS, LOGO, BESIDE, GILT, KNOTS, PLACES, TIES, WIDE, pulse, sound, RANGE, swarm, warm, type Move } from './field'
import { home, sky } from './night'
import { Icon } from './Icon'
import { Seal } from './Seal'

/** After the welcome: the trouble with far-apart teams and with businesses handed down, what happens when it all comes home, and who looks after it. All of it on one map. */
/** When each scene begins. Long enough to read, short enough to keep watching. */
const WORLD = 1.3, HANDED = 6.8, GATHER = 12.4, SHELVES = 15.8, BRIEF = 19.8, COMMITS = 27, ONEHOME = 31.8, FULL = 35.4, TUNED = 47.4
/** Two scenes with the same headline share it: it stays where it is, and only the line under it changes. */
const SAY: [number, string, string][] = [
  [0.3, 'Small, asynchronous teams lose days to the chaos around the\u00a0work.', 'Waiting on replies. Chasing updates. Meeting just to catch up.'],
  [HANDED, 'Taking over a business takes more hours than there are in\u00a0a\u00a0week.', 'Client lists, payroll, taxes, permits. Some on paper, some only in someone\u2019s head.'],
  [GATHER, 'The Knowledge Base organizes the chaos into an efficient, operational\u00a0business.', 'Every file, message and meeting begins to find its place.'],
  [SHELVES, 'The Knowledge Base organizes the chaos into an efficient, operational\u00a0business.', 'Checked, connected and kept up to date for you.'],
  [BRIEF, 'Every morning, a daily brief is waiting for\u00a0you.', 'Your schedule, your priority emails, and what\u2019s new in the Knowledge Base.'],
  [COMMITS, 'Do your work on-the-fly, keeping your efforts synchronized in near\u00a0real-time.', ''],
  [ONEHOME, 'Everything is organized into one home: the Knowledge\u00a0Base.', 'Organized, up to date, and yours.'],
  [FULL, 'Every piece finds its place, everything connects, and your time comes back to you.', 'Looked after every day, on every screen you use.'],
  [TUNED, 'And your new personal assistant is looking after it all for\u00a0you.', 'Let\u2019s win back your Sundays.']
]
const LAST = FULL + 3.2
/** Bare sand has found the figure, and the last words are up. The plate is sounded, and as the sand falls back the gold lines and the names fill in: DETAIL. */
const RUNG = LAST + 2, DETAIL = RUNG + 1.7
/** The last line writes itself while the sand finds its way: each part as more of the figure settles, and the line under it when the figure is whole. */
const WRITTEN: [number, string][] = [[FULL + 0.5, 'Every piece finds its place,'], [FULL + 2.1, 'everything connects,'], [LAST + 0.6, 'and your time comes back to you.']], SEALED = DETAIL + 1.5
/** When the lines are pulled into each next pattern. It starts as chaos, spreads a world apart, comes loose again in a business handed down, and from there the order only grows: a map, a home, and the finished figure. */
const MOVES: Move[] = [{ at: 0, to: 'torn' }, { at: WORLD, to: 'world', quick: 1.2 }, { at: HANDED + 0.1, to: 'torn', quick: 1.2 }, { at: GATHER + 0.1, to: 'home' }, { at: BRIEF + 0.1, to: 'dawn', quick: 1.3 }, { at: COMMITS + 0.1, to: 'merge', quick: 1.4 }, { at: ONEHOME + 0.1, to: 'logo', quick: 1.25 }, { at: FULL, to: 'flow' }]
const DOES = [['Bring any question', 'Answers come from your own work, with links to the source.'], ['Hand over the work', 'You get a finished draft. Nothing is saved until you approve it.'], ['Start the day ahead', 'Each morning: what happened, what is urgent, what is next.'], ['Keep it all in step', 'What you save is there for anyone you work with, in near real-time.']] as const
const ONE = 8, HOMECOMING = 6, MEET = TUNED + 5.6
const MOON = '219,229,243', GOLD = '235,203,160', BLUE = '143,180,227'
const SERIF = 'ui-serif,"New York",Georgia,serif', SANS = '-apple-system,BlinkMacSystemFont,system-ui,sans-serif'
const clamp = (x: number) => Math.min(1, Math.max(0, x)), ease = (x: number) => { const t = clamp(x); return t * t * t * (t * (t * 6 - 15) + 10) }, out = (x: number) => 1 - (1 - clamp(x)) ** 3
const rand = (i: number, k: number) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s) }
const range = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1))

/** One frame's worth of drawing tools. Units are the size of the picture, around its middle. `p` is seconds into the beat, `s` how present it is. */
export type Pen = { lit?: number; /** Seconds since the finished plate was sounded. */ rung?: number; c: CanvasRenderingContext2D; u: number; tall: boolean; w: number; h: number; t: number; p: number; s: number; seat: { x: number; y: number; r: number } }
export const glow = ({ c }: Pen, x: number, y: number, r: number, tint: string, a: number) => { if (a < 0.004) return; const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${tint},${a})`); g.addColorStop(0.35, `rgba(${tint},${a * 0.38})`); g.addColorStop(0.7, `rgba(${tint},${a * 0.07})`); g.addColorStop(1, `rgba(${tint},0)`); const was = c.globalAlpha; c.globalAlpha = 1; c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); c.globalAlpha = was }
const text = ({ c, u }: Pen, s: string, x: number, y: number, size: number, tint: string, a: number, face = SANS, weight = 400, align: CanvasTextAlign = 'left', least = 0) => { if (a < 0.01) return; const k = c.getTransform().a / Math.min(devicePixelRatio, 2); c.save(); c.translate(x, y); c.scale(1 / k, 1 / k); c.font = `${weight} ${Math.max(size * k, least * k / u)}px ${face}`; c.textAlign = align; c.fillStyle = `rgba(${tint},${a})`; if (least) { c.shadowColor = 'rgba(5,9,18,.95)'; c.shadowBlur = 14 } c.fillText(s, 0, 0); c.restore() }
/** Contour lines that surface one level after another. */
const map = ({ c, u, s }: Pen, lines: Lines, a: number, rise = 1, tint = BLUE, top = GOLD) => lines.forEach((l, i) => { const k = ease(rise * (lines.length + 4) / 4 - i / 4); if (k < 0.01) return; const high = i / lines.length; c.strokeStyle = `rgba(${high > 0.72 ? top : tint},${s * a * k * (l.bold ? 0.62 : 0.3 + 0.16 * high)})`; c.lineWidth = (l.bold ? 1.25 : 0.75) / u; c.stroke(l.path) })

const memo = <T,>(make: () => T) => { let v: T | undefined; return () => (v ??= make()) }
const SMALL = memo(() => contours(land([{ x: -0.3, y: 0.1, h: 0.75, r: 0.36 }, { x: 0.32, y: -0.12, h: 1, r: 0.4 }], 1), [-1, -0.7, 1, 0.7], 0.04, range(0.12, 0.98, 10)))
const TRAILS = [[0, 2], [2, 4], [2, 1], [1, 3], [3, 4], [0, 1]] as const

// 1. The world at 2:14 in the morning in Lisbon, drawn out of the chaos it starts from
const place = (n: Pen) => { const W = n.tall ? 2.26 : Math.min(3.1, n.w * 0.86 / n.u), k = W / 330; return (lon: number, lat: number) => [(lon - 18) * k, -(lat - 22) * k * 1.12 - 0.04] as const }
const CITIES = [[-74, 40.7, 'New York', '9:14 PM'], [139.7, 35.7, 'Tokyo', '11:14 AM'], [-9.1, 38.7, 'Lisbon', '2:14 AM']] as const
const shade = (sun: number) => ease((sun + 0.16) / 0.4)
/** The land, dot by dot. */
function earth(n: Pen, a: number) {
  const { c, u, t } = n, at = place(n), size = Math.max(1.5, u * 0.0062) / u, day = new Path2D(), dusk = new Path2D(), dark = new Path2D(), city = new Path2D()
  world().forEach((d, i) => { const [x, y] = at(d.lon, d.lat), l = shade(d.sun), to = l > 0.66 ? day : l > 0.15 ? dusk : rand(i, 2) > 0.93 ? city : dark; to.moveTo(x + size / 2, y); to.arc(x, y, size / 2, 0, 7) })
  c.fillStyle = `rgba(${MOON},${0.86 * a})`; c.fill(day); c.fillStyle = `rgba(${BLUE},${0.6 * a})`; c.fill(dusk); c.fillStyle = `rgba(${BLUE},${0.36 * a})`; c.fill(dark); c.fillStyle = `rgba(${GOLD},${(0.75 + 0.15 * Math.sin(t * 1.4)) * a})`; c.fill(city)
}
function asleep(n: Pen) {
  const { c, u, p, s, tall } = n, at = place(n), [lx, ly] = at(CITIES[2][0], CITIES[2][1]); earth(n, s * ease((p - 1.5) / 1))
  CITIES.forEach(([lon, lat, name, time], i) => { const k = ease((p - 1.7 - i * 0.3) / 1), [x, y] = at(lon, lat), sleeping = i === 2; if (k < 0.01) return
    for (let r = 0; r < 5; r++) { const wave = sleeping ? 0 : 0.012 * Math.sin(p * 1.3 - r * 0.8); c.strokeStyle = `rgba(${sleeping ? BLUE : GOLD},${s * k * (0.75 - r * 0.14)})`; c.lineWidth = 1 / u; c.beginPath(); for (let q = 0; q <= 40; q++) { const a = q / 40 * Math.PI * 2, R = (0.016 + r * 0.02 + wave) * k * (1 + 0.12 * Math.sin(2 * a + i + r * 0.3) + 0.08 * Math.sin(3 * a + i * 2)); if (q) c.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R * 0.8); else c.moveTo(x + R, y) } c.stroke() }
    c.fillStyle = `rgba(${sleeping ? BLUE : '255,233,198'},${s * k})`; c.beginPath(); c.arc(x, y, 0.009, 0, 7); c.fill()
    const ty = y + (sleeping ? 0.2 : 0.18), nudge = tall ? [0.04, -0.12, 0][i]! : 0; text(n, time, x + nudge, ty, 0.062, MOON, s * k, SERIF, 400, 'center', 15); text(n, sleeping ? `${name}, asleep` : name, x + nudge, ty + Math.max(0.045, 15 / u), 0.029, MOON, s * k * 0.68, SANS, 500, 'center', 11) })
  // Two questions set out. Neither is answered.
  ;[0, 1].forEach((i) => { const [x, y] = at(CITIES[i]![0], CITIES[i]![1]), k = ease((p - 2.8 - i * 0.7) / 1.9); if (k < 0.01) return; const mx = (x + lx) / 2, my = Math.min(y, ly) - Math.abs(x - lx) * 0.42, on = (v: number) => [(1 - v) ** 2 * x + 2 * v * (1 - v) * mx + v * v * lx, (1 - v) ** 2 * y + 2 * v * (1 - v) * my + v * v * ly] as const
    const g = c.createLinearGradient(x, 0, lx, 0); g.addColorStop(0, `rgba(${GOLD},${0.9 * s})`); g.addColorStop(1, `rgba(${BLUE},${0.35 * s})`); c.strokeStyle = g; c.lineWidth = 1.5 / u; c.beginPath(); c.moveTo(x, y); for (let v = 0.02; v <= k; v += 0.02) c.lineTo(...on(v)); c.stroke(); const [hx, hy] = on(k); glow(n, hx, hy, 0.05, GOLD, s * (1 - ease((k - 0.9) / 0.1) * 0.8)) })
}

// 2. A business that has been here a long time, and everything that comes with it, wherever it was left
const LEFT: [string, string, number, number, number][] = [['Client list', 'in a notebook', -0.6, -0.47, -0.2], ['Payroll', 'on paper', -1.02, -0.17, 0.13], ['Tax records', 'in a drawer', -0.62, 0.1, -0.1], ['Bank accounts', 'two of them', 0.6, -0.47, 0.17], ['Permits', 'on the wall', 1.02, -0.17, -0.14], ['Schedule', 'from memory', 0.62, 0.1, 0.1]]
function handed(n: Pen) {
  const { c, u, t, p, s, tall } = n, made = ease((p - 0.3) / 1.5), lamp = ease((p - 1.3) / 1.2), Y = -0.01; glow(n, 0, Y + 0.05, 0.6, '242,190,120', 0.26 * s * lamp)
  // The shop: a cornice, a sign with its year, an awning, a window and a door
  c.save(); c.translate(0, Y); c.lineCap = c.lineJoin = 'round'; const L = -0.29, R = 0.29, top = -0.25, foot = 0.25, line = (points: number[][], k: number, tint: string, a: number, wide = 1.3) => { if (k <= 0) return; const many = points.slice(1).map((q, i) => Math.hypot(q[0]! - points[i]![0]!, q[1]! - points[i]![1]!)); let left = many.reduce((a, b) => a + b, 0) * Math.min(1, k); c.beginPath(); c.moveTo(points[0]![0]!, points[0]![1]!); for (let i = 0; i < many.length && left > 0; i++) { const f = Math.min(1, left / many[i]!); c.lineTo(points[i]![0]! + (points[i + 1]![0]! - points[i]![0]!) * f, points[i]![1]! + (points[i + 1]![1]! - points[i]![1]!) * f); left -= many[i]! } c.strokeStyle = `rgba(${tint},${a * s})`; c.lineWidth = wide / u; c.stroke() }
  const box = (x: number, y: number, w: number, h: number) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]
  line([[L, foot], [L, top], [R, top], [R, foot]], made, GOLD, 0.95, 1.6); line([[L - 0.03, top], [L - 0.03, top - 0.035], [R + 0.03, top - 0.035], [R + 0.03, top], [L - 0.03, top]], made, GOLD, 0.95, 1.6); line([[L - 0.09, foot], [R + 0.09, foot]], made, GOLD, 0.7)
  const wash = (x: number, y: number, w: number, h: number, a: number) => { const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, `rgba(255,214,150,${a * s * lamp})`); g.addColorStop(1, `rgba(255,214,150,${a * 0.3 * s * lamp})`); c.fillStyle = g; c.fillRect(x, y, w, h) }
  wash(-0.24, 0.0, 0.29, 0.17, 0.32); wash(0.12, 0.0, 0.1, 0.13, 0.32); line(box(-0.24, 0.0, 0.29, 0.17), made * 1.2 - 0.2, MOON, 0.7, 1.1); line([[-0.095, 0], [-0.095, 0.17]], made * 1.3 - 0.3, MOON, 0.45, 1); line(box(0.1, -0.02, 0.14, foot + 0.02), made * 1.2 - 0.2, MOON, 0.7, 1.1); line(box(0.12, 0, 0.1, 0.13), made * 1.3 - 0.3, MOON, 0.45, 1)
  const drop = ease((p - 0.9) / 0.9), N = 8, step = (R - L + 0.04) / N; for (let i = 0; i < N; i++) { const x = L - 0.02 + i * step; c.beginPath(); c.moveTo(x + step * 0.12, -0.115); c.lineTo(x, -0.06); c.quadraticCurveTo(x + step / 2, -0.06 + 0.034 * drop, x + step, -0.06); c.lineTo(x + step * 0.88, -0.115); c.closePath(); c.fillStyle = `rgba(${i % 2 ? '18,30,52' : GOLD},${(i % 2 ? 0.8 : 0.26) * s * drop})`; c.fill(); c.strokeStyle = `rgba(${GOLD},${0.7 * s * drop})`; c.lineWidth = 1 / u; c.stroke() }
  text(n, 'Est. 1987', 0, -0.163, 0.066, '250,238,216', s * ease((p - 1.1) / 0.8), SERIF, 400, 'center', 14); c.restore()
  // What was left behind, never quite at rest
  LEFT.forEach(([name, where, x0, y0, lean], i) => {
    const k = s * ease((p - 1.5 - i * 0.24) / 0.8); if (k < 0.01) return; const come = 1 - ease((p - 1.5 - i * 0.24) / 1.5), x = x0 * (tall ? 0.76 : 1) * (1 + 0.16 * come) + 0.013 * Math.sin(t * 0.7 + i * 2), y = (tall ? y0 * 1.5 + (y0 > 0 ? 0.28 : 0.02) : y0 + 0.06) + 0.012 * Math.cos(t * 0.6 + i * 1.7) - 0.05 * come, w = 0.068, h = 0.088, f = 0.022
    c.save(); c.translate(x, y); c.rotate(lean + 0.05 * Math.sin(t * 0.5 + i)); c.beginPath(); c.moveTo(-w / 2, -h / 2); c.lineTo(w / 2 - f, -h / 2); c.lineTo(w / 2, -h / 2 + f); c.lineTo(w / 2, h / 2); c.lineTo(-w / 2, h / 2); c.closePath(); c.fillStyle = `rgba(12,20,36,${0.92 * k})`; c.fill(); c.strokeStyle = `rgba(${MOON},${0.85 * k})`; c.lineWidth = 1.2 / u; c.stroke(); c.beginPath(); c.moveTo(w / 2 - f, -h / 2); c.lineTo(w / 2 - f, -h / 2 + f); c.lineTo(w / 2, -h / 2 + f); c.stroke()
    c.strokeStyle = `rgba(${GOLD},${0.6 * k})`; c.lineWidth = 1 / u; for (let q = 0; q < 3; q++) { const wide = w * [0.58, 0.44, 0.52][(q + i) % 3]!; c.beginPath(); c.moveTo(-w * 0.3, -0.004 + q * 0.016); c.lineTo(-w * 0.3 + wide, -0.004 + q * 0.016); c.stroke() } c.restore()
    const under = y + h / 2 + Math.max(0.045, 17 / u); text(n, name, x, under, 0.04, '242,245,250', k, SERIF, 400, 'center', 13); text(n, where, x, under + Math.max(0.036, 14 / u), 0.026, MOON, k * 0.7, SANS, 400, 'center', 11)
  }); c.lineCap = 'butt'; c.lineJoin = 'miter'
}

// 7. All of it folds into the house, and the light comes on
export function logo(n: Pen) {
  const { c, u, p, s } = n, made = ease((p - 1.4) / 0.8), lit = ease((p - 2.2) / 1.1)
  if (made < 0.01) return
  // Rings spread over the land as it comes home
  const ring = ease((p - 1.7) / 2.4); c.lineWidth = 1 / u; for (let k = 0; k < 9; k++) { const a = s * ease(ring * 3 - k * 0.22) * (0.34 - k * 0.034); if (a < 0.01) continue; c.strokeStyle = `rgba(${GOLD},${a})`; c.beginPath(); for (let q = 0; q <= 90; q++) { const v = q / 90 * Math.PI * 2, R = (0.62 + k * 0.105) * (1 + 0.045 * Math.sin(2 * v + 0.7 + n.t * 0.1 + k * 0.12) + 0.035 * Math.sin(3 * v - 1 + k * 0.17)); if (q) c.lineTo(Math.cos(v) * R * 1.18, Math.sin(v) * R * 0.86 - 0.03); else c.moveTo(R * 1.18 * 1, Math.sin(v) * R - 0.03) } c.stroke() }
  const S = LOGO / 1024; glow(n, 0, 0.06, 1.1, '235,217,184', 0.2 * s * lit); c.save(); c.translate(0, -0.03); c.scale(S, S); c.translate(-512, -512); home(c, s * made, 0.25 + 0.75 * lit); c.restore()
}

// 4. The library as a mapped range. Each peak is a folder, and light runs along the golden lines between them.
const trail = (a: number, b: number, v: number) => { const p = FOLDERS[a]!, q = FOLDERS[b]!, dx = q.x - p.x, dy = q.y - p.y, k = Math.sin(v * Math.PI) * 0.16 * (a < b ? 1 : -1), wob = Math.sin(v * Math.PI * 3) * 0.018 * Math.sin(v * Math.PI); return [p.x + dx * v - dy * (k + wob), p.y + dy * v + dx * (k + wob)] as const }
export function library(n: Pen) {
  const { c, u, p, s, tall } = n; c.save(); if (tall) c.scale(0.92, 0.92); map(n, RANGE(), 0.24 * ease(p / 1.2), 1)
  c.lineCap = 'round'; TRAILS.forEach(([a, b], i) => { const k = ease((p - 1.2 - i * 0.24) / 1.2); if (k < 0.01) return
    const run = (from: number, to: number) => { c.beginPath(); for (let q = 0; q <= 24; q++) { const [x, y] = trail(a, b, from + (to - from) * q / 24); if (q) c.lineTo(x, y); else c.moveTo(x, y) } }
    run(0, k); c.strokeStyle = `rgba(${GOLD},${0.09 * s})`; c.lineWidth = 6 / u; c.stroke(); c.strokeStyle = `rgba(${GOLD},${0.5 * s})`; c.lineWidth = 1.1 / u; c.stroke()
    // The light itself: a bright head with a long, thinning tail. It leaves one folder and fades into the next.
    for (let m = 0; m < 2; m++) { const on = p - 2 - i * 0.24, v = ((on * 0.42 + m * 0.5 + i * 0.13) % 1 + 1) % 1, way = i % 2 ? 1 - v : v, tail = 0.26 * (i % 2 ? 1 : -1), lit = s * ease(on / 0.6) * Math.min(1, v * 7, (1 - v) * 7); if (lit < 0.01) continue
      for (let q = 0; q < 9; q++) { const end = clamp(way + tail * (1 - q / 9)); run(end, way); c.strokeStyle = `rgba(255,226,180,${lit * 0.17})`; c.lineWidth = (0.9 + q * 0.17) / u; c.stroke() }
      const [x, y] = trail(a, b, way); glow(n, x, y, 0.036, '255,236,204', lit * 0.85) } }); c.lineCap = 'butt'
  FOLDERS.forEach((f, i) => { if (!f.name) return; const k = s * ease((p - 0.8 - i * 0.18) / 0.9), tri = 0.017; glow(n, f.x, f.y, 0.12, GOLD, 0.3 * k); c.fillStyle = `rgba(255,233,198,${k})`; c.beginPath(); c.moveTo(f.x, f.y - tri); c.lineTo(f.x + tri, f.y + tri * 0.75); c.lineTo(f.x - tri, f.y + tri * 0.75); c.fill(); text(n, f.name, f.x, f.y - 0.05, 0.047, '242,245,250', k, SERIF, 400, 'center', 14) })
  c.restore()
}

// 5. Sunrise, and the daily brief writing itself. It is the app's own brief: the same headings, in the same order.
const NEWS: [string, string][] = [['Today', '9:00 supplier call, 1:00 client visit, 4:30 team catch-up'], ['Emails that need you', 'Dana needs an answer on the revised quote.'], ['Urgent', 'Payroll is due by 5 PM.'], ['New in the Knowledge Base', 'The updated price list was approved last night.']]
export function brief(from_: Pen) {
  const { c, p, s, tall } = from_, z = tall ? 1.62 : 1, gap = tall ? 0.16 : 0.118, n = { ...from_, u: from_.u * z }, up = ease(p / 3); glow(from_, 0, 0.5 - 0.42 * up, 1.35, '242,170,96', 0.22 * s * up); map(from_, VALLEY[tall ? 1 : 0].lines(), 0.3, p / 2.4)
  c.save(); c.translate(0, -0.12 + 0.05 * (1 - up)); c.scale(z, z); const at = (from: number, long = 0.7) => s * ease((p - from) / long)
  text(n, '7:00 AM', 0, tall ? -0.31 : -0.275, 0.026, GOLD, at(0.7), SANS, 500, 'center', 11); text(n, 'Good morning', 0, -0.185, 0.078, '242,245,250', at(0.8), SERIF, 400, 'center', 20)
  NEWS.forEach(([title, line], i) => { const y = -0.075 + i * gap, from = 1.25 + i * 0.75, said = clamp((p - from - 0.15) / 0.7); text(n, title, 0, y, 0.025, GOLD, at(from, 0.5), SANS, 600, 'center', 11); text(n, line.slice(0, Math.ceil(line.length * said)), 0, y + (tall ? 0.062 : 0.045), 0.031, MOON, s * ease(said * 1.6) * 0.95, SANS, 400, 'center', 12) })
  c.restore()
}

// 6. The people around one person, near or far, all in step. One saves, the work rises into the Knowledge Base, and it goes out from there to everyone else.
const DESKS = ['Your assistant', 'You', 'Your team'], FIRST = 1, SENT = 1.5, TRIP = 0.95, BACK = SENT + TRIP + 0.15, THERE = BACK + TRIP
export function commits(n: Pen) {
  const { c, u, p, s, tall } = n, { desks, r, hub, core } = MERGE(tall), S = core * 1.5 / 1024, met = ease((p - SENT - TRIP + 0.1) / 0.4)
  map(n, DESKLAND[tall ? 1 : 0]!.lines(), 0.3, p / 2.2); glow(n, hub[0], hub[1], core * 3.4, GOLD, s * (0.1 + 0.4 * met)); c.save(); c.translate(hub[0], hub[1] + core * 0.02); c.scale(S, S); c.translate(-512, -512); home(c, s * (0.35 + 0.65 * met) * ease((p - 0.5) / 0.8), 0.3 + 0.7 * met); c.restore()
  c.lineCap = 'round'
  desks.forEach(([x, y], k) => {
    const mine = k === FIRST, on = s * ease((p - 0.4 - (mine ? 0 : 0.35)) / 0.8), has = mine ? 1 : ease((p - THERE + 0.1) / 0.5), w = r * 0.62, h = w * 0.62, top = y - r * 0.5, lit = mine || has > 0.5
    c.strokeStyle = `rgba(${lit ? GOLD : MOON},${on * (lit ? 0.9 : 0.6)})`; c.lineWidth = 1.3 / u; c.beginPath(); c.roundRect(x - w / 2, top, w, h, w * 0.07); c.stroke(); c.beginPath(); c.moveTo(x - w * 0.68, top + h + w * 0.09); c.lineTo(x + w * 0.68, top + h + w * 0.09); c.stroke()
    // Two lines everyone already has. The third is the new work: written on the first desk, and on the others once it reaches them.
    for (let q = 0; q < 3; q++) { const wide = [0.62, 0.44, 0.54][q]! * w * (q < 2 ? ease((p - 0.6 - q * 0.12) / 0.5) : mine ? ease((p - 0.95) / 0.45) : has); if (wide < 0.002) continue; c.strokeStyle = `rgba(${q === 2 ? GOLD : BLUE},${on * (q === 2 ? 1 : 0.6)})`; c.beginPath(); c.moveTo(x - w * 0.34, top + h * (0.28 + q * 0.23)); c.lineTo(x - w * 0.34 + wide, top + h * (0.28 + q * 0.23)); c.stroke() }
    text(n, DESKS[k]!, x, y + r * 0.34, r * 0.21, '242,245,250', on, SERIF, 400, 'center', 13)
    const say = (words: string, a: number, tint: string) => text(n, words, x, y + r * 0.34 + Math.max(r * 0.2, 15 / u), r * 0.13, tint, on * a, SANS, 500, 'center', 11), sent = ease((p - SENT) / 0.3)
    if (!mine) say('Up to date', has, GOLD); else if (p < SENT) say('Saving', 1, MOON); else say('Saved', sent, GOLD)
    // Up from the first desk, then out to all the others at the same moment
    const from = mine ? SENT : BACK, v = (p - from) / TRIP; if (v <= 0 || v >= 1.25) return
    const f = Math.min(1, ease(v)), a = s * Math.min(1, v * 6) * (1 - ease((v - 0.9) / 0.35)), spot = (d: number) => joins(tall, k, mine ? d : 1 - d); for (let q = 0; q < 8; q++) { c.beginPath(); for (let i = 0; i <= 10; i++) { const [X, Y] = spot(clamp(f - 0.4 * (1 - q / 8) * (1 - i / 10))); if (i) c.lineTo(X, Y); else c.moveTo(X, Y) } c.strokeStyle = `rgba(255,226,180,${a * 0.16})`; c.lineWidth = (1 + q * 0.2) / u; c.stroke() } const [X, Y] = spot(f); glow(n, X, Y, 0.06, '255,236,204', a)
  })
  c.lineCap = 'butt'; pulse(n, p - BACK + 0.1, 0.7 * s, hub[0], hub[1])
}

// 8. The finished figure, the same one here and at the end of setup. Sand on a plate, five names, and the lines that join them. Nothing glows and nothing hurries.
export function whole(n: Pen, alone = false) {
  const { c, u, p, s, tall } = n, z = alone ? WIDE(tall) : BESIDE(tall); c.save(); c.translate(0, -0.03); c.scale(z, z); const v = { ...n, u: u * z }
  c.strokeStyle = `rgba(${MOON},${0.12 * s * ease((p - 0.2) / 2.2)})`; c.lineWidth = 0.9 / v.u; const trace = (run: number[], to: number) => { for (let q = 0; q < to; q += 2) { const x = run[q]!, y = run[q + 1]!, m = sound(x, y, n.rung); if (q) c.lineTo(x + m.x, y + m.y); else c.moveTo(x + m.x, y + m.y) } }; for (const run of FIGURE()) { c.beginPath(); trace(run, run.length); c.stroke() }
  // The company's folders, joined in gold sand, laid outward from the middle over the faintest light. The middle stays clear for its name.
  const breath = 0.88 + 0.12 * Math.sin(n.t * 0.9), fade = (k: number, a: number) => { const g = c.createRadialGradient(0, 0, 0, 0, 0, 0.62), tint = (q: number) => `rgba(${GOLD},${a * s * breath * q})`; g.addColorStop(0.17, tint(0)); g.addColorStop(0.42, tint(1)); g.addColorStop(k ? 0.7 : 1, tint(1)); if (k) g.addColorStop(0.95, tint(0)); return g }; c.lineCap = 'round'
  GILT().forEach((set, k) => { const far = ease((p - 0.7 - k * 0.5) / 2.2); if (far < 0.02) return; c.beginPath(); for (const [x, y, a, at, l] of set) { if (at! > far) continue; const m = sound(x!, y!, n.rung, 0.7 + 0.8 * rand(at! * 9999, k)), X = x! + m.x, Y = y! + m.y, dx = Math.cos(a!) * l! / 2, dy = Math.sin(a!) * l! / 2; c.moveTo(X - dx, Y - dy); c.lineTo(X + dx, Y + dy) } c.strokeStyle = fade(k, k ? 0.28 : 0.68); c.lineWidth = (k ? 1.1 : 1.45) * Math.max(1, v.u / 370) / v.u; c.stroke() })
  { const far = Math.max(2, Math.round(41 * ease((p - 0.7) / 2.2))) * 2; c.beginPath(); for (const run of TIES()[0]!) trace(run, far); c.strokeStyle = fade(0, 0.055); c.lineWidth = 7 / v.u; c.stroke() } c.lineCap = 'butt'
  KNOTS.forEach(([x, y], i) => { const k = s * ease((p - (i ? 2.1 : 0.5)) / 1.1); if (k < 0.01) return; glow(v, x, y, 0.06, '255,233,198', 0.6 * k * breath * (1 + sound(x, y, n.rung).lit)); c.fillStyle = `rgba(255,244,226,${k})`; c.beginPath(); c.arc(x, y, 2.3 / v.u, 0, 7); c.fill() })
  PLACES.forEach((f, i) => text(v, f.name, f.x, f.y + (i ? 0.014 : 0.1), 0.048, '232,238,247', s * ease((p - 0.5 - i * 0.14) / 1.2), SERIF, 400, 'center', 12)); c.restore()
}

// 9. One person, a soft light and a fine dial. Nothing else asks to be looked at.
function chief(n: Pen) {
  const { c, u, p, s, seat: { x, y, r } } = n, k = ease(p / 2.6); glow(n, x, y, r * 3.4, BLUE, 0.3 * s); c.lineWidth = 0.9 / u
  for (let i = 0; i < 120 * k; i++) { const a = i / 120 * Math.PI * 2 - Math.PI / 2, long = i % 10 === 0, shine = Math.max(0, Math.sin(a - n.t * 0.7)) ** 10, on = clamp((n.lit ?? 0) * 120 - i); c.strokeStyle = `rgba(${long || on > 0.5 ? GOLD : MOON},${s * Math.min(1, (long ? 0.85 : 0.36) + shine * 0.6 + on * 0.6)})`; c.lineWidth = (long || on > 0.5 ? 1.6 : 1) / u; c.beginPath(); c.moveTo(x + Math.cos(a) * r * 1.1, y + Math.sin(a) * r * 1.1); c.lineTo(x + Math.cos(a) * r * (long ? 1.2 : 1.16), y + Math.sin(a) * r * (long ? 1.2 : 1.16)); c.stroke() }
}
/** 3. The lines gather by themselves, before anything is drawn for them. */
const gather = (n: Pen) => glow(n, 0, -0.03, 1.1, BLUE, 0.16 * n.s)
const BEATS = [(n: Pen) => asleep({ ...n, p: n.t - WORLD - 0.1 }), handed, gather, library, brief, commits, logo, (n: Pen) => whole({ ...n, p: n.t - DETAIL, rung: n.t - RUNG, s: n.s * ease((n.t - DETAIL + 0.1) / 1) }), chief]
/** How much of the picture is still loose lines, and not yet the finished drawing they become. */
const loose = (t: number) => t < WORLD + 1.5 ? ease((t - 0.1) / 0.8) : t < HANDED ? 1 - ease((t - WORLD - 1.5) / 0.9) : t < GATHER ? 0.62 * ease((t - HANDED) / 0.35) : t < SHELVES ? 0.62 + 0.38 * ease((t - GATHER) / 0.35) : t < BRIEF ? 1 - 0.15 * ease((t - SHELVES - 0.4) / 1.2) : t < ONEHOME + 1.5 ? 0.85 + 0.15 * ease((t - BRIEF) / 0.35) : t < FULL ? 1 - ease((t - ONEHOME - 1.5) / 0.7) : t < LAST ? ease((t - FULL) / 0.35) : t < TUNED ? 1 - 0.4 * ease((t - DETAIL + 0.2) / 2.4) : 0.6 * (1 - ease((t - TUNED) / 1.7))
function draw(c: CanvasRenderingContext2D, w: number, h: number, t: number, seat: DOMRect | null, freed: number, again = false) {
  const tall = h > w, u = tall ? w * 0.43 : Math.min(h * 0.6, w * 0.36), cx = w / 2, cy = h * (tall ? 0.38 : 0.4), at = Math.max(0, SAY.filter(([s]) => t >= s).length - 1), since = t - SAY[at]![0]
  sky(c, w, h, t, 0.4, 0, 0)
  const spot = seat ? { x: (seat.x + seat.width / 2 - cx) / u, y: (seat.y + seat.height / 2 - cy) / u, r: seat.width / 2 / u } : { x: 0, y: -0.2, r: 0.17 }
  const show = (k: number, s: number, z: number, toSeat = 0) => { if (s < 0.004) return; c.save(); c.translate(cx + spot.x * u * toSeat, cy + spot.y * u * toSeat); c.scale(u * z, u * z); BEATS[k]!({ c, u: u * z, tall, w, h, t, p: t - SAY[k]![0], s, seat: spot, lit: 0 }); c.restore(); c.globalAlpha = 1 }
  // The lines are never replaced. They leave one picture as the next pulse arrives, and become the one after.
  const carried = at > 0 && at < ONE, ending = at === ONE && again
  if (ending) show(at - 1, 1 - ease(since / 1.7), 1)
  else if (at) { const g = ease(since / (carried ? 0.5 : 1.9)); show(at - 1, at === ONE ? 1 - ease((since - 0.5) / 1.3) : 1 - g, carried ? 1 : at === ONE ? 1 - 0.62 * g : 1 - 0.1 * g, at === ONE ? g : 0) }
  const hush = () => { c.save(); c.globalCompositeOperation = 'destination-out'; const g = c.createLinearGradient(0, h * 0.62, 0, h * 0.76); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.86)'); c.fillStyle = g; c.fillRect(0, h * 0.62, w, h * 0.38); c.restore() }
  const v = { c, u, tall, w, h, t, p: since, s: 1, seat: spot, rung: t - RUNG }; c.save(); c.translate(cx, cy); c.scale(u, u); c.save(); if (at === ONE && !again) { const g = ease(since / 1.9); c.translate(spot.x * g, spot.y * g); c.scale(1 - 0.62 * g, 1 - 0.62 * g) } swarm(v, MOVES, loose(t), place(v), 0.49 * ease((t - HANDED - 0.4) / 1.6) * (1 - ease((t - GATHER) / 0.8))); c.restore()
  const beat = MOVES.filter((m) => m.at && t >= m.at).at(-1); if (beat && beat.to !== 'flow') pulse(v, t - beat.at, 0.85); if (at === ONE - 1) pulse(v, t - RUNG, 0.95, 0, -0.03, 8); if (ending) return c.restore(); if (at === ONE) pulse(v, t - freed, 0.8, spot.x, spot.y); if (at === ONE) pulse(v, since, 0.6, spot.x, spot.y); c.restore()
  show(at, carried ? ease(since / 0.8) : ease((since - (at ? 0.6 : 0)) / (at ? 2.2 : 1.3)), 1)
  if (at < ONE) hush()
}

/** The same rings and dial behind setup. The dial fills as the steps are done. */
let clockwork = 10
export function Halo({ seat, done }: { seat: React.RefObject<HTMLElement | null>; done: number }) {
  const el = useRef<HTMLCanvasElement>(null), goal = useRef(done), again = useRef(() => {}); goal.current = done
  useEffect(() => { again.current() }, [done])
  useEffect(() => {
    const canvas = el.current!, c = canvas.getContext('2d')!, still = matchMedia('(prefers-reduced-motion: reduce)').matches; let frame = 0, last = 0, t = clockwork, lit = goal.current, was = lit, rang = -9; const from = t
    const step = (now: number) => {
      if (!still) frame = requestAnimationFrame(step); const dt = Math.min(last ? now - last : 0, 34) / 1000; last = now; t += still ? 0 : dt; lit = still ? goal.current : lit + (goal.current - lit) * Math.min(1, dt * 2.4); if (goal.current > was + 0.09) rang = t; was = Math.max(goal.current, goal.current > was + 0.09 ? goal.current : was); clockwork = t
      const d = Math.min(devicePixelRatio, 2), w = canvas.clientWidth, h = canvas.clientHeight, r = seat.current?.getBoundingClientRect(); if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(h * d) }
      c.setTransform(d, 0, 0, d, 0, 0); sky(c, w, h, t, 0.4, 0, 0); if (!r) return; const u = Math.min(h * 0.6, w * 0.36); c.save(); c.scale(u, u); chief({ c, u, tall: h > w, w, h, t, p: 20, s: 1 - 0.2 * ease((t - from) / 2), lit, seat: { x: (r.x + r.width / 2) / u, y: (r.y + r.height / 2) / u, r: r.width / 2 / u } }); if (!still) pulse({ c, u, tall: h > w, t }, t - rang, 0.7, (r.x + r.width / 2) / u, (r.y + r.height / 2) / u); c.restore(); c.globalAlpha = 1
    }
    again.current = () => { if (still) step(0) }; step(0); addEventListener('resize', again.current)
    return () => { cancelAnimationFrame(frame); removeEventListener('resize', again.current) }
  }, [seat])
  return <canvas ref={el} className="halo" aria-hidden="true" />
}

/** `setup` adds the line that leads into setting up. */
export function Story({ onDone, look, setup, again }: { onDone: () => void; look: Look; setup?: boolean; again?: boolean }) {
  const FIN = again ? TUNED + 1.5 : MEET
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, el = useRef<HTMLCanvasElement>(null), seat = useRef<HTMLDivElement>(null), first = still ? HOMECOMING : 0, [at, setAt] = useState(first), [meet, setMeet] = useState(false), [next, setNext] = useState(false), [penned, setPenned] = useState(0), [parting, setParting] = useState(false)
  useEffect(() => warm(), [])
  const clock = useRef(still ? SAY[HOMECOMING]![0] + 5 : 0), jump = (t: number) => { clock.current = t }
  useEffect(() => {
    const canvas = el.current!, c = canvas.getContext('2d')!; let frame = 0, last = 0, said = first, met = false, pen = 0, part = false
    const step = (now: number) => {
      frame = requestAnimationFrame(step); if (!still) clock.current += Math.min(last ? now - last : 0, 34) / 1000; last = now
      const t = clock.current, d = Math.min(devicePixelRatio, 2), w = canvas.clientWidth, h = canvas.clientHeight, beat = Math.max(0, SAY.filter(([s]) => t >= s).length - 1)
      if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(h * d) }
      c.setTransform(d, 0, 0, d, 0, 0); draw(c, w, h, t, seat.current?.getBoundingClientRect() ?? null, freed.current, again); clockwork = t
      if (beat !== said) setAt(said = beat)
      const wrote = WRITTEN.filter(([s]) => t >= s).length + Number(t >= SEALED); if (wrote !== pen) setPenned(pen = wrote)
      const going = t >= FIN - (again ? 1.5 : 0.8) && t < FIN; if (going !== part) setParting(part = going)
      if (t >= FIN !== met) setMeet(met = t >= FIN)
    }
    step(0)
    return () => cancelAnimationFrame(frame)
  }, [still])
  const parted = useRef(false), [closing, setClosing] = useState(false), freed = useRef(Infinity), start = () => { if (next) return; if (!setup) return onDone(); if (parted.current) return; parted.current = true; setClosing(true); setTimeout(() => { setClosing(false); setNext(true); freed.current = clock.current }, still ? 0 : 600); setTimeout(() => setClosing(true), still ? 1300 : 2700); setTimeout(onDone, still ? 1400 : 3250) }
  const [, title, more] = SAY[at]!
  const along = () => jump(at + 1 >= ONE ? again ? TUNED : MEET : SAY[at + 1]![0])
  useEffect(() => { const key = (e: KeyboardEvent) => { if (meet) return; if (e.key === 'ArrowRight') along(); else if (e.key === 'ArrowLeft') jump(SAY[Math.max(0, at - 1)]![0]) }; addEventListener('keydown', key); return () => removeEventListener('keydown', key) })
  return <div className="story"><canvas ref={el} aria-hidden="true" />
    {again && meet && <div className="the-end"><h1>The End</h1><button className="primary big" autoFocus onClick={onDone}>Return to the Knowledge Base</button></div>}
    {at === ONE && !again && <div className={next ? 'chief-in next' : 'chief-in'}><div ref={seat} className="seat"><Seal look={look} size={148} /></div>
      {meet && !next && <div className={closing ? 'chief-says parting' : 'chief-says'}><h1>Meet your new {CHIEF.title}, {CHIEF.name}.</h1><p>The principal architect of winning back your time. {CHIEF.name} is an AI assistant who knows your whole business.</p><ul>{DOES.map(([t, d]) => <li key={t}><strong>{t}</strong><span>{d}</span></li>)}</ul><button className="primary big" autoFocus onClick={start}>{setup ? 'Get started' : 'Continue'}</button></div>}
      {next && <div className={closing ? 'chief-says next parting' : 'chief-says next'}><h1 role="status">Now, let’s win back your time.</h1><p>Step by step. It only takes a few minutes.</p></div>}</div>}
    {!meet && <><div className={parting ? 'story-words parting' : 'story-words'} aria-live="polite">{again && at === ONE ? null : at === ONE - 1
      ? <div key={at} className="written"><h1 aria-label={title}>{[[0, 1], [2]].map((row) => <div key={row[0]}>{row.map((i) => <Fragment key={i}>{WRITTEN[i]![1].split(' ').map((word, k) => <Fragment key={k}><span className={penned > i ? 'on' : ''} style={{ transitionDelay: `${k * 0.13}s` }}>{word}</span>{' '}</Fragment>)}</Fragment>)}</div>)}</h1><p className={penned > WRITTEN.length ? 'on' : ''}>{more}</p></div>
      : <div key={SAY.findIndex(([, words]) => words === title)}><h1>{title}</h1>{more && <div className="under">{SAY.filter(([, words]) => words === title).map(([s, , line]) => <p key={s} className={line === more ? 'on' : ''} aria-hidden={line !== more}>{line}</p>)}</div>}</div>}</div>
      <div className={parting ? 'story-foot parting' : 'story-foot'}><div className="story-dots" aria-hidden="true">{SAY.slice(0, ONE).map(([s], i) => <button key={s} tabIndex={-1} className={i === at ? 'now' : i < at ? 'past' : ''} onClick={() => jump(s)} />)}</div>{!still && at > 0 && <button className="quiet before" onClick={() => jump(SAY[at - 1]![0])}><Icon name="back" size={14} />Back</button>}{!still && <button className="quiet onward" onClick={along}>Next<Icon name="back" size={14} /></button>}{again ? <button className="exit" onClick={onDone}>Exit</button> : <button className="quiet" onClick={() => jump(MEET)}>{still ? 'Continue' : 'Skip'}</button>}</div></>}</div>
}
