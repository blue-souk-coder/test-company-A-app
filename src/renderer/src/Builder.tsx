import { useState } from 'react'
import { about, produces, requests, tools, watches, writeNotes } from '../../shared/notes'
import type { SavePrompts, Workspace } from '../../shared/types'
import { AboutFields, names, rows as lines } from './About'
import { FOLDER } from './Panels'
import { LookPicker } from './Settings'
import { Icon } from './Icon'
import { Seal } from './Seal'
import { Told } from './Told'
import { useStore } from './store'

type Draft = Omit<Workspace, 'id'>
type Shape = Draft & { about: string; tools: string; items: string; watch: string; asks: string[]; yes: string; no: string }
const ASK = {
  company: { title: 'About your company', lead: 'In a paragraph: what you do, who you serve, and what you are working toward.', hint: 'We are a team of four who make and sell handmade rugs online. We work with weavers abroad, sell to homeowners and designers, and want to open a wholesale line next year.' },
  work: { title: 'About your work', lead: 'What do you do, and what do you keep track of? What would you love to have taken care of, automated, or watched for you?', hint: 'I run operations and finance. I chase suppliers, write the monthly update for our investors, watch shipping costs, and follow up on what we agreed in meetings. I forget deadlines, and proposals take me too long.' }
}
const PARTS = ['Name and description', 'What it takes care of', 'How it works']
const HELP = ['Written from what you told us. Change anything now, or later in the workspace settings.', 'The documents it prepares, and what it watches for. What it finds goes into your daily brief.', 'Set the ground rules once, and they are followed every time.']

/** Asks about the company and the work, recommends workspaces, then goes through the chosen ones one at a time. */
export function Builder({ onDone, onLater }: { onDone: () => void; onLater?: () => void }) {
  const { api, act, s } = useStore(), before = s.settings.about
  const [stage, setStage] = useState<'company' | 'work' | 'drafting' | 'pick' | 'shape' | 'review'>('company'), [company, setCompany] = useState(before.company), [work, setWork] = useState(before.work), [offers, setOffers] = useState<Shape[]>([]), [kept, setKept] = useState<number[]>([]), [drafts, setDrafts] = useState<Shape[]>([]), [note, setNote] = useState(''), [at, setAt] = useState(0), [part, setPart] = useState(0), [busy, setBusy] = useState(false), [back, setBack] = useState(false)
  const d = drafts[at]
  const draft = async () => { setStage('drafting'); const r = await act(async () => { await api.update({ about: { company, work } }); return api.suggest({ company, work }) }); if (!r) return setStage('work'); setOffers(r.drafts.map((x) => ({ ...x, about: about(x.notes), tools: tools(x.notes).join(', '), items: produces(x.notes).join('\n'), watch: watches(x.notes).join('\n'), asks: requests(x.notes), yes: x.always.join('\n'), no: x.never.join('\n') }))); setKept(r.drafts.map((_, i) => i)); setNote(r.note ?? ''); setStage('pick') }
  const set = (p: Partial<Shape>) => setDrafts(drafts.map((x, i) => (i === at ? { ...x, ...p } : x)))
  const after = () => { if (back || at === drafts.length - 1) { setBack(false); setStage('review') } else { setAt(at + 1); setPart(0) } }
  const previous = () => { if (part) setPart(part - 1); else if (at && !back) { setAt(at - 1); setPart(2) } else setStage(back ? 'review' : 'pick') }
  const create = async () => { setBusy(true); const ok = await act(async () => { await api.addMine({ workspaces: drafts.map(({ about, tools, items, watch, asks, yes, no, ...w }) => ({ ...w, name: w.name.trim(), always: lines(yes), never: lines(no), notes: writeNotes(w.name.trim(), { about, tools: names(tools), items: lines(items), asks, watch: lines(watch) }) })) }); return true }); setBusy(false); if (ok) onDone() }

  if (stage === 'company' || stage === 'work') { const a = ASK[stage], text = stage === 'company' ? company : work; return <form key={stage} className="builder stack" onSubmit={(e) => { e.preventDefault(); if (text.trim().length < 10) return; if (stage === 'company') setStage('work'); else void draft() }}>
    <div className="heading"><small>{stage === 'company' ? 'First of two' : 'Second of two'}</small><h1>{a.title}</h1><p className="lead">{a.lead}</p></div>
    <Told label={a.title} hint={a.hint} value={text} onChange={stage === 'company' ? setCompany : setWork} />
    <p className="help">Type, paste or dictate. {stage === 'company' ? 'Your Chief of Staff keeps it in mind when you ask for something.' : 'Both are kept on this Mac, and sent to Claude to recommend workspaces and as background when you chat. You choose before anything is created.'}</p>
    <div className="actions">{stage === 'work' ? <button type="button" className="quiet" onClick={() => setStage('company')}>Back</button> : onLater && <button type="button" className="quiet" onClick={onLater}>Do this later</button>}<span className="grow" /><button className="primary" disabled={text.trim().length < 10}>{stage === 'company' ? 'Next' : 'Recommend my workspaces'}</button></div></form> }

  if (stage === 'drafting') return <div className="builder drafting" role="status"><div className="heading"><h1>Thinking about your work</h1><p className="lead">Finding where you could be helped most. This usually takes under a minute.</p></div>{['Reading about your company', 'Looking for work that repeats', 'Choosing workspaces for you'].map((t, i) => <div key={t} className="ghost" style={{ animationDelay: `${i * 0.6}s` }}><span className="spin" /><strong>{t}</strong></div>)}</div>

  if (stage === 'pick') return <div className="builder stack"><div className="heading"><h1>Recommended for you</h1><p className="lead">Keep the ones that would help. You go through each one next.</p></div>{note && <div className="notice">{note}</div>}
    {offers.map((x, i) => { const on = kept.includes(i); return <button key={i} type="button" className="offer" aria-pressed={on} onClick={() => setKept(on ? kept.filter((k) => k !== i) : [...kept, i].sort())}><Seal look={x} size={46} /><span className="grow"><strong>{x.name}</strong><small>{x.about || x.purpose}</small>{x.items && <small className="soft">Prepares: {lines(x.items).join(', ')}</small>}{x.tools && <small className="soft">Tools you mentioned: {x.tools}</small>}</span><span className="tickmark"><Icon name="check" size={14} /></span></button> })}
    <div className="actions"><button className="quiet" onClick={() => setStage('work')}>Back</button><span className="grow" /><button className="primary" disabled={!kept.length} onClick={() => { setDrafts(kept.map((k) => offers[k]!)); setAt(0); setPart(0); setBack(false); setStage('shape') }}>{kept.length === 1 ? 'Set up this one' : `Set up these ${kept.length}`}</button></div></div>

  if (stage === 'review') return <div className="builder stack"><strong className="serif">Your workspaces</strong>{drafts.map((x, i) => <div key={i} className="made"><Seal look={x} size={46} /><div className="grow"><strong>{x.name}</strong><small>{x.purpose}</small></div><button className="quiet" onClick={() => { setAt(i); setPart(0); setBack(true); setStage('shape') }}>Change</button></div>)}
    <p className="help">They start on this Mac, for you. You can change them, or share one with your team, whenever you like.</p><div className="actions"><button className="primary" disabled={busy} onClick={() => void create()}>{busy ? 'Creating' : drafts.length > 1 ? `Create ${drafts.length} workspaces` : 'Create workspace'}</button></div></div>

  if (!d) return null
  return <div className="builder stack" key={`${at}-${part}`}>
    <div className="made top"><Seal look={d} size={56} /><div className="grow"><small>Workspace {at + 1} of {drafts.length}</small><strong className="serif">{d.name || 'Untitled'}</strong></div></div>
    <ol className="parts">{PARTS.map((p, i) => <li key={p} aria-current={i === part ? 'step' : undefined} className={i < part ? 'past' : ''}><button onClick={() => setPart(i)}>{p}</button></li>)}</ol>
    <p className="help">{HELP[part]}</p>
    {part === 0 && <><label>Name<input className="field" maxLength={40} value={d.name} onChange={(e) => set({ name: e.target.value })} /></label><label>In one line<input className="field" maxLength={240} value={d.purpose} onChange={(e) => set({ purpose: e.target.value })} /></label><AboutFields w={d} onChange={set} /><LookPicker shared look={d} onPick={(l) => set(l)} /></>}
    {part === 1 && <><label>Finished documents, one per line<textarea className="field" rows={3} value={d.items} onChange={(e) => set({ items: e.target.value })} placeholder="Monthly investor update" /></label><label>Keep an eye on, one per line<textarea className="field" rows={3} value={d.watch} onChange={(e) => set({ watch: e.target.value })} placeholder="Deadlines in the next two weeks" /></label><label>When a document is finished<select className="field" value={d.save_prompts} onChange={(e) => set({ save_prompts: e.target.value as SavePrompts })}><option value="when-finished">Ask whether to keep it</option><option value="end-of-chat">Ask when I start a new chat</option><option value="never">Do not ask</option></select></label><p className="help">When you approve a document, it is saved to your Knowledge Base with who approved it and when.</p></>}
    {part === 2 && <><label>Always, one per line<textarea className="field" rows={4} value={d.yes} onChange={(e) => set({ yes: e.target.value })} /></label><label>Never, one per line<textarea className="field" rows={3} value={d.no} onChange={(e) => set({ no: e.target.value })} /></label><fieldset><legend>Where it looks for answers</legend><div className="chips">{Object.entries(FOLDER).filter(([k]) => !['docs', 'archive', '.claude'].includes(k)).map(([k, t]) => { const on = d.reads.includes(`${k}/`); return <button key={k} type="button" aria-pressed={on} onClick={() => { const reads = on ? d.reads.filter((x) => x !== `${k}/`) : [...d.reads, `${k}/`]; if (reads.length) set({ reads }) }}>{t}</button> })}</div></fieldset></>}
    <div className="actions"><button className="quiet" onClick={previous}>Back</button><span className="grow" />{part < 2 && <button className="quiet" disabled={!d.name.trim() || !d.purpose.trim()} onClick={after}>Use as drafted</button>}<button className="primary" disabled={!d.name.trim() || !d.purpose.trim()} onClick={() => (part < 2 ? setPart(part + 1) : after())}>{part < 2 ? 'Next' : back || at === drafts.length - 1 ? 'Review' : 'Next workspace'}</button></div></div>
}
