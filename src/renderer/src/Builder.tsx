import { useState } from 'react'
import { about, produces } from '../../shared/notes'
import type { Workspace } from '../../shared/types'
import { Icon } from './Icon'
import { Seal } from './Seal'
import { Told } from './Told'
import { useStore } from './store'

type Draft = Omit<Workspace, 'id'>
const HINT = 'We are four people who make and sell rugs online. I run operations and money: I chase suppliers, write the monthly investor update, and forget deadlines.'

/** One question, then a choice. Everything about a workspace can be changed later, inside it. */
export function Builder({ onDone, onLater, first }: { onDone: () => void; onLater?: () => void; first?: boolean }) {
  const { api, act, s } = useStore(), before = s.settings.about
  const [stage, setStage] = useState<'ask' | 'drafting' | 'pick'>('ask'), [work, setWork] = useState([before.company, before.work].filter(Boolean).join('\n\n')), [offers, setOffers] = useState<Draft[]>([]), [kept, setKept] = useState<number[]>([]), [note, setNote] = useState(''), [busy, setBusy] = useState(false)
  const draft = async () => { setStage('drafting'); const r = await act(async () => { await api.update({ about: { company: '', work } }); return api.suggest({ company: '', work }) }); if (!r) return setStage('ask'); setOffers(r.drafts); setKept(r.drafts.map((_, i) => i)); setNote(r.note ?? ''); setStage('pick') }
  const create = async () => { setBusy(true); const ok = await act(async () => { await api.addMine({ workspaces: kept.map((k) => offers[k]!) }); return true }); setBusy(false); if (ok) onDone() }

  if (stage === 'ask') return <form className="builder stack" onSubmit={(e) => { e.preventDefault(); if (work.trim().length >= 10) void draft() }}>
    <div className="heading"><h1>{first ? 'What can we take off your plate?' : 'What would help next?'}</h1><p className="lead">A few sentences about your company and your work. We set up the right workspaces from there.</p></div>
    <Told label="Your company and your work" hint={HINT} value={work} onChange={setWork} />
    <div className="actions">{onLater && <button type="button" className="quiet" onClick={onLater}>Do this later</button>}<span className="grow" /><button className="primary big" disabled={work.trim().length < 10}>Continue</button></div>
    <p className="help center">Kept on this Mac, and sent to Claude to help with your work.</p></form>

  if (stage === 'drafting') return <div className="builder drafting" role="status"><div className="heading"><h1>Drawing up your workspaces</h1><p className="lead">Finding where you could be helped most. This usually takes under a minute.</p></div><div className="surveying" aria-hidden="true"><i /><i /><i /></div></div>

  return <div className="builder stack"><div className="heading"><h1>Here is where we would start</h1><p className="lead">Tap to leave one out. You can change everything later.</p></div>{note && <div className="notice">{note}</div>}
    <div className="offers">{offers.map((x, i) => { const on = kept.includes(i), makes = produces(x.notes); return <button key={i} type="button" className="offer" style={{ animationDelay: `${i * 0.09}s` }} title={about(x.notes)} aria-pressed={on} onClick={() => setKept(on ? kept.filter((k) => k !== i) : [...kept, i].sort())}><Seal look={x} size={44} /><span className="grow"><strong>{x.name}</strong><small>{makes.length ? makes.slice(0, 2).join(', ') : x.purpose}</small></span><span className="tickmark"><Icon name="check" size={14} /></span></button> })}</div>
    <div className="actions"><button className="quiet" onClick={() => setStage('ask')}>Back</button><span className="grow" /><button className="primary big" disabled={!kept.length || busy} onClick={() => void create()}>{busy ? 'Creating' : kept.length === 1 ? 'Create this one' : `Create these ${kept.length}`}</button></div></div>
}
