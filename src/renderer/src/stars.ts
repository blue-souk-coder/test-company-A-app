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
const WIDE = [[0.06, 0.085, 0.17, 0.3], [0.302, 0.07, 0.18, 0.12], [0.553, 0.06, 0.165, 0.15], [0.775, 0.13, 0.165, 0.21]], TALL = [[0.08, 0.045, 0.24, 0.15], [0.49, 0.06, 0.43, 0.08], [0.62, 0.19, 0.31, 0.09], [0.1, 0.24, 0.21, 0.07]]
const ease = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t) }

export function constellations(c: CanvasRenderingContext2D, w: number, h: number, t: number, night: number, rise: number) {
  READY.forEach((f, i) => {
    const [bx, by, bw, bh] = (h > w ? TALL : WIDE)[i]!, high = Math.min(bh! * h, (bw! * w) / f.ratio), wide = high * f.ratio, x0 = bx! * w + (bw! * w - wide) / 2, y0 = by! * h + (bh! * h - high) / 2 + rise, scale = h > w ? 0.8 : 1
    const spot = (n: number) => [x0 + f.at[n]![0] * wide, y0 + f.at[n]![1] * high] as const, size = (n: number) => Math.max(0.65, 2.75 - f.stars[n]![2] * 0.46) * scale, drawn = ease((t - 5 - i * 0.45) / 2.8) * f.pairs.length
    c.lineCap = 'round'; c.lineWidth = 0.7
    f.pairs.forEach(([a, b], n) => {
      const part = Math.min(1, Math.max(0, drawn - n)); if (!part) return
      const [ax, ay] = spot(a), [zx, zy] = spot(b), l = Math.hypot(zx - ax, zy - ay), s = Math.min(l * 0.3, size(a) + 4) / l, e = 1 - Math.min(l * 0.3, size(b) + 4) / l, end = s + (e - s) * part
      c.globalAlpha = 0.5 * night; c.strokeStyle = '#CDAF88'; c.beginPath(); c.moveTo(ax + (zx - ax) * s, ay + (zy - ay) * s); c.lineTo(ax + (zx - ax) * end, ay + (zy - ay) * end); c.stroke()
    })
    f.stars.forEach((star, n) => {
      const [x, y] = spot(n), r = size(n), tint = f.tint?.[n] ?? '255,246,230', shine = 0.86 + 0.14 * Math.sin(t * (0.9 + (n % 4) * 0.23) + n * 1.7 + i), halo = r * (star[2] < 2.2 ? 7 : 4.5), g = c.createRadialGradient(x, y, 0, x, y, halo)
      g.addColorStop(0, `rgba(${tint},.5)`); g.addColorStop(0.25, `rgba(${tint},.16)`); g.addColorStop(1, `rgba(${tint},0)`)
      c.globalAlpha = night * shine; c.fillStyle = g; c.beginPath(); c.arc(x, y, halo, 0, 7); c.fill()
      c.fillStyle = `rgb(${tint})`; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.fillStyle = '#FFF'; c.globalAlpha = night; c.beginPath(); c.arc(x, y, r * 0.55, 0, 7); c.fill()
      if (star[2] < 1) { c.globalAlpha = night * 0.38 * shine; c.strokeStyle = `rgb(${tint})`; c.lineWidth = 0.6; c.beginPath(); c.moveTo(x - r * 5, y); c.lineTo(x + r * 5, y); c.moveTo(x, y - r * 5); c.lineTo(x, y + r * 5); c.stroke(); c.lineWidth = 0.7 }
    })
    if (h <= w) { c.globalAlpha = 0.5 * night * ease((t - 7.4 - i * 0.3) / 1.6); c.fillStyle = '#A9A092'; c.font = '500 9.500px -apple-system, "SF Pro Text", sans-serif'; c.letterSpacing = '2.200px'; c.textAlign = 'center'; c.fillText(f.name.toUpperCase(), x0 + wide / 2, y0 + high + 22) }
  })
  c.globalAlpha = 1
}
