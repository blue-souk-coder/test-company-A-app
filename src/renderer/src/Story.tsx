import { useEffect, useRef, useState } from 'react'
import type { Look } from '../../shared/types'
import { contours, land, world, type Lines, type Peak } from './atlas'
import { MARK, RINGS, sky, TILE } from './night'
import { Seal } from './Seal'

/** After the welcome: the trouble with small, far-apart teams, what happens when it all comes home, and who looks after it. All of it on one map. */
const SAY: [number, string, string][] = [
  [0.3, 'Small teams lose hours to the work around the work.', 'Files to find. Updates to chase. Notes to type up.'],
  [6.4, 'And someone is always asleep when you need an answer.', 'Different cities, different hours, different versions.'],
  [13.2, 'So we gave it all one home.', 'Everything your company knows, in one place that belongs to you.'],
  [19.4, 'Each morning, a brief is waiting.', 'What happened, what is urgent and what is next.'],
  [25.6, 'The library keeps itself in order.', 'Behind the scenes, agents file, check and connect every page.'],
  [31.8, 'And everyone sees the same clear picture.', 'On every computer, arranged the way each person likes it.'],
  [38, 'And one Chief of Staff brings it all together.', '']
]
const DOES = [['Ask anything', 'Answers come from your own pages, with links to the source.'], ['Hand over the work', 'You get a finished draft. Nothing is saved until you approve it.'], ['Stay ahead', 'Each morning: what happened, what is urgent, what is next.'], ['Work as one', 'What anyone saves reaches everyone within about a minute.']] as const
const ONE = 6, MEET = 41.6
const MOON = '219,229,243', GOLD = '235,203,160', BLUE = '143,180,227'
const SERIF = 'ui-serif,"New York",Georgia,serif', SANS = '-apple-system,BlinkMacSystemFont,system-ui,sans-serif'
const clamp = (x: number) => Math.min(1, Math.max(0, x)), ease = (x: number) => { const t = clamp(x); return t * t * t * (t * (t * 6 - 15) + 10) }, out = (x: number) => 1 - (1 - clamp(x)) ** 3
const rand = (i: number, k: number) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s) }
const range = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1))

/** One frame's worth of drawing tools. Units are the size of the picture, around its middle. `p` is seconds into the beat, `s` how present it is. */
type Pen = { lit?: number; c: CanvasRenderingContext2D; u: number; tall: boolean; w: number; h: number; t: number; p: number; s: number; seat: { x: number; y: number; r: number } }
const glow = ({ c }: Pen, x: number, y: number, r: number, tint: string, a: number) => { if (a < 0.004) return; const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${tint},${a})`); g.addColorStop(0.35, `rgba(${tint},${a * 0.38})`); g.addColorStop(0.7, `rgba(${tint},${a * 0.07})`); g.addColorStop(1, `rgba(${tint},0)`); const was = c.globalAlpha; c.globalAlpha = 1; c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); c.globalAlpha = was }
const text = ({ c, u }: Pen, s: string, x: number, y: number, size: number, tint: string, a: number, face = SANS, weight = 400, align: CanvasTextAlign = 'left', least = 0) => { if (a < 0.01) return; const k = c.getTransform().a / Math.min(devicePixelRatio, 2); c.save(); c.translate(x, y); c.scale(1 / k, 1 / k); c.font = `${weight} ${Math.max(size * k, least * k / u)}px ${face}`; c.textAlign = align; c.fillStyle = `rgba(${tint},${a})`; if (least) { c.shadowColor = 'rgba(5,9,18,.95)'; c.shadowBlur = 14 } c.fillText(s, 0, 0); c.restore() }
/** Contour lines that surface one level after another. */
const map = ({ c, u, s }: Pen, lines: Lines, a: number, rise = 1, tint = BLUE, top = GOLD) => lines.forEach((l, i) => { const k = ease(rise * (lines.length + 4) / 4 - i / 4); if (k < 0.01) return; const high = i / lines.length; c.strokeStyle = `rgba(${high > 0.72 ? top : tint},${s * a * k * (l.bold ? 0.62 : 0.3 + 0.16 * high)})`; c.lineWidth = (l.bold ? 1.25 : 0.75) / u; c.stroke(l.path) })

const memo = <T,>(make: () => T) => { let v: T | undefined; return () => (v ??= make()) }
/** Cards sit on the slopes of a lonely hill of work. */
const HILL = memo(() => contours(land([{ x: 0, y: -0.02, h: 1, r: 0.62 }, { x: -1.15, y: 0.3, h: 0.45, r: 0.5 }, { x: 1.2, y: -0.35, h: 0.5, r: 0.5 }], 1.5), [-2.6, -1.1, 2.6, 1.1], 0.045, range(0.08, 0.98, 14)))
const FOLDERS: Peak[] = [{ x: -0.92, y: -0.2, h: 0.85, r: 0.3, name: 'Finance' }, { x: -0.36, y: 0.2, h: 0.7, r: 0.27, name: 'Clients' }, { x: -0.1, y: -0.34, h: 1.05, r: 0.32, name: 'Strategy' }, { x: 0.48, y: 0.16, h: 0.8, r: 0.28, name: 'Product' }, { x: 0.9, y: -0.27, h: 0.9, r: 0.3, name: 'Decisions' }, { x: 1.2, y: 0.22, h: 0.55, r: 0.24 }, { x: -1.32, y: 0.26, h: 0.5, r: 0.26 }]
const RANGE = memo(() => contours(land(FOLDERS, 0.8), [-2.4, -0.85, 2.4, 0.75], 0.032, range(0.12, 1.02, 12)))
const SMALL = memo(() => contours(land([{ x: -0.3, y: 0.1, h: 0.75, r: 0.36 }, { x: 0.32, y: -0.12, h: 1, r: 0.4 }], 1), [-1, -0.7, 1, 0.7], 0.04, range(0.12, 0.98, 10)))
const TRAILS = [[0, 2], [2, 4], [2, 1], [1, 3], [3, 4], [0, 1]] as const

// 1. The work around the work: what a morning is really made of, turning around a clock
const MESS: [string, string, string, number, number, number][] = [
  ['Proposal_FINAL_v7 (2)', 'Edited three weeks ago', 'file', -0.8, -0.34, 0.2], ['Any update on this?', 'Asked again this morning', 'chat', 0.8, -0.34, 1], ['Notes from Tuesday', 'Not typed up', 'note', -0.94, 0.12, 1.8], ['Re: Re: Fwd: budget', '14 replies', 'mail', 0.94, 0.12, 2.6], ['Proposal_use THIS one', 'Edited yesterday', 'file', 0, 0.36, 3.4]]
function mess(n: Pen) {
  const { c, u, p, s, tall } = n; map(n, HILL(), 0.62, p / 3)
  const r = 0.19, hand = p * p * 0.34 + p * 0.5; glow(n, 0, -0.03, 0.62, BLUE, 0.16 * s)
  c.save(); c.translate(0, -0.03); c.globalAlpha = s; for (let k = 0; k < 60; k++) { const a = k / 60 * Math.PI * 2, big = k % 5 === 0, lit = clamp(1 - (((hand - a) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2)) / 2.2); c.strokeStyle = `rgba(${lit > 0.02 ? GOLD : MOON},${(big ? 0.75 : 0.28) + lit * 0.4})`; c.lineWidth = (big ? 1.8 : 1.1) / u; c.beginPath(); c.moveTo(Math.sin(a) * r, -Math.cos(a) * r); c.lineTo(Math.sin(a) * r * (big ? 0.87 : 0.93), -Math.cos(a) * r * (big ? 0.87 : 0.93)); c.stroke() }
  c.lineCap = 'round'; for (const [a, len, wide, tint] of [[hand / 12 + 5.1, 0.5, 2.6, MOON], [hand, 0.76, 1.8, GOLD]] as const) { c.strokeStyle = `rgb(${tint})`; c.lineWidth = wide / u; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.sin(a) * r * len, -Math.cos(a) * r * len); c.stroke() } c.fillStyle = `rgb(${GOLD})`; c.beginPath(); c.arc(0, 0, 3 / u, 0, 7); c.fill(); c.restore()
  MESS.forEach(([title, sub, kind, x0, y0, at], i) => {
    const k = out((p - 0.5 - at) / 1.1); if (k < 0.01) return
    const x = (tall ? x0 * 0.78 : x0) + 0.012 * Math.sin(p * 0.6 + i * 2), y = (tall ? y0 * 1.5 : y0) + 0.014 * Math.cos(p * 0.5 + i) + (1 - k) * 0.07, W = tall ? 0.86 : 0.52, H = tall ? 0.21 : 0.128, a = s * k, q = tall ? 1.62 : 1
    c.save(); c.translate(x, y); c.globalAlpha = a; c.shadowColor = 'rgba(0,3,12,.6)'; c.shadowBlur = 30; c.shadowOffsetY = 12; const g = c.createLinearGradient(0, -H / 2, 0, H / 2); g.addColorStop(0, '#1C2A45'); g.addColorStop(1, '#121C31'); c.fillStyle = g; c.beginPath(); c.roundRect(-W / 2, -H / 2, W, H, H * 0.24); c.fill(); c.shadowColor = 'transparent'; c.strokeStyle = `rgba(${MOON},.2)`; c.lineWidth = 1 / u; c.stroke()
    const ix = -W / 2 + H * 0.5, z = H * 0.17; c.strokeStyle = `rgb(${i % 3 ? BLUE : GOLD})`; c.lineWidth = 1.4 / u; c.lineJoin = 'round'; c.beginPath()
    if (kind === 'file' || kind === 'note') { c.roundRect(-0 + ix - z * 0.8, -z, z * 1.6, z * 2, z * 0.25); for (const l of [-0.35, 0.1, 0.5]) { c.moveTo(ix - z * 0.4, l * z); c.lineTo(ix + z * (l > 0.4 ? 0.05 : 0.4), l * z) } } else if (kind === 'chat') { c.roundRect(ix - z, -z * 0.85, z * 2, z * 1.45, z * 0.45); c.moveTo(ix - z * 0.4, z * 0.6); c.lineTo(ix - z * 0.5, z * 1.1); c.lineTo(ix + z * 0.15, z * 0.6) } else if (kind === 'mail') { c.roundRect(ix - z, -z * 0.72, z * 2, z * 1.44, z * 0.25); c.moveTo(ix - z * 0.9, -z * 0.55); c.lineTo(ix, z * 0.15); c.lineTo(ix + z * 0.9, -z * 0.55) } else { c.arc(ix - z * 0.15, -z * 0.15, z * 0.7, 0, 7); c.moveTo(ix + z * 0.38, z * 0.38); c.lineTo(ix + z * 0.9, z * 0.9) } c.stroke()
    text(n, title, -W / 2 + H * 0.98, -0.006 * q, 0.031 * q, MOON, 1, SANS, 600); text(n, sub, -W / 2 + H * 0.98, 0.035 * q, 0.025 * q, MOON, 0.6); c.restore()
  })
}

// 2. The world at 2:14 in the morning in Lisbon
const place = (n: Pen) => { const W = n.tall ? 2.26 : Math.min(3.1, n.w * 0.86 / n.u), k = W / 330; return (lon: number, lat: number) => [(lon - 18) * k, -(lat - 22) * k * 1.12 - 0.04] as const }
const CITIES = [[-74, 40.7, 'New York', '9:14 PM'], [139.7, 35.7, 'Tokyo', '11:14 AM'], [-9.1, 38.7, 'Lisbon', '2:14 AM']] as const
const shade = (sun: number) => ease((sun + 0.16) / 0.4)
/** The land, dot by dot. `pull` gathers all of it into the logo. */
function earth(n: Pen, a: number, pull: number, wait = 0.8) {
  const { c, u, t } = n, at = place(n), spots = SEATS(), size = Math.max(1.5, u * 0.0062) / u, day = new Path2D(), dusk = new Path2D(), dark = new Path2D(), city = new Path2D(), moving = new Path2D()
  world().forEach((d, i) => { const [x, y] = at(d.lon, d.lat)
    if (pull > 0) { const k = ease((pull * (1 + wait) - rand(i, 1) * wait)), [tx, ty] = spots[i % spots.length]!, bend = Math.sin(k * Math.PI) * 0.28, X = x + (tx - x) * k - (ty - y) * bend, Y = y + (ty - y) * k + (tx - x) * bend; if (k > 0.02) { moving.rect(X - size / 2, Y - size / 2, size, size); return } }
    const l = shade(d.sun), to = l > 0.66 ? day : l > 0.15 ? dusk : rand(i, 2) > 0.93 ? city : dark; to.moveTo(x + size / 2, y); to.arc(x, y, size / 2, 0, 7) })
  c.fillStyle = `rgba(${MOON},${0.86 * a})`; c.fill(day); c.fillStyle = `rgba(${BLUE},${0.6 * a})`; c.fill(dusk); c.fillStyle = `rgba(${BLUE},${0.36 * a})`; c.fill(dark); c.fillStyle = `rgba(${GOLD},${(0.75 + 0.15 * Math.sin(t * 1.4)) * a})`; c.fill(city); c.fillStyle = `rgba(${GOLD},${0.8 * a})`; c.fill(moving)
}
function asleep(n: Pen) {
  const { c, u, p, s, tall } = n, at = place(n), [lx, ly] = at(CITIES[2][0], CITIES[2][1]); earth(n, s * ease(p / 1.6), 0)
  CITIES.forEach(([lon, lat, name, time], i) => { const k = ease((p - 0.9 - i * 0.3) / 1), [x, y] = at(lon, lat), sleeping = i === 2; if (k < 0.01) return
    for (let r = 0; r < 5; r++) { const wave = sleeping ? 0 : 0.012 * Math.sin(p * 1.3 - r * 0.8); c.strokeStyle = `rgba(${sleeping ? BLUE : GOLD},${s * k * (0.75 - r * 0.14)})`; c.lineWidth = 1 / u; c.beginPath(); for (let q = 0; q <= 40; q++) { const a = q / 40 * Math.PI * 2, R = (0.016 + r * 0.02 + wave) * k * (1 + 0.12 * Math.sin(2 * a + i + r * 0.3) + 0.08 * Math.sin(3 * a + i * 2)); if (q) c.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R * 0.8); else c.moveTo(x + R, y) } c.stroke() }
    c.fillStyle = `rgba(${sleeping ? BLUE : '255,233,198'},${s * k})`; c.beginPath(); c.arc(x, y, 0.009, 0, 7); c.fill()
    const ty = y + (sleeping ? 0.2 : 0.18), nudge = tall ? [0.04, -0.12, 0][i]! : 0; text(n, time, x + nudge, ty, 0.062, MOON, s * k, SERIF, 400, 'center', 15); text(n, sleeping ? `${name}, asleep` : name, x + nudge, ty + Math.max(0.045, 15 / u), 0.029, MOON, s * k * 0.68, SANS, 500, 'center', 11) })
  // Two questions set out. Neither is answered.
  ;[0, 1].forEach((i) => { const [x, y] = at(CITIES[i]![0], CITIES[i]![1]), k = ease((p - 1.9 - i * 0.7) / 1.9); if (k < 0.01) return; const mx = (x + lx) / 2, my = Math.min(y, ly) - Math.abs(x - lx) * 0.42, on = (v: number) => [(1 - v) ** 2 * x + 2 * v * (1 - v) * mx + v * v * lx, (1 - v) ** 2 * y + 2 * v * (1 - v) * my + v * v * ly] as const
    const g = c.createLinearGradient(x, 0, lx, 0); g.addColorStop(0, `rgba(${GOLD},${0.9 * s})`); g.addColorStop(1, `rgba(${BLUE},${0.35 * s})`); c.strokeStyle = g; c.lineWidth = 1.5 / u; c.beginPath(); c.moveTo(x, y); for (let v = 0.02; v <= k; v += 0.02) c.lineTo(...on(v)); c.stroke(); const [hx, hy] = on(k); glow(n, hx, hy, 0.05, GOLD, s * (1 - ease((k - 0.9) / 0.1) * 0.8)) })
  const ask = s * ease((p - 3.9) / 0.8); if (ask > 0.01) { const W = tall ? 1.02 : 0.56, H = tall ? 0.2 : 0.118, y = ly - (tall ? 0.42 : 0.3), q = tall ? 1.7 : 1; c.save(); c.translate(lx, y + (1 - ask) * 0.03); c.globalAlpha = ask; c.fillStyle = '#17233C'; c.strokeStyle = `rgba(${MOON},.24)`; c.lineWidth = 1 / u; c.shadowColor = 'rgba(0,3,12,.7)'; c.shadowBlur = 30; c.beginPath(); c.roundRect(-W / 2, -H / 2, W, H, H * 0.3); c.fill(); c.shadowColor = 'transparent'; c.stroke(); text(n, 'Which version do we send?', 0, -0.008 * q, 0.032 * q, MOON, 1, SANS, 600, 'center'); text(n, 'Delivered. Not read.', 0, 0.034 * q, 0.025 * q, GOLD, 0.9, SANS, 400, 'center'); c.restore() }
}

// 3. All of it folds into the logo, then the app icon
const LOGO = 1.12
const SEATS = memo(() => { const c = document.createElement('canvas').getContext('2d')!, { page, door } = MARK(), found: [number, number][] = []; for (let k = 0; found.length < 1500 && k < 20000; k++) { const x = 230 + rand(k, 21) * 564, y = 240 + rand(k, 22) * 540; if (c.isPointInPath(page, x > 512 ? 1024 - x : x, y) || c.isPointInPath(door, x, y)) found.push([(x - 512) / 1024 * LOGO, (y - 512) / 1024 * LOGO - 0.03]) } return found })
function logo(n: Pen) {
  const { c, u, p, s } = n, leaving = s < 1 && p > 4, made = ease((p - 1.9) / 0.9), tile = ease((p - 2.7) / 1.2), lit = ease((p - 3.2) / 1.3)
  if (made < 0.99 && !leaving) earth(n, 1 - made, clamp(p / 2.3))
  if (made < 0.01) return
  // Rings spread over the land as it comes home
  const ring = ease((p - 2.4) / 2.6); c.lineWidth = 1 / u; for (let k = 0; k < 9; k++) { const a = s * ease(ring * 3 - k * 0.22) * (0.34 - k * 0.034); if (a < 0.01) continue; c.strokeStyle = `rgba(${GOLD},${a})`; c.beginPath(); for (let q = 0; q <= 90; q++) { const v = q / 90 * Math.PI * 2, R = (0.62 + k * 0.105) * (1 + 0.045 * Math.sin(2 * v + 0.7 + n.t * 0.1 + k * 0.12) + 0.035 * Math.sin(3 * v - 1 + k * 0.17)); if (q) c.lineTo(Math.cos(v) * R * 1.18, Math.sin(v) * R * 0.86 - 0.03); else c.moveTo(R * 1.18 * 1, Math.sin(v) * R - 0.03) } c.stroke() }
  const S = LOGO / 1024, { page, door, paint } = MARK(); glow(n, 0, 0.03, 1.3, '242,181,101', 0.22 * s * lit); c.save(); c.translate(0, -0.03); c.scale(S, S); c.translate(-512, -512); const g = paint(c), a = s * made
  if (tile > 0) { c.save(); const z = 0.93 + 0.07 * tile; c.translate(512, 512); c.scale(z, z); c.translate(-512, -512); c.globalAlpha = s * tile; c.shadowColor = 'rgba(0,3,12,.75)'; c.shadowBlur = 70; c.shadowOffsetY = 26; c.fillStyle = g.tile; c.fill(TILE()); c.shadowColor = 'transparent'; c.save(); c.clip(TILE()); c.lineWidth = 3; RINGS().forEach((ring, k) => { c.strokeStyle = `rgba(157,190,234,${0.17 - k * 0.018})`; c.stroke(ring) }); c.restore(); c.strokeStyle = `rgba(${MOON},.16)`; c.lineWidth = 2.5; c.stroke(TILE()); c.globalAlpha = s * tile * lit; c.fillStyle = g.halo; c.fillRect(192, 280, 640, 640); c.restore() }
  c.globalAlpha = a; c.fillStyle = g.lit; c.fill(page); c.save(); c.translate(1024, 0); c.scale(-1, 1); c.fillStyle = g.shade; c.fill(page); c.restore(); c.globalAlpha = a * (0.3 + 0.7 * lit); c.fillStyle = g.door; c.fill(door); c.restore()
}

// 4. Sunrise over the ridges, and a brief that writes itself
const ridge = (k: number, x: number) => { const f = 1.1 + k * 0.37; return 0.1 * (Math.sin(x * f * 1.7 + k * 2.3) + 0.55 * Math.sin(x * f * 3.9 + k * 1.1) + 0.28 * Math.sin(x * f * 8.3 + k * 4.1) + 0.12 * Math.sin(x * f * 17 + k)) }
const NEWS: [string, string[]][] = [['What happened', ['Two proposals were approved overnight.', 'Sam added notes from the supplier call.']], ['Urgent', ['The investor update is due on Friday.']], ['What is next', ['Review the draft waiting for you.', 'Prepare for Tuesday with the board.']]]
function brief(n: Pen) {
  const { c, u, p, s, w, tall } = n, half = w / u / 2 + 0.1, up = ease(p / 4.2), sun = 0.36 - up * 0.42
  glow(n, 0, sun + 0.1, 1.9, '242,170,96', 0.42 * s * (0.35 + 0.65 * up)); glow(n, 0, sun + 0.1, 0.5, '255,226,180', 0.5 * s * up)
  for (let k = 0; k < 6; k++) { const base = 0.1 + k * 0.105 + (1 - out(p / 2.2)) * (0.07 + k * 0.03); c.beginPath(); c.moveTo(-half, 6); for (let x = -half; x <= half; x += 0.035) c.lineTo(x, base + ridge(k, x + p * 0.006 * (k + 1))); c.lineTo(half, 6); c.closePath(); c.globalAlpha = s; c.fillStyle = ['#1B2A48', '#16233E', '#121D35', '#0E182C', '#0A1222', '#070C18'][k]!; c.fill(); c.strokeStyle = `rgba(${k < 3 ? GOLD : BLUE},${(0.62 - k * 0.09) * (0.4 + 0.6 * up)})`; c.lineWidth = 1 / u; c.stroke()
    // Contours that follow each ridge down its face
    for (let q = 1; q < 4; q++) { c.beginPath(); for (let x = -half; x <= half; x += 0.05) { const y = base + ridge(k, x + p * 0.006 * (k + 1)) * (1 - q * 0.2) + q * 0.026; if (x === -half) c.moveTo(x, y); else c.lineTo(x, y) } c.strokeStyle = `rgba(${BLUE},${0.13 - q * 0.025})`; c.lineWidth = 0.8 / u; c.stroke() } c.globalAlpha = 1 }
  const k = out((p - 0.7) / 1.5), W = tall ? 1.7 : 0.98, H = tall ? 1.34 : 0.79, z = W / 0.98; if (k < 0.01) return; c.save(); c.translate(0, -0.09 + (1 - k) * 0.12); c.globalAlpha = s * k; c.shadowColor = 'rgba(0,3,12,.7)'; c.shadowBlur = 70; c.shadowOffsetY = 26; const g = c.createLinearGradient(0, -H / 2, 0, H / 2); g.addColorStop(0, 'rgba(30,43,70,.97)'); g.addColorStop(1, 'rgba(14,23,40,.97)'); c.fillStyle = g; c.beginPath(); c.roundRect(-W / 2, -H / 2, W, H, 0.045); c.fill(); c.shadowColor = 'transparent'; c.strokeStyle = `rgba(${GOLD},.3)`; c.lineWidth = 1 / u; c.stroke()
  c.scale(z, z); c.translate(-0.4, -0.275); text(n, 'Good morning', 0, 0, 0.073, '242,245,250', 1, SERIF); text(n, '7:00 AM', 0.8, -0.004, 0.027, MOON, 0.6, SANS, 400, 'right'); let y = 0.115, line = 0
  for (const [title, items] of NEWS) { text(n, title, 0, y, 0.027, GOLD, ease((p - 1.5 - line * 0.32) / 0.5), SANS, 600); y += 0.05; for (const item of items) { const say = clamp((p - 1.7 - line * 0.42) / 0.75), a = ease(say * 1.6); text(n, item.slice(0, Math.ceil(item.length * say)), 0, y, 0.0315, MOON, a * 0.94); y += 0.05; line++ } y += 0.035 }
  c.restore()
}

// 5. The library as a mapped range. Each peak is a folder. The agents walk between them.
const JOBS = ['Filing', 'Checking', 'Connecting'], WALKS = [[0, 2, 4, 3, 1], [4, 3, 1, 2], [1, 0, 2, 4, 3]]
const trail = (a: number, b: number, v: number) => { const p = FOLDERS[a]!, q = FOLDERS[b]!, dx = q.x - p.x, dy = q.y - p.y, k = Math.sin(v * Math.PI) * 0.16 * (a < b ? 1 : -1), wob = Math.sin(v * Math.PI * 3) * 0.018 * Math.sin(v * Math.PI); return [p.x + dx * v - dy * (k + wob), p.y + dy * v + dx * (k + wob)] as const }
function library(n: Pen) {
  const { c, u, p, s, tall } = n; c.save(); if (tall) c.scale(0.92, 0.92); map(n, RANGE(), 0.95, p / 2.6)
  c.setLineDash([4 / u, 5 / u]); TRAILS.forEach(([a, b], i) => { const k = ease((p - 1.2 - i * 0.28) / 1.1); if (k < 0.01) return; c.strokeStyle = `rgba(${GOLD},${0.6 * s})`; c.lineWidth = 1.2 / u; c.beginPath(); for (let v = 0; v <= k; v += 0.025) { const [x, y] = trail(a, b, v); if (v) c.lineTo(x, y); else c.moveTo(x, y) } c.stroke() }); c.setLineDash([])
  FOLDERS.forEach((f, i) => { if (!f.name) return; const k = s * ease((p - 0.8 - i * 0.18) / 0.9), tri = 0.017; glow(n, f.x, f.y, 0.12, GOLD, 0.3 * k); c.fillStyle = `rgba(255,233,198,${k})`; c.beginPath(); c.moveTo(f.x, f.y - tri); c.lineTo(f.x + tri, f.y + tri * 0.75); c.lineTo(f.x - tri, f.y + tri * 0.75); c.fill(); text(n, f.name, f.x, f.y - 0.05, 0.047, '242,245,250', k, SERIF, 400, 'center', 14) })
  WALKS.forEach((path, i) => { const k = s * ease((p - 1.8 - i * 0.4) / 0.8); if (k < 0.01) return; const far = (p * 0.34 + i * 0.33) % path.length, seg = Math.floor(far), v = ease(far - seg), a = path[seg]!, b = path[(seg + 1) % path.length]!, [x, y] = trail(a, b, v); for (let q = 6; q >= 0; q--) { const [tx, ty] = trail(a, b, Math.max(0, v - q * 0.022)); glow(n, tx, ty, 0.055 - q * 0.005, '255,240,214', k * (q ? 0.16 : 0.95)) }
    const tag = JOBS[i]!, W = (tall ? 0.34 : 0.215), H = tall ? 0.09 : 0.058; c.globalAlpha = k; c.fillStyle = 'rgba(20,31,53,.94)'; c.strokeStyle = `rgba(${MOON},.24)`; c.lineWidth = 1 / u; c.beginPath(); c.roundRect(x - W / 2, y + 0.035, W, H, H / 2); c.fill(); c.stroke(); text(n, tag, x, y + 0.035 + H * 0.66, tall ? 0.044 : 0.027, MOON, 1, SANS, 500, 'center'); c.globalAlpha = 1 }); c.restore()
}

// 6. One approval, and every screen has it
const SCREENS = [{ x: -0.95, y: -0.06, W: 0.41, H: 0.265, r: 0.02 }, { x: 0.02, y: -0.06, W: 0.45, H: 0.295, r: 0.022 }, { x: 0.86, y: -0.03, W: 0.142, H: 0.29, r: 0.05 }] as const
function screens(n: Pen) {
  const { c, u, p, s, tall } = n, done = 2.3; c.save(); const fitted = tall ? 0.94 : 0.84; c.scale(fitted, fitted); c.translate(0.18, 0)
  // The ripple that carries the change
  const [fx, fy] = [SCREENS[2].x, SCREENS[2].y]; for (let k = 0; k < 3; k++) { const v = (p - done - k * 0.3) / 2.6; if (v < 0 || v > 1) continue; c.strokeStyle = `rgba(${GOLD},${s * 0.42 * (1 - v)})`; c.lineWidth = 1.2 / u; c.beginPath(); for (let q = 0; q <= 80; q++) { const a = q / 80 * Math.PI * 2, R = (0.12 + out(v) * 2.2) * (1 + 0.05 * Math.sin(3 * a + k * 0.4) + 0.04 * Math.sin(2 * a)); if (q) c.lineTo(fx + Math.cos(a) * R, fy + Math.sin(a) * R * 0.72); else c.moveTo(fx + R, fy) } c.stroke() }
  SCREENS.forEach((d, i) => { const k = out((p - i * 0.16) / 1.2), x = d.x - d.W, y = d.y - d.H, W = d.W * 2, H = d.H * 2, phone = i === 2, got = ease((p - done - [0.95, 0.5, 0][i]!) / 0.5); if (k < 0.01) return
    c.save(); c.translate(0, (1 - k) * 0.06); c.globalAlpha = s * k; glow(n, d.x, d.y, d.W * 1.9, got > 0 ? GOLD : BLUE, s * k * (0.13 + 0.1 * got)); c.fillStyle = '#26344F'; if (i === 0) { c.fillRect(d.x - 0.04, y + H, 0.08, 0.075); c.beginPath(); c.roundRect(d.x - 0.13, y + H + 0.072, 0.26, 0.012, 0.006); c.fill() } if (i === 1) { c.beginPath(); c.roundRect(x - 0.07, y + H + 0.004, W + 0.14, 0.023, 0.011); c.fill() }
    c.beginPath(); c.roundRect(x, y, W, H, d.r); const g = c.createLinearGradient(x, y, x, y + H); g.addColorStop(0, '#17233B'); g.addColorStop(1, '#0B1220'); c.fillStyle = g; c.fill(); c.save(); c.clip()
    c.save(); c.translate(d.x + (phone ? 0 : d.W * 0.5), d.y + d.H * (phone ? -0.45 : 0.12)); const z = phone ? 0.2 : d.W * 0.62; c.scale(z, z); map({ ...n, u: u * z, s: 1 }, SMALL(), 0.9); c.restore()
    if (!phone) { c.fillStyle = 'rgba(8,13,24,.72)'; c.fillRect(x, y, d.W * 0.24, H); ['143,180,227', '127,176,170', '169,150,214', GOLD].forEach((tint, q) => { c.fillStyle = `rgba(${tint},${q ? 0.75 : 1})`; c.beginPath(); c.arc(x + d.W * 0.12, y + H * (0.14 + q * 0.13), d.W * 0.038, 0, 7); c.fill() }) }
    const lx = phone ? x + 0.03 : x + d.W * 0.34, z2 = phone ? 0.8 : d.W / 0.45, cy = phone ? d.y + 0.02 : y + H * 0.17; text(n, 'Investor update', lx, cy, 0.044 * z2, '242,245,250', 1, SERIF); text(n, phone ? 'Ready to review' : 'Prepared by your Chief of Staff', lx, cy + 0.036 * z2, 0.022 * z2 * (phone ? 1.2 : 1), MOON, 0.62)
    const by = y + H - (phone ? 0.095 : H * 0.23), bw = phone ? W - 0.06 : d.W * 0.72, bh = phone ? 0.056 : H * 0.125; c.fillStyle = got > 0.5 ? `rgb(${GOLD})` : `rgba(${MOON},${phone ? 0.95 : 0.1})`; const press = phone ? 1 - 0.07 * Math.sin(Math.PI * clamp((p - done + 0.3) / 0.35)) : 1; c.save(); c.translate(lx + bw / 2, by + bh / 2); c.scale(press, press); c.beginPath(); c.roundRect(-bw / 2, -bh / 2, bw, bh, bh * 0.36); c.fill(); text(n, got > 0.5 ? 'Approved' : phone ? 'Approve' : 'Waiting for approval', 0, bh * 0.17, bh * 0.46, got > 0.5 || phone ? '11,18,32' : MOON, got > 0.5 || phone ? 1 : 0.7, SANS, 600, 'center'); c.restore(); c.restore()
    c.strokeStyle = `rgba(${MOON},.36)`; c.lineWidth = 1.3 / u; c.beginPath(); c.roundRect(x, y, W, H, d.r); c.stroke(); if (phone) { c.fillStyle = '#05080F'; c.beginPath(); c.roundRect(d.x - 0.034, y + 0.017, 0.068, 0.017, 0.009); c.fill() } c.restore() }); c.restore()
}

// 7. A fine dial, and the rings of the map, around one person
function chief(n: Pen) {
  const { c, u, p, s, seat: { x, y, r } } = n, k = ease(p / 2.6); glow(n, x, y, r * 3.4, BLUE, 0.3 * s); c.lineWidth = 0.9 / u
  for (let q = 0; q < 12; q++) { const a = s * ease(p / 1.2 - q * 0.11) * (0.36 - q * 0.027); if (a < 0.01) continue; c.strokeStyle = `rgba(${q % 4 ? BLUE : GOLD},${a})`; c.beginPath(); for (let i = 0; i <= 90; i++) { const v = i / 90 * Math.PI * 2, far = q / 12, R = r * (1.32 + q * 0.27) * (1 + far * (0.16 * Math.sin(2 * v + 0.8 + n.t * 0.07 + q * 0.09) + 0.1 * Math.sin(3 * v - n.t * 0.05 + q * 0.14))), X = x + Math.cos(v) * R * (1 + far * 0.7), Y = y + Math.sin(v) * R; if (i) c.lineTo(X, Y); else c.moveTo(X, Y) } c.stroke() }
  for (let i = 0; i < 120 * k; i++) { const a = i / 120 * Math.PI * 2 - Math.PI / 2, long = i % 10 === 0, shine = Math.max(0, Math.sin(a - n.t * 0.7)) ** 10, on = clamp((n.lit ?? 0) * 120 - i); c.strokeStyle = `rgba(${long || on > 0.5 ? GOLD : MOON},${s * Math.min(1, (long ? 0.85 : 0.36) + shine * 0.6 + on * 0.6)})`; c.lineWidth = (long || on > 0.5 ? 1.6 : 1) / u; c.beginPath(); c.moveTo(x + Math.cos(a) * r * 1.1, y + Math.sin(a) * r * 1.1); c.lineTo(x + Math.cos(a) * r * (long ? 1.2 : 1.16), y + Math.sin(a) * r * (long ? 1.2 : 1.16)); c.stroke() }
}
const BEATS = [mess, asleep, logo, brief, library, screens, chief]

function draw(c: CanvasRenderingContext2D, w: number, h: number, t: number, seat: DOMRect | null) {
  const tall = h > w, u = tall ? w * 0.43 : Math.min(h * 0.6, w * 0.36), cx = w / 2, cy = h * (tall ? 0.38 : 0.4), at = Math.max(0, SAY.filter(([s]) => t >= s).length - 1), since = t - SAY[at]![0]
  sky(c, w, h, t, 0.4, 0, 0)
  const spot = seat ? { x: (seat.x + seat.width / 2 - cx) / u, y: (seat.y + seat.height / 2 - cy) / u, r: seat.width / 2 / u } : { x: 0, y: -0.2, r: 0.17 }
  const show = (k: number, s: number, z: number) => { if (s < 0.004) return; c.save(); c.translate(cx, cy); c.scale(u * z, u * z); BEATS[k]!({ c, u: u * z, tall, w, h, t, p: t - SAY[k]![0], s, seat: spot }); c.restore(); c.globalAlpha = 1 }
  // A slow push toward the map, and each picture passes the viewer as the next one rises. The world itself carries over into the logo.
  const life = (k: number) => 1 + 0.035 * clamp((t - SAY[k]![0]) / 7)
  if (at && !(at === 2)) { const g = ease(since / 1.1); show(at - 1, 1 - g, life(at - 1) * (1 + 0.1 * g)) }
  const hush = () => { c.save(); c.globalCompositeOperation = 'destination-out'; const g = c.createLinearGradient(0, h * 0.62, 0, h * 0.76); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.86)'); c.fillStyle = g; c.fillRect(0, h * 0.62, w, h * 0.38); c.restore() }
  if (at === 2 && since < 0.7) show(1, 1 - ease(since / 0.7), 1); show(at, at === 2 ? 1 : ease((since - (at ? 0.35 : 0)) / 1.3), at === ONE || at === 2 || at === 1 ? 1 : life(at) * (at ? 0.95 + 0.05 * out(since / 1.8) : 1))
  if (at < ONE) hush()
}

/** The same rings and dial behind setup. The dial fills as the steps are done. */
export function Halo({ seat, done }: { seat: React.RefObject<HTMLElement | null>; done: number }) {
  const el = useRef<HTMLCanvasElement>(null), goal = useRef(done), again = useRef(() => {}); goal.current = done
  useEffect(() => { again.current() }, [done])
  useEffect(() => {
    const canvas = el.current!, c = canvas.getContext('2d')!, still = matchMedia('(prefers-reduced-motion: reduce)').matches; let frame = 0, last = 0, t = 10, lit = goal.current
    const step = (now: number) => {
      if (!still) frame = requestAnimationFrame(step); const dt = Math.min(last ? now - last : 0, 34) / 1000; last = now; t += still ? 0 : dt; lit = still ? goal.current : lit + (goal.current - lit) * Math.min(1, dt * 2.4)
      const d = Math.min(devicePixelRatio, 2), w = canvas.clientWidth, h = canvas.clientHeight, r = seat.current?.getBoundingClientRect(); if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(h * d) }
      c.setTransform(d, 0, 0, d, 0, 0); sky(c, w, h, t, 0.4, 0, 0); if (!r) return; const u = Math.min(h * 0.6, w * 0.36); c.save(); c.scale(u, u); chief({ c, u, tall: h > w, w, h, t, p: 20, s: 0.8, lit, seat: { x: (r.x + r.width / 2) / u, y: (r.y + r.height / 2) / u, r: r.width / 2 / u } }); c.restore(); c.globalAlpha = 1
    }
    again.current = () => { if (still) step(0) }; step(0); addEventListener('resize', again.current)
    return () => { cancelAnimationFrame(frame); removeEventListener('resize', again.current) }
  }, [seat])
  return <canvas ref={el} className="halo" aria-hidden="true" />
}

/** `straight` lets the Skip button go right to the Chief of Staff. `setup` adds the line that leads into setting up. */
export function Story({ onDone, look, straight, setup }: { onDone: () => void; look: Look; straight?: boolean; setup?: boolean }) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, el = useRef<HTMLCanvasElement>(null), seat = useRef<HTMLDivElement>(null), first = straight ? ONE : still ? 2 : 0, [at, setAt] = useState(first), [meet, setMeet] = useState(!!straight), [next, setNext] = useState(false)
  const clock = useRef(straight ? MEET : still ? SAY[2]![0] + 5 : 0), jump = (t: number) => { clock.current = t }
  useEffect(() => {
    const canvas = el.current!, c = canvas.getContext('2d')!; let frame = 0, last = 0, said = first, met = !!straight
    const step = (now: number) => {
      frame = requestAnimationFrame(step); if (!still) clock.current += Math.min(last ? now - last : 0, 34) / 1000; last = now
      const t = clock.current, d = Math.min(devicePixelRatio, 2), w = canvas.clientWidth, h = canvas.clientHeight, beat = Math.max(0, SAY.filter(([s]) => t >= s).length - 1)
      if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(h * d) }
      c.setTransform(d, 0, 0, d, 0, 0); draw(c, w, h, t, seat.current?.getBoundingClientRect() ?? null)
      if (beat !== said) setAt(said = beat)
      if (t >= MEET !== met) setMeet(met = t >= MEET)
    }
    step(0)
    return () => cancelAnimationFrame(frame)
  }, [still])
  const start = () => { if (next) return; if (!setup) return onDone(); setNext(true); setTimeout(onDone, still ? 1400 : 3000) }
  const [, title, more] = SAY[at]!
  return <div className="story"><canvas ref={el} aria-hidden="true" />
    {at === ONE && <div className="chief-in"><div ref={seat} className="seat"><Seal look={look} size={148} /></div>
      {meet && !next && <div className="chief-says"><h1>Meet your Chief of Staff</h1><p>One place to ask, and one assistant who knows your whole company.</p><ul>{DOES.map(([t, d]) => <li key={t}><strong>{t}</strong><span>{d}</span></li>)}</ul><button className="primary big" autoFocus onClick={start}>{setup ? 'Get started' : 'Continue'}</button></div>}
      {next && <div className="chief-says"><h1 role="status">Let's set it all up, step by step.</h1></div>}</div>}
    {!meet && <><div className="story-words" aria-live="polite"><div key={at}><h1>{title}</h1>{more && <p>{more}</p>}</div></div>
      <div className="story-foot"><div className="story-dots" aria-hidden="true">{SAY.slice(0, 6).map(([s], i) => <button key={s} tabIndex={-1} className={i === at ? 'now' : i < at ? 'past' : ''} onClick={() => jump(s)} />)}</div><button className="quiet" onClick={() => jump(MEET)}>{still ? 'Continue' : 'Skip'}</button></div></>}</div>
}
