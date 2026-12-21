import { useEffect, useRef, useState } from 'react'

const LINES = ['Everything your company knows.', 'Clear, current and close at hand.', 'Meet your Chief of Staff.']
const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3)

/** One contour, like a line on a survey map: an ellipse that wanders more the further out it lies. */
function trace(c: CanvasRenderingContext2D, w: number, h: number, i: number, t: number, from: number, to: number) {
  const narrow = w < 600, rx = (narrow ? w * 0.4 : Math.min(w * 0.36, 540)) + i * (narrow ? 17 : 24), ry = (narrow ? h * 0.2 : Math.min(h * 0.27, 230)) + i * (narrow ? 17 : 20)
  const wander = 7 + Math.min(i, 24) * (narrow ? 2.6 : 4.2), steps = 150
  c.beginPath()
  for (let n = 0; n <= steps; n++) {
    const a = from + ((to - from) * n) / steps
    const d = wander * (0.52 * Math.sin(2 * a + 0.7 + t * 0.11 + i * 0.03) + 0.33 * Math.sin(3 * a - 1.1 - t * 0.08 + i * 0.025) + 0.15 * Math.sin(5 * a + 2 + t * 0.06 + i * 0.02))
    const x = w / 2 + Math.cos(a) * (rx + d), y = h / 2 + Math.sin(a) * (ry + d)
    if (n) c.lineTo(x, y); else c.moveTo(x, y)
  }
  c.stroke()
}

/** The first thing anyone sees: contour lines draw outward around a clear center, and light moves across them. */
export function Intro({ onDone }: { onDone: () => void }) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const [line, setLine] = useState(still ? 2 : -1), [leaving, setLeaving] = useState(false), canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (still) return
    const t = [900, 3500, 6100].map((ms, i) => setTimeout(() => setLine(i), ms))
    return () => t.forEach(clearTimeout)
  }, [still])
  useEffect(() => {
    const el = canvas.current!, c = el.getContext('2d')!, start = performance.now()
    let frame = 0
    const draw = (now: number) => {
      const t = still ? 12 : (now - start) / 1000, w = el.clientWidth, h = el.clientHeight, dpr = Math.min(devicePixelRatio, 2)
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) { el.width = Math.round(w * dpr); el.height = Math.round(h * dpr) }
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h)
      const pass = -0.15 + 0.5 * ease(t / 7) + 0.05 * Math.sin(t * 0.22), count = Math.ceil(Math.max(w, h) / 2 / 18)
      for (let i = 0; i < count; i++) {
        const p = ease((t - 0.2 - i * 0.075) / 3)
        if (p <= 0) break
        const index = i % 5 === 0, peak = (index ? 0.95 : 0.5) * p, base = (index ? 0.2 : 0.1) * p, g = c.createLinearGradient(0, 0, w, h), at = (x: number) => Math.min(1, Math.max(0, x))
        g.addColorStop(0, `rgba(205,167,124,${base})`); g.addColorStop(at(pass - 0.22), `rgba(205,167,124,${base})`); g.addColorStop(at(pass), `rgba(238,212,178,${peak})`); g.addColorStop(at(pass + 0.3), `rgba(205,167,124,${base})`); g.addColorStop(1, `rgba(205,167,124,${base * 0.6})`)
        c.strokeStyle = g; c.lineWidth = index ? 1.3 : 0.8
        const a = -2.3 + i * 0.21
        trace(c, w, h, i, t, a, a + Math.PI * 2 * p)
      }
      if (!still) frame = requestAnimationFrame(draw)
    }
    draw(start)
    const again = () => draw(performance.now())
    if (still) addEventListener('resize', again)
    return () => { cancelAnimationFrame(frame); removeEventListener('resize', again) }
  }, [still])
  const leave = () => { if (leaving) return; setLeaving(true); setTimeout(onDone, still ? 0 : 650) }
  return (
    <div className={leaving ? 'intro leaving' : 'intro'}><div className="intro-drag" /><canvas ref={canvas} aria-hidden="true" />
      <div className="intro-words" aria-live="polite">{line >= 0 && <h1 key={line}>{LINES[line]}</h1>}</div>
      <div className="intro-foot">{line === 2 ? <button className="primary big" onClick={leave}>Get started</button> : <button className="quiet" onClick={leave}>Skip</button>}</div>
    </div>
  )
}
