import { TAU, clamp, noise, rand, smooth, span } from './pen'

/**
 * The engravings behind the app. Every one is worked out rather than traced: land from height, a black hole from the way light bends near it, flowers from the angle flowers grow by.
 * A line says light and dark by how thick it is, as on a banknote. Each is drawn on one large sheet that starts at the lower left of the window.
 */
export const WIDE = 1500, TALL = 1600
type G = CanvasRenderingContext2D
type Plate = (g: G, /** How much ink a brightness from 0 to 1 needs. On white paper, more ink is darker. */ ink: (t: number) => number) => void
const D = Math.PI / 180, GOLDEN = Math.PI * (3 - Math.sqrt(5)), { sin, cos, hypot, abs, min, max, exp, PI } = Math

// The tools
const path = (g: G, p: number[], shut = false) => { g.beginPath(); g.moveTo(p[0]!, p[1]!); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!); if (shut) g.closePath() }
const line = (g: G, p: number[], wide = 1, a = 1, shut = false) => { path(g, p, shut); g.globalAlpha = a; g.lineWidth = wide; g.stroke() }
/** Takes away what stands behind a shape, so nothing shows through it. */
const clear = (g: G, p: number[]) => { path(g, p, true); g.globalAlpha = 1; g.globalCompositeOperation = 'destination-out'; g.fill(); g.globalCompositeOperation = 'source-over' }
const disc = (g: G, x: number, y: number, r: number, a = 1) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.globalAlpha = a; g.fill() }
const ring = (g: G, x: number, y: number, r: number, wide = 1, a = 1) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.globalAlpha = a; g.lineWidth = wide; g.stroke() }
const hush = (g: G, x: number, y: number, r: number) => { g.globalCompositeOperation = 'destination-out'; disc(g, x, y, r); g.globalCompositeOperation = 'source-over' }
/** One cut of the graver: a line that swells and thins as it goes, and lifts where there is nothing to say. */
function cutLine(g: G, p: number[], w: ArrayLike<number>, a = 1) {
  g.globalAlpha = a; const n = p.length / 2; let from = -1
  const lay = (s: number, e: number) => { if (e - s < 2) return; g.beginPath(); for (const k of [1, -1]) for (let q = 0; q < e - s; q++) { const i = k > 0 ? s + q : e - 1 - q, h = max(s, i - 1), j = min(e - 1, i + 1), dx = p[j * 2]! - p[h * 2]!, dy = p[j * 2 + 1]! - p[h * 2 + 1]!, r = hypot(dx, dy) || 1, t = k * w[i]! / 2, x = p[i * 2]! - dy / r * t, y = p[i * 2 + 1]! + dx / r * t; if (k > 0 && !q) g.moveTo(x, y); else g.lineTo(x, y) } g.fill() }
  for (let i = 0; i <= n; i++) { const on = i < n && w[i]! > 0.14; if (on && from < 0) from = i; else if (!on && from >= 0) { lay(from, i); from = -1 } }
}
/** A stroke that is brightest near one end and fades to nothing at the other. */
const veil = (g: G, x0: number, y0: number, x1: number, y1: number, a: number, wide: number, at = 0.04) => { const s = g.createLinearGradient(x0, y0, x1, y1); s.addColorStop(0, 'rgba(0,0,0,0)'); s.addColorStop(at, `rgba(0,0,0,${clamp(a)})`); s.addColorStop(0.4, `rgba(0,0,0,${clamp(a * 0.42)})`); s.addColorStop(1, 'rgba(0,0,0,0)'); g.strokeStyle = s; line(g, [x0, y0, x1, y1], wide); g.strokeStyle = '#000' }
const fbm = (x: number, y: number, n = 4) => { let s = 0, a = 0.5; for (let i = 0; i < n; i++) { s += a * noise(x, y); x = x * 2.03 + 17.1; y = y * 2.01 + 9.2; a *= 0.5 } return s }
/** Land seen from above and to one side, a line at a time from the back to the front. Light falls on it from the upper left. */
function terrain(g: G, ink: (t: number) => number, o: { height: (x: number, z: number) => number; n: number; top: number; low?: number; rise: (z: number) => number; lit?: number; wide: number; sun: [number, number]; curve?: number; pale?: number }) {
  const step = 3, m = Math.ceil((WIDE + 40) / step), was = new Float32Array(m), now = new Float32Array(m), w = new Float32Array(m)
  for (let k = 0; k < o.n; k++) {
    const z = k / (o.n - 1), near = z ** (o.curve ?? 1.5), base = o.top + ((o.low ?? 1660) - o.top) * near, up = o.rise(near), p: number[] = [], zoom = 1 / (0.42 + 0.95 * near)
    for (let i = 0; i < m; i++) { const x = -20 + i * step; now[i] = o.height((x - 330) * zoom + 330, z); p.push(x, base - up * now[i]!) }
    for (let i = 0; i < m; i++) { const dx = (now[min(m - 1, i + 1)]! - now[max(0, i - 1)]!) * up / (step * 2), dz = k ? (now[i]! - was[i]!) * up / 9 : 0, lit = clamp(0.5 - dx * o.sun[0] - dz * o.sun[1]); w[i] = (0.12 + ink(smooth(0.08, 0.95, lit)) * 0.88) * o.wide * (0.45 + 0.55 * near) }
    clear(g, [...p, WIDE + 60, TALL + 60, -60, TALL + 60]); cutLine(g, p, w, (o.pale ?? 0.35) + (1 - (o.pale ?? 0.35)) * near); was.set(now)
  }
}

// Land and water
const dunes: Plate = (g, ink) => {
  // A long slope up with the wind, a knife edge, and a short fall behind it
  const wave = (q: number) => { const f = q - Math.floor(q), up = 0.74; return f < up ? smooth(0, 1, f / up) ** 1.25 : (1 - (f - up) / (1 - up)) ** 1.5 }
  terrain(g, ink, { n: 150, top: 1090, low: 1830, rise: (n) => 34 + 200 * n, wide: 3, sun: [0.75, 0.22], curve: 1.45, pale: 0.45, height: (x, z) => { const bend = 1.25 * fbm(x / 620 + 2, z * 2.2 + 5, 2), big = wave(x / 820 + z * 2.1 + bend), small = wave(x / 330 + z * 4.4 + 1.6 * noise(x / 420, z * 4)); return big * (0.6 + 0.55 * noise(x / 640 + 9, z * 3)) + 0.16 * small } })
}
const sea: Plate = (g) => {
  const X = 400, H = 1050, R = 118, Y = 872
  for (let k = 0; k < 52; k++) { const h = -R + 2 + k * 4.55; if (abs(h) >= R) continue; const q = Math.sqrt(R * R - h * h), p: number[] = [], w: number[] = []; for (const x of span(-q, q, 80)) { p.push(X + x, Y + h); w.push(1 + 2.3 * clamp(0.5 + 0.9 * (fbm((X + x) / 62 + 3, (Y + h) / 62 + 5) - 0.42) - 0.25 * x / R)) } cutLine(g, p, w) }
  // Thin cloud lies across the lower half
  for (let k = 0; k < 9; k++) { const y = Y + 22 + k * 15, c = X + (rand(k, 1) - 0.5) * 460, L = 130 + 330 * rand(k, 2), p: number[] = [], w: number[] = []; for (const t of span(-1, 1, 70)) { p.push(c + t * L, y + 3 * sin(t * 5 + k)); w.push(2.6 * (1 - t * t) * (0.4 + 0.6 * rand(k, 3))) } g.globalCompositeOperation = 'destination-out'; cutLine(g, p, w.map((v) => v * 3.4)); g.globalCompositeOperation = 'source-over'; cutLine(g, p, w, 0.7) }
  for (let k = 0; k < 92; k++) {
    const f = (k / 91) ** 1.7, y = H + 3 + 590 * f, long = 16 + 120 * f, spread = 74 + 330 * f, p: number[] = [], w: number[] = []
    for (let x = -20; x < WIDE; x += 4) { const s = sin(x / long + k * 2.1 + 3 * noise(x / (long * 4), k)), v = noise(x / long + k * 7.7, k * 3.1), way = exp(-(((x - X) / spread) ** 2)); p.push(x, y - (1 + 13 * f) * (0.5 * s + v)); w.push((0.35 + 0.5 * f) * (0.55 + 0.45 * s) + (2.4 + 4.6 * f) * way * smooth(0.36, 0.72, 0.62 * v + 0.38 * (0.5 + 0.5 * s))) }
    cutLine(g, p, w, 0.55 + 0.45 * (1 - f))
  }
  line(g, [-20, H, WIDE, H], 1.1, 0.8)
}

// The night sky
const stars = (g: G, n: number, ok: (x: number, y: number) => boolean) => { for (let i = 0; i < n; i++) { const x = WIDE * rand(i, 21), y = 620 + 960 * rand(i, 22), b = rand(i, 23) ** 5; if (!ok(x, y)) continue; disc(g, x, y, 0.8 + 1.5 * b, 0.45 + 0.55 * b) } }
/**
 * A black hole with a glowing disk around it, seen from just above. Light from the far side of the disk is bent up and over the hole, and light from underneath is bent round into a thin second ring.
 * Each path of light is followed through curved space (u'' = 3u² - u, with the hole's mass as 1), so the shape is the one an eye would see. The side turning toward us is brighter.
 */
const hole: Plate = (g) => {
  const X = 430, Y = 1165, M = 19.5, turn = -13 * D, tilt = 81.5 * D, FAR = 21, NEAR = 6, step = 0.02, bs = span(0.6, 30, 420), most = Math.ceil(TAU / step)
  const ways = bs.map((b) => { const u = new Float32Array(most); let a = 0, v = 1 / b; for (let k = 0; k < most; k++) { u[k] = a; if (a > 0.5 || a < 0) { u.fill(a > 0.5 ? 9 : 0, k); break } const m = a + v * step / 2, w = v + (3 * a * a - a) * step / 2; a += w * step; v += (3 * m * m - m) * step } return u })
  const where = (phi: number, r: number) => { const k = min(most - 2, Math.floor(phi / step)), f = phi / step - k, want = 1 / r, u = (i: number) => { const a = ways[i]![k]!, b = ways[i]![k + 1]!; return b > 1 ? (f < 0.5 && a < 1 ? a : b) : a + (b - a) * f }; for (let i = bs.length - 1; i > 0; i--) if (u(i) <= want && u(i - 1) > want) { const lo = u(i), hi = min(1, u(i - 1)); return bs[i]! + (bs[i - 1]! - bs[i]!) * (want - lo) / (hi - lo || 1) } return 0 }
  const put = (b: number, a: number): [number, number] => { const x = b * sin(a) * M, y = -b * cos(a) * M; return [X + x * cos(turn) - y * sin(turn), Y + x * sin(turn) + y * cos(turn)] }
  // Even steps around the disk itself. For each, the way its light sets off across the sky, and how far round the hole it has come
  const round = span(-PI, PI, 541), angles = round.map((a) => Math.atan2(sin(a), -cos(a) * cos(tilt))), radii = span(NEAR, FAR, 84), image = (second: boolean) => radii.map((r) => round.map((a) => { const phi = Math.acos(cos(a) * sin(tilt)); return where(second ? TAU - phi : phi, r) }))
  const paint = (rows: number[][], a: number, way: number) => rows.forEach((row, n) => { const r = radii[n]!, next = rows[min(rows.length - 1, n + 1)]!, last = rows[max(0, n - 1)]!, p: number[] = [], w: number[] = []; row.forEach((b, i) => { const at = angles[i]! + way, side = b * sin(at) * sin(tilt), shift = (1 + side * r ** -1.5) / Math.sqrt(1 - 3 / r), glow = 1.9 * (NEAR / r) ** 1.15 * smooth(NEAR - 0.6, NEAR + 1.4, r) / shift ** 2.4, swirl = 0.62 + 0.75 * noise(r * 2.3 + 40, 9 + 2.6 * cos(round[i]! + r * 0.35) + 2.6 * sin(round[i]!)), edge = 1 - smooth(0.62, 1, (r - NEAR) / (FAR - NEAR)), gap = abs(next[i]! - last[i]!) / (n && n < rows.length - 1 ? 2 : 1) * M; p.push(...put(b, at)); w.push(b && gap < 30 ? min(4.4, max(0.5 * edge, gap * 0.8)) * (0.12 + 0.88 * clamp(glow * swirl)) * edge : 0) }); cutLine(g, p, w, a) })
  stars(g, 110, (x, y) => hypot(x - X, y - Y) > 11 * M)
  const under = image(true), over = image(false); paint(under, 0.85, PI); g.globalAlpha = 1; ring(g, X, Y, 5.24 * M, 1.5, 0.95)
  for (let i = 0; i < angles.length - 1; i++) { const c = [over[0]![i]!, over[0]![i + 1]!, over.at(-1)![i + 1]!, over.at(-1)![i]!]; if (c.every(Boolean)) clear(g, [...put(c[0]!, angles[i]!), ...put(c[1]!, angles[i + 1]!), ...put(c[2]!, angles[i + 1]!), ...put(c[3]!, angles[i]!)]) }
  paint(over, 1, 0)
}
/** A spinning star no wider than a city. Its field stands around it in loops, and light leaves only along the poles. */
const pulsar: Plate = (g) => {
  const X = 400, Y = 1180, axis = -58 * D, c = cos(axis), s = sin(axis), put = (u: number, v: number): [number, number] => [X + u * c - v * s, Y + u * s + v * c]
  stars(g, 120, (x, y) => hypot(x - X, y - Y) > 60)
  for (const side of [1, -1]) for (let i = 0; i < 900; i++) { const q = 2 * rand(i, side + 5) - 1, wide = 0.115 * q, L = (520 + 620 * rand(i, 2)) * (1 - 0.35 * abs(q)), [x0, y0] = put(side * 13, q * 5), [x1, y1] = put(side * L * cos(wide), L * sin(wide)); veil(g, x0, y0, x1, y1, (0.27 * (1 - q * q) ** 1.5 + 0.03) * (0.4 + 0.6 * rand(i, 8)), 1, 0.015) }
  // r = L sin² θ, the shape of the field around any magnet, turned about the axis to give it depth
  for (const [k, L] of [58, 92, 134, 184, 244, 314, 396].entries()) for (let m = 0; m < 9; m++) { const f = cos((m + 0.5) / 9 * PI), front = 0.35 + 0.65 * abs(f), p: number[] = [], w: number[] = []; for (const t of span(0.02, PI - 0.02, 110)) { const r = L * sin(t) ** 2; p.push(...put(r * cos(t), r * sin(t) * f)); w.push(r < 14 ? 0 : 0.35 + 1.15 * front * (1 - 0.6 * sin(t) ** 3)) } cutLine(g, p, w, (0.95 - k * 0.105) * front) }
  for (let r = 34; r > 0; r -= 1.5) disc(g, X, Y, r, 0.055); disc(g, X, Y, 11)
}
const galaxy: Plate = (g) => {
  const X = 430, Y = 1160, turn = -24 * D, flat = 0.46, put = (x: number, y: number): [number, number] => [X + x * cos(turn) - y * flat * sin(turn), Y + x * sin(turn) + y * flat * cos(turn)], bell = (i: number, k: number) => rand(i, k) + rand(i, k + 1) + rand(i, k + 2) - 1.5
  stars(g, 90, () => true)
  for (let i = 0; i < 46000; i++) { const q = rand(i, 1) ** 0.86, r = 34 + 500 * q, arm = i % 9 < 4 ? 0 : i % 9 < 8 ? PI : TAU * rand(i, 2), a = arm + 3.1 * Math.log(r / 34) + bell(i, 3) * 0.5 + 0.22, lane = smooth(0.24, 0.5, noise(r * cos(a) / 34 + 50, r * sin(a) / 34 + 50)), [x, y] = put(cos(a) * r + bell(i, 7) * 9, sin(a) * r + bell(i, 11) * 9); disc(g, x, y, 0.55 + 1.15 * rand(i, 9) ** 7, (0.3 + 0.7 * rand(i, 6)) * (1 - 0.62 * q) * (0.24 + 0.76 * lane)) }
  for (let i = 0; i < 9000; i++) { const r = 150 * rand(i, 14) ** 2.1, a = TAU * rand(i, 15), [x, y] = put(cos(a) * r * 1.15, sin(a) * r * 1.5); disc(g, x, y, 0.6 + 0.6 * rand(i, 16), 0.5) }
}
const aurora: Plate = (g) => {
  stars(g, 150, () => true)
  for (const [c, top, tall, k, a] of [[0, 905, 330, 3, 0.55], [1, 1090, 470, 8, 1]] as const) for (let i = 0; i < 620; i++) {
    const t = i / 619, fold = 0.62 * sin(t * 9.5 + k) + 0.25 * sin(t * 23 + k * 2), x = -80 + 1420 * t + 95 * fold, y = top + 95 * sin(t * 5.2 + k) - 120 * t + 30 * sin(t * 17 + c), fine = 0.45 + 0.55 * noise(i / 5.5, k), glow = (0.25 + 0.75 * noise(i / 46, k + 2)) * (0.55 + 0.45 * abs(cos(t * 9.5 + k))), h = tall * (0.5 + 0.6 * noise(i / 30, k + 5)) * (0.7 + 0.3 * fine)
    const s = g.createLinearGradient(0, y + 16, 0, y - h); s.addColorStop(0, 'rgba(0,0,0,0)'); s.addColorStop(0.05, `rgba(0,0,0,${fine * glow})`); s.addColorStop(0.35, `rgba(0,0,0,${fine * glow * 0.5})`); s.addColorStop(1, 'rgba(0,0,0,0)'); g.strokeStyle = s; line(g, [x, y + 16, x + 16 * (t - 0.4), y - h], 1.5, a)
  }
  g.strokeStyle = '#000'; const far = (x: number) => 1330 - 150 * (1 - abs(2 * noise(x / 210 + 2, 1) - 1)) ** 1.6 - 34 * noise(x / 60, 2), edge: number[] = []; for (let x = -20; x <= WIDE; x += 6) edge.push(x, far(x)); clear(g, [...edge, WIDE + 20, TALL + 20, -30, TALL + 20]); line(g, edge, 1.4, 0.85)
  for (let k = 1; k < 9; k++) line(g, edge.map((v, i) => i % 2 ? min(1338, v + k * 7 + 9 * noise(edge[i - 1]! / 40, k)) : v), 0.6, 0.55 - k * 0.045)
  // A still lake gives the light back
  g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 1; g.fillRect(-20, 1337, WIDE + 40, 300); g.globalCompositeOperation = 'source-over'; line(g, [-20, 1337, WIDE, 1337], 1.1, 0.8)
  for (let k = 0; k < 44; k++) { const y = 1343 + 6 * k, p: number[] = [], w: number[] = []; for (let x = -20; x < WIDE; x += 5) { const t = (x + 80) / 1420; p.push(x, y + 1.4 * sin(x / 30 + k)); w.push(3.1 * (0.2 + 0.8 * noise(x / 42, 3)) * (0.35 + 0.65 * abs(cos(t * 9.5 + 8))) * smooth(0.3, 0.75, noise(x / 26 + k * 3.7, k * 1.9)) * (1 - k / 60)) } cutLine(g, p, w, 0.75) }
}

// Things that grow
/** A leaf or petal: its outline from the stem to the tip, `fat` wide, `sharp` at the end, with the middle bent to one side. */
function blade(x: number, y: number, a: number, L: number, fat: number, bend = 0, sharp = 1, n = 18) {
  const at = (t: number, s: number) => { const l = L * t, side = s * fat * L * sin(PI * t ** sharp) ** 0.8, b = bend * L * t * t; return [x + cos(a) * l - sin(a) * (side + b), y + sin(a) * l + cos(a) * (side + b)] as const }
  return { at, edge: [...span(0, 1, n).flatMap((t) => at(t, 1)), ...span(1, 0, n).flatMap((t) => at(t, -1))] }
}

// Made up
const mist: Plate = (g) => {
  const n = 9
  for (let r = 0; r < n; r++) {
    const f = r / (n - 1), sharp = 0.75 - 0.35 * f, edge = (x: number) => { const u = x / (430 - 90 * f) + r * 7.31, q = 1 - abs(2 * noise(u, r) - 1); return 985 + 560 * f ** 1.25 - (185 - 40 * f) * (sharp * q ** 1.7 + (1 - sharp) * noise(u * 0.7, r + 4)) - 17 * fbm(x / 46 + r * 3, r, 3) + 90 * smooth(200, 1300, x) * (1 - f) }
    const p: number[] = []; for (let x = -20; x <= WIDE; x += 3) p.push(x, edge(x)); clear(g, [...p, WIDE + 20, TALL + 20, -30, TALL + 20])
    for (let i = 0; i < p.length; i += 2) { const x = p[i]!, y = p[i + 1]!; veil(g, x, y - 1, x, y + 150 + 90 * f, (0.3 + 0.6 * f) * (0.72 + 0.28 * noise(x / 2.2, r)) * (0.55 + 0.7 * noise(x / 170 + r * 2, 7)), 1.9, 0.02) }
  }
}
const eclipse: Plate = (g) => {
  const X = 372, Y = 1160, R = 196
  for (let i = 0; i < 2600; i++) { const a = i / 2600 * TAU, lobe = 0.35 + 0.65 * abs(cos(a - 0.42)) ** 1.6, wisp = noise(cos(a) * 9 + 20, sin(a) * 9 + 20), fine = 0.4 + 0.6 * rand(i, 2), L = R * (0.35 + 2.1 * lobe * (0.35 + 0.95 * wisp)), b = a + 0.05 * sin(3 * a), c = cos(a), s = sin(a); veil(g, X + c * (R - 2), Y + s * (R - 2), X + cos(b) * (R + L), Y + sin(b) * (R + L), 0.95 * fine * (0.35 + 0.75 * wisp), 0.9, 0.02) }
  hush(g, X, Y, R); ring(g, X, Y, R, 1.6, 0.95); stars(g, 60, (x, y) => hypot(x - X, y - Y) > R * 2.1)
}
const silk: Plate = (g) => {
  const ribbon = (mid: (x: number) => number, wide: (x: number) => number, turn: (x: number) => number, n: number, a: number) => { for (let k = 0; k < n; k++) { const t = 2 * k / (n - 1) - 1; for (let q = 0; q < 1; q++) { const p: number[] = [], w: number[] = []; for (let x = -30; x <= WIDE; x += 7) { const f = turn(x), s = t * cos(f) + 0.24 * (1 - t * t) * sin(f), shine = abs(sin(f + 0.55 * t)); p.push(x, mid(x) + wide(x) * s); w.push(0.32 + 1.25 * shine ** 2.2) } cutLine(g, p, w, a * (0.45 + 0.55 * (1 - abs(t) ** 6))) } } }
  ribbon((x) => 1015 + 110 * sin(x / 260 + 0.4) + 0.05 * x, (x) => 120 + 40 * sin(x / 310), (x) => x / 235 + 0.6, 74, 0.5)
  ribbon((x) => 1290 + 150 * sin(x / 300 + 2.3) - 0.06 * x, (x) => 210 + 60 * sin(x / 270 + 1), (x) => x / 300 + 1.9 + 0.5 * sin(x / 190), 120, 0.95)
  ribbon((x) => 1500 + 80 * sin(x / 230 + 5) - 0.03 * x, (x) => 120 + 30 * sin(x / 200), (x) => x / 205 + 0.2, 70, 0.7)
}
const drift: Plate = (g) => {
  const pot = (x: number, y: number) => 1.9 * fbm(x / 520 + 3, y / 420 + 11, 3) + 0.0007 * y
  for (let i = 0; i < 2300; i++) { let x = -120 + 1600 * rand(i, 1), y = 640 + 1020 * rand(i, 2); const b = rand(i, 3) ** 3, n = 46 + Math.round(60 * rand(i, 4)), p: number[] = []; for (let k = 0; k < n; k++) { p.push(x, y); const e = 3, dx = (pot(x, y + e) - pot(x, y - e)), dy = -(pot(x + e, y) - pot(x - e, y)), r = hypot(dx, dy) || 1; x += dx / r * 5; y += dy / r * 5 } cutLine(g, p, p.filter((_, k) => k % 2).map((_, k) => (0.55 + 1.5 * b) * sin(PI * (k + 0.5) / n)), 0.25 + 0.75 * b) }
}

/** Mountains across still water. The water gives them back a little darker, in level strokes. */
const lake: Plate = (g) => {
  const Y = 1235, tone = new Float32Array(WIDE + 60), tall = new Float32Array(WIDE + 60)
  for (const [k, high, sharp, a, seed] of [[0, 330, 0.9, 0.4, 3.1], [1, 235, 0.85, 0.62, 8.4], [2, 105, 0.5, 0.95, 14.2]] as const) {
    const top = (x: number) => { const u = x / (300 - 50 * k) + seed, q = 1 - abs(2 * noise(u, seed) - 1), r = 1 - abs(2 * noise(u * 2.7, seed + 4) - 1); return Y - high * (0.12 + 0.88 * (sharp * (0.62 * q ** 1.35 + 0.3 * r ** 1.3 * q + 0.08) + (1 - sharp) * noise(u, 2)) + 0.05 * r) * (0.55 + 0.45 * smooth(1500, 300, x)) - 12 * fbm(x / 22, seed, 4) }
    const p: number[] = []; for (let x = -20; x <= WIDE; x += 2.6) p.push(x, top(x)); clear(g, [...p, WIDE + 20, Y, -30, Y])
    for (let q = 0; q < p.length; q += 2) { const x = p[q]!, y = p[q + 1]!, lean = clamp(0.5 + (top(x - 8) - top(x + 8)) / 34), light = a * (0.35 + 0.65 * lean) * (0.7 + 0.3 * noise(x / 2, k)); veil(g, x, y - 1, x + (lean - 0.5) * 16, min(Y, y + high * 0.85), light, 1.7, 0.02); tone[Math.round(x) + 20] = light; tall[Math.round(x) + 20] = max(tall[Math.round(x) + 20]!, Y - y) }
  }
  for (let i = 1; i < tone.length; i++) { if (!tone[i]) tone[i] = tone[i - 1]!; if (!tall[i]) tall[i] = tall[i - 1]! }
  line(g, [-20, Y, WIDE, Y], 1.3, 0.8)
  for (let k = 1; k < 92; k++) { const d = 380 * (k / 92) ** 1.25, y = Y + d, p: number[] = [], w: number[] = []; for (let x = -20; x < WIDE; x += 5) { const at = min(tone.length - 1, max(0, Math.round(x + 20 + (noise(x / 40, k * 1.7) - 0.5) * d * 0.14))), high = tall[at]!, in_ = smooth(high * 1.04, high * 0.9, d), up = 1 - 0.75 * clamp((high - d) / (high || 1)); p.push(x, y); w.push(in_ * (0.35 + 2.5 * tone[at]! * up) * smooth(0.16, 0.5, noise(x / 55 + k * 3.7, k * 0.9)) + (1 - in_) * 0.9 * smooth(0.66, 0.8, noise(x / 90 + k * 5.1, k * 1.3))) } cutLine(g, p, w, 0.72) }
}
/** The Earth from orbit, a moment before the Sun clears its edge. */
const dawn: Plate = (g) => {
  const X = 900, Y = 3010, R = 1930, sun = -106.5 * D
  stars(g, 130, (x, y) => hypot(x - X, y - Y) > R + 120)
  for (let i = 0; i < 3400; i++) { const a = -128 * D + 58 * D * i / 3400, off = (a - sun) / D, near = exp(-off * off / 26), wide = exp(-off * off / 330), L = 26 + 90 * wide + 260 * near * (0.45 + 0.75 * noise(i / 9, 3) * rand(i, 2)), c = cos(a), s = sin(a); veil(g, X + c * (R - 1), Y + s * (R - 1), X + c * (R + L), Y + s * (R + L), 0.1 + 0.42 * wide + 0.4 * near, 0.9, 0.01) }
  for (let k = 0; k < 46; k++) { const r = R - 2 - 420 * (k / 46) ** 1.5, p: number[] = [], w: number[] = []; for (let i = 0; i <= 420; i++) { const a = -128 * D + 58 * D * i / 420, off = (a - sun) / D, near = exp(-off * off / (60 + k * 4)); p.push(X + cos(a) * r, Y + sin(a) * r); w.push((0.25 + 1.6 * near) * (1 - k / 46) * (0.35 + 0.65 * smooth(0.3, 0.6, fbm(a * 34 + k * 0.09, k * 0.1, 3)))) } cutLine(g, p, w, 0.75) }
  const edge: number[] = [], w: number[] = []; for (let i = 0; i <= 500; i++) { const a = -128 * D + 58 * D * i / 500, off = (a - sun) / D; edge.push(X + cos(a) * R, Y + sin(a) * R); w.push(0.7 + 4.2 * exp(-off * off / 40)) } cutLine(g, edge, w, 1)
}
/** Two short rules, followed 300,000 times. Where the path keeps returning, the light gathers. */
const veils: Plate = (g) => {
  const a = -1.4, b = 1.6, c = 1, d = 0.7; let x = 0.1, y = 0.1; g.globalAlpha = 0.17
  for (let i = 0; i < 300000; i++) { const u = sin(a * y) + c * cos(a * x), v = sin(b * x) + d * cos(b * y); x = u; y = v; if (i > 20) g.fillRect(455 + x * 262, 1140 + y * 250, 0.9, 0.9) }
}
/** One turn of a loaded brush. */
const circle: Plate = (g) => {
  const X = 410, Y = 1160, R = 300, start = 118 * D, long = 338 * D
  for (let k = 0; k < 150; k++) { const t = k / 149 * 2 - 1, own = rand(k, 4), end = long * (0.8 + 0.2 * (1 - abs(t) ** 2) - 0.16 * own), p: number[] = [], w: number[] = []; for (let i = 0; i <= 300; i++) { const f = i / 300, a = start + end * f, press = 0.62 + 0.62 * sin(PI * min(1, f * 1.15 + 0.08)) ** 0.8 * (1 - 0.35 * f), r = R + 14 * sin(a * 2 + 0.6) - 26 * f + t * 47 * press + 2 * noise(f * 9, k), dry = smooth(0.42, 1.05, f + 0.32 * (own - 0.5)), wet = 1 - dry * smooth(0.3, 0.62, noise(f * 26 + k * 7.3, k * 3.1)); p.push(X + cos(a) * r * 1.03, Y + sin(a) * r); w.push((0.25 + 1.05 * own) * wet * smooth(0, 0.02 + 0.03 * own, f) * smooth(1, 0.93, f)) } cutLine(g, p, w, 0.5 + 0.5 * rand(k, 8)) }
  for (let i = 0; i < 46; i++) { const a = start + long + 0.05 + 0.5 * rand(i, 1), r = R + 90 * (rand(i, 2) - 0.6); disc(g, X + cos(a) * r, Y + sin(a) * r, 0.6 + 2 * rand(i, 3) ** 4, 0.7) }
}
/** One tree in winter, on a low hill. Every branch keeps the thickness of the ones it divides into. */
const tree: Plate = (g) => {
  const X = 400, hill = (x: number) => 1478 - 46 * exp(-(((x - 400) / 420) ** 2)) + 9 * fbm(x / 60, 4, 3)
  let n = 0
  const grow = (x: number, y: number, a: number, wide: number, deep: number) => {
    const id = ++n, long = (7 + 13 * wide ** 0.6) * (0.8 + 0.5 * rand(id, 1)) * (deep ? 1 : 1.25), p = [x, y], w = [wide], parts = 7; let dir = a
    const two = 0.5 + 0.28 * rand(id, 2), big = wide * two ** (1 / 2.35), small = wide * (1 - two) ** (1 / 2.35)
    for (let i = 1; i <= parts; i++) { dir += 0.2 * (rand(id, 10 + i) - 0.5) + 0.018 * (-PI / 2 - dir); x += cos(dir) * long / parts; y += sin(dir) * long / parts; p.push(x, y); w.push(wide + (big - wide) * i / parts) }
    cutLine(g, p, w.map((v) => max(0.42, v)), wide > 1.4 ? 1 : 0.8)
    if (wide < 0.3 || deep > 17) return
    const side = rand(id, 3) < 0.5 ? 1 : -1, open = 0.34 + 0.4 * rand(id, 4); grow(x, y, dir + side * open * (1 - two) * 1.15, big, deep + 1); grow(x, y, dir - side * open * (0.55 + two * 0.7), small, deep + 1)
  }
  grow(X, hill(X) + 6, -PI / 2 - 0.04, 14, 0)
  const p: number[] = []; for (let x = -20; x <= WIDE; x += 3) p.push(x, hill(x)); clear(g, [...p, WIDE + 20, TALL + 20, -30, TALL + 20])
  for (let q = 0; q < p.length; q += 2) veil(g, p[q]!, p[q + 1]! - 1, p[q]!, p[q + 1]! + 90 + 60 * noise(p[q]! / 40, 3), 0.75 * (0.5 + 0.5 * noise(p[q]! / 2.2, 6)), 1.9, 0.02)
}

/** A leaf, shaded along its length, with one half turned to the light. */
const leaf = (g: G, x: number, y: number, a: number, long: number, wide: number, lit: number) => {
  const c = cos(a), s = sin(a), side = (q: number) => span(0, 1, 16).flatMap((f) => { const u = f * long, v = q * wide * sin(PI * f ** 0.78) + 0.1 * long * f * f; return [x + u * c - v * s, y + u * s + v * c] }), one = side(1), two = side(-1), back: number[] = []
  for (let i = two.length - 2; i >= 0; i -= 2) back.push(two[i]!, two[i + 1]!); clear(g, [...one, ...back]); const up = -c > 0 ? 1 : -1
  for (let k = -5; k <= 5; k++) { const q = k / 5, tone = q * up > 0 ? 0.95 : 0.42; cutLine(g, side(q), span(0, 1, 16).map((f) => (k === 0 ? 0.5 : 0.35 + wide * 0.085 * tone) * (0.5 + 0.5 * sin(PI * min(1, f + 0.12)))), lit * (abs(k) === 5 ? 0.9 : 0.35 + 0.5 * tone)) }
}
/** Tall grass on a still evening, with low hills behind. */
const meadow: Plate = (g) => {
  for (const [k, base, high, a] of [[1, 1235, 95, 0.3], [2, 1330, 70, 0.48]] as const) { const p: number[] = []; for (let x = -20; x <= WIDE; x += 3) p.push(x, base - high * noise(x / 420 + k * 4.1, k) - 7 * fbm(x / 50, k, 3)); clear(g, [...p, WIDE + 20, TALL + 20, -30, TALL + 20]); for (let q = 0; q < p.length; q += 2) veil(g, p[q]!, p[q + 1]! - 1, p[q]!, p[q + 1]! + 150, a * (0.6 + 0.4 * noise(p[q]! / 2.2, k)), 1.9, 0.02) }
  for (let r = 0; r < 4; r++) for (let i = 0; i < 150 + r * 10; i++) {
    const id = i + r * 1000, x = -60 + 1500 * rand(id, 1) ** (1.25 + 0.12 * r), near = (r + 1) / 4, high = (130 + 330 * near * rand(id, 2) ** 1.5) * (0.35 + 0.65 * smooth(1250, 120, x)), wind = 0.3 * noise(x / 330, r) + 0.12 + 0.34 * (rand(id, 3) - 0.4), p: number[] = [], w: number[] = [], root = 1625 - 45 * (1 - near); let u = x, v = root, a = -PI / 2 + 0.1 * (rand(id, 4) - 0.5)
    for (let k = 0; k <= 26; k++) { const f = k / 26; p.push(u, v); w.push((0.55 + 1.7 * near) * (1 - f) ** 0.7 + 0.32); a += wind * 2.1 * f / 26; u += cos(a) * high / 26; v += sin(a) * high / 26 }
    const lit = 0.24 + 0.62 * near * (0.5 + 0.5 * rand(id, 5)); cutLine(g, p, w, lit)
    if (rand(id, 6) < 0.42 && high > 170) { const n = 9 + Math.round(9 * near); for (let k = 0; k < n; k++) { const f = k / n, m = 26 - Math.round(f * 7), qx = p[m * 2]!, qy = p[m * 2 + 1]!, s = k % 2 ? 1 : -1, L = (7 + 9 * near) * (0.55 + 0.6 * sin(PI * (0.15 + 0.8 * f))); cutLine(g, [qx, qy, qx + cos(a + s * 0.42) * L * 0.5, qy + sin(a + s * 0.42) * L * 0.5, qx + cos(a + s * 0.3) * L, qy + sin(a + s * 0.3) * L], [0.6, 1.1 + 1.3 * near, 0.4], lit) } }
  }
}
/** Sunflowers in a plain vase, on a table by a window. */
const still: Plate = (g) => {
  const X = 300, foot = 1440, tall = 205, edge = 1398
  // The table
  line(g, [-20, edge, WIDE, edge], 1.1, 0.55)
  for (let k = 0; k < 44; k++) { const f = (k + 1) / 44, y = edge + 208 * f ** 1.15, p: number[] = [], w: number[] = []; for (let x = -20; x < WIDE; x += 7) { const shade = exp(-(((x - (X + 96 + 210 * (0.5 - f))) / 120) ** 2) - ((y - foot - 6) / 24) ** 2); p.push(x, y + 1.4 * sin(x / 130 + k)); w.push((0.4 + 1.25 * smooth(0.36, 0.72, noise(x / 170 + k * 2.3, k * 0.55))) * smooth(1250, 200, x) * (1 - 0.95 * shade)) } cutLine(g, p, w, 0.62) }
  const heads = [[-92, -318, 88, -2.3, 0.66, 0.62], [122, -322, 92, -0.75, 0.68, 0.72], [14, -425, 98, -1.7, 0.84, 0.86], [-136, -186, 82, 2.75, 0.7, 0.95], [66, -206, 102, 0.5, 0.9, 1]] as const
  for (const [n, [dx, dy, size, face, flat, lit]] of heads.entries()) {
    const x = X + dx, y = foot - tall + dy + 60, x0 = X + dx * 0.1, y0 = foot - tall + 6, stem: number[] = [], at = (f: number): [number, number] => { const mx = X + dx * 0.32, my = y + (y0 - y) * 0.42, u = 1 - f; return [u * u * x0 + 2 * u * f * mx + f * f * x, u * u * y0 + 2 * u * f * my + f * f * y] }
    for (const f of span(0, 1, 40)) stem.push(...at(f)); clear(g, [...stem.flatMap((v, i) => i % 2 ? [] : [v - 3, stem[i + 1]!]), ...stem.flatMap((_, i) => i % 2 ? [] : [stem[stem.length - 2 - i]! + 3, stem[stem.length - 1 - i]!])]); for (const o of [-2, 0, 2]) cutLine(g, stem.map((v, i) => i % 2 ? v : v + o), span(1.5, 1.1, 40), lit * (o < 0 ? 0.95 : 0.5))
    if (n !== 2) { const [lx, ly] = at(0.42), s = dx > 0 ? 1 : -1; leaf(g, lx, ly, -PI / 2 + s * 1.15, 74, 21, lit * 0.85) } else { const [lx, ly] = at(0.5); leaf(g, lx, ly, -0.5, 66, 19, lit * 0.8); leaf(g, lx, ly + 22, -2.6, 62, 18, lit * 0.8) }
    // The head, turned a little away from us
    g.save(); g.translate(x, y); g.rotate(face); g.scale(flat, 1); const r = size * 0.4
    for (const [row, count, long] of [[0, 19, 0.7], [1, 17, 0.6]] as const) for (let i = 0; i < count; i++) { const a = (i + row * 0.5 + 0.22 * (rand(i, n + row * 7) - 0.5)) / count * TAU, L = size * long * (0.86 + 0.26 * rand(i, n + 30 + row)); leaf(g, cos(a) * r * 0.86, sin(a) * r * 0.86, a + 0.24 * (rand(i, n + 50) - 0.5), L, L * 0.17, lit * (row ? 1 : 0.62)) }
    hush(g, 0, 0, r); for (let i = 1; i < 330; i++) { const f = Math.sqrt(i / 330), a = i * GOLDEN; disc(g, cos(a) * r * f, sin(a) * r * f, 0.55 + 0.75 * f, lit * (0.25 + 0.6 * smooth(0.3, 1, f))) } ring(g, 0, 0, r, 0.8, lit * 0.6)
    g.restore()
  }
  // The vase
  const half = (f: number) => 17 + 7 * exp(-((f / 0.05) ** 2)) + 60 * smooth(0.13, 0.62, f) * (1 - 0.34 * smooth(0.66, 1, f) ** 1.5), rows = 86, body: number[] = []
  for (let k = 0; k <= 40; k++) body.push(X + half(k / 40), foot - tall + tall * k / 40); for (let k = 40; k >= 0; k--) body.push(X - half(k / 40), foot - tall + tall * k / 40); clear(g, body)
  for (let k = 0; k <= rows; k++) { const f = k / rows, r = half(f), y = foot - tall + tall * f, p: number[] = [], w: number[] = []; for (const a of span(0, PI, 60)) { const c = -cos(a), light = clamp(0.94 - 0.62 * (c + 0.42) ** 2 - 0.5 * smooth(-0.1, 0.9, c)), back = 0.28 * smooth(0.72, 1, c); p.push(X + c * r, y + sin(a) * r * 0.13); w.push(0.25 + 1.75 * (light + back) ** 1.3 * (1 - 0.3 * f)) } cutLine(g, p, w, 0.95) }
  clear(g, span(0, PI, 20).flatMap((a) => [X + cos(a) * 20, foot - tall + 1 + sin(a) * 4])); line(g, span(0, PI, 24).flatMap((a) => [X + cos(a) * 23, foot - tall + sin(a) * 4.6]), 1.3, 0.9)
}
/** Rain reaching still water: the crown it throws up, and the rings that run out from it. */
const rain: Plate = (g) => {
  const drops = [[330, 1345, 420, 1], [905, 1150, 210, 0.6], [150, 1060, 150, 0.5], [620, 1000, 90, 0.42], [880, 1500, 180, 0.6], [1240, 1360, 170, 0.45]] as const, flatOf = (y: number) => 0.24 + 0.12 * (y - 950) / 600
  for (let k = 0; k < 70; k++) { const f = (k / 69) ** 1.5, y = 940 + 660 * f, p: number[] = [], w: number[] = []; for (let x = -20; x < WIDE; x += 7) { const near = min(...drops.map(([X, Y, R]) => hypot(x - X, (y - Y) / flatOf(Y)) / R)); p.push(x, y + 2 * sin(x / 70 + k)); w.push((0.4 + 0.9 * f) * smooth(0.5, 0.78, noise(x / (60 + 80 * f) + k * 5.1, k * 2.3)) * smooth(0.95, 1.25, near)) } cutLine(g, p, w, 0.5) }
  for (const [n, [X, Y, R, a]] of drops.entries()) {
    const flat = flatOf(Y), big = R / 420, r0 = 62 * big + 5
    for (let k = 0, r = r0 * 1.25; r < R; k++, r += 5 + R * 0.022 + r * 0.05) { const fade = (1 - r / R) ** 0.8, p: number[] = [], w: number[] = []; for (let i = 0; i <= 180; i++) { const t = i / 180 * TAU; p.push(X + cos(t) * r, Y + sin(t) * r * flat); w.push((0.4 + 3.2 * smooth(-0.2, 1, cos(t - (k % 2 ? 0.7 : 3.9))) ** 1.4) * (0.35 + 0.65 * fade)) } cutLine(g, p, w, a * fade * 0.9) }
    if (n > 1) { if (n < 4) { const h = 34 * big + 10, p = span(0, 1, 12).flatMap((f) => [X, Y - h * f]); cutLine(g, p, span(0, 1, 12).map((f) => (7 * (1 - f) ** 2 + 1.6) * (0.5 + big)), a); disc(g, X, Y - h - 7, 2.6 * (0.6 + big), a) } continue }
    // The crown: a thin wall of water leaning outward, drawn from its far side to its near side
    const points = n ? 9 : 17, H = 84 * big + 2, wall = (t: number) => { const q = (t / TAU * points + 0.35 * noise(t * 3, n)) % 1, tip = exp(-(((q - 0.5) / 0.17) ** 2)); return { h: H * (0.5 + 0.12 * noise(t * 2, n + 5) + 0.52 * tip * (0.65 + 0.5 * noise(t * 5, n + 9))), tip } }, point = (t: number, f: number): [number, number] => { const { h } = wall(t), r = r0 * (0.82 + 0.5 * f ** 1.8); return [X + cos(t) * r, Y - h * f + sin(t) * r * flat] }
    const m = n ? 160 : 420, turn = [...span(PI, TAU, m), ...span(0, PI, m)]
    for (const [i, t] of turn.entries()) { const far = i < m, p = span(0, 1, 9).flatMap((f) => point(t, f)), shine = 0.3 + 0.9 * smooth(0.35, 0.8, noise(t * 7 + n, 3)) + 0.5 * smooth(0.6, 1, abs(cos(t))); cutLine(g, p, span(0, 1, 9).map((f) => (0.25 + 0.75 * f ** 1.5) * (n ? 0.6 : 0.95)), clamp(a * shine * (far ? 0.42 : 0.62))) }
    for (const half of [0, 1]) { const p: number[] = [], w: number[] = []; for (const t of span(half ? 0 : PI, half ? PI : TAU, 240)) { p.push(...point(t, 1)); w.push(0.5 + 1.5 * (n ? 0.4 : 1) * wall(t).tip) } cutLine(g, p, w, a * (half ? 1 : 0.6)) }
    // Beads thrown from the points of the crown
    for (let i = 0; i < points; i++) { const t = (i + 0.5) / points * TAU, [x, y] = point(t, 1); for (let k = 0; k < 3; k++) { if (rand(i * 3 + k, n) < 0.25 * k) continue; const f = 0.25 + k * 0.5 + 0.4 * rand(i * 3 + k, n + 4), size = (3.7 - k * 0.8) * (0.55 + 0.6 * rand(i, n + 8 + k)) * (0.35 + 0.65 * big), bx = x + cos(t) * 26 * f * (0.3 + big), by = y - H * 0.42 * f + H * 0.16 * f * f; hush(g, bx, by, size); ring(g, bx, by, size, 0.9, a * 0.9); disc(g, bx - size * 0.3, by - size * 0.32, size * 0.42, a) } }
  }
  for (let i = 0; i < 46; i++) { const x = 40 + 1250 * rand(i, 31), y = 660 + 560 * rand(i, 32), L = 40 + 80 * rand(i, 33); veil(g, x, y + L, x + L * 0.05, y, 0.14 + 0.24 * rand(i, 34), 1.1, 0.05) }
}
/** Lines of smoke in a wind tunnel, parting around a smooth round shape and curling behind it. */
const airflow: Plate = (g) => {
  const X = 270, Y = 1165, R = 92, curls = Array.from({ length: 9 }, (_, k) => ({ x: X + 190 + k * 128, y: Y + (k % 2 ? 1 : -1) * (34 + k * 2.5), turn: (k % 2 ? -1 : 1) * (60 + 9 * k) * smooth(9.5, 3, k), core: 34 + 5 * k }))
  const flow = (x: number, y: number): [number, number] => { const dx = x - X, dy = y - Y, q = max(R * R, dx * dx + dy * dy); let u = 1 - R * R * (dx * dx - dy * dy) / (q * q), v = -2 * R * R * dx * dy / (q * q); for (const c of curls) { const ex = x - c.x, ey = y - c.y, s = ex * ex + ey * ey, k = c.turn * (1 - exp(-s / (c.core * c.core))) / (s + 1); u -= k * ey; v += k * ex } return [u, v] }
  const run = (x: number, y: number, n: number, a: number) => { const p: number[] = [], w: number[] = [], h = 5; for (let i = 0; i < n && x < WIDE; i++) { p.push(x, y); const [u, v] = flow(x, y), [s, t] = flow(x + u * h / 2, y + v * h / 2), fast = hypot(s, t); w.push(i / n > 0.92 ? 0.2 : 0.42 + 1.25 * smooth(0.75, 1.75, fast)); const k = h / max(0.35, fast); x += s * k; y += t * k } cutLine(g, p, w, a) }
  for (let i = 0; i < 118; i++) { const f = i / 117 * 2 - 1, y = Y + 455 * Math.sign(f) * abs(f) ** 1.35; run(-20, y, 330, (0.95 - 0.62 * abs(f)) * (0.7 + 0.3 * rand(i, 2))) }
  for (const [k, c] of curls.entries()) for (let i = 1; i < 6; i++) { const t = rand(i, k) * TAU, r = c.core * 0.3 * i; run(c.x + cos(t) * r, c.y + sin(t) * r, 58, 0.6 * smooth(9, 2, k)) }
  hush(g, X, Y, R - 1); ring(g, X, Y, R - 1, 1.2, 0.85); for (let k = 1; k < 26; k++) { const r = (R - 1) * (1 - (k / 26) ** 1.5 * 0.55), t = span(PI * 0.62, PI * 1.62, 60); cutLine(g, t.flatMap((b) => [X + cos(b) * r, Y + sin(b) * r]), t.map((_, i) => 1.1 * sin(PI * i / 59) ** 1.4), 0.62 * (1 - k / 26)) }
}
/** A Japanese rock garden: raked gravel running up to a low wall, and stones set as islands in it. */
const raked: Plate = (g) => {
  const wall = 1035, near = (y: number) => clamp((y - wall) / (TALL - wall)), flat = (y: number) => 0.2 + 0.16 * near(y)
  // The wall and its tiled cap
  for (let x = -20; x < WIDE; x += 2.4) veil(g, x, wall - 74, x, wall + 6, 0.2 * (0.55 + 0.45 * noise(x / 2.2, 4)) * (0.6 + 0.6 * noise(x / 90, 2)), 1.7, 0.05)
  for (const [y, a] of [[wall - 92, 0.75], [wall - 76, 0.6], [wall, 0.5]] as const) line(g, [-20, y, WIDE, y], 1.2, a); for (let x = -14; x < WIDE; x += 13) { line(g, [x, wall - 92, x, wall - 77], 0.8, 0.42); ring(g, x + 6.5, wall - 74, 2.6, 0.8, 0.5) }
  // The gravel, raked straight
  for (let k = 0; k < 47; k++) { const y = wall + 8 + 560 * (k / 46) ** 1.65, p: number[] = [], w: number[] = []; for (let x = -20; x < WIDE; x += 6) { p.push(x, y); w.push((0.45 + 1.5 * near(y)) * (0.7 + 0.6 * noise(x / 34, k * 3))) } cutLine(g, p, w, 0.55) }
  type Rock = readonly [x: number, y: number, wide: number, tall: number, lean: number]
  const isle = (X: number, Y: number, wide: number, rings: number, rocks: readonly Rock[], id: number) => {
    const q = flat(Y), gap = 9 + 9 * near(Y), shore = (r: number) => span(0, TAU, 170).flatMap((a) => { const w = 1 + 0.1 * sin(2 * a + id) + 0.05 * sin(3 * a + id * 2); return [X + cos(a) * (wide * w + r), Y + sin(a) * (wide * w + r) * q] }); clear(g, shore(gap * (rings + 0.5)))
    for (let k = rings; k >= 1; k--) cutLine(g, shore(k * gap), span(0, TAU, 170).map((a) => (0.6 + 1.3 * near(Y)) * (0.55 + 0.75 * smooth(-0.6, 1, cos(a - 2.6)))), 0.8)
    for (let i = 0; i < 1500; i++) { const a = TAU * rand(i, id), r = Math.sqrt(rand(i, id + 1)) * (1 + 0.1 * sin(2 * a + id)), x = X + cos(a) * r * wide, y = Y + sin(a) * r * wide * q; line(g, [x, y, x + 2.4 * (rand(i, id + 2) - 0.5), y - 2 - 4 * rand(i, id + 3)], 0.8, 0.2 + 0.4 * rand(i, id + 4)) }
    for (const [n, [dx, dy, w, h, lean]] of rocks.entries()) {
      const s = id * 10 + n, x0 = X + dx, y0 = Y + dy, top = (u: number) => { const e = (1 - abs(2 * u - 1) ** 2.6) ** 0.55, peak = 1 - 0.55 * abs(u - 0.42 - lean * 0.3); return h * e * peak * (0.82 + 0.3 * noise(u * 4 + s, s)) + 2 * noise(u * 26, s) }, foot = (u: number) => y0 + w * 0.13 * Math.sqrt(max(0, 1 - (2 * u - 1) ** 2)) + 2 * noise(u * 14, s), at = (u: number, f: number): [number, number] => [x0 + (u - 0.5) * w + lean * h * 0.35 * f, foot(u) - (top(u) + foot(u) - y0) * f]
      const us = span(0, 1, 46), out = [...us.flatMap((u) => at(u, 1)), ...us.slice().reverse().flatMap((u) => at(u, 0))]; clear(g, out)
      const many = Math.round(w / 1.25); for (let i = 0; i <= many; i++) { const u = i / many, p: number[] = [], ws: number[] = []; for (const f of span(0, 1, 26)) { const crack = 0.5 + 0.13 * sin(f * 7 + s) - 0.2 * f, side = u < crack ? 1 : 0.34, plane = smooth(0.42, 0.56, noise(u * 3.2 + s, f * 2.6 + s * 2)), grain = 0.75 + 0.5 * noise(u * 40, f * 5 + s); p.push(...at(u, f)); ws.push(1.55 * clamp(side * (0.32 + 0.5 * plane + 0.45 * smooth(0.55, 1, f)) * grain * smooth(-0.1, 0.35, f))) } cutLine(g, p, ws, 0.9) }
      cutLine(g, us.flatMap((u) => at(u, 1)), us.map((u) => 0.5 + 1.1 * (1 - u)), 0.85)
    }
  }
  isle(770, 1120, 52, 4, [[-8, 2, 62, 34, 0.1], [30, 8, 34, 17, 0]], 3)
  isle(300, 1305, 132, 7, [[-22, -10, 88, 176, 0.12], [48, 2, 82, 92, -0.12], [-82, 12, 66, 48, 0.1]], 1)
  isle(560, 1465, 40, 4, [[0, 0, 66, 30, 0]], 6)
}
/**
 * A high range. The land is raised first, and then rain is let run down it, which is what cuts real ridges and gullies.
 * It is engraved a line at a time from the back to the front, thick where the light falls and thin in the shade.
 */
const peaks: Plate = (g, ink) => {
  const m = 420, n = 230, land = new Float32Array(m * n), at = (x: number, y: number) => y * m + x
  const ridged = (x: number, y: number) => { let s = 0, a = 0.5, w = 1; for (let i = 0; i < 5; i++) { const r = (1 - abs(2 * noise(x, y) - 1)) ** 2 * w; s += a * r; w = clamp(r * 1.7); x = x * 2.06 + 13.7; y = y * 2.04 + 7.9; a *= 0.5 } return s }
  const tops = [[0.265, 0.5, 1.12, 0.2], [0.085, 0.4, 0.5, 0.17], [0.43, 0.4, 0.62, 0.16], [0.6, 0.5, 0.5, 0.15], [0.78, 0.42, 0.42, 0.15], [0.95, 0.5, 0.36, 0.14], [0, 0.6, 0.4, 0.13]] as const
  for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) {
    const u = i / m, v = j / n, x = u + 0.05 * (fbm(u * 7, v * 5, 3) - 0.45), y = v + 0.1 * (fbm(u * 7 + 5, v * 5, 3) - 0.45); let high = 0
    for (const [a, b, h, r] of tops) high = max(high, h * max(0, 1 - hypot(x - a, (y - b) * 0.62) / (r * 1.25)) ** 1.02)
    land[at(i, j)] = high * (0.62 + 0.75 * ridged(u * 7.5 + 2.3, v * 4.6 + 5.1)) + 0.1 * ridged(u * 6 + 9, v * 3.4) * smooth(0.02, 0.3, v)
  }
  // Rain
  for (let d = 0; d < 26000; d++) {
    let x = 1 + rand(d, 31) * (m - 3), y = 1 + rand(d, 32) * (n - 3), dx = 0, dy = 0, fast = 1, water = 1, mud = 0
    for (let s = 0; s < 34; s++) {
      const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, k = at(i, j), a = land[k]!, b = land[k + 1]!, c = land[k + m]!, e = land[k + m + 1]!, h = (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + e * u) * v
      dx = dx * 0.1 - ((b - a) * (1 - v) + (e - c) * v) * 0.9; dy = dy * 0.1 - ((c - a) * (1 - u) + (e - b) * u) * 0.9; const len = hypot(dx, dy); if (len < 1e-7) break; dx /= len; dy /= len; x += dx; y += dy; if (x < 1 || y < 1 || x >= m - 2 || y >= n - 2) break
      const i2 = Math.floor(x), j2 = Math.floor(y), u2 = x - i2, v2 = y - j2, q = at(i2, j2), h2 = (land[q]! * (1 - u2) + land[q + 1]! * u2) * (1 - v2) + (land[q + m]! * (1 - u2) + land[q + m + 1]! * u2) * v2, fall = h2 - h, room = max(-fall, 0.0004) * fast * water * 9
      const put = (z: number) => { land[k] = a + z * (1 - u) * (1 - v); land[k + 1] = b + z * u * (1 - v); land[k + m] = c + z * (1 - u) * v; land[k + m + 1] = e + z * u * v }
      if (mud > room || fall > 0) { const z = fall > 0 ? min(fall, mud) : (mud - room) * 0.3; mud -= z; put(z) } else { const z = min((room - mud) * 0.3, -fall); mud += z; put(-z) }
      fast = Math.sqrt(max(0, fast * fast - fall * 4)); water *= 0.97
    }
  }
  // The finest scratches are rubbed out, so a line runs clean
  for (let r = 0; r < 2; r++) for (let j = 1; j < n - 1; j++) for (let i = 1; i < m - 1; i++) { const k = at(i, j); land[k] = land[k]! * 0.4 + (land[k - 1]! + land[k + 1]! + land[k - m]! + land[k + m]!) * 0.15 }
  const h = (x: number, z: number) => { const fx = clamp(x / WIDE) * (m - 2), fy = clamp(z) * (n - 2), i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, k = at(i, j); return (land[k]! * (1 - u) + land[k + 1]! * u) * (1 - v) + (land[k + m]! * (1 - u) + land[k + m + 1]! * u) * v }
  const ROWS = 250, step = 2.4, w: number[] = []
  for (let k = 0; k < ROWS; k++) {
    const z = k / (ROWS - 1), base = 1300 + 280 * z, up = 480, p: number[] = []; w.length = 0
    for (let x = -10; x < WIDE + 10; x += step) {
      const y = h(x, z), sx = (h(x + 5, z) - h(x - 5, z)) * up / 10, sz = (h(x, z + 0.012) - h(x, z - 0.012)) * up / 14, side = Math.tanh(1.15 * sx + 0.1), face = Math.tanh(0.5 * sz), lit = clamp(0.5 + 0.44 * side + 0.16 * face), foot = smooth(0.02, 0.2, y)
      p.push(x, base - up * y); w.push((0.34 + 1.75 * ink(lit) ** 1.35) * (0.5 + 0.5 * foot))
    }
    clear(g, [...p, WIDE + 60, TALL + 60, -60, TALL + 60]); cutLine(g, p, w, 0.94 * smooth(1, 0.55, z))
  }
}
/** The same drawing, smaller, so that one big shape never crowds the page. */
const quiet = (draw: Plate, size: number, x = 400, y = 1230): Plate => (g, ink) => { g.save(); g.translate(x * (1 - size), y * (1 - size)); g.scale(size, size); draw(g, ink); g.restore() }
export const PLATES = { hole, eclipse: quiet(eclipse, 0.8, 390, 1180), dawn, galaxy, pulsar, aurora, peaks, lake, mist, meadow, tree, sea, dunes, rain, still, silk, veils, drift, airflow, circle, raked }
export type PlateName = keyof typeof PLATES
/** Draws one onto a canvas of any size. `crop` is the part of the sheet to show, as left, top, and width. */
export function print(c: HTMLCanvasElement, name: PlateName, light: boolean, crop: [number, number, number] = [0, 0, WIDE]) {
  const g = c.getContext('2d')!, k = c.width / crop[2]; g.setTransform(k, 0, 0, k, -crop[0] * k, -crop[1] * k); g.lineJoin = g.lineCap = 'round'; g.fillStyle = g.strokeStyle = '#000'
  PLATES[name](g, light ? (t) => 1 - t : (t) => t); g.globalAlpha = 1
}
