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
const saturn: Plate = (g, ink) => {
  const X = 430, Y = 1190, R = 176, tilt = 0.36, turn = -21 * D, spin = (x: number, y: number): [number, number] => [X + x * cos(turn) - y * sin(turn), Y + x * sin(turn) + y * cos(turn)]
  // How bright the rings are, from the inside out. The dark gap is the one Cassini found
  const bright = (r: number) => r < 1.24 ? 0 : r < 1.53 ? 0.16 + 0.2 * smooth(1.24, 1.53, r) : r < 1.95 ? 0.72 + 0.28 * noise(r * 60, 3) : r < 2.03 ? 0.03 : r < 2.21 ? 0.58 + 0.14 * noise(r * 50, 9) : r < 2.225 ? 0.1 : r < 2.27 ? 0.52 : 0
  const half = (front: boolean) => { for (let r = 1.24; r < 2.27; r += 0.0285) { const b = bright(r); if (b < 0.02) continue; const p: number[] = [], w: number[] = []; for (let i = 0; i <= 220; i++) { const a = (front ? 0 : PI) + i / 220 * PI, x = cos(a) * r, y = sin(a) * r * tilt, [px, py] = spin(x * R, y * R), dark = !front && x > 0.05 && x * 0.9 - 0.3 < 0.96 && hypot(x * 0.82 - 0.16, y * 0.2) < 0.93 ? 0.08 : 1; p.push(px, py); w.push(0.0285 * R * tilt / hypot(tilt * cos(a), sin(a)) * (0.14 + 0.62 * ink(b * dark))) } cutLine(g, p, w) } }
  stars(g, 120, (x, y) => { const dx = x - X, dy = y - Y, u = dx * cos(turn) + dy * sin(turn), v = -dx * sin(turn) + dy * cos(turn); return hypot(u / (R * 2.4), v / (R * 1.15)) > 1 })
  half(false); const globe: number[] = []; for (let i = 0; i < 120; i++) globe.push(...spin(cos(i / 120 * TAU) * R, sin(i / 120 * TAU) * R * 0.92)); clear(g, globe)
  for (let k = 0; k < 74; k++) { const lat = -88 + k * 2.4, p: number[] = [], w: number[] = [], band = 0.66 + 0.24 * sin(lat * 0.23 + 1) + 0.14 * sin(lat * 0.61); for (let i = 0; i <= 120; i++) { const lon = (-90 + i * 1.5) * D, x = cos(lat * D) * sin(lon), y0 = -sin(lat * D) * 0.93, z0 = cos(lat * D) * cos(lon), y = y0 * cos(0.37) + z0 * sin(0.37), z = z0 * cos(0.37) - y0 * sin(0.37); if (z < 0) { p.push(...spin(x * R, y * R * 0.98)); w.push(0); continue } const light = smooth(-0.25, 0.85, -0.5 * x - 0.24 * y + 0.8 * z), shade = abs(y - 0.02 - 0.5 * Math.sqrt(max(0, 1 - x * x)) + 0.16) < 0.055 ? 0.25 : 1; p.push(...spin(x * R, y * R * 0.98)); w.push(5.2 * (0.08 + 0.84 * ink(clamp(band * light * shade)))) } cutLine(g, p, w) }
  line(g, globe, 1.1, 0.8, true)
  // The near side of the rings crosses in front
  const band: number[] = []; for (const r of [1.24, 2.27]) for (let i = 0; i <= 80; i++) { const a = r < 2 ? i / 80 * PI : PI - i / 80 * PI; band.push(...spin(cos(a) * r * R, sin(a) * r * tilt * R)) } clear(g, band); half(true)
}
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
const rain: Plate = (g) => {
  const drops = [[330, 1330, 420, 1], [900, 1120, 210, 0.7], [150, 1010, 150, 0.6], [610, 960, 90, 0.5], [860, 1480, 180, 0.7], [1240, 1330, 170, 0.5]] as const
  for (const [X, Y, R, a] of drops) { const flat = 0.3 + 0.1 * (Y - 950) / 600; for (let k = 0, r = 5 + R * 0.03; r < R; k++, r += 5 + R * 0.022 + r * 0.045) { const fade = (1 - r / R) ** 0.7, p: number[] = [], w: number[] = []; for (let i = 0; i <= 180; i++) { const t = i / 180 * TAU; p.push(X + cos(t) * r, Y + sin(t) * r * flat); w.push((0.4 + 3.4 * smooth(-0.2, 1, cos(t - (k % 2 ? 0.7 : 3.9))) ** 1.4) * (0.35 + 0.65 * fade)) } cutLine(g, p, w, a * fade) } }
  for (let k = 0; k < 70; k++) { const f = (k / 69) ** 1.5, y = 900 + 700 * f, p: number[] = [], w: number[] = []; for (let x = -20; x < WIDE; x += 7) { const near = min(...drops.map(([X, Y, R]) => hypot(x - X, (y - Y) / 0.36) / R)); p.push(x, y + 2 * sin(x / 70 + k)); w.push((0.4 + 0.9 * f) * smooth(0.5, 0.78, noise(x / (60 + 80 * f) + k * 5.1, k * 2.3)) * smooth(0.95, 1.25, near)) } cutLine(g, p, w, 0.55) }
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
/** Three stones in raked sand. */
const raked: Plate = (g) => {
  const stones = [[330, 1235, 66, 0.8], [735, 1010, 38, 0.76], [452, 1290, 27, 0.8]] as const, gap = 15
  for (let y = 760; y < TALL + 20; y += gap) { const p: number[] = [], w: number[] = []; for (let x = -20; x < WIDE; x += 6) { p.push(x, y + 5 * sin(x / 420 + 1)); w.push(1 + 0.9 * noise(x / 60, y)) } cutLine(g, p, w, 0.5) }
  const rake = (X: number, Y: number, from: number, to: number, flat: number, round: (a: number) => number) => { hush(g, X, Y, 0); const shape = (r: number) => span(0, TAU, 160).flatMap((a) => [X + cos(a) * (r + round(a)), Y + sin(a) * (r * flat + round(a))]); clear(g, shape(to + gap / 2)); for (let r = to; r >= from; r -= gap) cutLine(g, shape(r), span(0, TAU, 160).map((a) => 1 + 1.7 * smooth(-0.4, 1, cos(a - 3.9))), 0.8) }
  rake(735, 1010, 52, 52 + gap * 5, 0.8, () => 0); rake(372, 1252, 128, 128 + gap * 8, 0.74, (a) => 7 * cos(2 * a + 0.4))
  for (const [X, Y, R, flat] of stones) { const edge = (a: number) => R * (1 + 0.16 * (noise(cos(a) * 1.4 + X, sin(a) * 1.4 + Y) - 0.5) * 2), shape = span(0, TAU, 90).flatMap((a) => [X + cos(a) * edge(a), Y + sin(a) * edge(a) * flat]); clear(g, shape); for (let k = 0; k < R * 0.62; k++) { const f = k / (R * 0.62), p: number[] = [], w: number[] = []; for (const a of span(0, TAU, 90)) { const r = edge(a) * (1 - f), lit = clamp(0.5 + 0.5 * cos(a + 2.2) * (1 - f) ** 0.7 + 0.22 * f); p.push(X - R * 0.16 * f + cos(a) * r, Y - R * 0.2 * f + sin(a) * r * flat); w.push(0.3 + 1.9 * lit ** 1.8) } cutLine(g, p, w, 0.85) } }
}
/** A ball wound from one fine thread, lit from the upper left. */
const sphere: Plate = (g) => {
  const X = 420, Y = 1160, R = 335, turns = 66, n = 15000, dirs = [[0.5, 0.5]] as const
  for (const [which, [ax, az]] of dirs.entries()) { let p: number[] = [], w: number[] = []; const lay = () => { if (p.length > 4) cutLine(g, p, w, which ? 0.45 : 0.9); p = []; w = [] }
    for (let i = 0; i <= n; i++) { const t = i / n, z = 1 - 2 * t, r = Math.sqrt(max(0, 1 - z * z)), a = t * turns * TAU, wave = 0.11 * sin(2 * a + 3.4 * z) * r, x0 = r * cos(a), y0 = z + wave * (1 - z * z), z0 = r * sin(a), y1 = y0 * cos(ax) - z0 * sin(ax), z1 = y0 * sin(ax) + z0 * cos(ax), x2 = x0 * cos(az) - y1 * sin(az), y2 = x0 * sin(az) + y1 * cos(az); if (z1 < 0) { lay(); continue } const lit = clamp(-0.5 * x2 - 0.62 * y2 + 0.6 * z1), rim = (1 - z1) ** 5; p.push(X + x2 * R, Y + y2 * R); w.push(0.2 + 2.5 * lit ** 1.7 + 0.8 * rim) } lay() }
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
/** Cut branches in a plain vase, on a table by a window. */
const still: Plate = (g) => {
  const X = 318, foot = 1432, tall = 205, edge = 1392
  // The light of the window, lying across the wall
  for (const [row, y0, y1] of [[0, 800, 965], [1, 985, 1165]] as const) for (const x0 of [400, 552]) for (let i = 0; i < 46; i++) { const x = x0 + i * 3, lean = 0.34, fade = 0.17 + 0.12 * noise(i / 9, row + x0); veil(g, x + (1165 - y0) * lean, y0, x + (1165 - y1 - 60) * lean, y1 + 60 * (row ? 0 : 0), fade, 1.5, 0.12) }
  // The table
  line(g, [-20, edge, WIDE, edge], 1.1, 0.55)
  for (let k = 0; k < 44; k++) { const f = (k + 1) / 44, y = edge + 208 * f ** 1.15, p: number[] = [], w: number[] = []; for (let x = -20; x < WIDE; x += 7) { const shade = exp(-(((x - (X + 96 + 210 * (0.5 - f))) / 120) ** 2) - ((y - foot - 6) / 24) ** 2); p.push(x, y + 1.4 * sin(x / 130 + k)); w.push((0.4 + 1.25 * smooth(0.36, 0.72, noise(x / 170 + k * 2.3, k * 0.55))) * smooth(1250, 200, x) * (1 - 0.95 * shade)) } cutLine(g, p, w, 0.62) }
  // The branches, the far ones first
  const stems = [[0.52, 400, 0.62, 0.42], [-0.3, 470, -0.62, 0.5], [0.16, 500, 0.5, 0.72], [-0.12, 545, -0.42, 0.92], [0.42, 330, 0.95, 1], [-0.58, 380, -0.85, 1]] as const
  for (const [n, [lean, long, bend, lit]] of stems.entries()) {
    let x = X + lean * 24, y = foot - tall + 8, a = -PI / 2 + lean; const p = [x, y], parts = 60, at: [number, number, number][] = []
    for (let i = 1; i <= parts; i++) { a += bend / parts * (0.4 + 1.6 * i / parts) + 0.012 * (noise(i / 7, n * 5) - 0.5); x += cos(a) * long / parts; y += sin(a) * long / parts; p.push(x, y); at.push([x, y, a]) }
    cutLine(g, p, span(3.1, 0.9, parts + 1), lit)
    for (let i = 13, k = 0; i < parts; i += 4 + Math.round(1.6 * rand(k, n)), k++) { const [u, v, b] = at[i]!, f = i / parts, size = (58 - 26 * f) * (0.85 + 0.3 * rand(k, n + 9)); for (const s of [-1, 1]) if (rand(k * 2 + s, n + 3) > 0.12) leaf(g, u, v, b + s * (0.8 - 0.3 * f + 0.55 * (rand(k, n + 20 + s) - 0.5)), size, size * (0.15 + 0.05 * rand(k, n + 40)), lit) }
    leaf(g, x, y, a, 34, 6.5, lit)
  }
  // The vase
  const half = (f: number) => 17 + 7 * exp(-((f / 0.05) ** 2)) + 60 * smooth(0.13, 0.62, f) * (1 - 0.34 * smooth(0.66, 1, f) ** 1.5), rows = 86, body: number[] = []
  for (let k = 0; k <= 40; k++) body.push(X + half(k / 40), foot - tall + tall * k / 40); for (let k = 40; k >= 0; k--) body.push(X - half(k / 40), foot - tall + tall * k / 40); clear(g, body)
  for (let k = 0; k <= rows; k++) { const f = k / rows, r = half(f), y = foot - tall + tall * f, p: number[] = [], w: number[] = []; for (const a of span(0, PI, 60)) { const c = -cos(a), light = clamp(0.94 - 0.62 * (c + 0.42) ** 2 - 0.5 * smooth(-0.1, 0.9, c)), back = 0.28 * smooth(0.72, 1, c); p.push(X + c * r, y + sin(a) * r * 0.13); w.push(0.25 + 1.75 * (light + back) ** 1.3 * (1 - 0.3 * f)) } cutLine(g, p, w, 0.95) }
  hush(g, X, foot - tall - 1, 0); clear(g, span(0, TAU, 40).flatMap((a) => [X + cos(a) * 20, foot - tall + 1 + sin(a) * 4])); line(g, span(0, TAU, 40).flatMap((a) => [X + cos(a) * 23, foot - tall + sin(a) * 4.6]), 1.2, 0.9)
  for (const [n, [lean, , , lit]] of stems.entries()) cutLine(g, [X + lean * 15, foot - tall + 3, X + lean * 24 + (n % 2), foot - tall - 14], [3, 3], lit)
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
/** The same drawing, smaller, so that one big shape never crowds the page. */
const quiet = (draw: Plate, size: number, x = 400, y = 1230): Plate => (g, ink) => { g.save(); g.translate(x * (1 - size), y * (1 - size)); g.scale(size, size); draw(g, ink); g.restore() }
export const PLATES = { hole, eclipse: quiet(eclipse, 0.8, 390, 1180), dawn, saturn, galaxy, pulsar, aurora, lake, mist, meadow, still, tree, sea, dunes, rain, silk, veils, drift, sphere, circle, raked }
export type PlateName = keyof typeof PLATES
/** Draws one onto a canvas of any size. `crop` is the part of the sheet to show, as left, top, and width. */
export function print(c: HTMLCanvasElement, name: PlateName, light: boolean, crop: [number, number, number] = [0, 0, WIDE]) {
  const g = c.getContext('2d')!, k = c.width / crop[2]; g.setTransform(k, 0, 0, k, -crop[0] * k, -crop[1] * k); g.lineJoin = g.lineCap = 'round'; g.fillStyle = g.strokeStyle = '#000'
  PLATES[name](g, light ? (t) => 1 - t : (t) => t); g.globalAlpha = 1
}
