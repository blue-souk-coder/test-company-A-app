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

/** Where the three desks sit, and where their work meets. */
export const MERGE = (tall: boolean): { desks: [number, number][]; r: number; hub: [number, number]; core: number; /** How far below its desk the middle of each cocoon is. */ mid: number[] } => (tall ? { desks: [[-0.7, -0.42], [0, 0.52], [0.7, -0.42]], r: 0.34, hub: [0, -1.02], core: 0.19, mid: [-0.03, 0.05, -0.03] } : { desks: [[-0.84, -0.1], [0, 0.13], [0.84, -0.1]], r: 0.175, hub: [0, -0.44], core: 0.11, mid: [-0.03, 0.068, -0.03] })
/** A point on the line from one desk (0) to the middle (1). */
export function joins(tall: boolean, k: number, f: number): readonly [number, number] {
  const { desks, r, hub, core } = MERGE(tall), [x, y] = desks[k]!, dx = hub[0] - x, dy = hub[1] - y, d = Math.hypot(dx, dy), v = (r * 1.2 + (d - r * 1.2 - core * 1.6) * f) / d, bow = Math.sin(v * Math.PI) * d * 0.16 * (k === 1 ? 0 : k ? -1 : 1)
  return [x + dx * v - dy / d * bow, y + dy * v + dx / d * bow]
}
/** A landscape in two forms: its fine contour lines, and sand that has settled over them. Nothing settles where there are words. */
type Clear = [x: number, y: number, rx: number, ry: number]
function terrain(peaks: Peak[], rough: number, box: [number, number, number, number], clear: Clear[]) {
  const open = (x: number, y: number) => clear.reduce((k, [cx, cy, rx, ry]) => Math.min(k, ease((Math.hypot((x - cx) / rx, (y - cy) / ry) - 0.86) / 0.3)), 1) * ease((box[3] - y) / 0.42)
  const lines = memo((): Lines => contours(land(peaks, rough), box, 0.032, Array.from({ length: 9 }, (_, i) => 0.1 + 0.095 * i)))
  const sand = memo(() => {
    const g = blank(), all: number[][] = []; let total = 0
    for (const l of lines()) for (const r of l.runs) for (let i = 2; i < r.length; i += 2) { const d = Math.hypot(r[i]! - r[i - 2]!, r[i + 1]! - r[i - 1]!), w = d * open(r[i]!, r[i + 1]!); if (w > 0) { total += w; all.push([r[i - 2]!, r[i - 1]!, r[i]!, r[i + 1]!, total]) } }
    let k = 0
    for (let n = 0; n < COUNT; n++) {
      const want = (n + rand(n, 71)) / COUNT * total; while (k < all.length - 1 && all[k]![4]! < want) k++
      const [ax, ay, bx, by] = all[k] as [number, number, number, number], f = rand(n, 72), a = Math.atan2(by - ay, bx - ax), wide = rand(n, 73) > 0.8 ? 0.075 : 0.014, off = (rand(n, 74) + rand(n, 75) + rand(n, 76) - 1.5) * wide
      g.x[n] = ax + (bx - ax) * f - Math.sin(a) * off; g.y[n] = ay + (by - ay) * f + Math.cos(a) * off; g.a[n] = a
    }
    // Shuffled, so the sand arrives from everywhere at once rather than line by line
    for (let n = COUNT - 1; n > 0; n--) { const m = Math.floor(rand(n, 77) * (n + 1)); for (const v of [g.x, g.y, g.a]) { const q = v[n]!; v[n] = v[m]!; v[m] = q } }
    return g
  })
  return { lines, sand }
}
/** A valley at sunrise, with room in it for the morning's brief. Wide, then tall. */
export const VALLEY = [
  terrain([{ x: -1.12, y: -0.36, h: 0.95, r: 0.36 }, { x: -0.86, y: 0.3, h: 0.62, r: 0.27 }, { x: -1.6, y: 0.2, h: 0.7, r: 0.32 }, { x: 1.06, y: -0.3, h: 0.8, r: 0.31 }, { x: 0.94, y: 0.27, h: 0.72, r: 0.28 }, { x: 1.62, y: 0.02, h: 0.9, r: 0.36 }], 0.8, [-2.4, -0.9, 2.4, 0.62], [[0, -0.14, 0.58, 0.5]]),
  terrain([{ x: -0.62, y: -1.12, h: 0.9, r: 0.38 }, { x: 0.56, y: -1.2, h: 0.7, r: 0.34 }, { x: 0.05, y: 0.86, h: 0.62, r: 0.3 }, { x: -0.78, y: 0.92, h: 0.8, r: 0.32 }, { x: 0.82, y: 0.84, h: 0.75, r: 0.32 }], 0.8, [-1.5, -1.9, 1.5, 1.24], [[0, -0.12, 1.1, 0.7]])
] as const
/** One landscape with a cocoon around each desk, and one in the middle where their work meets. Neighbours pull a rise to one side, so each is set off by a little, measured, until its rings close evenly around what is inside. */
const NUDGE = [[[-0.005, -0.03], [0.009, 0.08], [0.033, -0.037]], [[-0.061, -0.032], [-0.021, 0.092], [0.012, -0.021]]] as const
export const DESKLAND = [false, true].map((tall) => { const { desks, hub, core, mid } = MERGE(tall); return terrain([...desks.map(([x, y], k): Peak => ({ x: x + NUDGE[tall ? 1 : 0]![k]![0], y: y + NUDGE[tall ? 1 : 0]![k]![1], h: 0.92, r: tall ? (k === 1 ? 0.5 : 0.44) : 0.33 })), { x: hub[0], y: hub[1], h: 0.8, r: core * 2.5 }], 0.45, tall ? [-1.5, -1.9, 1.5, 1.2] : [-2.4, -0.95, 2.4, 0.6], [...desks.map(([x, y], k): Clear => [x, y + mid[k]!, k === 1 ? (tall ? 0.5 : 0.34) : tall ? 0.42 : 0.3, k === 1 ? (tall ? 0.36 : 0.22) : tall ? 0.4 : 0.29]), [hub[0], hub[1], core * 1.25, core * 1.25]]) })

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
export const LOGO = 1.12
const SEATS = memo(() => { const c = document.createElement('canvas').getContext('2d')!, { house, door } = MARK(), g = blank(); let n = 0; c.lineWidth = 40; c.lineCap = c.lineJoin = 'round'; for (let k = 0; n < COUNT && k < 160000; k++) { const x = 250 + rand(k, 21) * 524, y = 225 + rand(k, 22) * 565; if (c.isPointInStroke(house, x, y) || c.isPointInPath(door, x, y)) { g.x[n] = (x - 512) / 1024 * LOGO; g.y[n] = (y - 512) / 1024 * LOGO - 0.03; g.a[n] = 0.9; n++ } } return g })
const tallNow = () => (innerHeight > innerWidth ? 1 : 0)
/** Works the patterns out one at a time while nothing else is moving. */
export const warm = (soon = 300) => [HOME, SEATS, SAND, FIGURE, VALLEY[tallNow()]!.sand, DESKLAND[tallNow()]!.sand].forEach((f, i) => setTimeout(f, soon + i * 260))

export type Shape = 'flow' | 'torn' | 'world' | 'figure' | 'forming' | 'logo' | 'home' | 'dawn' | 'merge'
/** `quick` makes a pulse pass faster than usual. */
export type Move = { at: number; to: Shape; quick?: number }
/** `order` is how far a forming figure has come, from 0 to 1. */
type View = { c: CanvasRenderingContext2D; u: number; tall: boolean; t: number; order?: number; /** Seconds since the finished plate was sounded. */ rung?: number }
/** How long one sounding lasts, from the first ring to the last grain at rest. */
export const RINGS = 3.5
const moved = { x: 0, y: 0, lit: 0 }
/** The finished plate, sounded once. The wave leaves the middle, and wherever it passes the lines shiver, and come back to exactly where they lay. */
export function sound(x: number, y: number, rung: number | undefined, loose = 1) {
  moved.x = moved.y = moved.lit = 0; if (rung === undefined || rung <= 0 || rung >= RINGS) return moved
  const d = Math.hypot(x, y), v = rung - d * 0.42; if (v <= 0) return moved
  const e = ease(v / 0.24) * Math.exp(-1.7 * v) * (1 - ease((rung - RINGS + 0.7) / 0.7)), A = 3.5 * Math.PI, B = 1.5 * Math.PI, sa = Math.sin(A * x), ca = Math.cos(A * x), sb = Math.sin(B * x), cb = Math.cos(B * x), Sa = Math.sin(A * y), Ca = Math.cos(A * y), Sb = Math.sin(B * y), Cb = Math.cos(B * y)
  // The same four-way symmetry as the figure itself, so what appears for a moment belongs to it
  const f = ca * Cb + cb * Ca, gx = -A * sa * Cb - B * sb * Ca, gy = -B * ca * Sb - A * cb * Sa, pull = -0.085 * f * e * (0.72 + 0.28 * Math.cos(v * 15)) / (Math.hypot(gx, gy) * 0.16 + 0.6), push = 0.05 * e * Math.cos(v * 10) / (d + 0.12)
  moved.x = (gx * 0.16 * pull + x * push) * loose; moved.y = (gy * 0.16 * pull + y * push) * loose; moved.lit = e; return moved
}
/** What the higher note calls up: for a moment more than half the sand leaves its place and gathers along the still lines of a finer figure. `k` is how far it has gone. */
const finer = { x: 0, y: 0, k: 0 }
function answer(x: number, y: number, i: number, rung: number) {
  const v = rung - Math.hypot(x, y) * 0.42 - 0.12 * rand(i, 95), A = 3.5 * Math.PI, B = 1.5 * Math.PI, edge = (n: number) => Math.min(0.82, Math.max(-0.82, n)); finer.k = ease(v / 0.75) * (1 - ease((v - 1.35) / 1.5)); if (finer.k < 0.002) return finer
  let X = edge(x + (rand(i, 96) - 0.5) * 0.62), Y = edge(y + (rand(i, 97) - 0.5) * 0.62)
  for (let n = 0; n < 4; n++) { const ca = Math.cos(A * X), cb = Math.cos(B * X), Ca = Math.cos(A * Y), Cb = Math.cos(B * Y), f = ca * Cb + cb * Ca, gx = -A * Math.sin(A * X) * Cb - B * Math.sin(B * X) * Ca, gy = -B * ca * Math.sin(B * Y) - A * cb * Math.sin(A * Y), g = Math.hypot(gx, gy) + 0.6, step = Math.max(-0.07, Math.min(0.07, f / g)); X -= gx / g * step; Y -= gy / g * step }
  const off = (rand(i, 98) + rand(i, 99) - 1) * 0.012; finer.x = X + off + 0.003 * Math.sin(rung * 34 + i); finer.y = Y - off + 0.003 * Math.cos(rung * 31 + i * 2); return finer
}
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
  if (shape === 'home') { const h = HOME(), z = v.tall ? 0.92 : 1, off = (rand(i, 74) + rand(i, 75) + rand(i, 76) - 1.5) * (rand(i, 73) > 0.8 ? 0.07 : 0.015), drift = 0.004 * (1 + 3 * rand(i, 5)), a = h.a[i]!; spot.x = (h.x[i]! - Math.sin(a) * off + drift * Math.sin(t * 0.5 + h.y[i]! * 5 + i)) * z; spot.y = (h.y[i]! + Math.cos(a) * off + drift * 0.6 * Math.cos(t * 0.4 + h.x[i]! * 4 + i * 1.7)) * z; spot.a = a + 0.7 * (rand(i, 66) - 0.5); spot.l = grain(i); return }
  // Sand over a landscape: it lies along the contours, loosely, and a little of it is always drifting
  if (shape === 'dawn' || shape === 'merge') {
    const tall = v.tall ? 1 : 0; spot.l = grain(i)
    if (shape === 'merge' && rand(i, 61) > 0.86) { const k = Math.floor(rand(i, 67) * 3), f = rand(i, 68), [x, y] = joins(v.tall, k, f), [X, Y] = joins(v.tall, k, f + 0.01), stray = (rand(i, 63) + rand(i, 64) - 1) * 0.014; spot.a = Math.atan2(Y - y, X - x); spot.x = x - Math.sin(spot.a) * stray; spot.y = y + Math.cos(spot.a) * stray; return }
    const g = (shape === 'dawn' ? VALLEY : DESKLAND)[tall]!.sand(), drift = 0.004 * (1 + 3 * rand(i, 5)); spot.x = g.x[i]! + drift * Math.sin(t * 0.5 + g.y[i]! * 5 + i); spot.y = g.y[i]! + drift * 0.6 * Math.cos(t * 0.4 + g.x[i]! * 4 + i * 1.7); spot.a = g.a[i]! + 0.7 * (rand(i, 66) - 0.5); return
  }
  if (shape === 'logo') { const g = SEATS(); spot.x = g.x[i]!; spot.y = g.y[i]!; spot.a = g.a[i]!; spot.l = 0.006; return }
  // Loose sand that finds the finished figure by itself, in one unbroken movement: it drifts in slow currents, then each grain is drawn in, the middle first
  if (shape === 'flow') {
    const g = SAND(), z = BESIDE(v.tall), X = g.x[i]! * z, Y = g.y[i]! * z - 0.03, wide = v.tall ? 1.05 : 1.75, high = v.tall ? 1.3 : 0.82, lx = (rand(i, 81) * 2 - 1) * wide, ly = (rand(i, 82) * 2 - 1) * high - 0.05
    const k = ease((age - 0.5 - 1.7 * Math.hypot(X, Y) / z - 1.1 * rand(i, 83)) / 2.9), left = 1 - k, turn = 1.15 * Math.sin(k * Math.PI) * (0.6 + 0.4 * rand(i, 84)), cos = Math.cos(turn), sin = Math.sin(turn)
    const dx = (lx + 0.2 * Math.sin(ly * 2.7 + t * 0.55) + 0.09 * Math.sin(lx * 5 - t * 0.8) - X) * left, dy = (ly + 0.15 * Math.sin(lx * 2.3 - t * 0.5) + 0.07 * Math.cos(ly * 5 + t * 0.7) - Y) * left, hum = 0.0016 * Math.sin(t * 1.3 + i * 2.4)
    spot.x = X + dx * cos - dy * sin + hum; spot.y = Y + dx * sin + dy * cos + hum * Math.cos(i); spot.a = g.a[i]! + left * 5 * (rand(i, 10) - 0.5) + turn; spot.l = grain(i) * (1 + 0.5 * Math.sin(k * Math.PI)); return
  }
  const forming = shape === 'forming', g = SAND(), z = (forming ? WIDE(v.tall) : BESIDE(v.tall)) * (1 + 0.006 * Math.sin(t * 1.7)), hum = 0.0022 * Math.sin(t * 9 + i * 2.4)
  const off = forming ? 0.2 * (1 - (v.order ?? 1)) ** 1.15 : 0.05 - 0.032 * ease((age - TUNE[0]!) / 1.2) - 0.018 * ease((age - TUNE[1]!) / 1.2), lean = off * 2, x = g.x[i]! * (1 + off * 0.5 * Math.sin(3 * i)), y = g.y[i]!, cos = Math.cos(lean), sin = Math.sin(lean)
  spot.x = (x * cos - y * sin) * z + hum + off * Math.sin(t * (0.5 + rand(i, 5)) + i); spot.y = (x * sin + y * cos) * z - 0.03 + hum * Math.cos(i) + off * Math.cos(t * (0.5 + rand(i, 6)) + i * 1.7); spot.a = g.a[i]! + lean + off * 14 * (rand(i, 10) - 0.5); spot.l = grain(i)
}
const between = (a: number, b: number, k: number) => { let d = (b - a) % Math.PI; if (d > Math.PI / 2) d -= Math.PI; if (d < -Math.PI / 2) d += Math.PI; return a + d * k }

/** Every line at this moment, on its way from one pattern to the next as the pulse reaches it. */
export function swarm(v: View, moves: Move[], alpha: number, place: (lon: number, lat: number) => readonly [number, number] = () => [0, 0], hole = 0) {
  if (alpha < 0.01) return
  const { c, u, t } = v, now = Math.max(0, moves.filter((m) => t >= m.at).length - 1), to = moves[now]!, from = moves[now - 1], since = (t - to.at) * (to.quick ?? 1), high = HOME().high, cool = new Path2D(), pale = new Path2D(), hot = new Path2D(), white = new Path2D(), faint = new Path2D()
  const moving = from && since < 2.6
  for (let i = 0; i < COUNT; i++) {
    find(to.to, i, v, since, place); let { x, y, a, l } = spot, k = 1, called = false
    if (moving) { const X = x, Y = y, A = a, L = l; find(from.to, i, v, t - from.at, place); const d = Math.min(2.2, Math.hypot(spot.x, spot.y)); k = ease((since - d * 0.4 - rand(i, 7) * 0.22) / 1.25); const kick = Math.sin(k * Math.PI), bend = kick * 0.2 * (rand(i, 8) - 0.5); x = spot.x + (X - spot.x) * k - (Y - spot.y) * bend; y = spot.y + (Y - spot.y) * k + (X - spot.x) * bend; if (d > 0.01) { x += spot.x / d * kick * 0.05; y += spot.y / d * kick * 0.05 } a = between(spot.a, A, k); l = spot.l + (L - spot.l) * k + kick * 0.005 }
    if (v.rung !== undefined && v.rung > 0 && v.rung < RINGS) { const z = BESIDE(v.tall), m = sound(x / z, (y + 0.03) / z, v.rung, 0.7 + 0.8 * rand(i, 91)); x += m.x * z; y += m.y * z; a += m.lit * 2 * (rand(i, 92) - 0.5); if (rand(i, 93) < 0.62) { const q = answer((x - m.x * z) / z, (y - m.y * z + 0.03) / z, i, v.rung); if (q.k > 0.002) { x += (q.x * z - x) * q.k; y += (q.y * z - 0.03 - y) * q.k; called = q.k > 0.12 && i % 5 < 2 } } }
    if (v.rung !== undefined && v.rung > -1.2 && v.rung < 0.5) { const hum = 0.0065 * ease((v.rung + 1.2) / 1.2) * (1 - ease(v.rung / 0.5)); x += hum * Math.sin(v.rung * 64 + i * 2.4); y += hum * Math.cos(v.rung * 59 + i * 1.7) } // The note builds before it sounds
    if (hole) { const d = Math.hypot(x, y + 0.03); if (d < hole) { const z = (hole + d * 0.05) / (d + 1e-4); x *= z; y = (y + 0.03) * z - 0.03 } }
    const dx = Math.cos(a) * l / 2, dy = Math.sin(a) * l / 2, p = called || moving && k > 0.03 && k < 0.8 ? hot : to.to === 'logo' ? white : to.to === 'home' ? high[i] ? hot : cool  : to.to === 'merge' && rand(i, 61) > 0.86 ? hot : to.to === 'torn' ? i % 4 ? cool : pale : i % 6 === 0 && (to.to === 'flow' || to.to === 'figure' || to.to === 'forming') ? faint : i % 3 ? pale : cool
    p.moveTo(x - dx, y - dy); p.lineTo(x + dx, y + dy)
  }
  c.lineCap = 'round'; const fine = Math.max(1, u / 500) / u
  for (const [p, tint, a, wide] of [[faint, BLUE, 0.42, 1.1], [cool, BLUE, 0.68, 1.3], [pale, MOON, 0.8, 1.65], [hot, GOLD, 0.86, 1.6], [white, '244,234,212', 0.88, 1.6]] as const) { c.lineWidth = wide * fine; c.strokeStyle = `rgba(${tint},${a * alpha})`; c.stroke(p) }
  c.lineCap = 'butt'
}
/** The pulse itself: a few fine rings running outward, bent like the pattern they carry. */
export function pulse({ c, u }: View, since: number, a: number, x = 0, y = -0.03, fold = 6) {
  if (since < 0 || since > 3) return
  for (let k = 0; k < 4; k++) { const v = since - k * 0.13; if (v < 0) continue; const R = 0.1 + v / 0.42 * 1.02, fade = a * (0.7 - k * 0.15) * (1 - clamp(v / 1.6)) ** 1.4; if (fade < 0.006) continue; c.strokeStyle = `rgba(${k ? BLUE : GOLD},${fade})`; c.lineWidth = (k ? 0.9 : 1.5) / u; c.beginPath(); for (let q = 0; q <= 120; q++) { const w = q / 120 * Math.PI * 2, r = R * (1 + 0.03 * Math.cos(fold * w + v * 2)); if (q) c.lineTo(x + Math.cos(w) * r, y + Math.sin(w) * r); else c.moveTo(x + r, y) } c.stroke() }
}

