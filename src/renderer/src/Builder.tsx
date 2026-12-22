import { useEffect, useRef, useState } from 'react'
import { about, produces } from '../../shared/notes'
import type { Workspace } from '../../shared/types'
import { Icon } from './Icon'
import { Seal } from './Seal'
import { Told } from './Told'
import { Places } from './Places'
import { useStore } from './store'
import { Plate } from './Pulse'

type Draft = Omit<Workspace, 'id'> & { why?: string }
type Stage = 'ask' | 'drafting' | 'pick' | 'stuck' | 'place'
/** What was already drafted, so going back and forth in setup never loses it. */
export type Drafted = { stage: Stage; offers: Draft[]; kept: number[]; note: string }
const COMPANY = 'We are four people who make and sell rugs online, mostly to homeowners and designers.', WORK = 'I run operations and money. I chase suppliers, write the monthly investor update, and forget deadlines.'
const lines = ['Reading what you wrote', 'Finding what your weeks are made of', 'Shaping workspaces around you']

/** Two questions, then a choice Claude makes for this one person. Everything about a workspace can be changed later, inside it. */
export function Builder({ onDone, onLater, onKey, first, memory, onBack }: { onDone: () => void; onLater?: () => void; onKey?: () => void; first?: boolean; memory?: { current: Drafted | null }; /** Setup shows one Back button for every step. This says what it does here, or that there is nothing before this. */ onBack?: (go: (() => void) | null) => void }) {
  const { api, act, s } = useStore(), before = s.settings.about, old = first ? s.workspaces.filter((w) => w.mine).length : 0, was = memory?.current, run = useRef(0)
  const [stage, setStage] = useState<Stage>(was?.offers.length && (was.stage === 'pick' || was.stage === 'place') ? 'pick' : 'ask'), [company, setCompany] = useState(before.company), [work, setWork] = useState(before.work), [offers, setOffers] = useState<Draft[]>(was?.offers ?? []), [kept, setKept] = useState<number[]>(was?.kept ?? []), [note, setNote] = useState(was?.note ?? ''), [busy, setBusy] = useState(false), [line, setLine] = useState(0), ready = work.trim().length >= 10
  useEffect(() => { if (stage !== 'drafting') return; setLine(0); const t = setInterval(() => setLine((n) => Math.min(n + 1, lines.length - 1)), 5000); return () => clearInterval(t) }, [stage])
  useEffect(() => { if (memory) memory.current = { stage, offers, kept, note } }, [memory, stage, offers, kept, note])
  useEffect(() => { onBack?.(stage === 'ask' || busy ? null : () => { run.current++; setStage(stage === 'place' && offers.length ? 'pick' : 'ask') }); return () => onBack?.(null) }, [onBack, stage, busy, offers.length])
  const draft = async () => { if (first && offers.length && !note && company === before.company && work === before.work) return setStage('pick'); /* Nothing changed, so nothing is drafted twice */ const mine = ++run.current; setStage('drafting'); const r = await act(async () => { await api.update({ about: { company, work } }); return api.suggest({ company, work }) }); if (mine !== run.current) return; if (!r) return setStage('ask'); const have = new Set(first ? [] : s.workspaces.map((w) => w.name.toLowerCase())), fresh = r.drafts.filter((d) => !have.has(d.name.toLowerCase())); setOffers(fresh.length ? fresh : r.drafts); setKept(fresh.map((_, i) => i)); setNote(r.note ?? ''); setStage(r.ai ? 'pick' : 'stuck') }
  const create = async () => { setBusy(true); const ok = await act(async () => { await api.addMine({ workspaces: kept.map((k) => { const { why: _, ...w } = offers[k]!; return w }), replace: first }); return true }); setBusy(false); if (ok) { if (s.connections.length) setStage('place'); else onDone() } }

  if (stage === 'place') return <Places first={first} onDone={onDone} />

  if (stage === 'ask') return <form className="builder stack" onSubmit={(e) => { e.preventDefault(); if (ready) void draft() }}>
    <div className="heading"><h1>{first ? 'Now, make it yours' : 'What would help next?'}</h1><p className="lead">{first ? 'Tell us about your company and your role. We shape your experience around both.' : 'In your own words. Claude designs workspaces around you, not around a template.'}</p></div>
    <div className="told-pair"><label>Your company<Told label="Your company" hint={COMPANY} rows={3} value={company} onChange={setCompany} /></label><label>Your role in it<Told label="Your role" hint={WORK} rows={4} later value={work} onChange={setWork} /></label></div>
    <div className="actions">{onLater && <button type="button" className="quiet" onClick={onLater}>Do this later</button>}<span className="grow" /><button className="primary big" disabled={!ready}>Continue</button></div>
    <p className="help center">Kept on this Mac, and sent to Claude to help with your work.</p></form>

  if (stage === 'drafting') return <div className="builder drafting" role="status"><div className="heading"><h1 key={line} className="turning">{lines[line]}</h1><p className="lead">This usually takes under a minute.</p></div><Plate size={220} grains={4200} /></div>

  if (stage === 'stuck') return <div className="builder stack"><div className="heading"><h1>Not quite yet</h1><p className="lead">{note}</p></div>{!s.hasKey && onKey ? <button className="primary big full" onClick={onKey}>Connect Claude</button> : <button className="primary big full" onClick={() => void draft()}>Try again</button>}<div className="asides"><button onClick={() => setStage('ask')}>Edit what I wrote</button><button onClick={() => setStage('pick')}>Use three simple ones</button></div></div>

  return <div className="builder stack"><div className="heading"><h1>{note ? 'Three simple places to start' : 'Made for how you work'}</h1><p className="lead">Tap to leave one out. You can change everything later.{old > 0 && ` ${old === 1 ? 'This replaces the workspace' : `These replace the ${old} workspaces`} you have now. Your chats are kept.`}</p></div>
    <div className="offers">{offers.map((x, i) => { const on = kept.includes(i), makes = produces(x.notes); return <button key={i} type="button" className="offer" style={{ animationDelay: `${i * 0.09}s` }} title={about(x.notes)} aria-pressed={on} onClick={() => setKept(on ? kept.filter((k) => k !== i) : [...kept, i].sort())}><Seal look={x} size={44} /><span className="grow"><strong>{x.name}</strong><small>{x.why ?? (makes.length ? makes.slice(0, 2).join(', ') : x.purpose)}</small></span><span className="tickmark"><Icon name="check" size={14} /></span></button> })}</div>
    <div className="actions">{!first && <button className="quiet" onClick={() => setStage('ask')}>Back</button>}<span className="grow" /><button className="primary big" disabled={!kept.length || busy} onClick={() => void create()}>{busy ? 'Creating' : kept.length === 1 ? 'Create this one' : `Create these ${kept.length}`}</button></div></div>
}
