import { contours, land, world, type Lines, type Peak } from './atlas'
import { MARK } from './night'

/** The one material the whole opening is made of: a few thousand grains of sand. Torn, they are noise. Each pulse settles them into the next pattern, the way sand settles on a sounding plate, until they are the map. */
const clamp = (x: number) => Math.min(1, Math.max(0, x)), ease = (x: number) => { const t = clamp(x); return t * t * t * (t * (t * 6 - 15) + 10) }
const rand = (i: number, k: number) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s) }
const memo = <T,>(make: () => T) => { let v: T | undefined; return () => (v ??= make()) }
const GOLD = '235,203,160', BLUE = '143,180,227', MOON = '219,229,243'
export const COUNT = 4000

export const FOLDERS: Peak[] = [{ x: -0.92, y: -0.2, h: 0.85, r: 0.3, name: 'Finance' }, { x: -0.36, y: 0.2, h: 0.7, r: 0.27, name: 'Clients' }, { x: -0.1, y: -0.34, h: 1.05, r: 0.32, name: 'Strategy' }, { x: 0.48, y: 0.16, h: 0.8, r: 0.28, name: 'Product' }, { x: 0.9, y: -0.27, h: 0.9, r: 0.3, name: 'Decisions' }, { x: 1.2, y: 0.22, h: 0.55, r: 0.24 }, { x: -1.32, y: 0.26, h: 0.5, r: 0.26 }]
export const RANGE = memo((): Lines => contours(land(FOLDERS, 0.8), [-2.4, -0.85, 2.4, 0.75], 0.032, Array.from({ length: 12 }, (_, i) => 0.12 + 0.9 * i / 11)))

type Grains = { x: Float32Array; y: Float32Array; a: Float32Array }
const blank = (): Grains => ({ x: new Float32Array(COUNT), y: new Float32Array(COUNT), a: new Float32Array(COUNT) })

/** Where every line belongs in the finished map. */
const HOME = memo(() => {
  const g = blank(), high = new Uint8Array(COUNT), lines = RANGE(); let total = 0
  for (const l of lines) for (const p of l.runs) for (let i = 2; i < p.length; i += 2) total += Math.hypot(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!)
  const step = total / COUNT; let left = step / 2, n = 0
  lines.forEach((l, k) => { for (const p of l.runs) for (let i = 2; i < p.length; i += 2) { const ax = p[i - 2]!, ay = p[i - 1]!, dx = p[i]! - ax, dy = p[i + 1]! - ay, d = Math.hypot(dx, dy); while (left < d && n < COUNT) { g.x[n] = ax + dx * left / d; g.y[n] = ay + dy * left / d; g.a[n] = Math.atan2(dy, dx); high[n] = k / lines.length > 0.72 ? 1 : 0; n++; left += step } left -= d } })
  for (; n < COUNT; n++) { const m = Math.floor(rand(n, 9) * n); g.x[n] = g.x[m]!; g.y[n] = g.y[m]!; g.a[n] = g.a[m]! }
  return { ...g, high, step }
})

/** Chladni figures. Sand on a sounding plate gathers wherever the plate stands still, so each grain slides to the nearest place this is zero. */
const waves = (n: number, k: number, x: number, y: number) => { let h = 0; for (let q = 0; q < n; q++) { const a = Math.PI * q / n; h += Math.cos(k * (x * Math.cos(a) + y * Math.sin(a))) } return h }
const PLATES: ((x: number, y: number, r: number, v: number) => number)[] = [
  (x, y) => Math.cos(5 * Math.PI * x * 0.72) * Math.cos(2 * Math.PI * y * 0.72) - Math.cos(2 * Math.PI * x * 0.72) * Math.cos(5 * Math.PI * y * 0.72),
  (x, y) => waves(4, 13.4, x, y) - 0.35,
  (x, y, r) => waves(6, 17.6, x, y) - 0.45 + 0.7 * Math.cos(9 * r)
]
/** The finished figure, after a real plate: four rings, a diamond that opens toward the edges, a small mark in the middle, and nothing else. Each run is one line of sand. */
const SIZE = 0.78, KNOT = 0.72 - 0.265 * Math.SQRT1_2, ARM = [[0.215, -1.04], [0.185, -0.85], [0.115, -0.68], [0.095, -0.565], [0.155, -0.44], [0.292, -0.292], [0.44, -0.155], [0.565, -0.095], [0.68, -0.115], [0.85, -0.185], [1.04, -0.215]]
export const FIGURE = memo((): number[][] => {
  const arm: [number, number][] = [], at = (k: number) => ARM[Math.min(ARM.length - 1, Math.max(0, k))]!, bend = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t)
  for (let k = 0; k < ARM.length - 1; k++) for (let q = 0; q < 16; q++) arm.push([0, 1].map((n) => bend(at(k - 1)[n]!, at(k)[n]!, at(k + 1)[n]!, at(k + 2)[n]!, q / 16)) as [number, number])
  const ring = (x: number, y: number, r: number) => Array.from({ length: 97 }, (_, q) => [x + Math.cos(q / 48 * Math.PI) * r, y + Math.sin(q / 48 * Math.PI) * r]).flat(), sides = [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const
  return [...sides.map(([x, y]) => arm.flatMap((p) => [p[0] * x, p[1] * y])), ...sides.map(([x, y]) => ring(0.72 * x, 0.72 * y, 0.265)), ring(0, 0, 0.035)].map((run) => run.map((q) => q * SIZE))
})
/** What joins the folders: from the middle, out through each opening, then curving back to the folder on either side. Mirrored four ways. The second set is a fainter contour inside the first. */
export const TIES = memo((): number[][][] => {
  const curve = (p: number[][]) => Array.from({ length: 41 }, (_, i) => { const t = i / 40, m = 1 - t; return [0, 1].map((n) => (m * m * m * p[0]![n]! + 3 * m * m * t * p[1]![n]! + 3 * m * t * t * p[2]![n]! + t * t * t * p[3]![n]!) * SIZE) })
  const all = (p: number[][]) => [[1, 1], [-1, 1], [1, -1], [-1, -1]].flatMap(([x, y]) => [curve(p), curve(p.map(([a, b]) => [b!, a!]))].map((run) => run.flatMap(([a, b]) => [a! * x!, b! * y!])))
  return [all([[0, 0.05], [0, 0.5], [0.14, 0.68], [KNOT, KNOT]]), all([[0.03, 0.09], [0.06, 0.4], [0.19, 0.55], [KNOT - 0.045, KNOT - 0.045]])]
})
/** The same ties as gold sand: x, y and a direction for each grain, in the order they are laid down from the middle outward. */
export const GILT = memo(() => TIES().map((set, k) => { const out: number[][] = [], each = k ? 90 : 210; set.forEach((run, m) => { for (let i = 0; i < each; i++) { const n = m * 1000 + i + k * 9000, far = (i + rand(n, 51)) / each * 40, q = Math.min(39, Math.floor(far)), x = run[q * 2]!, y = run[q * 2 + 1]!, dx = run[q * 2 + 2]! - x, dy = run[q * 2 + 3]! - y, d = Math.hypot(dx, dy) || 1, stray = (rand(n, 52) + rand(n, 53) + rand(n, 54) - 1.5) * (rand(n, 55) > 0.95 ? 0.045 : 0.0085); out.push([x + dx * (far - q) - dy / d * stray, y + dy * (far - q) + dx / d * stray, Math.atan2(dy, dx) + rand(n, 56) - 0.5, far / 40, grain(n) * 0.9]) } }); return out }))
/** Sand along those lines: a narrow drift, thinner toward the edges of the plate, with a few grains astray. */
const SAND = memo(() => {
  const g = blank(), all: number[][] = []; for (const run of FIGURE()) for (let i = 2; i < run.length; i += 2) all.push([run[i - 2]!, run[i - 1]!, run[i]! - run[i - 2]!, run[i + 1]! - run[i - 1]!])
  const ends: number[] = []; let total = 0; for (const [x, y, dx, dy] of all) ends.push(total += Math.hypot(dx!, dy!) * (1 - 0.65 * ease((Math.max(Math.abs(x!), Math.abs(y!)) - 0.6) / 0.28)))
  for (let i = 0, k = 0; i < COUNT; i++) { const far = (i + 0.5) / COUNT * total; while (ends[k]! < far) k++; const m = (i * 2654435761 % COUNT + COUNT) % COUNT, [x, y, dx, dy] = all[k]!, q = rand(i, 33), n = Math.hypot(dx!, dy!), stray = (rand(i, 35) + rand(i, 36) + rand(i, 37) - 1.5) * (rand(i, 38) > 0.93 ? 0.09 : 0.011); g.x[m] = x! + dx! * q - dy! / n * stray; g.y[m] = y! + dy! * q + dx! / n * stray; g.a[m] = Math.atan2(dy!, dx!) + (rand(i, 39) - 0.5) * 0.4 }
  return g
})
export const WIDE = (tall: boolean) => (tall ? 1.16 : 0.74)
/** In the opening the finished figure shares the screen with three lines of words, so it sits a little smaller there. At the end of setup it has the room to itself. */
export const BESIDE = (tall: boolean) => WIDE(tall) * (tall ? 1 : 0.87)
const OUT = 0.72 * SIZE
export const KNOTS = [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => [x! * KNOT * SIZE, y! * KNOT * SIZE] as const)
export const PLACES = [['Strategy', 0, 0], ['Finance', -OUT, -OUT], ['Product', OUT, -OUT], ['Clients', -OUT, OUT], ['Decisions', OUT, OUT]].map(([name, x, y]) => ({ name: name as string, x: Number(x), y: Number(y) }))
/** The finished figure is tuned, not switched on. Each of these later pulses brings the lines closer to where they belong. */
export const TUNE = [1.7, 3.4]
const settle = (f: (typeof PLATES)[number], fold: number): Grains => {
  const g = blank(), at = (x: number, y: number) => f(x, y, Math.hypot(x, y), Math.atan2(y, x))
  for (let i = 0; i < COUNT; i++) {
    if (i % 6 === 0) { // Rings that carry the note out past the plate
      const v = rand(i, 31) * Math.PI * 2, ring = Math.floor(rand(i, 32) ** 0.8 * 9), w = (q: number) => 1.13 + ring * 0.17 + 0.035 * (1 + ring * 0.3) * Math.cos(fold * q + ring), r = w(v), s = (w(v + 0.01) - w(v - 0.01)) / 0.02
      g.x[i] = Math.cos(v) * r; g.y[i] = Math.sin(v) * r; g.a[i] = Math.atan2(s * Math.sin(v) + r * Math.cos(v), s * Math.cos(v) - r * Math.sin(v)); continue
    }
    const v = rand(i, 33) * Math.PI * 2, far = Math.sqrt(rand(i, 34)); let x = Math.cos(v) * far, y = Math.sin(v) * far, gx = 1, gy = 0; const e = 0.002
    for (let k = 0; k < 18; k++) { const h = at(x, y); gx = (at(x + e, y) - at(x - e, y)) / (2 * e); gy = (at(x, y + e) - at(x, y - e)) / (2 * e); const q = h / (gx * gx + gy * gy + 1.5), m = Math.min(1, 0.05 / (Math.abs(q) * Math.hypot(gx, gy) + 1e-6)); x -= gx * q * m; y -= gy * q * m; const r = Math.hypot(x, y); if (r > 1) { x /= r; y /= r; gx = x; gy = y } if (Math.abs(h) < 0.004) break }
    // Sand lies in a soft drift along each line, thick in the middle, with a few grains astray
    const drift = (rand(i, 35) + rand(i, 36) + rand(i, 37) - 1.5) * (rand(i, 38) > 0.9 ? 0.07 : 0.017), n = Math.hypot(gx, gy) || 1; g.x[i] = x + gx / n * drift; g.y[i] = y + gy / n * drift; g.a[i] = Math.atan2(gy, gx) + Math.PI / 2 + (rand(i, 39) - 0.5) * 0.5
  }
  return g
}
const FIGURES = [memo(() => settle(PLATES[0]!, 4)), memo(() => settle(PLATES[1]!, 8)), memo(() => settle(PLATES[2]!, 6)), SAND]
export const LOGO = 1.12
const SEATS = memo(() => { const c = document.createElement('canvas').getContext('2d')!, { page, door } = MARK(), g = blank(); let n = 0; for (let k = 0; n < COUNT && k < 60000; k++) { const x = 230 + rand(k, 21) * 564, y = 240 + rand(k, 22) * 540; if (c.isPointInPath(page, x > 512 ? 1024 - x : x, y) || c.isPointInPath(door, x, y)) { g.x[n] = (x - 512) / 1024 * LOGO; g.y[n] = (y - 512) / 1024 * LOGO - 0.03; g.a[n] = 0.9; n++ } } return g })
/** Works the patterns out one at a time while nothing else is moving. */
export const warm = (soon = 300) => [HOME, SEATS, ...FIGURES, FIGURE].forEach((f, i) => setTimeout(f, soon + i * 260))

export type Shape = 'torn' | 'world' | 'figure0' | 'figure1' | 'figure2' | 'figure3' | 'rough0' | 'forming' | 'logo' | 'home'
/** `quick` makes a pulse pass faster than usual. */
export type Move = { at: number; to: Shape; quick?: number }
/** `order` is how far a forming figure has come, from 0 to 1. */
type View = { c: CanvasRenderingContext2D; u: number; tall: boolean; t: number; order?: number }
/** Grains differ a little in length, as sand does. Each is barely longer than it is wide. */
const grain = (i: number) => 0.0014 + 0.0036 * rand(i, 12) ** 2
const spot = { x: 0, y: 0, a: 0, l: 0 }
/** One line's place in a pattern. `age` is how long it has been that pattern: a torn map keeps tearing. */
function find(shape: Shape, i: number, v: View, age: number, place: (lon: number, lat: number) => readonly [number, number]) {
  const { t } = v
  if (shape === 'torn') {
    const h = HOME(), x = h.x[i]!, y = h.y[i]!, S = 0.36, tx = Math.floor(x / S), ty = Math.floor(y / S), k = tx * 7 + ty * 53 + 400, much = 0.12 + 0.88 * ease(age / 4.6), cx = (tx + 0.5) * S, cy = (ty + 0.5) * S
    const turn = (rand(k, 1) - 0.5) * 2.6 * much + 0.05 * Math.sin(t * 0.7 + k), sx = (rand(k, 2) - 0.5) * 0.62 * much, sy = (rand(k, 3) - 0.5) * 0.5 * much, q = 0.05 * much * much, cos = Math.cos(turn), sin = Math.sin(turn), loose = rand(i, 4) < 0.3 * much ? 3.2 : 0.5
    spot.x = cx + (x - cx) * cos - (y - cy) * sin + sx + q * loose * Math.sin(t * (1 + 2 * rand(i, 5)) + i); spot.y = cy + (x - cx) * sin + (y - cy) * cos + sy + q * loose * Math.cos(t * (1 + 2 * rand(i, 6)) + i * 1.7); spot.a = h.a[i]! + turn + (loose > 1 ? 1.4 * much * Math.sin(t * 0.9 + i) : 0); spot.l = grain(i) * 1.5
    if (v.tall) { spot.x *= 0.8; spot.y *= 1.5 }
    return
  }
  if (shape === 'world') { const w = world(), d = w[Math.floor(rand(i, 11) * w.length)]!, [x, y] = place(d.lon, d.lat); spot.x = x; spot.y = y; spot.a = 0; spot.l = 0.0002; return }
  if (shape === 'home') { const h = HOME(), z = v.tall ? 0.92 : 1; spot.x = h.x[i]! * z; spot.y = h.y[i]! * z; spot.a = h.a[i]!; spot.l = 0.0052 * z; return }
  if (shape === 'logo') { const g = SEATS(); spot.x = g.x[i]!; spot.y = g.y[i]!; spot.a = g.a[i]!; spot.l = 0.006; return }
  const forming = shape === 'forming', g = FIGURES[forming ? 3 : Number(shape.at(-1))]!(), last = forming || shape === 'figure3', z = (forming ? WIDE(v.tall) : last ? BESIDE(v.tall) : v.tall ? 1 : 0.6) * (1 + 0.006 * Math.sin(t * 1.7)), hum = 0.0022 * Math.sin(t * 9 + i * 2.4)
  const off = shape === 'rough0' ? 0.075 : forming ? 0.2 * (1 - (v.order ?? 1)) ** 1.15 : last ? 0.05 - 0.032 * ease((age - TUNE[0]!) / 1.2) - 0.018 * ease((age - TUNE[1]!) / 1.2) : 0, lean = shape === 'rough0' ? 0.22 : last ? off * 2 : 0, x = g.x[i]! * (1 + off * 0.5 * Math.sin(3 * i)), y = g.y[i]!, cos = Math.cos(lean), sin = Math.sin(lean)
  spot.x = (x * cos - y * sin) * z + hum + off * Math.sin(t * (0.5 + rand(i, 5)) + i); spot.y = (x * sin + y * cos) * z - 0.03 + hum * Math.cos(i) + off * Math.cos(t * (0.5 + rand(i, 6)) + i * 1.7); spot.a = g.a[i]! + lean + off * 14 * (rand(i, 10) - 0.5); spot.l = grain(i)
}
const between = (a: number, b: number, k: number) => { let d = (b - a) % Math.PI; if (d > Math.PI / 2) d -= Math.PI; if (d < -Math.PI / 2) d += Math.PI; return a + d * k }

/** Every line at this moment, on its way from one pattern to the next as the pulse reaches it. */
export function swarm(v: View, moves: Move[], alpha: number, place: (lon: number, lat: number) => readonly [number, number] = () => [0, 0], hole = 0) {
  if (alpha < 0.01) return
  const { c, u, t } = v, now = Math.max(0, moves.filter((m) => t >= m.at).length - 1), to = moves[now]!, from = moves[now - 1], since = (t - to.at) * (to.quick ?? 1), high = HOME().high, cool = new Path2D(), pale = new Path2D(), hot = new Path2D(), faint = new Path2D()
  const moving = from && since < 2.6
  for (let i = 0; i < COUNT; i++) {
    find(to.to, i, v, since, place); let { x, y, a, l } = spot, k = 1
    if (moving) { const X = x, Y = y, A = a, L = l; find(from.to, i, v, t - from.at, place); const d = Math.min(2.2, Math.hypot(spot.x, spot.y)); k = ease((since - d * 0.4 - rand(i, 7) * 0.22) / 1.25); const kick = Math.sin(k * Math.PI), bend = kick * 0.2 * (rand(i, 8) - 0.5); x = spot.x + (X - spot.x) * k - (Y - spot.y) * bend; y = spot.y + (Y - spot.y) * k + (X - spot.x) * bend; if (d > 0.01) { x += spot.x / d * kick * 0.05; y += spot.y / d * kick * 0.05 } a = between(spot.a, A, k); l = spot.l + (L - spot.l) * k + kick * 0.005 }
    if (hole) { const d = Math.hypot(x, y + 0.03); if (d < hole) { const z = (hole + d * 0.05) / (d + 1e-4); x *= z; y = (y + 0.03) * z - 0.03 } }
    const dx = Math.cos(a) * l / 2, dy = Math.sin(a) * l / 2, p = moving && k > 0.03 && k < 0.8 ? hot : to.to === 'home' ? high[i] ? hot : cool : to.to === 'torn' ? i % 4 ? cool : pale : i % 6 === 0 && (to.to.startsWith('figure') || to.to === 'forming') ? faint : i % 3 ? pale : cool
    p.moveTo(x - dx, y - dy); p.lineTo(x + dx, y + dy)
  }
  c.lineCap = 'round'; const fine = Math.max(1, u / 500) / u
  for (const [p, tint, a, wide] of [[faint, BLUE, 0.42, 1.1], [cool, BLUE, 0.68, 1.3], [pale, MOON, 0.8, 1.65], [hot, GOLD, 0.86, 1.6]] as const) { c.lineWidth = wide * fine; c.strokeStyle = `rgba(${tint},${a * alpha})`; c.stroke(p) }
  c.lineCap = 'butt'
}
/** The pulse itself: a few fine rings running outward, bent like the pattern they carry. */
export function pulse({ c, u }: View, since: number, a: number, x = 0, y = -0.03, fold = 6) {
  if (since < 0 || since > 3) return
  for (let k = 0; k < 4; k++) { const v = since - k * 0.13; if (v < 0) continue; const R = 0.1 + v / 0.42 * 1.02, fade = a * (0.7 - k * 0.15) * (1 - clamp(v / 1.6)) ** 1.4; if (fade < 0.006) continue; c.strokeStyle = `rgba(${k ? BLUE : GOLD},${fade})`; c.lineWidth = (k ? 0.9 : 1.5) / u; c.beginPath(); for (let q = 0; q <= 120; q++) { const w = q / 120 * Math.PI * 2, r = R * (1 + 0.03 * Math.cos(fold * w + v * 2)); if (q) c.lineTo(x + Math.cos(w) * r, y + Math.sin(w) * r); else c.moveTo(x + r, y) } c.stroke() }
}

/** The same sand around one person, during setup. At 0 they are noise. At 1 they rest on petalled rings. */
const HALO = 1500
export function aura(v: View, x0: number, y0: number, r: number, order: number, alpha: number) {
  const { c, u, t } = v, bands = [new Path2D(), new Path2D(), new Path2D(), new Path2D()], lit = new Path2D()
  for (let i = 0; i < HALO; i++) {
    const ring = Math.floor(rand(i, 41) ** 0.75 * 9), a = rand(i, 42) * Math.PI * 2, far = ring / 9, fold = ring % 2 ? 12 : 6, wave = (0.02 + 0.075 * far) * Math.cos(fold * a + (ring % 4 > 1 ? Math.PI : 0)), R = r * (1.46 + ring * 0.29) * (1 + wave), px = Math.cos(a) * R, py = Math.sin(a) * R
    if (py > r * 1.2 && rand(i, 43) < (py / r - 1.2) * 1.7) continue
    const k = ease(order * 1.5 - rand(i, 44) * 0.5), w = 1 - k, wild = r * 0.62 * w, X = x0 + px * (1 + 0.3 * w) + wild * Math.sin(t * (0.25 + 0.35 * rand(i, 45)) + i), Y = y0 + py + wild * 0.7 * Math.cos(t * (0.25 + 0.35 * rand(i, 46)) + i * 1.3), lean = a + Math.PI / 2 - Math.atan(-(0.02 + 0.075 * far) * fold * Math.sin(fold * a + (ring % 4 > 1 ? Math.PI : 0))) + w * (rand(i, 47) * 6 + t * 0.25), l = grain(i), dx = Math.cos(lean) * l / 2, dy = Math.sin(lean) * l / 2, p = k > 0.9 && i % 5 === 0 ? lit : bands[Math.min(3, Math.floor(far * 4))]!
    p.moveTo(X - dx, Y - dy); p.lineTo(X + dx, Y + dy)
  }
  c.lineCap = 'round'; c.lineWidth = 1.4 * Math.max(1, u / 500) / u; bands.forEach((p, i) => { c.strokeStyle = `rgba(${BLUE},${alpha * (0.78 - i * 0.15)})`; c.stroke(p) }); c.strokeStyle = `rgba(${GOLD},${alpha * 0.5})`; c.stroke(lit); c.lineCap = 'butt'
}
