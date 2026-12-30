import { steady } from './clock'
import { useEffect, useRef, useState } from 'react'
import { CHIEF } from '../../shared/chief'
import type { Look } from '../../shared/types'
import { pulse, swarm, warm, WIDE, type Move } from './field'
import { sky } from './night'
import { Seal } from './Seal'
import { glow, logo, whole, type Pen } from './Story'
import { PC, WINDOWS } from '../../shared/computer'

const clamp = (x: number) => Math.min(1, Math.max(0, x)), ease = (x: number) => { const t = clamp(x); return t * t * t * (t * (t * 6 - 15) + 10) }
const GOLD = '235,203,160', MOON = '219,229,243', BLUE = '143,180,227'
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** A company's name as an owner: Acme's, Acme Goods'. */
export const own = (name: string) => (name ? `${name}${/s$/i.test(name) ? '\u2019' : '\u2019s'}` : 'your')

/** Draws one scene after another on the same night, and says which line is being spoken. `from` picks up where another scene stopped. */
function useScene(paint: (n: Pen) => void, cues: number[], still: number, from = 0, night: (t: number) => number = () => 1) {
  const el = useRef<HTMLCanvasElement>(null), draw = useRef(paint), [at, setAt] = useState(-1); draw.current = paint
  useEffect(() => {
    warm(0); const canvas = el.current!, c = canvas.getContext('2d')!; const pace = steady(); let frame = 0, last = 0, t = from, said = -1
    const step = (now: number) => {
      frame = requestAnimationFrame(step); t = calm() ? still : t + pace(last ? now - last : 0); last = now
      const d = Math.min(devicePixelRatio, 2), w = canvas.clientWidth, h = canvas.clientHeight, tall = h > w, u = tall ? w * 0.43 : Math.min(h * 0.6, w * 0.36), dark = night(t)
      if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(h * d) }
      c.setTransform(d, 0, 0, d, 0, 0); if (dark > 0) sky(c, w, h, t + 20, 0.4, 0, 0); else c.clearRect(0, 0, w, h)
      if (dark > 0 && dark < 1) { c.save(); c.globalCompositeOperation = 'destination-in'; c.fillStyle = `rgba(0,0,0,${dark})`; c.fillRect(0, 0, w, h); c.restore() }
      c.save(); c.translate(w / 2, h * (tall ? 0.38 : 0.4)); c.scale(u, u); draw.current({ c, u, tall, w, h, t, p: t, s: 1, seat: { x: 0, y: 0, r: 0.17 } }); c.restore(); c.globalAlpha = 1
      c.save(); c.globalCompositeOperation = 'destination-out'; const g = c.createLinearGradient(0, h * 0.62, 0, h * 0.76); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.86)'); c.fillStyle = g; c.fillRect(0, h * 0.62, w, h * 0.38); c.restore()
      const cue = cues.filter((s) => t >= s).length - 1; if (cue !== said) setAt(said = cue)
    }
    step(0); return () => cancelAnimationFrame(frame)
  }, [])
  return [el, at] as const
}
const words = (at: string | number, title: string, more?: string, rest?: React.ReactNode) => <div className="story-words"><div key={at}><h1>{title}</h1>{more && <p>{more}</p>}{rest}</div></div>

// Six specialists leave the house together. As the real work gets done, the lines around them come into tune: this figure is the progress bar.
const AWAY = 1.9, LAND = 1.6, BEGIN = 3.2, SMALL = 0.94, PACE = 0.09, PARTS = [1 / 3, 2 / 3, 1], TUNED = [0.45, 0.76, 1]
const LAUNCH: Move[] = [{ at: -4, to: 'home' }, { at: AWAY + 0.4, to: 'forming', quick: 0.62 }]
type Live = { goal: number; shown: number; t: number; rang: number[]; whole: number }
/** Three pulses, one for each part that is done. Each one passes slowly, and leaves the lines a step closer to order. */
const settled = (live: Live, t: number) => calm() ? TUNED[PARTS.filter((p) => live.shown >= p).length - 1] ?? 0 : live.rang.reduce((o, x, i) => o + (TUNED[i]! - (TUNED[i - 1] ?? 0)) * ease((t - x - 0.15) / 2.6), 0)
/** The picture never runs ahead of the work. It only takes its time catching up, so each part can be seen. */
function advance(live: Live, t: number) {
  const dt = t - live.t, before = live.shown; live.t = t
  live.shown = calm() ? live.goal : t < BEGIN ? 0 : Math.max(before, Math.min(live.goal, before + dt * PACE))
  if (PARTS.some((p) => before < p && live.shown >= p)) live.rang.push(t)
  if (live.shown >= 1 && live.whole === Infinity) live.whole = calm() ? t - 9 : t
}
function launching(pen: Pen, live: Live) {
  const { c, t, tall } = pen; advance(live, t); c.save(); c.translate(0, -0.03 * (1 - SMALL)); c.scale(SMALL, SMALL); const u = pen.u * SMALL, n = { ...pen, u }, view = { c, u, tall, t, order: settled(live, t) }, since = t - live.whole, R = WIDE(tall)
  swarm(view, LAUNCH, ease(t / 1) * (0.8 - 0.2 * ease((since - 1.4) / 2.4)), undefined, 0.24 * (1 - ease((t - AWAY - 0.4) / 1)))
  if (since > 2) whole({ ...n, p: since - 2, s: ease((since - 2) / 1.4) }, true)
  const house = 1 - ease((t - AWAY - 0.5) / 1.1); if (house > 0) { c.save(); const k = 0.4 * (0.9 + 0.1 * ease(t / 1)) * (1 + 0.05 * Math.exp(-(((t - AWAY) / 0.22) ** 2))); c.scale(k, k); c.translate(0, -0.045); logo({ ...n, u: u * k, p: 9, s: house * ease(t / 0.8) }); c.restore(); c.globalAlpha = 1 }
  pulse(view, t - 0.1, 0.5); pulse(view, t - AWAY, 1); for (const x of live.rang) pulse(view, (t - x) * 0.6, 0.8, 0, -0.03, 4)
  // Each light goes out along a curve, then keeps circling while there is work to do
  const gone = 1 - ease((since - 0.6) / 1.8); if (gone > 0.01) for (let i = 0; i < 6; i++) {
    const start = AWAY + i * 0.12, on = (q: number) => { const k = ease((q - start) / LAND), a = i / 6 * Math.PI * 2 - Math.PI / 2 - (1 - k) * 1.5 + Math.max(0, q - start) * 0.13, r = R * 0.62 * k * (1 + 0.03 * Math.sin(q * 1.1 + i * 2)); return [Math.cos(a) * r, Math.sin(a) * r - 0.03] as const }
    if (t < start) continue; c.lineCap = 'round'; for (let q = 0; q < 20; q++) { const [ax, ay] = on(t - q * 0.035), [bx, by] = on(t - (q + 1) * 0.035); c.strokeStyle = `rgba(${GOLD},${(1 - q / 20) ** 1.7 * 0.55 * gone})`; c.lineWidth = (1.6 - q * 0.05) / u; c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke() } c.lineCap = 'butt'
    const [x, y] = on(t); glow(n, x, y, 0.045, '255,233,198', 0.6 * gone); c.fillStyle = `rgba(255,246,230,${gone})`; c.beginPath(); c.arc(x, y, 0.0065, 0, 7); c.fill()
  }
  c.restore()
}
export type Work = { goal: number; fresh: boolean; tools: number; failed: string | null; notes: string[]; importing: boolean; /** Setting up a whole organization: its people take the place of the tools. */ team?: string }
export function Launch({ work, onRetry, onBack, onDone }: { work: Work; onRetry: () => void; onBack: () => void; onDone: () => void }) {
  const live = useRef<Live>({ goal: 0, shown: 0, t: 0, rang: [], whole: Infinity }), [part, setPart] = useState(0), [leaving, setLeaving] = useState(false), left = useRef(false); live.current.goal = work.goal
  const [el, at] = useScene((n) => { launching(n, live.current); const l = live.current, now = l.shown >= 1 && n.t - l.whole > 2.2 ? 3 : l.shown >= PARTS[1]! ? 2 : l.shown >= PARTS[0]! ? 1 : 0; if (now !== part) setPart(now) }, [0.4, BEGIN], 9)
  const leave = () => { if (left.current) return; left.current = true; setLeaving(true); setTimeout(onDone, calm() ? 0 : 650) }
  const built = <ul className="built" role="progressbar" aria-label="Building your Knowledge Base" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(work.goal * 100)}>{['GitHub', `This ${PC}`, work.team ? 'Your people' : 'Your tools'].map((x, i) => <li key={x} className={part > i ? 'done' : part === i ? 'now' : ''}>{x}</li>)}</ul>
  const says = [
    work.team ? [work.fresh ? 'Creating your company\u2019s Knowledge Base on GitHub.' : 'Setting up your company\u2019s Knowledge Base on GitHub.', 'One place for everyone\u2019s work, with its history.'] : [work.fresh ? 'Creating your repository on GitHub.' : 'Opening your repository on GitHub.', 'Where your work is kept safe, with its history.'],
    [`Making your copy on this ${PC}.`, 'It stays up to date by itself from now on.'],
    work.team ? ['Bringing your people in.', 'The team chat first, then an invitation for each person.'] : work.tools ? ['Connecting your tools.', 'Each one is checked, and only ever read.'] : ['Bringing it into tune.', 'No tools yet. You can add them any time in Settings.']
  ][Math.min(part, 2)]!
  return <div className={leaving ? 'story launch leaving' : 'story launch'}><canvas ref={el} aria-hidden="true" /><div role="status">
    {work.failed !== null ? words('failed', 'That did not finish.', work.failed || 'Something stopped it. Nothing was lost.', <div className="launch-next"><button className="quiet" onClick={onBack}>Go back</button><button className="primary big" autoFocus onClick={onRetry}>Try again</button></div>)
      : at === 0 ? words('out', `Six specialists set out for ${CHIEF.name}.`, 'They build your Knowledge Base, one part at a time.')
        : at === 1 && part < 3 ? <>{words(part, says[0]!, says[1])}{built}</>
          : at === 1 && words('ready', work.team ? `${work.team} is ready.` : 'Your Knowledge Base is ready.', work.team ? 'Next, the ID your people use to join.' : work.importing ? 'Your history is being read now. You approve what is kept.' : 'Next, let\u2019s set up how you work with it.', <>{work.notes.map((x) => <p key={x} className="fine">{x}</p>)}<button className="primary big" autoFocus onClick={leave}>{work.team ? 'See your Organization ID' : 'Set up my experience'}</button></>)}</div></div>
}

// The last movement: the workspaces gather around the Chief of Staff, everyone takes their place, and the figure dissolves into the app.
const ARRIVE: Move[] = [{ at: -4, to: 'figure' }, { at: 0.3, to: 'home', quick: 1.2 }], GO = 2.8, OVER = 5.5
function arriving(n: Pen) {
  const { c, u, t, tall } = n, view = { c, u, tall, t }, out = ease((t - GO) / 1.5), away = ease((t - GO - 1.4) / 3)
  glow(n, 0, -0.03, 0.9, BLUE, 0.2 * (1 - out)); c.save(); c.scale(1 + away * 0.8, 1 + away * 0.8); swarm(view, ARRIVE, 0.62 * ease(t / 0.9) * (1 - ease((t - GO - 1.4) / 2.8)), undefined, 0.2 * ease(t / 1.2) * (1 - out)); c.restore()
  pulse(view, t - 0.3, 0.8); pulse(view, t - GO, 0.9); pulse(view, t - OVER + 0.1, 0.7)
  if (out < 1) { c.lineWidth = 1 / u; for (let i = 0; i < 90 * ease(t / 1.4); i++) { const a = i / 90 * Math.PI * 2 - Math.PI / 2; c.strokeStyle = `rgba(${i % 10 ? MOON : GOLD},${(i % 10 ? 0.35 : 0.8) * (1 - out)})`; c.beginPath(); c.moveTo(Math.cos(a) * 0.175, Math.sin(a) * 0.175 - 0.03); c.lineTo(Math.cos(a) * 0.187, Math.sin(a) * 0.187 - 0.03); c.stroke() } }
}
/** Set as the app opens underneath, so the last of the lines can clear over it. */
export const landing = { on: false, title: '', more: '' }
export function Landing({ onDone }: { onDone: () => void }) {
  const [el] = useScene(arriving, [], OVER + 9, OVER, () => 0)
  useEffect(() => { const f = setTimeout(() => { landing.on = false; onDone() }, calm() ? 400 : 2000); return () => clearTimeout(f) }, [])
  return <div className="landing-over" aria-hidden="true"><canvas ref={el} />{words(1, landing.title, landing.more)}</div>
}
export function Arrive({ chief, spaces, name, company, onDone }: { chief: Look; spaces: { id: string; look: Look; name: string }[]; name: string; company: string; onDone: () => void }) {
  const [el, at] = useScene(arriving, [0.3, GO, OVER], OVER + 0.1, 0, (t) => 1 - ease((t - GO - 0.6) / 1.5)), [view, setView] = useState({ w: innerWidth, h: innerHeight }), done = useRef(false), [here, setHere] = useState(false)
  useEffect(() => { const on = () => setView({ w: innerWidth, h: innerHeight }); addEventListener('resize', on); const f = setTimeout(() => setHere(true), 400); return () => { removeEventListener('resize', on); clearTimeout(f) } }, [])
  const title = `Welcome to ${own(company)} Knowledge Base.`, more = `Let\u2019s win back your time${name ? `, ${name}` : ''}.`
  useEffect(() => { if (at < 2 || done.current) return; done.current = true; const f = setTimeout(() => { Object.assign(landing, { on: true, title, more }); onDone() }, calm() ? 2200 : 0); return () => clearTimeout(f) }, [at])
  const u = Math.min(view.h * 0.6, view.w * 0.36), cx = view.w / 2, cy = view.h * 0.4 - u * 0.03, home = at >= 1
  // Where the menu keeps them, so the app opens with everyone already in place
  const up = WINDOWS ? 14 : 0 // With no window buttons above it, the menu starts that much higher there
  const chiefAt = home ? { left: 43, top: 94 - up, scale: 46 / 104 } : { left: cx, top: cy, scale: 1 }
  return <div className={home ? 'story launch arrive home' : 'story launch arrive'}><canvas ref={el} aria-hidden="true" />
    <div className="flying" style={{ ...chiefAt, scale: String(chiefAt.scale) }}><Seal look={chief} size={104} /></div>
    {spaces.map((w, i) => { const a = -Math.PI / 2 + (i + 0.5) / spaces.length * Math.PI * 2, r = u * 0.42; return <div key={w.id} className={here ? 'flying' : 'flying hidden'} style={{ left: home ? 43 : cx + Math.cos(a) * r * 1.25, top: home ? 161 - up + i * 54 : cy + Math.sin(a) * r, scale: home ? String(38 / 64) : '1', transitionDelay: `${home ? i * 0.06 : 0.1 + i * 0.12}s` }}><Seal look={w.look} size={64} /></div> })}
    {at === 0 && words(0, spaces.length ? 'Shaped around you.' : 'Everything in its place.', spaces.length ? `${spaces.length === 1 ? 'One workspace' : `${['', '', 'Two', 'Three', 'Four', 'Five', 'Six'][spaces.length] ?? spaces.length} workspaces`}, made for the way you work.` : undefined)}
    {at >= 1 && words(1, title, more)}</div>
}
