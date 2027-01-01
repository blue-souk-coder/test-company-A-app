import { steady } from './clock'
import { useEffect, useRef, useState } from 'react'
import type { Look } from '../../shared/types'
import { home, sky as night } from './night'
import { loop, ready as prepare, stop } from './music'
import { Icon } from './Icon'
import { Story } from './Story'
import { coast } from './terrain'

const LINES = ['Everything a business knows.', 'Always at your fingertips.', 'Welcome to the Knowledge\u00a0Base.']
/** Three lines of words, and last the way on, once the stars have found their places. */
const CUES = [1, 4, 7, 11.5], WARM = [0.8, 3, 5, 6.8, 7.7, 8.6, 9.8, 14]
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

export function flat(el: HTMLCanvasElement): (t: number) => void {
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

/** A still page before anything moves, so the opening starts when the person is ready. */
function Cover({ onOpen }: { onOpen: () => void }) {
  const back = useRef<HTMLCanvasElement>(null), mark = useRef<HTMLCanvasElement>(null), [gone, setGone] = useState(false)
  useEffect(() => {
    const draw = () => {
      const d = Math.min(devicePixelRatio, 2), fit = (el: HTMLCanvasElement) => { el.width = el.clientWidth * d; el.height = el.clientHeight * d; return el.getContext('2d')! }
      const b = fit(back.current!); b.scale(d, d); night(b, back.current!.clientWidth, back.current!.clientHeight, 4, 0.4)
      const m = fit(mark.current!), z = mark.current!.width / 640; m.scale(z, z); m.translate(-192, -195); home(m, 1)
    }
    draw(); addEventListener('resize', draw); return () => removeEventListener('resize', draw)
  }, [])
  return <div className={gone ? 'cover gone' : 'cover'}><canvas ref={back} aria-hidden="true" /><div className="cover-in"><canvas ref={mark} aria-hidden="true" /><h1>Knowledge Base</h1><button className="primary big" autoFocus disabled={gone} onClick={() => { setGone(true); setTimeout(onOpen, 900) }}>Open</button></div></div>
}

/** In the corner of the opening, from its first screen on. */
const SoundButton = ({ on, set }: { on: boolean; set: (on: boolean) => void }) => <button className="sound-button" aria-label="Music" aria-pressed={on} title={on ? 'Turn the music off' : 'Turn the music on'} onClick={() => set(!on)}><Icon name={on ? 'sound' : 'mute'} /></button>

/** The first thing anyone sees: a contour map that rises into mountains, an ocean and a night sky. */
export function Intro({ onDone, look, setup, again, music }: { /** Left out on the iPhone, which stays silent. */ music?: { on: boolean; set: (on: boolean) => void }; onDone: () => void; look: Look; setup?: boolean; /** Watched once more, from Settings. It plays by itself, and can be left at any moment. */ again?: boolean }) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const [line, setLine] = useState(still ? 3 : -1), [story, setStory] = useState(false), [leaving, setLeaving] = useState(false), land = useRef<HTMLCanvasElement>(null), sky = useRef<HTMLCanvasElement>(null), rest = useRef(0), [ready, setReady] = useState(still), over = useRef<HTMLCanvasElement>(null), [cover, setCover] = useState(!!setup), wait = useRef(!!setup)
  useEffect(() => {
    const paint = coast(land.current!, sky.current!, over.current!) ?? flat(sky.current!)
    const pace = steady(); let frame = 0, t = 0, last = 0, said = -1, warm = 0, seen = 0, late = false
    // A computer that cannot keep up is not made to wait: ten seconds behind, the opening goes to its end
    const watch = setInterval(() => { if (still || document.hidden || wait.current) return; if (++seen > CUES.at(-1)! + 10) { late = true; if (said < 3) setLine(said = 3); clearInterval(watch) } }, 1000)
    // Every effect is drawn once, unseen, before the clock starts, so the graphics card has it ready when its moment comes
    const draw = (now: number) => {
      if (still) { setLine(3); return paint(14) } // Also when motion is switched off halfway
      frame = requestAnimationFrame(draw)
      if (warm < WARM.length) { paint(WARM[warm++]!); if (warm === WARM.length) { paint(0); setReady(true) } return }
      if (wait.current) { last = 0; return }
      // One clock for the words and the picture. After a pause it carries on from where it was instead of jumping ahead.
      t = Math.max(late ? CUES.at(-1)! : 0, t + pace(last ? now - last : 0)); last = now
      paint(t)
      const next = CUES.filter((at) => t >= at).length - 1
      if (next !== said) setLine(said = next)
      if (rest.current) cancelAnimationFrame(frame)
    }
    draw(0)
    const again = () => draw(0)
    if (still) addEventListener('resize', again)
    return () => { clearInterval(watch); cancelAnimationFrame(frame); removeEventListener('resize', again) }
  }, [still])
  useEffect(() => { if (!again || still || line !== 3 || story) return; const t = setTimeout(tell, 2600); return () => clearTimeout(t) }, [again, still, line, story])
  useEffect(() => { if (!again) return; const key = (e: KeyboardEvent) => { if (e.key === 'Escape') leave() }; addEventListener('keydown', key); return () => removeEventListener('keydown', key) })
  // It begins when the opening does. The story takes it from there, and hands it back at the end
  const plays = !!music?.on; useEffect(() => { if (!plays) return stop(0.6); prepare(); if (!cover && !story) loop('bed') }, [plays, cover, story]); useEffect(() => { if (leaving && plays) stop(2) }, [leaving, plays])
  const tell = () => { rest.current = 1; setStory(true) } // The scene holds still underneath
  const leave = () => { if (leaving) return; if (setup) return onDone(); setLeaving(true); setTimeout(onDone, still ? 0 : 650) } // Setup carries on from the very same picture
  return (
    <div className={`intro${ready ? '' : ' unseen'}${story ? ' telling' : ''}${leaving ? ' leaving' : ''}`}>{music && <SoundButton {...music} />}{cover && <Cover onOpen={() => { wait.current = false; setCover(false) }} />}<div className="intro-drag" /><canvas ref={sky} aria-hidden="true" /><canvas ref={land} aria-hidden="true" /><canvas ref={over} aria-hidden="true" />
      {story ? <Story music={plays} look={look} setup={setup} again={again} onDone={leave} /> : <><div className="intro-words" aria-live="polite">{line >= 0 && <div key={Math.min(line, 2)}><h1>{LINES[Math.min(line, 2)]!.slice(0, -1)}<span className="stop">.</span></h1></div>}</div>
          <div className="intro-foot">{again ? <><button className="exit" onClick={leave}>Exit</button>{still && <button className="primary big" onClick={tell}>Continue</button>}</> : line === 3 && <button className="primary big" onClick={tell}>Continue</button>}</div></>}
    </div>
  )
}
