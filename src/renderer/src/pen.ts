/** What every drawing behind the app is made with. */
export type Runs = number[][]
export const TAU = Math.PI * 2, clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
export const rand = (i: number, k: number) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s) }
export const noise = (x: number, y = 0) => { const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j); return (rand(i, j) * (1 - u) + rand(i + 1, j) * u) * (1 - v) + (rand(i, j + 1) * (1 - u) + rand(i + 1, j + 1) * u) * v }
export const span = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1))
export const circle = (x: number, y: number, r: number, n = 72): number[] => Array.from({ length: n + 1 }, (_, i) => [x + Math.cos(i / n * TAU) * r, y + Math.sin(i / n * TAU) * r]).flat()
/** Rows of lines from the front to the back. Each hides what stands behind it. */
export function rows(n: number, line: (k: number, x: number) => number, x0 = -20, x1 = 1340, step = 7): Runs {
  const wide = Math.ceil((x1 - x0) / step) + 1, sky = new Float32Array(wide).fill(1e9), out: Runs = []
  for (let k = 0; k < n; k++) { let run: number[] = []; for (let i = 0; i < wide; i++) { const x = x0 + i * step, y = line(k, x); if (y < sky[i]!) { run.push(x, y); sky[i] = y } else { if (run.length > 5) out.push(run); run = [] } } if (run.length > 5) out.push(run) }
  return out
}

/** Straight lines that keep their corners. */
export const stiff = (p: number[]): number[] => p.flatMap((v, i) => i % 2 ? [] : i && i < p.length - 2 ? [v, p[i + 1]!, v, p[i + 1]!] : [v, p[i + 1]!])
/** One soft line through every point. */
export function soft(p: number[], shut = false, n = 6): number[] {
  const m = p.length / 2, at = (i: number, k: number) => p[(shut ? (i + m) % m : clamp(i, 0, m - 1)) * 2 + k]!, out: number[] = []
  for (let i = 0; i < (shut ? m : m - 1); i++) for (let q = 0; q < n; q++) { const t = q / n; for (const k of [0, 1]) { const a = at(i - 1, k), b = at(i, k), c = at(i + 1, k), d = at(i + 2, k); out.push(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)) } }
  return shut ? [...out, out[0]!, out[1]!] : [...out, at(m - 1, 0), at(m - 1, 1)]
}
/** The same line somewhere else, larger or smaller, turned, or facing the other way. */
export const put = (p: number[], x: number, y: number, s = 1, turn = 0, face = 1): number[] => { const c = Math.cos(turn) * s, d = Math.sin(turn) * s; return p.flatMap((v, i) => i % 2 ? [] : [x + v * face * c - p[i + 1]! * d, y + v * face * d + p[i + 1]! * c]) }
/** The outline of something that tapers along a line, such as a branch. */
export function limb(p: number[], a: number, b: number, n = 5): number[] {
  const l = soft(p, false, n), m = l.length / 2, up: number[] = [], down: number[] = []
  for (let i = 0; i < m; i++) { const j = Math.min(i + 1, m - 1), h = Math.max(i - 1, 0), dx = l[j * 2]! - l[h * 2]!, dy = l[j * 2 + 1]! - l[h * 2 + 1]!, r = Math.hypot(dx, dy) || 1, w = a + (b - a) * i / (m - 1); up.push(l[i * 2]! - dy / r * w, l[i * 2 + 1]! + dx / r * w); down.unshift(l[i * 2]! + dy / r * w, l[i * 2 + 1]! - dx / r * w) }
  return [...up, ...down]
}
export const within = (p: number[], x: number, y: number) => { let on = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const a = p[i + 1]!, b = p[j + 1]!; if (a > y !== b > y && x < (p[j]! - p[i]!) * (y - a) / (b - a) + p[i]!) on = !on } return on }
/** Only the parts of these lines that lie where they should. */
export function cut(runs: Runs, keep: (x: number, y: number) => boolean): Runs {
  const out: Runs = []
  for (const r of runs) { let run: number[] = [], was = keep(r[0]!, r[1]!); if (was) run.push(r[0]!, r[1]!)
    for (let i = 2; i < r.length; i += 2) { const x0 = r[i - 2]!, y0 = r[i - 1]!, x1 = r[i]!, y1 = r[i + 1]!, n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2.5)); for (let q = 1; q <= n; q++) { const x = x0 + (x1 - x0) * q / n, y = y0 + (y1 - y0) * q / n, on = keep(x, y); if (on && (!was || q === n)) run.push(x, y); else if (!on && was) { if (q > 1) run.push(x0 + (x1 - x0) * (q - 1) / n, y0 + (y1 - y0) * (q - 1) / n); if (run.length > 3) out.push(run); run = [] } was = on } }
    if (run.length > 3) out.push(run) }
  return out
}
/** A picture made from the front to the back. Whatever is already there hides what is added later. */
export function stage() {
  const solid: { p: number[]; x0: number; y0: number; x1: number; y1: number }[] = [], runs: Runs = []
  const free = (x: number, y: number) => !solid.some((s) => x > s.x0 && x < s.x1 && y > s.y0 && y < s.y1 && within(s.p, x, y))
  const hide = (p: number[]) => { const xs = p.filter((_, i) => !(i % 2)), ys = p.filter((_, i) => i % 2); solid.push({ p, x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }) }
  /** Lines first, then the shapes they fill, so a shape never hides its own lines. */
  const add = (lines: Runs, ...shapes: number[][]) => { runs.push(...cut(lines, free)); shapes.forEach(hide) }
  return { runs, add, hide, free }
}
