import { useEffect, useState } from 'react'
import { produces, requests, writeNotes } from '../../shared/notes'
import type { SavePrompts, Workspace } from '../../shared/types'
import { FOLDER } from './Panels'
import { LookPicker } from './Settings'
import { Seal } from './Seal'
import { useStore } from './store'

type Draft = Omit<Workspace, 'id'>
type Shape = Draft & { items: string; asks: string[]; yes: string; no: string }
const lines = (t: string) => t.split('\n').map((l) => l.replace(/^[-•]\s*/, '').trim()).filter(Boolean)
const EXAMPLES = ['Write the monthly investor update', 'Prepare customer proposals', 'Track spending and runway', 'Plan the week and follow up on tasks', 'Write job descriptions', 'Compare suppliers', 'Turn meeting notes into decisions', 'Plan a product launch', 'Answer common customer questions']
const PARTS = ['Name and purpose', 'What it produces', 'How it works']
const HELP = ['A clear name helps you find it. The purpose tells your Chief of Staff what this work is for.', 'These are the finished documents you expect. Each time one is ready, you decide whether it is saved.', 'Set the ground rules once, and they are followed every time.']

/** Asks what someone works on, drafts a workspace for each, then goes through them one at a time. */
export function Builder({ onDone, onLater, onShaping }: { onDone: () => void; onLater?: () => void; onShaping?: (on: boolean) => void }) {
  const { api, act } = useStore()
  const [stage, setStage] = useState<'ask' | 'drafting' | 'shape' | 'review'>('ask'), [role, setRole] = useState(''), [tasks, setTasks] = useState(['', '', '']), [drafts, setDrafts] = useState<Shape[]>([]), [note, setNote] = useState(''), [at, setAt] = useState(0), [part, setPart] = useState(0), [busy, setBusy] = useState(false), [back, setBack] = useState(false)
  const given = tasks.map((t) => t.trim()).filter((t) => t.length > 2), d = drafts[at]
  useEffect(() => onShaping?.(stage === 'shape' || stage === 'review'), [stage])
  const draft = async () => { setStage('drafting'); const r = await act(() => api.suggest({ role, tasks: given })); if (!r) return setStage('ask'); setDrafts(r.drafts.map((x) => ({ ...x, items: produces(x.notes).join('\n'), asks: requests(x.notes), yes: x.always.join('\n'), no: x.never.join('\n') }))); setNote(r.note ?? ''); setAt(0); setPart(0); setBack(false); setStage('shape') }
  const set = (p: Partial<Shape>) => setDrafts(drafts.map((x, i) => (i === at ? { ...x, ...p } : x)))
  const after = () => { if (back || at === drafts.length - 1) { setBack(false); setStage('review') } else { setAt(at + 1); setPart(0) } }
  const previous = () => { if (part) setPart(part - 1); else if (at && !back) { setAt(at - 1); setPart(2) } else setStage(back ? 'review' : 'ask') }
  const create = async () => { setBusy(true); const ok = await act(async () => { await api.addMine({ workspaces: drafts.map(({ items, asks, yes, no, ...w }) => ({ ...w, name: w.name.trim(), always: lines(yes), never: lines(no), notes: writeNotes(w.name.trim(), lines(items), asks) })) }); return true }); setBusy(false); if (ok) onDone() }

  if (stage === 'ask') return <form className="builder stack" onSubmit={(e) => { e.preventDefault(); if (given.length) void draft() }}>
    <label>Your role<input className="field" maxLength={120} placeholder="Founder, operations lead, designer" value={role} onChange={(e) => setRole(e.target.value)} /></label>
    <fieldset className="stack"><legend>Three things you work on often</legend>{tasks.map((t, i) => <div key={i} className="numbered"><span>{i + 1}</span><input className="field" maxLength={300} aria-label={`Task ${i + 1}`} placeholder={EXAMPLES[i]} value={t} onChange={(e) => setTasks(tasks.map((x, n) => (n === i ? e.target.value : x)))} /></div>)}</fieldset>
    <div className="examples"><span>Ideas</span>{EXAMPLES.filter((x) => !tasks.includes(x)).slice(0, 3).map((x) => <button type="button" key={x} disabled={tasks.every((t) => t.trim())} onClick={() => { const i = tasks.findIndex((t) => !t.trim()); setTasks(tasks.map((t, n) => (n === i ? x : t))) }}>{x}</button>)}</div>
    <p className="help">These are sent to Claude to write the drafts. You review each one before it is created.</p>
    <div className="actions">{onLater && <button type="button" className="quiet" onClick={onLater}>Do this later</button>}<button className="primary" disabled={!given.length}>Draft my {given.length > 1 ? 'workspaces' : 'workspace'}</button></div></form>

  if (stage === 'drafting') return <div className="builder drafting" role="status">{given.map((t, i) => <div key={t} className="ghost" style={{ animationDelay: `${i * 0.25}s` }}><span className="spin" /><div><strong>{t}</strong><small>Working out what this involves</small></div></div>)}<p className="help">This usually takes under a minute.</p></div>

  if (stage === 'review') return <div className="builder stack"><strong className="serif">Your workspaces</strong>{drafts.map((x, i) => <div key={i} className="made"><Seal look={x} size={46} /><div className="grow"><strong>{x.name}</strong><small>{x.purpose}</small></div><button className="quiet" onClick={() => { setAt(i); setPart(0); setBack(true); setStage('shape') }}>Change</button></div>)}
    <p className="help">They start on this Mac, for you. You can change them, or share one with your team, whenever you like.</p><div className="actions"><button className="primary" disabled={busy} onClick={() => void create()}>{busy ? 'Creating' : drafts.length > 1 ? `Create ${drafts.length} workspaces` : 'Create workspace'}</button></div></div>

  if (!d) return null
  return <div className="builder stack" key={`${at}-${part}`}>
    {note && <div className="notice">{note}</div>}
    <div className="made top"><Seal look={d} size={56} /><div className="grow"><small>Workspace {at + 1} of {drafts.length}</small><strong className="serif">{d.name || 'Untitled'}</strong></div></div>
    <ol className="parts">{PARTS.map((p, i) => <li key={p} aria-current={i === part ? 'step' : undefined} className={i < part ? 'past' : ''}><button onClick={() => setPart(i)}>{p}</button></li>)}</ol>
    <p className="help">{HELP[part]}</p>
    {part === 0 && <><label>Name<input className="field" maxLength={40} value={d.name} onChange={(e) => set({ name: e.target.value })} /></label><label>Purpose<textarea className="field" rows={2} maxLength={240} value={d.purpose} onChange={(e) => set({ purpose: e.target.value })} /></label><LookPicker shared look={d} onPick={(l) => set(l)} /></>}
    {part === 1 && <><label>Finished documents, one per line<textarea className="field" rows={5} value={d.items} onChange={(e) => set({ items: e.target.value })} placeholder="Monthly investor update" /></label><label>When one is finished<select className="field" value={d.save_prompts} onChange={(e) => set({ save_prompts: e.target.value as SavePrompts })}><option value="when-finished">Ask whether to keep it</option><option value="end-of-chat">Ask when I start a new chat</option><option value="never">Do not ask</option></select></label><p className="help">When you approve one, it is saved to your Knowledge Base with a record of who approved it and when. You can always go back to an earlier version.</p></>}
    {part === 2 && <><label>Always, one per line<textarea className="field" rows={4} value={d.yes} onChange={(e) => set({ yes: e.target.value })} /></label><label>Never, one per line<textarea className="field" rows={3} value={d.no} onChange={(e) => set({ no: e.target.value })} /></label><fieldset><legend>Where it looks for answers</legend><div className="chips">{Object.entries(FOLDER).filter(([k]) => !['docs', 'archive', '.claude'].includes(k)).map(([k, t]) => { const on = d.reads.includes(`${k}/`); return <button key={k} type="button" aria-pressed={on} onClick={() => { const reads = on ? d.reads.filter((x) => x !== `${k}/`) : [...d.reads, `${k}/`]; if (reads.length) set({ reads }) }}>{t}</button> })}</div></fieldset></>}
    <div className="actions"><button className="quiet" onClick={previous}>Back</button><span className="grow" />{part < 2 && <button className="quiet" disabled={!d.name.trim() || !d.purpose.trim()} onClick={after}>Use as drafted</button>}<button className="primary" disabled={!d.name.trim() || !d.purpose.trim()} onClick={() => (part < 2 ? setPart(part + 1) : after())}>{part < 2 ? 'Next' : back || at === drafts.length - 1 ? 'Review' : 'Next workspace'}</button></div></div>
}
