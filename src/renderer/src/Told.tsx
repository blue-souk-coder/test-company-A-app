import { useRef } from 'react'
import { Icon } from './Icon'
import { useStore } from './store'

/** Hands the field over to the Mac's own dictation. The iPhone keyboard has its own microphone. */
export function Mic({ field, small }: { field: React.RefObject<HTMLTextAreaElement | null>; small?: boolean }) {
  const { api, act, phone } = useStore()
  if (phone) return null
  return <button type="button" className={small ? 'mic small' : 'mic'} aria-label="Dictate" title="Dictate: speak and your Mac types it" onMouseDown={(e) => e.preventDefault()} onClick={() => { field.current?.focus(); void act(() => api.dictate()) }}><Icon name="mic" size={15} />{!small && 'Dictate'}</button>
}
export function Told({ label, hint, value, onChange, rows = 7, later }: { label: string; hint: string; rows?: number; later?: boolean; value: string; onChange: (t: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  return <div className="told"><textarea ref={ref} autoFocus={!later} className="field" rows={rows} maxLength={6000} aria-label={label} placeholder={hint} value={value} onChange={(e) => onChange(e.target.value)} /><Mic field={ref} small /></div>
}
