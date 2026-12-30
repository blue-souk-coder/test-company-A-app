import { useState } from 'react'
import { CHIEF } from '../../shared/chief'
import { alone, others } from '../../shared/path'
import type { Recurring, SavePrompts, Workspace } from '../../shared/types'
import { about, produces, putPart, tools, watches } from '../../shared/notes'
import { AboutFields, names, rows } from './About'
import { FOLDER, Sheet } from './Panels'
import { Morning } from './Places'
import { LookPicker } from './Settings'
import { Seal } from './Seal'
import { useStore } from './store'
import { PC } from '../../shared/computer'

const TABS = { about: 'About', work: 'What it takes care of', principles: 'Guiding principles', tasks: 'Recurring tasks', sees: 'What it can see', saving: 'Saving finished work', advanced: 'Advanced' }
const NEW: Omit<Workspace, 'id'> = { name: '', purpose: '', symbol: 'compass', stone: 'slate', members: ['everyone'], reads: ['operations/'], always: [], never: [], recurring: [], save_prompts: 'when-finished', notes: '' }
const lines = (t: string) => t.split('\n').map((l) => l.trim()).filter(Boolean)
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export function SpaceEditor({ id }: { id: string | null }) {
  const { s, api, act, show } = useStore()
  const { id: _id, mine, ...found } = s.workspaces.find((w) => w.id === id) ?? { id: '', mine: false, ...NEW }
  const [w, setW] = useState(found), [tab, setTab] = useState<keyof typeof TABS>('about'), [always, setAlways] = useState(found.always.join('\n')), [never, setNever] = useState(found.never.join('\n')), [members, setMembers] = useState(found.members.join(', ')), [busy, setBusy] = useState(false), [sure, setSure] = useState(false)
  const read = (n: string) => ({ about: about(n), tools: tools(n).join(', '), items: produces(n).join('\n'), watch: watches(n).join('\n') }), [told, setTold] = useState(read(found.notes))
  // Each field rewrites only its own section, so anything added under Advanced stays
  const tell = (p: Partial<typeof told>) => { setTold({ ...told, ...p }); set({ notes: Object.entries(p).reduce((n, [k, v]) => (k === 'about' ? putPart(n, 'about', v) : k === 'tools' ? putPart(n, 'tools', names(v)) : putPart(n, k === 'items' ? 'produces' : 'watches', rows(v))), w.notes) }) }
  const set = (p: Partial<typeof w>) => setW({ ...w, ...p }), task = (i: number, p: Partial<Recurring>) => set({ recurring: w.recurring.map((r, n) => (n === i ? { ...r, ...p } : r)) })
  const made = () => ({ ...w, always: lines(always), never: lines(never), members: members.split(',').map((m) => m.trim()).filter(Boolean) })
  const keep = () => { setBusy(true); void act(async () => { await api.saveMine({ id: id!, workspace: made() }); show({ kind: 'settings', at: 'spaces' }) }).finally(() => setBusy(false)) }
  const save = () => { setBusy(true); void act(async () => { const p = await api.saveWorkspace({ id: mine ? null : id, workspace: made() }); show({ kind: 'review', id: p.id }) }).finally(() => setBusy(false)) }
  return <Sheet wide title={id ? 'Workspace settings' : 'New workspace'} foot={<><button className="quiet" onClick={() => show({ kind: 'settings', at: 'spaces' })}>Cancel</button>{mine && <><button className="quiet" disabled={busy} onClick={() => (sure ? void act(async () => { await api.removeMine({ id: id! }); show({ kind: 'settings', at: 'spaces' }) }) : setSure(true))}>{sure ? 'Delete for good' : 'Delete'}</button>{!alone(s.settings.path) && <button className="secondary" disabled={busy} onClick={save}>Share with {s.settings.path.kind === 'owner' ? others(s.settings.path) : 'team'}</button>}</>}<button className="primary" disabled={!w.name.trim() || !w.purpose.trim() || !w.reads.length || busy} onClick={mine ? keep : save}>{busy ? 'Preparing' : mine ? 'Save' : 'Look it over'}</button></>}>
    <div className="space-top"><Seal look={w} size={76} /><div><h1>{w.name || 'New workspace'}</h1><p>{w.purpose || 'One area of work, set up for the whole team.'}</p></div></div>
    <div className="tabs" role="tablist">{Object.entries(TABS).map(([k, t]) => <button key={k} role="tab" aria-selected={tab === k} aria-pressed={tab === k} onClick={() => { setTold(read(w.notes)); setTab(k as typeof tab) }}>{t}</button>)}</div>
    <div className="stack" role="tabpanel">
      {tab === 'about' && <><label>Name<input className="field" maxLength={40} value={w.name} onChange={(e) => set({ name: e.target.value })} /></label><label>In one line<input className="field" maxLength={240} value={w.purpose} onChange={(e) => set({ purpose: e.target.value })} /></label><AboutFields w={{ ...told, name: w.name, purpose: w.purpose }} onChange={tell} /><LookPicker shared={!mine} look={w} onPick={({ symbol, stone }) => { if (stone !== 'pearl') set({ symbol, stone }) }} /></>}
      {tab === 'work' && <><p className="help">The documents it prepares, and what it watches for. What it finds goes into your daily brief.</p><label>Finished documents, one per line<textarea className="field" rows={5} value={told.items} onChange={(e) => tell({ items: e.target.value })} placeholder="Monthly investor update" /></label><label>Keep an eye on, one per line<textarea className="field" rows={4} value={told.watch} onChange={(e) => tell({ watch: e.target.value })} placeholder="Deadlines in the next two weeks" /></label></>}
      {tab === 'principles' && <><p className="help">One per line. {CHIEF.name} follows these every time, in this workspace.</p><label>Always<textarea className="field" rows={5} value={always} onChange={(e) => setAlways(e.target.value)} placeholder="Show where each figure came from." /></label><label>Never<textarea className="field" rows={4} value={never} onChange={(e) => setNever(e.target.value)} placeholder="Guess at a missing number." /></label></>}
      {tab === 'tasks' && <>{id && <Morning id={id} />}{id && <h3>Other recurring tasks</h3>}<p className="help">Work that starts by itself. Results wait for you and nothing is saved without approval. Choose which {PC} runs them in Settings, under Advanced.</p>
        {w.recurring.map((r, i) => <div key={i} className="task"><label>Name<input className="field" value={r.name} onChange={(e) => task(i, { name: e.target.value })} /></label><div className="pair">
          <select className="field" aria-label="How often" value={r.every} onChange={(e) => { const every = e.target.value as Recurring['every']; task(i, { every, on_day: every === 'weekly' ? 'monday' : every === 'monthly' ? '1' : undefined }) }}><option value="day">Every day</option><option value="weekday">Weekdays</option><option value="weekly">Every week</option><option value="monthly">Every month</option></select>
          {r.every === 'weekly' && <select className="field" aria-label="Day" value={r.on_day} onChange={(e) => task(i, { on_day: e.target.value })}>{DAYS.map((d) => <option key={d} value={d.toLowerCase()}>{d}</option>)}</select>}
          {r.every === 'monthly' && <select className="field" aria-label="Day of the month" value={r.on_day} onChange={(e) => task(i, { on_day: e.target.value })}>{Array.from({ length: 31 }, (_, d) => <option key={d}>{d + 1}</option>)}</select>}
          <input className="field" type="time" aria-label="Time" value={r.at} onChange={(e) => task(i, { at: e.target.value })} /></div><label>What to do<textarea className="field" rows={2} value={r.ask} onChange={(e) => task(i, { ask: e.target.value })} /></label>
          <div className="switch"><label className="tick"><input type="checkbox" checked={r.enabled} onChange={(e) => task(i, { enabled: e.target.checked })} /><span>On</span></label><button className="quiet" onClick={() => set({ recurring: w.recurring.filter((_, n) => n !== i) })}>Remove</button></div></div>)}
        <button className="secondary" onClick={() => set({ recurring: [...w.recurring, { name: '', every: 'weekly', on_day: 'monday', at: '09:00', enabled: true, ask: '' }] })}>Add a recurring task</button></>}
      {tab === 'sees' && <><p className="help">A smaller view gives sharper answers. This is for focus, not secrecy: everyone here has the whole Knowledge Base. Private records are always off.</p><div className="chips">{Object.entries(FOLDER).filter(([k]) => !['docs', 'archive', '.claude'].includes(k)).map(([k, t]) => { const on = w.reads.includes(`${k}/`); return <button key={k} aria-pressed={on} onClick={() => set({ reads: on ? w.reads.filter((x) => x !== `${k}/`) : [...w.reads, `${k}/`] })}>{t}</button> })}</div><label>Who it is for<input className="field" value={members} onChange={(e) => setMembers(e.target.value)} /></label><p className="help">Write "everyone", or full names separated by commas.</p></>}
      {tab === 'saving' && <div className="options">{([['when-finished', 'Ask when an answer is finished', 'The question rises above the message box. Not now folds it into the small icon on the left until the next answer.'], ['end-of-chat', 'Ask when I start a new chat', 'Finished work is gathered into one question.'], ['never', 'Never ask', 'A small Commit icon stays on the left, and nothing asks.']] as [SavePrompts, string, string][]).map(([v, t, d]) => <button key={v} aria-pressed={w.save_prompts === v} onClick={() => set({ save_prompts: v })}><strong>{t}</strong><small>{d}</small></button>)}</div>}
      {tab === 'advanced' && <label>Extra instructions<textarea className="field mono" rows={10} value={w.notes} onChange={(e) => set({ notes: e.target.value })} /></label>}
    </div></Sheet>
}
