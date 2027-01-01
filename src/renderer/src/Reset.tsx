import { useEffect, useRef, useState } from 'react'
import { CHIEF } from '../../shared/chief'
import { PC, WINDOWS } from '../../shared/computer'
import { RESET_WORD, type ResetView } from '../../shared/reset'
import { holding } from './Care'
import { IconButton } from './Icon'
import { useStore } from './store'

export const startAgain = () => void dispatchEvent(new CustomEvent('start-again'))

/** Words typed in this window and never sent. They live here and nowhere else. */
function typed(): { where: string; text: string }[] {
  const out: { where: string; text: string }[] = [], get = (k: string) => { try { return localStorage.getItem(k) ?? '' } catch { return '' } }
  if (get('unsent').trim()) out.push({ where: `Message to ${CHIEF.name}, not sent`, text: get('unsent') })
  try { for (const [, text] of JSON.parse(get('unsent-team') || '[]') as [string, string][]) if (text?.trim()) out.push({ where: 'Team chat, not sent', text }) } catch { /* unreadable, so there is nothing to keep */ }
  for (const k of ['broken', 'idea', 'think', 'request', 'crash']) if (get(`telling-${k}`).trim()) out.push({ where: 'Feedback, not sent', text: get(`telling-${k}`) })
  return out
}

/** Starting again on this computer. It shows what goes, offers a copy to keep, and waits for a typed word. */
export function Reset() {
  const { s, api, act } = useStore(), [open, setOpen] = useState(false), [v, setV] = useState<ResetView | null>(null), [word, setWord] = useState(''), [copy, setCopy] = useState(false), [saved, setSaved] = useState(''), [busy, setBusy] = useState(false), box = useRef<HTMLFormElement>(null), asked = !!s.care?.reset, on = open || asked, words = on ? typed() : []
  useEffect(() => { const f = () => setOpen(true); addEventListener('start-again', f); return () => removeEventListener('start-again', f) }, [])
  useEffect(() => { setV(null); setWord(''); setCopy(false); setSaved(''); if (!on) return; // Emptied as it closes, so the next time never begins with the last one's list
    void act(async () => setV(await api.resetLook())); box.current?.focus() }, [on, api, act])
  // An answer that was being written when this opened is finished a moment later, and then it can go ahead
  useEffect(() => { if (!on || !v?.busy) return; const t = setInterval(() => void api.resetLook().then((now) => setV((was) => (was ? now : was)), () => {}), 1500); return () => clearInterval(t) }, [on, v?.busy, api])
  const close = () => { setOpen(false); if (asked) void act(() => api.resetAsk({ on: false })) }
  useEffect(() => { if (!on) return; const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); if (!busy) close() } }; addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true) })
  if (!on) return null
  const ready = word.trim().toUpperCase() === RESET_WORD
  const run = (job: () => Promise<void>) => { setBusy(true); void act(job).finally(() => setBusy(false)) }
  const goes = v ? [...v.goes, ...(words.length ? [`${words.length === 1 ? 'Words you typed' : `Words you typed in ${words.length} places`} and did not send`] : []), ...(holding.files ? ['A file waiting on your message'] : [])] : []
  return <div className="reset" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) close() }}><form ref={box} tabIndex={-1} className="over stack" role="dialog" aria-modal="true" aria-label="Start again" onSubmit={(e) => { e.preventDefault(); if (ready && v && !v.busy) run(async () => { await api.resetNow({ word: RESET_WORD, copy }) }) }}>
    <div className="shut"><IconButton name="close" label="Close" onClick={() => { if (!busy) close() }} /></div>
    <h2>Start again on this {PC}?</h2>
    {!v ? <p className="waiting-on" role="status"><i className="spin" />Looking at what is here</p> : <>
      <div><h4>This goes, from this {PC} only</h4><ul>{goes.map((g) => <li key={g}>{g}</li>)}</ul></div>
      {!!v.lost.length && <div><h4>This cannot come back</h4><ul>{v.lost.map((g) => <li key={g}>{g}</li>)}</ul></div>}
      <div><h4>This stays</h4><p>Everything on GitHub: your Knowledge Base, its history and the team chat. Files you saved elsewhere stay too.{v.shares && ' What an administrator shares with you comes back when they let this computer in again.'}</p></div>
      {v.copy && <label className="keep-copy"><input type="checkbox" checked={copy} disabled={!!v.copy.why || busy} onChange={(e) => setCopy(e.target.checked)} /><span>Also move the Knowledge Base on this {PC} to the {WINDOWS ? 'Recycle Bin' : 'Trash'}<small>{v.copy.why ? `It has to stay. ${v.copy.why}` : 'All of it is on GitHub. Leave this empty to keep it.'}</small></span></label>}
      <div className="saved-copy" role="status"><span>{saved ? `Saved in Downloads: ${saved}` : 'Keep a copy of your chats, drafts and settings first.'}</span><button type="button" className="secondary" disabled={busy} onClick={() => run(async () => setSaved((await api.resetSave({ words })).name))}>{saved ? 'Save again' : 'Save a copy'}</button></div>
      <label className="stack"><span role="status">{v.busy ? `${v.busy} You can type ${RESET_WORD} now.` : `Type ${RESET_WORD} to go ahead.`}</span><input className="field" value={word} autoComplete="off" spellCheck={false} aria-label={`Type ${RESET_WORD} to go ahead`} onChange={(e) => setWord(e.target.value)} /></label>
    </>}
    <div className="actions"><button type="button" className="quiet" disabled={busy} onClick={close}>Keep everything</button><button className="primary" disabled={!v || !!v.busy || busy || !ready}>{v?.busy && ready ? 'Waiting to finish' : 'Start again'}</button></div>
  </form></div>
}
