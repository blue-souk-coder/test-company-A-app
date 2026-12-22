import { useEffect, useRef, useState } from 'react'

/** Lets words arrive at a steady, readable pace, however unevenly they come in. Speeds up when it falls behind. */
export function useReveal(text: string, on: boolean, tick?: () => void): { shown: string; busy: boolean } {
  const [n, setN] = useState(on ? 0 : text.length), at = useRef(n), goal = useRef(text)
  goal.current = text
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  useEffect(() => {
    if (!on || still) { at.current = goal.current.length; setN(at.current); return }
    let frame = 0, last = performance.now(), painted = 0
    const step = (now: number) => {
      frame = requestAnimationFrame(step)
      const left = goal.current.length - at.current, dt = Math.min(now - last, 60) / 1000; last = now
      if (left <= 0) return
      at.current = Math.min(goal.current.length, at.current + Math.max(70, left * 2.2) * dt)
      if (now - painted > 32 || at.current >= goal.current.length) { painted = now; let to = Math.floor(at.current); while (to < goal.current.length && /\S/.test(goal.current[to]!) && to - at.current < 14) to++; setN(to); tick?.() }
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [on, still])
  return { shown: text.slice(0, n), busy: on && !still && n < text.length }
}

const LINES = ['Reading the question', 'Finding the right pages', 'Putting it together', 'Checking the details', 'Choosing the words']
/** A small living map while the answer is on its way: contours that drift, and a light that travels them. */
export function Working({ said }: { said?: string }) {
  const [n, setN] = useState(0)
  useEffect(() => { if (said) return; const t = setInterval(() => setN((x) => (x + 1) % LINES.length), 2800); return () => clearInterval(t) }, [said])
  const text = said ?? LINES[n]!
  return <div className="working" role="status"><svg className="survey" width="38" height="38" viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <path d="M24 5c10-1 19 7 19 18S35 43 24 43 5 35 5 24 13 6 24 5z" /><path d="M25 11c7-1 12 5 12 12s-6 13-13 13-13-5-13-12S17 12 25 11z" /><path d="M24 17c4 0 7 3 7 7s-3 7-7 6-7-3-6-7 2-6 6-6z" /><circle className="peak" cx="24" cy="24" r="2.200" /><g className="walker"><circle cx="24" cy="5" r="2" /></g></svg><span key={text}>{text}</span></div>
}
