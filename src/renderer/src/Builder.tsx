import { useEffect, useRef, useState } from 'react'
import { about, produces } from '../../shared/notes'
import { handed as changing, owns, type Path, type Seat } from '../../shared/path'
import type { Workspace } from '../../shared/types'
import { Icon } from './Icon'
import { Seal } from './Seal'
import { Told } from './Told'
import { Places } from './Places'
import { useStore } from './store'
import { Plate } from './Pulse'
import { PC } from '../../shared/computer'

type Draft = Omit<Workspace, 'id'> & { why?: string }
type Stage = 'ask' | 'drafting' | 'pick' | 'stuck' | 'place'
/** What was already drafted, so going back and forth in setup never loses it. */
export type Drafted = { stage: Stage; offers: Draft[]; kept: number[]; note: string }
const COMPANY = 'We are four people who make and sell rugs online, mostly to homeowners and designers.', WORK = 'I run operations and money. I chase suppliers, write the monthly investor update, and forget deadlines.'
const APART = 'Six of us in three time zones. We make booking software for small hotels.', TRADE = 'Heating and cooling, two technicians, about 300 customers. The owner is retiring and I take over in March.'
const TAKING = 'I know the repair work. I do not know payroll, taxes, or which contracts renew when. Most of it is in the owner\u2019s head.', HELPING = 'I answer the phone, book the jobs, send invoices, and keep the paperwork in order.'
const ALONE = 'I design kitchens for homeowners. About fifteen jobs a year, most of them from referrals.', SLIPS = 'I visit, draw, quote and chase invoices. Quotes go out late, and I never know what to set aside for taxes.', SHOP = 'A bakery with six people and two ovens. We supply eleven caf\u00e9s and open the shop at seven.', KNOWN = 'I order, plan the shifts and do the books at night. If I am away, nobody knows the standing orders.'
const ROLE: Record<Seat, string> = {
  lead: 'I am the CEO. I need to see what every area is doing, decide what is stuck, and write the investor update.', operations: WORK,
  marketing: 'I plan launches, write the newsletter and posts, and wait days for product details and approvals.', technology: 'I build the product with one contractor. I write specs, fix bugs, and explain the same decisions again and again.',
  money: 'I pay the bills, send invoices, watch the runway, and chase people for receipts.', sales: 'I talk to customers, write proposals, and lose track of what was promised on calls.', other: 'I run support and hiring. I answer customers, keep the help pages current, and plan interviews.'
}
const lines = ['Reading what you wrote', 'Finding what your weeks are made of', 'Shaping workspaces around you'], WHOLE = ['Reading what you wrote', 'Going through every part of the business', 'Giving each part a place'], COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six']

/** Two questions, then a choice Claude makes for this one person. Everything about a workspace can be changed later, inside it. */
export function Builder({ onDone, onLater, onKey, first, path: chosen, memory, onBack }: { path?: Path; onDone: () => void; onLater?: () => void; onKey?: () => void; first?: boolean; memory?: { current: Drafted | null }; /** Setup shows one Back button for every step. This says what it does here, or that there is nothing before this. */ onBack?: (go: (() => void) | null) => void }) {
  const { api, act, s } = useStore(), path = chosen ?? s.settings.path, handed = path.kind === 'owner', self = path.kind === 'solo', whole = !!first && owns(path), saying = whole ? WHOLE : lines, before = s.settings.about, old = first ? s.workspaces.filter((w) => w.mine).length : 0, was = memory?.current, run = useRef(0)
  const [stage, setStage] = useState<Stage>(was?.offers.length && (was.stage === 'pick' || was.stage === 'place') ? 'pick' : 'ask'), [company, setCompany] = useState(before.company), [work, setWork] = useState(before.work), [offers, setOffers] = useState<Draft[]>(was?.offers ?? []), [kept, setKept] = useState<number[]>(was?.kept ?? []), [note, setNote] = useState(was?.note ?? ''), [busy, setBusy] = useState(false), [line, setLine] = useState(0), ready = work.trim().length >= 10
  useEffect(() => { if (stage !== 'drafting') return; setLine(0); const t = setInterval(() => setLine((n) => Math.min(n + 1, lines.length - 1)), 5000); return () => clearInterval(t) }, [stage])
  useEffect(() => { if (memory) memory.current = { stage, offers, kept, note } }, [memory, stage, offers, kept, note])
  useEffect(() => { onBack?.(stage === 'ask' || busy ? null : () => { run.current++; setStage(stage === 'place' && offers.length ? 'pick' : 'ask') }); return () => onBack?.(null) }, [onBack, stage, busy, offers.length])
  const draft = async () => { if (first && offers.length && !note && company === before.company && work === before.work) return setStage('pick'); /* Nothing changed, so nothing is drafted twice */ const mine = ++run.current; setStage('drafting'); const r = await act(async () => { await api.update({ about: { company, work } }); return api.suggest({ company, work, adding: !first }) }); if (mine !== run.current) return; if (!r) return setStage('ask'); const have = new Set(first ? [] : s.workspaces.map((w) => w.name.toLowerCase())), fresh = r.drafts.filter((d) => !have.has(d.name.toLowerCase())); setOffers(fresh.length ? fresh : r.drafts); setKept(fresh.map((_, i) => i)); setNote(r.note ?? ''); setStage(r.ai ? 'pick' : 'stuck') }
  const create = async () => { setBusy(true); const ok = await act(async () => { await api.addMine({ workspaces: kept.map((k) => { const { why: _, ...w } = offers[k]!; return w }), replace: first }); return true }); setBusy(false); if (ok) { if (s.connections.length) setStage('place'); else onDone() } }

  if (stage === 'place') return <Places first={first} onDone={onDone} />

  if (stage === 'ask') return <form className="builder stack" onSubmit={(e) => { e.preventDefault(); if (ready) void draft() }}>
    <div className="heading"><h1>{first ? whole ? self ? 'Now, your work' : 'Now, the whole business' : 'Now, make it yours' : 'What would help next?'}</h1><p className="lead">{first ? whole ? self ? 'Tell us what you do. We set up a place for every part of it, even the parts you do not mention.' : changing(path) ? 'Tell us what you are taking on. We set up a place for every part of running it, even the parts you do not mention.' : 'Tell us about it. We set up a place for every part of running it, even the parts you do not mention.' : handed ? 'Tell us about the business and your work in it. We shape your experience around both.' : 'Tell us about your company and your role. We shape your experience around both.' : 'In your own words. Claude designs workspaces around you, not around a template.'}</p></div>
    <div className="told-pair"><label>{self ? 'What you do' : handed ? 'The business' : 'Your company'}<Told label="Your company" hint={self ? ALONE : handed ? changing(path) ? TRADE : SHOP : path.kind ? APART : COMPANY} rows={3} value={company} onChange={setCompany} /></label><label>{whole ? self ? 'What fills your week, and what slips' : changing(path) ? 'What you know, and what worries you' : 'What takes your time, and what worries you' : handed ? 'Your work in it' : 'Your role in it'}<Told label="Your role" hint={self ? SLIPS : whole ? changing(path) ? TAKING : KNOWN : handed ? HELPING : path.kind ? ROLE[path.seat] : WORK} rows={4} later value={work} onChange={setWork} /></label></div>
    <div className="actions">{onLater && <button type="button" className="quiet" onClick={onLater}>Do this later</button>}<span className="grow" /><button className="primary big" disabled={!ready}>Continue</button></div>
    <p className="help center">Kept on this {PC}, and sent to Claude to help with your work.</p></form>

  if (stage === 'drafting') return <div className="builder drafting" role="status"><div className="heading"><h1 key={line} className="turning">{saying[line]}</h1><p className="lead">This usually takes under a minute.</p></div><Plate size={220} grains={4200} /></div>

  if (stage === 'stuck') return <div className="builder stack"><div className="heading"><h1>Not quite yet</h1><p className="lead">{note}</p></div>{!s.hasKey && onKey ? <button className="primary big full" onClick={onKey}>Connect Claude</button> : <button className="primary big full" onClick={() => void draft()}>Try again</button>}<div className="asides"><button onClick={() => setStage('ask')}>Edit what I wrote</button><button onClick={() => setStage('pick')}>Use {(COUNT[offers.length] ?? offers.length).toString().toLowerCase()} simple ones</button></div></div>

  return <div className="builder stack"><div className="heading"><h1>{note ? `${COUNT[offers.length] ?? offers.length} simple places to start` : whole ? self ? 'Your work, in order' : 'The whole business, in order' : 'Made for how you work'}</h1><p className="lead">Tap to leave one out. You can change everything later.{old > 0 && ` ${old === 1 ? 'This replaces the workspace' : `These replace the ${old} workspaces`} you have now. Your chats are kept.`}</p></div>
    <div className="offers">{offers.map((x, i) => { const on = kept.includes(i), makes = produces(x.notes); return <button key={i} type="button" className="offer" style={{ animationDelay: `${i * 0.09}s` }} title={about(x.notes)} aria-pressed={on} onClick={() => setKept(on ? kept.filter((k) => k !== i) : [...kept, i].sort())}><Seal look={x} size={44} /><span className="grow"><strong>{x.name}</strong><small>{x.why ?? (makes.length ? makes.slice(0, 2).join(', ') : x.purpose)}</small></span><span className="tickmark"><Icon name="check" size={14} /></span></button> })}</div>
    <div className="actions">{!first && <button className="quiet" onClick={() => setStage('ask')}>Back</button>}<span className="grow" /><button className="primary big" disabled={!kept.length || busy} onClick={() => void create()}>{busy ? 'Creating' : kept.length === 1 ? 'Create this one' : `Create these ${kept.length}`}</button></div></div>
}
