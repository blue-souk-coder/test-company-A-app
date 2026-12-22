import { useEffect, useRef } from 'react'

/** Sand on a sounding plate. It gathers when work is taken up, and settles when the work is kept. */
const TAU = Math.PI * 2, clamp = (x: number) => Math.min(1, Math.max(0, x)), ease = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t) }, still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
export const rand = (i: number, k: number) => { let h = Math.imul(i + 1, 0x9E3779B1) ^ Math.imul(k + 7, 0x85EBCA6B); h = Math.imul(h ^ (h >>> 15), 0x2C1B3C6D); h = Math.imul(h ^ (h >>> 12), 0x297A2D39); return ((h ^ (h >>> 15)) >>> 0) / 4294967296 }
/** Real sand is uneven: most grains lie close to the line, some a little off, and a few stray. */
const stray = (t: number, k: number) => (rand(t, k) + rand(t, k + 1) + rand(t, k + 2) - 1.5) * (rand(t, 40) > 0.91 ? 0.17 : 0.024)
/** A square plate held at its center: a cross, with an arc at the middle of each side. The lines are where this plate stands still. */
export function cross(count: number): Float32Array {
  const at = new Float32Array(count * 2), f = (x: number, y: number) => { const u = Math.cos(Math.PI * x), v = Math.cos(Math.PI * y); return (v - u) * (2 * u * v + 1) + 0.05 }
  for (let i = 0, t = 0; i < count && t < count * 300; t++) { const x = rand(t, 1) * 2 - 1, y = rand(t, 2) * 2 - 1, g = Math.hypot(f(x + 0.01, y) - f(x - 0.01, y), f(x, y + 0.01) - f(x, y - 0.01)) / 0.02; if (Math.abs(f(x, y)) > 0.012 * Math.max(0.6, g)) continue; at[i * 2] = x + stray(t, 20); at[i * 2 + 1] = y + stray(t, 30); i++ }
  return at
}
/** The same plate sounding higher: a circle in each corner, and a diamond whose points open toward the sides. */
const BEND = [[1, 0.21], [0.78, 0.2], [0.57, 0.13], [0.34, 0.34], [0.13, 0.57], [0.2, 0.78], [0.21, 1]] as const
export function circles(count: number): Float32Array {
  const at = new Float32Array(count * 2)
  for (let i = 0; i < count; i++) {
    const part = rand(i, 1), sx = rand(i, 2) < 0.5 ? -1 : 1, sy = rand(i, 3) < 0.5 ? -1 : 1, thick = rand(i, 4); let x: number, y: number
    if (part < 0.03) { const a = thick * TAU, r = rand(i, 5) < 0.5 ? 0.012 : 0.045; x = Math.cos(a) * r; y = Math.sin(a) * r }
    else if (part < 0.5) { const a = (thick + 0.045 * Math.sin(thick * TAU * 2 + sx + 2 * sy)) * TAU; x = 0.72 + Math.cos(a) * 0.265 + stray(i, 20); y = 0.72 + Math.sin(a) * 0.265 + stray(i, 30) }
    else { const u = (thick + 0.03 * Math.sin(thick * TAU * 2 + sx)) * 6, n = Math.min(5, Math.max(0, Math.floor(u))), k = Math.min(1, Math.max(0, u - n)), q = (j: number, c: 0 | 1) => BEND[Math.min(6, Math.max(0, j))]![c], bow = (c: 0 | 1) => { const a = q(n - 1, c), b = q(n, c), d = q(n + 1, c), e = q(n + 2, c); return 0.5 * (2 * b + (d - a) * k + (2 * a - 5 * b + 4 * d - e) * k * k + (3 * b - a - 3 * d + e) * k * k * k) }; x = bow(0) + stray(i, 20); y = bow(1) + stray(i, 30) }
    at[i * 2] = x * sx; at[i * 2 + 1] = y * sy
  }
  return at
}
const ring = (count: number) => { const at = new Float32Array(count * 2); for (let i = 0; i < count; i++) { const a = rand(i, 6) * TAU, r = 0.44 + (rand(i, 7) - 0.5) * 0.035; at[i * 2] = Math.cos(a) * r; at[i * 2 + 1] = Math.sin(a) * r } return at }
const color = (name: string, at: Element = document.documentElement) => getComputedStyle(at).getPropertyValue(name).trim() || '#8FB4E3'
function fit(c: HTMLCanvasElement, w: number, h: number) { const d = Math.min(2, devicePixelRatio || 1); c.width = w * d; c.height = h * d; const g = c.getContext('2d')!; g.scale(d, d); return g }

/** Takes the card as it looks now. Calling what comes back sounds a pulse, turns the card to sand, and carries it up into Commit. */
export function lift(card: HTMLElement): () => void {
  const from = card.getBoundingClientRect(), copy = card.cloneNode(true) as HTMLElement
  Object.assign(copy.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` }); copy.classList.add('to-sand'); copy.inert = true; copy.setAttribute('aria-hidden', 'true')
  return () => deposit(from, copy)
}
function deposit(from: DOMRect, copy: HTMLElement) {
  const goal = document.querySelector<HTMLElement>('[data-tour=commit]') ?? document.querySelector<HTMLElement>('[data-tour=waiting]'); if (!goal) return
  const land = () => { goal.classList.remove('took'); void goal.offsetWidth; goal.classList.add('took'); setTimeout(() => goal.classList.remove('took'), 1300) }
  if (still()) return land()
  const w = innerWidth, h = innerHeight, c = document.createElement('canvas'), g = fit(c, w, h), N = 3000, figure = cross(N), tone = color('--sand'), sand = color('--sand-lit'), to = goal.getBoundingClientRect(), ex = to.left + 20, ey = to.top + to.height / 2, cx = from.left + from.width / 2, cy = Math.min(h - 120, Math.max(130, from.top + from.height / 2)), R = 86, ALL = 2600, start = performance.now()
  c.className = 'pulse-air'; c.setAttribute('aria-hidden', 'true'); document.body.append(copy, c); setTimeout(() => copy.remove(), 700); let landed = false
  const bx = (cx + ex) / 2 + (ex - cx) * 0.1, by = Math.min(cy, ey) - 40
  const draw = (now: number) => {
    const t = Math.max(0, now - start) / ALL; g.clearRect(0, 0, w, h); if (t >= 1) return c.remove()
    g.strokeStyle = tone; g.lineWidth = 1.2
    for (const d of [0, 0.1, 0.2]) { const p = (t - d) / 0.4; if (p > 0 && p < 1) { g.globalAlpha = 0.42 * (1 - p) ** 2; g.beginPath(); g.arc(cx, cy, 30 + ease(p) * 170, 0, TAU); g.stroke() } }
    const gather = ease((t - 0.14) / 0.28), small = 1 - 0.62 * ease((t - 0.4) / 0.16), hum = Math.sin(t * 90) * 1.6 * (1 - gather)
    for (let i = 0; i < N; i++) {
      const sx = from.left + rand(i, 8) * from.width, sy = from.top + rand(i, 9) * from.height, fx = cx + figure[i * 2]! * R * small, fy = cy + figure[i * 2 + 1]! * R * small
      const swept = clamp((t - rand(i, 8) * 0.2) / 0.05); if (i % (N / 2) === 0) g.fillStyle = i ? tone : sand; if (!swept) continue // The card turns to sand from left to right
      let x = sx + (fx - sx) * gather + hum, y = sy + (fy - sy) * gather + hum, a = (0.5 + 0.35 * gather) * swept
      const p = ease((t - 0.5 - rand(i, 10) * 0.13) / 0.33); if (p > 0) { const q = 1 - p, wide = (1 - p) * Math.sin(p * Math.PI) * 26 * (rand(i, 11) - 0.5); x = q * q * x + 2 * q * p * bx + p * p * ex + wide; y = q * q * y + 2 * q * p * by + p * p * ey + wide; a *= p > 0.94 ? (1 - p) / 0.06 : 1 }
      g.globalAlpha = a; g.fillRect(x, y, 1.4, 1.4)
    }
    if (t > 0.78 && !landed) { landed = true; land() }
    requestAnimationFrame(draw)
  }
  requestAnimationFrame(draw)
}

const SHAPES = [circles, cross]
/** The plate itself, wherever the app is at work: it moves between the two figures, and comes to rest as a ring when the work is done. */
export function Plate({ size = 300, grains = 6000, done = false, still: rest = false }: { size?: number; grains?: number; done?: boolean; /** Settles into its first figure and stays there. */ still?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null), end = useRef(0)
  useEffect(() => { if (done) end.current = performance.now() }, [done])
  useEffect(() => {
    const c = ref.current!, S = size, N = grains, half = S * 0.44, dot = S > 200 ? 1.3 : S > 80 ? 1.1 : 0.8, g = fit(c, S, S), shapes = SHAPES.map((f) => f(N)), ringed = ring(N), at = new Float32Array(N * 2).map((_, i) => (rand(i, 12) - 0.5) * 2.2), begun = performance.now(), quiet = still(); let id = 0
    let main = '', lit = '', green = ''; const paint = () => { main = color('--sand', c); lit = color('--sand-lit', c); green = color('--ready', c) }
    const draw = (now: number) => {
      if (!main) paint()
      const since = Math.max(0, now - begun) / 1000 /* the first frame can carry a time from just before this began */, over = end.current ? (now - end.current) / 1000 : -1, goal = over >= 0 ? ringed : shapes[rest ? 0 : Math.floor(since / 1.7) % shapes.length]!, beat = rest || over >= 0 ? 0 : Math.exp(-(since % 1.7) * 4)
      g.clearRect(0, 0, S, S); g.save(); g.translate(S / 2, S / 2)
      if (over >= 0) for (const d of [0, 0.16, 0.34]) { const p = (over - d) / 1.3; if (p > 0 && p < 1) { g.globalAlpha = 0.5 * (1 - p) ** 2; g.strokeStyle = green; g.lineWidth = 1.4; g.beginPath(); g.arc(0, 0, 58 + ease(p) * 86, 0, TAU); g.stroke() } }
      const pull = quiet ? 1 : over >= 0 ? 0.12 : 0.085
      for (let i = 0; i < N * 2; i += 2) { if (i % N === 0) g.fillStyle = over >= 0 ? green : i ? main : lit; const k = pull * (0.6 + 0.8 * rand(i, 13)); at[i] = at[i]! + (goal[i]! - at[i]!) * k; at[i + 1] = at[i + 1]! + (goal[i + 1]! - at[i + 1]!) * k; const lift = 1 + beat * 0.07; g.globalAlpha = 0.35 + 0.55 * rand(i, 14); g.fillRect(at[i]! * half * lift, at[i + 1]! * half * lift, dot, dot) }
      g.restore(); id = !rest || since < 3 ? requestAnimationFrame(draw) : 0
    }
    // A new color or theme shows at once, even on a plate that has come to rest
    const changed = new MutationObserver(() => { main = ''; if (!id) id = requestAnimationFrame(draw) }); changed.observe(document.documentElement, { attributeFilter: ['data-theme', 'data-sand', 'data-ground'] })
    id = requestAnimationFrame(draw); return () => { cancelAnimationFrame(id); changed.disconnect() }
  }, [])
  return <canvas ref={ref} className="sand" style={{ width: size, height: size }} aria-hidden="true" />
}
/** Sounds for as long as the commit is really being sent, then comes to rest around a check. */
export function Sounding({ done, title, doing }: { done: boolean; title: string; doing?: string }) {
  return <div className={done ? 'sounding done' : 'sounding'} role="status"><div className="plate"><Plate done={done} />{done && <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M13 25l8 8 15-17" /></svg>}</div><h2>{done ? 'Committed' : 'Committing'}</h2><p>{done ? title : doing ?? 'Sending it to your Knowledge Base'}</p></div>
}
