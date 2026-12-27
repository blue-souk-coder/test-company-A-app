import { useState } from 'react'
import { CHIEF } from '../../shared/chief'
import { useStore } from './store'

export type Told = { name: string; purpose: string; about: string; tools: string; items: string; watch: string }
export const rows = (t: string) => t.split('\n').map((l) => l.replace(/^[-•]\s*/, '').trim()).filter(Boolean)
export const names = (t: string) => t.split(',').map((x) => x.trim()).filter(Boolean)

/** A workspace's description and tools, editable by hand or written again by Claude. */
export function AboutFields({ w, onChange }: { w: Told; onChange: (p: { about?: string; tools?: string }) => void }) {
  const { api, act, s } = useStore(), [busy, setBusy] = useState(false)
  const again = () => { setBusy(true); void act(async () => onChange({ about: (await api.describe({ name: w.name, purpose: w.purpose, about: w.about, tools: names(w.tools), items: rows(w.items), watch: rows(w.watch) })).about })).finally(() => setBusy(false)) }
  return <><label>Description<textarea className="field" rows={4} maxLength={1200} value={w.about} disabled={busy} onChange={(e) => onChange({ about: e.target.value })} placeholder="What this workspace is for, in your own words." /></label>
    <div className="switch"><span className="help">Shown when you open the workspace.</span><button type="button" className="quiet" disabled={busy || !s.hasKey} onClick={again}>{busy ? 'Writing' : 'Write it again'}</button></div>
    <label>Tools you use for this, separated by commas<input className="field" maxLength={300} value={w.tools} onChange={(e) => onChange({ tools: e.target.value })} placeholder="QuickBooks, Google Sheets" /></label>
    <p className="help">{CHIEF.name} knows you use these. Connect them in Settings, Connections, or paste what is needed.</p></>
}
