import { hush } from './music'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Icon } from './Icon'
import { useStore } from './store'
import { WINDOWS } from '../../shared/computer'

const SAYS = { off: 'Dictate', starting: 'Getting ready', fetching: 'Getting ready', asking: 'Allow the microphone', on: 'Listening', ending: 'Finishing' }, BARS = 7, QUIET = 60_000
/** Only one box listens at a time. */
let letGo: (() => void) | null = null
const joined = (a: string, b: string) => (a && b && !/\s$/.test(a) && !/^[\s.,;:!?]/.test(b) ? `${a} ${b}` : a + b)

/** Dictation. The button opens into moving bars, and the words appear in the box as they are spoken. The iPhone keyboard has its own microphone. */
export function Mic({ field, small, value, onChange }: { field: React.RefObject<HTMLTextAreaElement | null>; small?: boolean; value: string; onChange: (t: string) => void }) {
  const { api, act, phone } = useStore(), [now, setNow] = useState<keyof typeof SAYS>('off'), live = now !== 'off'
  const bars = useRef<HTMLSpanElement>(null), around = useRef({ before: '', after: '' }), wrote = useRef(new Set<string>()), last = useRef(''), open = useRef(false), change = useRef(onChange); change.current = onChange
  const stop = () => { setNow((n) => (n === 'off' ? n : 'ending')); void act(() => api.dictate({ on: false })) }
  const drop = () => { open.current = false; letGo = null; setNow('off'); void api.dictate({ on: false }).catch(() => {}) }
  const start = () => {
    const box = field.current; if (!box) return
    letGo?.(); letGo = () => { open.current = false; setNow('off') }; open.current = true; box.focus()
    around.current = { before: value.slice(0, box.selectionStart), after: value.slice(box.selectionEnd) }; wrote.current = new Set([value]); last.current = value; setNow('starting')
    void act(async () => { try { await api.dictate({ on: true }) } catch (e) { if (open.current) { open.current = false; letGo = null; setNow('off') } throw e } })
  }
  useEffect(() => {
    if (!live) return
    let quiet = setTimeout(stop, QUIET)
    const off = api.on((e) => {
      if (e.type !== 'heard' || !open.current) return
      const { state, text, level } = e.heard, box = field.current
      if (state === 'off') { open.current = false; letGo = null; return setNow('off') }
      if (state) setNow((n) => (n === 'ending' ? n : state))
      if (level !== undefined && bars.current) { const all = [...bars.current.children] as HTMLElement[]; all.forEach((b, i) => b.style.setProperty('--h', i < BARS - 1 ? all[i + 1]!.style.getPropertyValue('--h') || '0' : String(level))) }
      if (text === undefined || !box) return
      clearTimeout(quiet); quiet = setTimeout(stop, QUIET)
      const { before, after } = around.current, said = joined(before, text), all = joined(said, after), next = box.maxLength > 0 ? all.slice(0, box.maxLength) : all
      wrote.current.add(next); last.current = next; change.current(next)
      requestAnimationFrame(() => { box.setSelectionRange(said.length, said.length); if (!after) box.scrollTop = box.scrollHeight })
    })
    const keys = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); stop() } }
    const box = field.current
    addEventListener('keydown', keys, true); box?.addEventListener('input', drop)
    return () => { clearTimeout(quiet); off(); removeEventListener('keydown', keys, true); box?.removeEventListener('input', drop) }
  }, [live, api])
  // Typing, sending or leaving takes over from the microphone. A box that is suddenly empty was sent, even when it was empty as the listening began, so nothing heard before may come back into it.
  useLayoutEffect(() => { if (open.current && (!wrote.current.has(value) || (!value && last.current))) drop() }, [value])
  useEffect(() => { if (!live) return; hush('mic', true); return () => hush('mic', false) }, [live])
  const was = useRef(live); was.current = live
  useEffect(() => () => { if (was.current) { open.current = false; letGo = null; void api.dictate({ on: false }).catch(() => {}) } }, [api])
  if (phone || (WINDOWS && small)) return null
  if (WINDOWS) return <span className="mic mic-keys">Windows + H to speak</span>
  return (
    <button type="button" className={`mic${small ? ' small' : ''}${live ? ' live' : ''}`} data-now={now} aria-label={live ? 'Stop dictating' : 'Dictate'} aria-pressed={live} title={live ? 'Stop dictating' : 'Dictate: speak, and your words appear here'} onMouseDown={(e) => e.preventDefault()} onClick={live ? stop : start}>
      {live ? <><span ref={bars} className="bars" aria-hidden="true">{Array.from({ length: BARS }, (_, i) => <i key={i} />)}</span><span role="status">{SAYS[now]}</span><span className="halt" aria-hidden="true" /></> : <><Icon name="mic" size={15} />{!small && 'Dictate'}</>}
    </button>
  )
}
export function Told({ label, hint, value, onChange, rows = 7, later }: { label: string; hint: string; rows?: number; later?: boolean; value: string; onChange: (t: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  return <div className="told"><textarea ref={ref} autoFocus={!later} className="field" rows={rows} maxLength={6000} aria-label={label} placeholder={hint} value={value} onChange={(e) => onChange(e.target.value)} /><Mic field={ref} small value={value} onChange={onChange} /></div>
}
