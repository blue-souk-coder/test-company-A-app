import { useEffect, useRef, useState } from 'react'
import type { Look } from '../../shared/types'
import { Seal } from './Seal'
import { coast } from './terrain'

const LINES = ['Everything your company knows.', 'Clear, current and close at hand.', 'Welcome to Knowledge Base.']
const DOES = [['Ask anything', 'Answers come from your company\'s own pages, with links to the source.'], ['Hand over the work', 'Describe a task and get a finished draft. Nothing is saved until you approve it.'], ['Stay ahead', 'A brief waits for you each morning: what happened, what is urgent and what is next.'], ['Work as one company', 'What anyone saves reaches everyone within about a minute.']] as const
const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3)

/** Without 3D graphics, the opening stays a flat map. One contour, like a line on a survey map: an ellipse that wanders more the further out it lies. */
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

function flat(el: HTMLCanvasElement): (t: number) => void {
  const c = el.getContext('2d')!
  return (t) => {
    const w = el.clientWidth, h = el.clientHeight, dpr = Math.min(devicePixelRatio, 2)
    if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) { el.width = Math.round(w * dpr); el.height = Math.round(h * dpr) }
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h)
    for (let i = 0; i < Math.ceil(Math.max(w, h) / 2 / 18); i++) {
      const p = ease((t - 0.2 - i * 0.075) / 3), a = -2.3 + i * 0.21
      if (p <= 0) break
      c.strokeStyle = `rgba(222,190,150,${(i % 5 ? 0.22 : 0.5) * p})`; c.lineWidth = i % 5 ? 0.8 : 1.3
      trace(c, w, h, i, t, a, a + Math.PI * 2 * p)
    }
  }
}

/** The first thing anyone sees: a contour map that rises into mountains, an ocean and a night sky. */
export function Intro({ onDone, look }: { onDone: () => void; look: Look }) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const [line, setLine] = useState(still ? 2 : -1), [meet, setMeet] = useState(false), [leaving, setLeaving] = useState(false), land = useRef<HTMLCanvasElement>(null), sky = useRef<HTMLCanvasElement>(null), over = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (still) return
    const t = [1000, 4000, 7000].map((ms, i) => setTimeout(() => setLine(i), ms))
    return () => t.forEach(clearTimeout)
  }, [still])
  useEffect(() => {
    const paint = coast(land.current!, sky.current!, over.current!) ?? flat(sky.current!), start = performance.now()
    let frame = 0
    const draw = (now: number) => { paint(still ? 14 : Math.max(0, now - start) / 1000); if (!still) frame = requestAnimationFrame(draw) }
    draw(start)
    const again = () => draw(performance.now())
    if (still) addEventListener('resize', again)
    return () => { cancelAnimationFrame(frame); removeEventListener('resize', again) }
  }, [still])
  const leave = () => { if (leaving) return; setLeaving(true); setTimeout(onDone, still ? 0 : 650) }
  return (
    <div className={`intro${meet ? ' meeting' : ''}${leaving ? ' leaving' : ''}`}><div className="intro-drag" /><canvas ref={sky} aria-hidden="true" /><canvas ref={land} aria-hidden="true" /><canvas ref={over} aria-hidden="true" />
      {meet ? <div className="meet"><Seal look={look} size={104} /><h1>Meet your Chief of Staff</h1><p className="meet-lead">One place to ask, and one assistant who knows your whole company.</p>
        <ul>{DOES.map(([title, text]) => <li key={title}><strong>{title}</strong><span>{text}</span></li>)}</ul><button className="primary big" autoFocus onClick={leave}>Get started</button></div>
        : <><div className="intro-words" aria-live="polite">{line >= 0 && <div key={line}><h1>{LINES[line]!.slice(0, -1)}<span className="stop">.</span></h1></div>}</div>
          <div className="intro-foot">{line === 2 ? <button className="primary big" onClick={() => setMeet(true)}>Continue</button> : <button className="quiet" onClick={() => setMeet(true)}>Skip</button>}</div></>}
    </div>
  )
}
