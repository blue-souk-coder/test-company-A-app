import type { Backdrop } from '../../shared/types'
import { contours, land } from './atlas'

/** The drawings behind the app. Each is line work on one large sheet that starts where the window starts, at the lower left, and thins out to the right. Drawn once, when it is first asked for. */
export const SHEET = [1500, 1600] as const
type Runs = number[][]
type Box = [number, number, number, number]
const TAU = Math.PI * 2, clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const rand = (i: number, k: number) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s) }
const noise = (x: number, y = 0) => { const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j); return (rand(i, j) * (1 - u) + rand(i + 1, j) * u) * (1 - v) + (rand(i, j + 1) * (1 - u) + rand(i + 1, j + 1) * u) * v }
const span = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1))
/** Lines of equal height through any field, in the sheet's own units. */
const rings = (f: (x: number, y: number) => number, levels: number[], box: Box = [-40, 480, 1300, 1640], step = 9): Runs => contours(f, box, step, levels).flatMap((l) => l.runs)
const circle = (x: number, y: number, r: number, n = 72): number[] => Array.from({ length: n + 1 }, (_, i) => [x + Math.cos(i / n * TAU) * r, y + Math.sin(i / n * TAU) * r]).flat()
/** Rows of lines from the front to the back. Each hides what stands behind it. */
function rows(n: number, line: (k: number, x: number) => number, x0 = -20, x1 = 1340, step = 7): Runs {
  const wide = Math.ceil((x1 - x0) / step) + 1, sky = new Float32Array(wide).fill(1e9), out: Runs = []
  for (let k = 0; k < n; k++) { let run: number[] = []; for (let i = 0; i < wide; i++) { const x = x0 + i * step, y = line(k, x); if (y < sky[i]!) { run.push(x, y); sky[i] = y } else { if (run.length > 5) out.push(run); run = [] } } if (run.length > 5) out.push(run) }
  return out
}

// Topography
const ridges = () => rings((x, y) => { const u = (x * 0.82 + (1600 - y) * 0.57) / 250, v = (-x * 0.57 + (1600 - y) * 0.82) / 640, w = u + 0.42 * Math.sin(v * 3.1 + 0.4) + 0.2 * Math.sin(v * 7 + u); return Math.cos(w * 1.9) ** 2 + 0.3 * noise(u * 1.3 + 4, v * 2.2) }, span(0.1, 1.18, 11))
const river = () => {
  const bed = (x: number) => 1250 + 170 * Math.sin(x / 178 + 0.7) + 60 * Math.sin(x / 83 + 1.9), slope = (x: number) => Math.hypot(1, (bed(x + 2) - bed(x - 2)) / 4), wide = (x: number) => 26 + 12 * Math.sin(x / 260)
  const hills = rings((x, y) => { const d = Math.abs(y - bed(x)) / slope(x) - wide(x); return d < 0 ? 0 : (d / 300) ** 0.8 + 0.62 * (noise(x / 170 + 3, y / 150 + 7) - 0.32) * smooth(0, 190, d) }, [0.045, ...span(0.13, 1.25, 11)])
  return [...hills, ...[-0.55, 0, 0.55].map((k) => Array.from({ length: 200 }, (_, i) => { const x = -20 + i * 7; return [x, bed(x) + k * wide(x) * slope(x)] }).flat())]
}
const islands = () => { const at = [[110, 1400, 1, 175], [360, 1130, 0.9, 140], [30, 1060, 0.7, 100], [590, 1450, 0.8, 130], [660, 980, 0.66, 100], [880, 1260, 0.7, 115], [1110, 1480, 0.6, 95], [300, 800, 0.6, 95], [930, 940, 0.55, 80]].map(([x, y, h, r]) => ({ x: x! / 300, y: y! / 300, h: h!, r: r! / 300 })), high = land(at, 1.9); return rings((x, y) => high(x / 300, y / 300) + 0.1 * (noise(x / 60, y / 60) - 0.5), [0.17, 0.2, 0.235, 0.28, 0.4, 0.52, 0.64, 0.76, 0.88]) }

// Sand on a sounding plate
const plate = () => { const cx = 210, cy = 1300, S = 430, f = (x: number, y: number) => { const u = (x - cx) / S * Math.PI, v = (y - cy) / S * Math.PI; return Math.cos(5 * u / 2) * Math.cos(1.5 * v) + Math.cos(1.5 * u) * Math.cos(5 * v / 2) }; return rings(f, [-0.5, -0.24, -0.08, 0.08, 0.24, 0.5]) }
const mandala = () => { const cx = 150, cy = 1330; return rings((x, y) => { const r = Math.hypot(x - cx, y - cy) / 62, a = Math.atan2(y - cy, x - cx); return Math.cos(r * 1.35) * (0.62 + 0.38 * Math.cos(r * 0.4)) + 0.75 * Math.sin(r * 0.62) * Math.cos(12 * a) * smooth(0.6, 5, r) }, [-0.75, -0.35, 0, 0.35, 0.75], [-40, 480, 1300, 1640], 7) }
const ripples = () => { const cx = 40, cy = 1560, ways = span(0.2, 0.2 + Math.PI * 0.8, 5).map((a) => [Math.cos(a) / 23, Math.sin(a) / 23]); return rings((x, y) => ways.reduce((s, [a, b]) => s + Math.cos((x - cx) * a! + (y - cy) * b!), 0), [-0.75, 0.9, 2.3], undefined, 6) }

// The Claude symbol: a burst of blunt rays, no two quite alike
const RAYS = [[-92, 1], [-62, 0.93], [-36, 1.02], [-9, 0.95], [17, 1], [45, 0.9], [76, 1.01], [104, 0.92], [135, 1], [163, 0.95], [191, 1.03], [221, 0.92], [246, 0.98]] as const
/** How far a point is from the edge of the symbol. Below zero is inside it. */
const burst = (cx: number, cy: number, R: number, turn = 0) => (x: number, y: number) => {
  const X = x - cx, Y = y - cy; let near = 1e9
  for (const [a, l] of RAYS) { const t = (a + turn) * Math.PI / 180, L = l * R, c = Math.cos(t), s = Math.sin(t), q = clamp(X * c + Y * s, 0, L), wide = R * (0.038 + 0.03 * q / L); near = Math.min(near, Math.hypot(X - c * q, Y - s * q) - wide) }
  return near
}
const symbol = () => rings(burst(190, 1290, 400, 4), [0, 9, 21, 36, 55, 78, 106, 140, 180, 226], undefined, 6)
const strands = () => { const cx = 170, cy = 1320, out: Runs = [circle(cx, cy, 20, 30)]; RAYS.forEach(([a, l], k) => { const t = (a + 4) * Math.PI / 180, R = 520 * l; for (let m = 0; m < 9; m++) { const off = (m - 4) / 4, run: number[] = [], end = R - 24 * (1 - Math.sqrt(1 - 0.94 * off * off)) - 26 * rand(k, m + 3) * (m % 2); for (let i = 0; i <= 44; i++) { const r = 28 + (end - 28) * i / 44, q = r / R, w = off * (4 + 25 * q ** 0.9) + 2.6 * Math.sin(q * 6 + k * 2) * q; run.push(cx + Math.cos(t) * r - Math.sin(t) * w, cy + Math.sin(t) * r + Math.cos(t) * w) } out.push(run) } const tip = Array.from({ length: 17 }, (_, i) => { const v = -1 + i / 8, w = v * 29, r = R - 24 * (1 - Math.sqrt(Math.max(0, 1 - v * v))) ; return [cx + Math.cos(t) * r - Math.sin(t) * w, cy + Math.sin(t) * r + Math.cos(t) * w] }).flat(); out.push(tip) }); return out }

const sparks = () => [[120, 1400, 230, 0], [478, 1096, 150, 9], [110, 1010, 118, 15], [640, 1420, 120, 4], [330, 840, 84, 21], [760, 1120, 88, 12], [940, 1400, 74, 18], [620, 880, 58, 2], [1080, 1190, 52, 9]].flatMap(([x, y, R, t]) => rings(burst(x!, y!, R!, t), R! > 140 ? [0, 8, 18] : R! > 80 ? [0, 7] : [0], [x! - R! * 1.3, y! - R! * 1.3, x! + R! * 1.3, y! + R! * 1.3], Math.max(2.4, R! / 46)))

// Landscapes
const mountains = () => {
  // Five ranges, nearest first. Each is one skyline with the same line falling away beneath it, flatter each time, the way a slope does
  const peak = (x: number, s: number, wide: number) => { const ridge = (f: number, k: number) => 1 - Math.abs(2 * noise(x / f + k, s) - 1); return 0.7 * ridge(wide, s * 3.1) ** 1.5 + 0.22 * ridge(wide * 0.38, s * 5.7) + 0.08 * ridge(wide * 0.15, s * 8.3) }
  const ranges = [[1610, 150, 330, 6], [1530, 250, 300, 8], [1440, 330, 340, 9], [1330, 400, 260, 9], [1230, 300, 210, 6]] as const, each = ranges.flatMap(([base, high, wide, n], r) => Array.from({ length: n }, (_, m) => [base, high, wide, r + 1.37, (m + 1) / n] as const))
  return [...rows(each.length, (k, x) => { const [base, high, wide, s, f] = each[k]!; return base + 60 * (1 - f) - high * f ** 1.35 * peak(x, s, wide) * (1 - 0.42 * smooth(450, 1300, x)) }, -20, 1340, 5), circle(690, 890, 44), circle(690, 890, 54)]
}
const ocean = () => {
  const horizon = 1040, crest = (a: number) => (Math.exp(1.9 * Math.sin(a + 0.35 * Math.cos(a))) - 0.15) / 6.5
  const sea = rows(24, (k, x) => { const near = 1 - k / 23, f = near ** 1.45, long = 26 + 72 * f, swell = 0.55 + 0.45 * Math.sin(x / (long * 5.2) + k * 1.9); return horizon + 14 + 590 * f - (3 + 62 * f) * swell * crest(x / long + k * 2.4) }, -20, 1340, 5)
  const sun: Runs = [92, 106, 126, 152, 186].map((r) => Array.from({ length: 49 }, (_, i) => [330 + Math.cos(Math.PI + i / 48 * Math.PI) * r, horizon + Math.sin(Math.PI + i / 48 * Math.PI) * r]).flat()), gull = (x: number, y: number, s: number): number[] => Array.from({ length: 21 }, (_, i) => { const q = i / 10 - 1; return [x + q * s, y - s * 0.4 * Math.sin(Math.abs(q) * 2.6)] }).flat()
  return [[-20, horizon, 1320, horizon], ...sun, ...sea, gull(600, 850, 30), gull(668, 884, 20), gull(540, 900, 16)]
}
const garden = () => {
  let out: Runs = []; const plants: { bloom: [number, number, number]; runs: Runs }[] = [], leaf = (x: number, y: number, a: number, L: number, fat: number) => { const side = (s: number) => Array.from({ length: 13 }, (_, i) => { const q = i / 12, w = Math.sin(q * Math.PI) ** 0.8 * L * fat * s, r = q * L; return [x + Math.cos(a) * r - Math.sin(a) * w, y + Math.sin(a) * r + Math.cos(a) * w] }).flat(); out.push(side(1), side(-1), [x, y, x + Math.cos(a) * L * 0.8, y + Math.sin(a) * L * 0.8]) }
  for (let k = 0; k < 24; k++) {
    out = []; const x0 = 6 + k * 53 + 14 * rand(k, 1), H = (600 - 320 * smooth(250, 1150, x0)) * ([1, 0.52, 0.78, 0.4][k % 4]! + 0.08 * rand(k, 2)), bend = (rand(k, 3) - 0.42) * 70, kind = (k * 3 + (k >> 2)) % 5, at = (q: number) => [x0 + bend * q * q + 7 * Math.sin(q * 5 + k), 1615 - H * q] as const, way = (q: number) => { const [a, b] = at(q), [c, d] = at(q + 0.02); return Math.atan2(d - b, c - a) }
    out.push(Array.from({ length: 31 }, (_, i) => at(i / 30)).flat()); const [x, y] = at(1), up = way(0.98)
    if (kind !== 3) for (let m = 0; m < 5; m++) { const q = 0.16 + m * 0.14, [a, b] = at(q), s = m % 2 ? 1 : -1; leaf(a, b, way(q) + s * (0.72 + 0.2 * rand(k, m + 9)), 62 * (1 - q * 0.55) * (0.8 + 0.4 * rand(k, m)), kind === 1 ? 0.11 : 0.2) }
    if (kind === 0) { const r = 34 + 12 * rand(k, 4); for (let m = 0; m < 12; m++) leaf(x + Math.cos(m / 12 * TAU) * 9, y + Math.sin(m / 12 * TAU) * 9, m / 12 * TAU, r, 0.17); out.push(circle(x, y, 9, 20), circle(x, y, 5, 14)) }
    else if (kind === 1) for (const s of [-0.5, -0.17, 0.17, 0.5]) leaf(x, y, up + s, 54, 0.24)
    else if (kind === 2) for (let m = 0; m < 9; m++) { const a = up + (m - 4) * 0.2, r = 44 + 8 * rand(k, m), X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r; out.push([x, y, X, Y], circle(X, Y, 4.5, 12)) }
    else if (kind === 3) for (let m = 0; m < 9; m++) { const q = 0.6 + m * 0.045, [a, b] = at(q); for (const s of [-1, 1]) leaf(a, b, way(q) + s * 0.42, 22, 0.17) }
    else for (let m = 0; m < 5; m++) out.push(Array.from({ length: 34 }, (_, i) => { const a = i / 33 * TAU, r = (9 + m * 7.5) * (1 + 0.1 * Math.cos(5 * a + m * 0.9)); return [x + Math.cos(a) * r, y + Math.sin(a) * r] }).flat())
    const top = kind === 1 || kind === 2 ? at(1.0) : [x, y]; plants.push({ bloom: kind === 3 ? [...at(0.8), 0] : [top[0]! + (kind === 1 || kind === 2 ? Math.cos(up) * 26 : 0), top[1]! + (kind === 1 || kind === 2 ? Math.sin(up) * 26 : 0), kind === 0 ? 58 : kind === 4 ? 48 : 38], runs: out })
  }
  // Nothing is drawn through someone else's flower. The ones on the left stand in front
  return plants.flatMap(({ bloom, runs }, i) => runs.flatMap((r) => { const cut: Runs = []; let run: number[] = []; for (let q = 0; q < r.length; q += 2) { const x = r[q]!, y = r[q + 1]!, hid = plants.some(({ bloom: [a, b, c] }, j) => j !== i && c > 0 && (j < i || Math.hypot(x - bloom[0], y - bloom[1]) > bloom[2] + 4) && Math.hypot(x - a, y - b) < c); if (hid) { if (run.length > 2) cut.push(run); run = [] } else run.push(x, y) } if (run.length > 2) cut.push(run); return cut }))
}
const sky = () => {
  const cloud = (cx: number, cy: number, s: number): Runs => {
    const puffs = [[-172, 46], [-108, 74], [-22, 112], [74, 84], [146, 56]].map(([x, r], i) => [cx + x! * s, cy - r! * s * (0.52 + 0.16 * (i % 2)), r! * s] as const), out: Runs = []
    // Each puff shows only where no other covers it, and the whole cloud stands on one level line
    for (const k of [1, 0.83, 0.68]) puffs.forEach(([x, y, r], i) => { let run: number[] = []; for (let q = 0; q <= 90; q++) { const a = Math.PI * 0.75 + q / 90 * Math.PI * 1.5, X = x + Math.cos(a) * r * k, Y = y + Math.sin(a) * r * k; if (Y < cy - (1 - k) * 60 * s && puffs.every(([u, v, w], j) => j === i || Math.hypot(X - u, Y - v) > w * k)) run.push(X, Y); else { if (run.length > 7) out.push(run); run = [] } } if (run.length > 7) out.push(run) })
    return [...out, [cx - 226 * s, cy, cx + 208 * s, cy], [cx - 170 * s, cy + 13 * s, cx + 120 * s, cy + 13 * s], [cx - 60 * s, cy + 26 * s, cx + 176 * s, cy + 26 * s]]
  }
  const moon = [150, 930] as const, clouds = [[270, 1200, 1.05], [690, 1060, 0.72], [90, 1430, 1.2], [590, 1400, 1.15], [1010, 1270, 0.7], [1010, 1530, 0.9]] as const
  const stars = Array.from({ length: 60 }, (_, i) => [1250 * rand(i, 3), 740 + 560 * rand(i, 4), 3 + 8 * rand(i, 5) ** 3] as const).filter(([x, y]) => Math.hypot(x - moon[0], y - moon[1]) > 150 && clouds.every(([a, b, s]) => Math.abs(x - a) > 240 * s || y > b + 50 || y < b - 190 * s)).flatMap(([x, y, r]) => [[x - r, y, x + r, y], [x, y - r, x, y + r]])
  const bite = Array.from({ length: 41 }, (_, i) => { const a = -Math.PI / 2 + i / 40 * Math.PI; return [moon[0] - 34 * Math.cos(a), moon[1] + 80 * Math.sin(a)] }).flat(), limb = Array.from({ length: 41 }, (_, i) => { const a = Math.PI / 2 + i / 40 * Math.PI; return [moon[0] + 80 * Math.cos(a), moon[1] + 80 * Math.sin(a)] }).flat()
  return [bite, limb, circle(...moon, 98), circle(...moon, 120), circle(...moon, 148), ...stars, ...clouds.flatMap(([x, y, s]) => cloud(x, y, s))]
}
const DRAW: Record<Exclude<Backdrop, 'none' | 'hills'>, () => Runs> = { ridges, river, islands, plate, mandala, ripples, symbol, strands, sparks, mountains, ocean, garden, sky }

/** Every point joined with a soft curve, written as small as it will go. */
const write = (runs: Runs) => runs.map((r) => { const n = (v: number) => String(Math.round(v * 10) / 10), at = (i: number) => `${n(r[i * 2]!)} ${n(r[i * 2 + 1]!)}`, last = r.length / 2 - 1; if (last < 2) return `M${at(0)}L${at(last)}`; let d = `M${at(0)}`; for (let i = 1; i < last; i++) d += `Q${at(i)} ${n((r[i * 2]! + r[i * 2 + 2]!) / 2)} ${n((r[i * 2 + 1]! + r[i * 2 + 3]!) / 2)}`; return `${d}L${at(last)}` }).join('')
/** The hills the app has always had. */
const HILLS = 'M-40 520c70-90 150-60 170 20s-40 170-120 160-120-90-50-180zM-60 490c90-130 210-90 230 20s-50 240-170 230-150-120-60-250zM-90 460c120-170 280-120 300 20s-60 310-220 300-200-150-80-320zM-120 430c140-210 350-150 370 20s-70 390-270 380-260-190-100-400zM-150 400c170-250 420-180 440 20s-80 460-320 450-300-230-120-470zM-180 370c200-290 490-210 510 20S250 920-30 910s-350-270-150-540zM-210 340c230-330 560-240 580 20S290 990-30 980'
const kept = new Map<Backdrop, string>()
/** One drawing as a path. Kept once drawn. */
export function sketch(name: Backdrop): string { if (name === 'none') return ''; let d = kept.get(name); if (d === undefined) kept.set(name, d = name === 'hills' ? HILLS : write(DRAW[name]())); return d }
/** Puts a drawing behind the app. The hills are already there, in the stylesheet. */
export function hang(name: Backdrop) {
  const root = document.documentElement; root.dataset.backdrop = name
  if (name === 'none' || name === 'hills') root.style.removeProperty('--sketch')
  else root.style.setProperty('--sketch', `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='${SHEET[0]}' height='${SHEET[1]}' fill='none' stroke='%23000' stroke-width='1' stroke-linejoin='round'%3E%3Cpath d='${sketch(name)}'/%3E%3C/svg%3E")`)
}
