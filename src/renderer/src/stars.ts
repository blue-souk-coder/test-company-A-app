import { contours } from './atlas'

/** Four real constellations. Each star is right ascension in hours, declination in degrees, and magnitude (lower is brighter). */
type Star = [number, number, number]
type Figure = { name: string; stars: Star[]; join: number[][]; tint?: Record<number, string> }
const FIGURES: Figure[] = [
  { name: 'Orion', tint: { 0: '255,196,150', 7: '190,214,255' }, join: [[8, 0, 1, 2, 0], [0, 3, 6], [1, 5, 7, 6], [3, 4, 5], [4, 19, 20], [1, 10, 9, 11, 12], [10, 13, 14, 15], [8, 16, 17], [16, 18]],
    stars: [[5.919, 7.407, 0.5], [5.419, 6.35, 1.64], [5.585, 9.934, 3.5], [5.679, -1.943, 1.77], [5.604, -1.202, 1.69], [5.533, -0.299, 2.23], [5.796, -9.67, 2.09], [5.242, -8.202, 0.13], [6.04, 9.647, 4.12], [4.843, 8.9, 4.35], [4.831, 6.961, 3.19], [4.915, 10.151, 4.65], [5.0, 13.514, 4.7], [4.853, 5.605, 3.69], [4.904, 2.441, 3.72], [4.976, 1.714, 4.47], [6.199, 14.209, 4.45], [5.906, 20.276, 4.41], [6.126, 14.768, 4.42], [5.588, -5.39, 3.4], [5.59, -5.91, 2.77]] },
  { name: 'Big Dipper', join: [[0, 1, 2, 3, 4, 5, 6, 3]], stars: [[13.792, 49.313, 1.86], [13.399, 54.925, 2.04], [12.9, 55.96, 1.77], [12.257, 57.033, 3.31], [11.897, 53.695, 2.44], [11.031, 56.382, 2.37], [11.062, 61.751, 1.79]] },
  { name: 'Pegasus', tint: { 1: '255,206,170', 6: '255,214,180' }, join: [[0, 1, 3, 2, 0], [0, 4, 5, 6], [1, 7, 8], [1, 9, 10, 11, 12]],
    stars: [[23.079, 15.205, 2.49], [23.063, 28.083, 2.42], [24.22, 15.184, 2.83], [24.14, 29.09, 2.06], [22.691, 10.831, 3.4], [22.17, 6.198, 3.53], [21.736, 9.875, 2.39], [22.717, 30.221, 2.94], [22.166, 33.178, 4.29], [22.833, 24.602, 3.48], [22.775, 23.566, 3.95], [22.117, 25.345, 3.76], [21.744, 25.645, 4.13]] },
  { name: 'Sagittarius', join: [[5, 3, 0, 5], [3, 4, 6, 3], [6, 1, 7, 2, 6], [2, 0, 8], [4, 9], [1, 12, 11, 10]],
    stars: [[18.403, -34.385, 1.85], [18.921, -26.297, 2.05], [19.044, -29.88, 2.6], [18.35, -29.828, 2.7], [18.466, -25.421, 2.81], [18.097, -30.424, 2.98], [18.761, -26.991, 3.17], [19.116, -27.67, 3.32], [18.294, -36.762, 3.11], [18.23, -21.059, 3.84], [19.163, -21.024, 2.89], [19.078, -21.742, 3.77], [18.962, -21.107, 3.5]] }
]
/** Lays a patch of sky flat, as seen from the ground with north up, and fits it to a box one unit on its longer side. */
const flatten = (stars: Star[]) => {
  const r = Math.PI / 180, ra0 = stars.reduce((t, s) => t + s[0], 0) / stars.length * 15 * r, d0 = stars.reduce((t, s) => t + s[1], 0) / stars.length * r
  const raw = stars.map(([h, d]) => { const a = h * 15 * r - ra0, e = d * r, k = 2 / (1 + Math.sin(d0) * Math.sin(e) + Math.cos(d0) * Math.cos(e) * Math.cos(a)); return [-k * Math.cos(e) * Math.sin(a), -k * (Math.cos(d0) * Math.sin(e) - Math.sin(d0) * Math.cos(e) * Math.cos(a))] as const })
  const x0 = Math.min(...raw.map((p) => p[0])), y0 = Math.min(...raw.map((p) => p[1])), w = Math.max(...raw.map((p) => p[0])) - x0, h = Math.max(...raw.map((p) => p[1])) - y0
  return { at: raw.map(([x, y]) => [(x - x0) / w, (y - y0) / h] as const), ratio: w / h }
}
const READY = FIGURES.map((f) => ({ ...f, ...flatten(f.stars), pairs: f.join.flatMap((run) => run.slice(1).map((b, i) => [run[i]!, b] as const)) }))
/** Left, top, and the room each one has: wide windows first, then phones. They make an even arc over the title, two to each side. */
const WIDE = [[0.06, 0.135, 0.17, 0.29], [0.302, 0.12, 0.18, 0.12], [0.553, 0.11, 0.165, 0.15], [0.775, 0.18, 0.165, 0.21]], TALL = [[0.08, 0.075, 0.24, 0.15], [0.49, 0.09, 0.43, 0.08], [0.62, 0.21, 0.31, 0.08], [0.1, 0.255, 0.21, 0.07]]
const ease = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t) }
const rand = (i: number, k: number) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s) }

/** Each constellation as sand would settle around it on a sounding plate: a line along each join, a ring around each bright star, and arcs that nest in the angles between them. In units of the figure's longer side. */
type Grain = readonly [number, number, number, number] // Where, which way it leans, and how much it matters
const plates: Grain[][] = []
function plate(n: number): Grain[] {
  if (plates[n]) return plates[n]
  const f = READY[n]!, W = Math.min(1, f.ratio), H = Math.min(1, 1 / f.ratio), P = f.at.map(([x, y]) => [x * W, y * H] as const), out: Grain[] = [], K = 22
  const near = (x: number, y: number) => { let sum = 0; for (const [a, b] of f.pairs) { const [ax, ay] = P[a]!, [bx, by] = P[b]!, dx = bx - ax, dy = by - ay, q = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))); sum += Math.exp(-K * Math.hypot(x - ax - dx * q, y - ay - dy * q)) } return -Math.log(sum) / K }
  const lay = (run: readonly (readonly [number, number])[], gap: number, loose: number, weight: number, id: number) => {
    let left = 0
    for (let k = 1; k < run.length; k++) { const [ax, ay] = run[k - 1]!, [bx, by] = run[k]!, l = Math.hypot(bx - ax, by - ay); if (!l) continue; for (; left < l; left += gap) { const m = id + out.length, q = left / l, off = (rand(m, 6) + rand(m, 7) - 1) * loose * (rand(m, 8) > 0.95 ? 5 : 1); out.push([ax + (bx - ax) * q - (by - ay) / l * off, ay + (by - ay) * q + (bx - ax) / l * off, Math.atan2(by - ay, bx - ax), weight]) } left -= l }
  }
  // Only where the line curls into an angle between two joins, or runs around the inside of a closed shape. Those are the arcs of a sounding plate; the rest would only trace an outline.
  const bend = (x: number, y: number) => { const h = 0.02, a = near(x, y), l = near(x - h, y), r = near(x + h, y), u = near(x, y - h), d = near(x, y + h), gx = (r - l) / 2 / h, gy = (d - u) / 2 / h, xx = (r + l - 2 * a) / h / h, yy = (d + u - 2 * a) / h / h, xy = (near(x + h, y + h) + near(x - h, y - h) - near(x + h, y - h) - near(x - h, y + h)) / 4 / h / h; return (xx * gy * gy - 2 * xy * gx * gy + yy * gx * gx) / Math.max(1e-6, gx * gx + gy * gy) ** 1.5 }
  for (const [k, level] of [0.05, 0.088].entries()) for (const run of contours(near, [-0.2, -0.2, W + 0.2, H + 0.2], 0.012, [level])[0]!.runs) {
    const line = Array.from({ length: run.length / 2 }, (_, m) => [run[m * 2]!, run[m * 2 + 1]!] as const), L = line.length, shut = Math.hypot(line[0]![0] - line[L - 1]![0], line[0]![1] - line[L - 1]![1]) < 0.02
    const raw = line.map(([x, y]) => bend(x, y)), curl = raw.map((_, m) => { let v = 0; for (let q = -4; q <= 4; q++) v += raw[shut ? (m + q + L * 2) % L : Math.min(L - 1, Math.max(0, m + q))]!; return v / 9 }), on = curl.map((v) => v < -1.1)
    const start = shut ? Math.max(0, on.indexOf(false)) : 0; let part: (readonly [number, number])[] = []
    const end = () => { if (part.slice(1).reduce((sum, p, m) => sum + Math.hypot(p[0] - part[m]![0], p[1] - part[m]![1]), 0) > (k ? 0.24 : 0.125)) lay(part, 0.0036, 0.0075, k ? 0.5 : 0.86, n * 9000 + k * 1500); part = [] }
    for (let m = 0; m < L; m++) { const q = (start + m) % L; if (on[q]) part.push(line[q]!); else end() } end()
  }
  // The joins bend a little, and part around each bright star
  const ring = (k: number) => (f.stars[k]![2] < 2.75 && !P.some((p, m) => m !== k && Math.hypot(p[0] - P[k]![0], p[1] - P[k]![1]) < 0.07) ? (f.stars[k]![2] < 1.7 ? 0.036 : 0.029) : 0)
  for (const [m, [a, b]] of f.pairs.entries()) { const [ax, ay] = P[a]!, [bx, by] = P[b]!, l = Math.hypot(bx - ax, by - ay), s = Math.min(0.35, (ring(a) + 0.008) / l), e = 1 - Math.min(0.35, (ring(b) + 0.008) / l), bow = l * 0.05 * (m % 2 ? 1 : -1); lay(Array.from({ length: 15 }, (_, k) => { const q = s + (e - s) * k / 14, o = bow * Math.sin(Math.PI * q); return [ax + (bx - ax) * q - (by - ay) / l * o, ay + (by - ay) * q + (bx - ax) / l * o] as const }), 0.0038, 0.0062, 1, n * 9000 + 3000) }
  P.forEach(([x, y], k) => { const r = ring(k); if (r) lay(Array.from({ length: 25 }, (_, q) => [x + Math.cos(q / 24 * Math.PI * 2) * r, y + Math.sin(q / 24 * Math.PI * 2) * r] as const), 0.004, 0.005, 1, n * 9000 + 6000) })
  return (plates[n] = out)
}

/** When the pulse leaves the house: a second after the view starts to close in, so the figures are whole as it comes to rest. */
export const CALL = 7.2
/** Stars lie scattered over the sky until the pulse reaches them. Then each finds its place, and the sand settles around the figure they make. `from` is where the house stands. */
export function constellations(c: CanvasRenderingContext2D, w: number, h: number, t: number, night: number, rise: number, from: readonly [number, number]) {
  const big = Math.hypot(w, h), pace = big / 2.1, since = t - CALL, tall = h > w, fine = Math.max(1, Math.min(w, h) / 800), met = (x: number, y: number) => CALL + Math.hypot(x - from[0], y - from[1]) / pace
  if (since > 0 && since < 3) for (let k = 0; k < 4; k++) {
    const v = since - k * 0.16, fade = 0.5 * (1 - k * 0.2) * (1 - Math.min(1, v / 2.1)) ** 1.3; if (v <= 0 || fade < 0.005) continue
    const R = v * pace; c.globalAlpha = night * fade; c.strokeStyle = k ? '#A9BDD6' : '#EBCBA0'; c.lineWidth = (k ? 0.9 : 1.7) * fine; c.beginPath()
    for (let q = 0; q <= 140; q++) { const a = q / 140 * Math.PI * 2, r = R * (1 + 0.018 * Math.cos(6 * a + v * 2)), x = from[0] + Math.cos(a) * r, y = from[1] + Math.sin(a) * r; if (q) c.lineTo(x, y); else c.moveTo(x, y) } c.stroke()
  }
  const paths = [0, 1, 2, 3].map(() => new Path2D())
  READY.forEach((f, i) => {
    // In a very wide, low window the hills stand higher, so the figures are a little smaller and keep clear of them
    const [bx, top, bw, room] = (tall ? TALL : WIDE)[i]!, low = w / h > 1.9, by = top! * (low ? 0.8 : 1), bh = room! * (low ? 0.82 : 1), high = Math.min(bh * h, (bw! * w) / f.ratio), wide = high * f.ratio, x0 = bx! * w + (bw! * w - wide) / 2, y0 = by * h + (bh * h - high) / 2 + rise, scale = tall ? 0.8 : 1, long = Math.max(wide, high), hit = met(x0 + wide / 2, y0 + high / 2)
    if (t > hit - 0.1) for (const [k, [gx, gy, lean, weight]] of plate(i).entries()) {
      const id = i * 9000 + k, x = x0 + gx * long, y = y0 + gy * long, calm = ease((t - hit - 0.25 - 0.9 * rand(id, 9)) / 1.9); if (calm < 0.02) continue
      const away = 1 - calm, a = rand(id, 2) * 6.283 + away * 1.2, far = away * away * (60 + 190 * rand(id, 3)) * fine, X = x + Math.cos(a) * far, Y = y + Math.sin(a) * far, tilt = lean + (rand(id, 4) - 0.5) * (0.8 + 5 * away), l = (0.25 + 1.2 * rand(id, 1) ** 2) * fine / 2, p = paths[Math.min(3, Math.floor(calm * weight * 4))]!
      p.moveTo(X - Math.cos(tilt) * l, Y - Math.sin(tilt) * l); p.lineTo(X + Math.cos(tilt) * l, Y + Math.sin(tilt) * l)
    }
    f.stars.forEach((star, n) => {
      // Before the pulse: anywhere in the sky, drifting, clear of the words in the middle
      const id = 700 + i * 40 + n, px = 0.03 + 0.94 * rand(id, 1), side = Math.abs(px - 0.5) > 0.36, lx = px * w + 7 * Math.sin(t * 0.22 + id), ly = (0.035 + (side ? 0.5 : 0.235) * rand(id, 2)) * h + rise + 5 * Math.cos(t * 0.19 + id * 2)
      const go = ease((t - met(lx, ly) - 0.35 * rand(id, 3)) / 1.9), ax = x0 + f.at[n]![0] * wide, ay = y0 + f.at[n]![1] * high, bend = Math.sin(go * Math.PI) * 0.1, x = lx + (ax - lx) * go - (ay - ly) * bend, y = ly + (ay - ly) * go + (ax - lx) * bend
      const r = Math.max(0.65, 2.75 - star[2] * 0.46) * scale, tint = f.tint?.[n] ?? '255,246,230', shine = 0.86 + 0.14 * Math.sin(t * (0.9 + (n % 4) * 0.23) + n * 1.7 + i), halo = r * (star[2] < 2.2 ? 6 : 4), g = c.createRadialGradient(x, y, 0, x, y, halo)
      g.addColorStop(0, `rgba(${tint},.5)`); g.addColorStop(0.25, `rgba(${tint},.16)`); g.addColorStop(1, `rgba(${tint},0)`)
      c.globalAlpha = night * shine; c.fillStyle = g; c.beginPath(); c.arc(x, y, halo, 0, 7); c.fill()
      c.fillStyle = `rgb(${tint})`; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.fillStyle = '#FFF'; c.globalAlpha = night; c.beginPath(); c.arc(x, y, r * 0.55, 0, 7); c.fill()
    })
  })
  c.lineCap = 'round'; c.lineWidth = 0.92 * fine * (tall ? 0.8 : 1); c.strokeStyle = '#E2C8A2'; paths.forEach((p, k) => { c.globalAlpha = night * [0.16, 0.36, 0.58, 0.85][k]!; c.stroke(p) }); c.globalAlpha = 1
}
/** Worked out ahead of time, so nothing pauses when the pulse goes out. */
export const settleStars = () => READY.forEach((_, i) => plate(i))
