import { useEffect, useState } from 'react'
import type { ConnectionKind, PastView } from '../../shared/types'
import { SIGN_IN, type Group, type SignInKind } from '../../shared/services'
import { SERVICES } from './Connections'
import { Icon } from './Icon'
import { Held, place, Sheet } from './Panels'
import { Open } from './Places'
import { Plate, Sounding } from './Pulse'
import { useStore } from './store'
import { Text } from './Text'

export type Months = 0 | 6 | 12 | 24
export const SPANS = [[6, '6 months'], [12, '12 months'], [24, '24 months'], [0, 'All time']] as const, MOST: Record<Months, number> = { 6: 4, 12: 6, 24: 9, 0: 12 }
/** What each service adds to a company's first files, said plainly. */
const DOCS = 'The plans, prices and processes you wrote down', TALK = 'What was decided, and who said they would do it'
const MONEY = 'What you earn, and what you pay for', WORK = 'What is under way, and what is stuck', BUILD = 'What you are building, and where it stands'
const BY_GROUP: Record<Group, string> = { books: 'What you earn, what you owe, and who owes you', banks: MONEY, spending: 'What you pay for, and to whom', paid: 'Who paid you, and when', selling: 'What sells, and who buys it', shipping: 'What you ship, and what is in stock', people: 'Your team, and your paydays', jobs: 'Your jobs, quotes and customers', customers: 'Your customers, and what they need', files: DOCS, projects: WORK, marketing: 'What your campaigns did', legal: 'What you signed, and what is due', startup: 'How your product is doing' }
export const GIVES: Record<ConnectionKind, string> = {
  ...(Object.fromEntries(Object.entries(SIGN_IN).map(([k, v]) => [k, BY_GROUP[v.group]])) as Record<SignInKind, string>),
  gmail: 'Who you work with, and what you agreed', calendar: 'Your rhythm, and what is coming up', meet: TALK, granola: TALK, fireflies: TALK, otter: TALK, fathom: TALK, drive: DOCS, notion: DOCS, coda: DOCS, google: 'Email, meetings and documents', mercury: 'What you earn, and what you pay for every month',
  github: BUILD, linear: BUILD, airtable: 'What your tables say about the business', attio: 'Your customers and open deals', calendly: 'Who has booked time with you', cal: 'Who has booked time with you', supabase: 'What your data says about the business', api: 'What this service knows about the business', mcp: 'What this service knows about the business'
}
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
export const busy = (p: PastView | null) => !!p && ['reading', 'sorting', 'writing', 'checking'].includes(p.stage)
const STAGES = [['reading', 'Read'], ['sorting', 'Sort'], ['writing', 'Write'], ['checking', 'Check']] as const
const NOW: Partial<Record<PastView['stage'], string>> = { reading: 'Reading your history', sorting: 'Putting it in order', writing: 'Writing your first files', checking: 'Checking every fact against its source' }
const says = (p: PastView) => p.stage === 'reading' ? p.latest[0] ? `Just found: ${p.latest[0]}` : 'One reader for each tool, all at the same time.' : p.stage === 'sorting' ? 'Joining what several tools agree on, and leaving out what is over.' : p.stage === 'writing' ? p.written ? `${p.written} of ${p.planned} written so far.` : `${plural(p.planned, 'file')} planned.` : 'Then it is yours to look over.'

/** The choice of what to read, and how far back. */
export function Choose({ months, setMonths, without, setWithout }: { months: Months; setMonths: (m: Months) => void; without: string[]; setWithout: (w: string[]) => void }) {
  const { s } = useStore()
  return <><div className="seg">{SPANS.map(([m, t]) => <button key={m} type="button" aria-pressed={months === m} onClick={() => setMonths(m)}>{t}</button>)}</div>
    <div className="offers">{s.connections.map((c) => { const on = !without.includes(c.id); return <button key={c.id} type="button" className="offer" aria-pressed={on} onClick={() => setWithout(on ? [...without, c.id] : without.filter((x) => x !== c.id))}><span className="paper"><Icon name={SERVICES[c.kind].icon} /></span><span className="grow"><strong>{c.name}</strong><small>{GIVES[c.kind]}</small></span><span className="tickmark"><Icon name="check" size={14} /></span></button> })}</div></>
}
export const Fair = ({ months, left }: { months: Months; left?: boolean }) => <p className={left ? 'help' : 'help center'}>Personal matters, pay and account numbers are left out. It uses up to ${MOST[months]} of your Claude budget, then stops and tells you how far it got.</p>

/** Started from Settings at any time, for every tool at once. */
export function BringHistory() {
  const { s, api, act, show } = useStore(), [months, setMonths] = useState<Months>(12), [without, setWithout] = useState<string[]>([]), [sure, setSure] = useState(false), [going, setGoing] = useState(false), ids = s.connections.map((c) => c.id).filter((c) => !without.includes(c))
  if (s.past && s.past.stage !== 'kept') return <button type="button" className="secondary left" onClick={() => show({ kind: 'history' })}>{busy(s.past) ? 'See how it is going' : 'Look at your history'}</button>
  return <div className="stack history-start"><Choose {...{ months, setMonths, without, setWithout }} /><Open sure={sure} set={setSure} /><Fair left months={months} />
    <button type="button" className="primary" disabled={!s.hasKey || going || !ids.length || (s.isPublic !== false && !sure)} onClick={() => { setGoing(true); void act(async () => { await api.bringHistory({ ids, months, publicOk: sure }); show({ kind: 'history' }) }).finally(() => setGoing(false)) }}>{going ? 'Starting' : 'Bring it in'}</button></div>
}

/** The sources, each with what its reader is doing right now. */
function Sources({ p }: { p: PastView }) {
  return <ul className="readers">{p.sources.map((x) => <li key={x.id} className={`is-${x.state}`}><Icon name={SERVICES[x.kind].icon} size={18} /><span className="grow"><strong>{x.name}</strong><small>{x.state === 'reading' ? x.doing : x.state === 'waiting' ? 'Next in line' : x.state === 'failed' ? x.left : x.left ? `${x.covered || 'Partly read'} Not read: ${x.left}` : x.covered || 'All read'}</small></span>{x.found > 0 && <b key={x.found}>{x.found}</b>}{x.state === 'done' && <Icon name="check" size={16} />}</li>)}</ul>
}
/** Everything about the import in one place: how it is going, what was found, and the choice of what to keep. */
export function History({ onDone, first }: { onDone: () => void; first?: boolean }) {
  const { s, api, act } = useStore(), p = s.past, draft = p?.proposal ? s.proposals.find((x) => x.id === p.proposal) : undefined
  const [off, setOff] = useState<string[]>([]), [read, setRead] = useState<string | null>(null), [sending, setSending] = useState(false), [sure, setSure] = useState(false), [turning, setTurning] = useState(false)
  useEffect(() => setOff([]), [p?.id])
  if (!p) return <div className="history"><p className="lead center">There is nothing here right now.</p></div>
  const Top = ({ title, lead }: { title: string; lead: string }) => <div className="heading"><h1>{title}</h1><p className="lead">{lead}</p></div>
  if (busy(p)) return <div className="history" role="status"><Plate size={first ? 170 : 200} grains={3200} /><Top title={NOW[p.stage]!} lead={says(p)} />
    <ol className="stages">{STAGES.map(([k, t], i) => { const at = STAGES.findIndex(([x]) => x === p.stage); return <li key={k} className={i < at ? 'done' : i === at ? 'now' : ''}>{t}</li> })}</ol>
    {p.counts.length > 0 && <div className="counts">{p.counts.slice(0, 5).map((c) => <span key={c.what}><b key={c.n}>{c.n}</b>{c.what}</span>)}</div>}<Sources p={p} />
    <p className="help center">{first ? 'This can take a while, and it carries on by itself. ' : ''}Nothing is saved until you say so.</p><div className="asides"><button type="button" onClick={() => void act(() => api.pastStop())}>Stop</button></div></div>
  if (p.stage === 'stopped' || p.stage === 'empty') return <div className="history"><Top title={p.stage === 'empty' ? 'Nothing to bring in yet' : 'It stopped before the end'} lead={p.note} /><Sources p={p} /><div className="actions"><button type="button" className="quiet" onClick={() => void act(async () => { await api.pastClear({ drop: false }); onDone() })}>Let it go</button><span className="grow" />{p.stage === 'stopped' && <button type="button" className="primary" onClick={() => void act(() => api.pastAgain())}>Carry on</button>}</div>{p.stage === 'stopped' && <p className="help center">What was already read is kept, and is not read again.</p>}</div>
  if (p.stage === 'kept' || !draft) return <div className="history"><Sounding done title={`${plural(p.files.length, 'file')} ${p.here ? 'in your Knowledge Base' : 'on the way. They appear once GitHub finishes its checks'}.`} /></div>
  const one = read ? draft.files.find((f) => f.path === read) : undefined
  if (one) return <div className="history"><button type="button" className="quiet left" onClick={() => setRead(null)}><Icon name="back" size={16} />All files</button><div className="reading"><Text>{one.body}</Text></div></div>
  const files = p.files.filter((f) => draft.files.some((x) => x.path === f.path)), keep = files.filter((f) => !off.includes(f.path)), areas = [...new Set(files.map((f) => place(f.path)))], held = draft.problems.filter((x) => keep.some((f) => x.includes(f.path)) || !files.some((f) => x.includes(f.path)))
  const go = () => { setSending(true); void act(async () => { const r = await api.pastKeep({ hash: draft.hash, keep: keep.map((f) => f.path) }); if (r.status === 'stuck') throw new Error(r.note ?? 'That did not go through') }).finally(() => setSending(false)) }
  if (sending) return <div className="history"><Sounding done={false} title="" doing={`${plural(keep.length, 'file')}, on the way to your Knowledge Base`} /></div>
  return <div className="history found-it"><Top title="Here is what we found" lead={p.picture} />
    {p.counts.length > 0 && <div className="counts">{p.counts.slice(0, 5).map((c) => <span key={c.what}><b>{c.n}</b>{c.what}</span>)}</div>}
    {p.note && <div className="notice" role="note">{p.note}</div>}
    {held.length > 0 && <Held id={draft.id} problems={held} can />}
    <p className="help">{plural(files.length, 'file')}, each with its sources. Open any of them. Untick what you do not want.</p>
    {areas.map((a) => <section key={a} aria-label={a}><h3>{a}</h3><div className="keepers">{files.filter((f) => place(f.path) === a).map((f) => { const on = !off.includes(f.path); return <div key={f.path} className={on ? 'keeper' : 'keeper off'}><button type="button" className="grow" onClick={() => setRead(f.path)}><strong>{f.title}</strong><small>{f.about}</small></button><button type="button" className="tickmark" role="checkbox" aria-checked={on} aria-label={`Keep ${f.title}`} onClick={() => setOff(on ? [...off, f.path] : off.filter((x) => x !== f.path))}><Icon name="check" size={14} /></button></div> })}</div></section>)}
    {p.questions.length > 0 && <section aria-label="Only you can settle these"><h3>Only you can settle these</h3><ul className="settle">{p.questions.map((q) => <li key={q}>{q}</li>)}</ul></section>}
    <details className="tech"><summary>What was read</summary><Sources p={p} /></details><Open sure={sure} set={setSure} />
    {turning ? <div className="actions"><p className="grow">Turn all of it down? The drafts are deleted, and your tools are not touched.</p><button type="button" className="quiet" onClick={() => setTurning(false)}>Go back</button><button type="button" className="secondary" onClick={() => void act(async () => { await api.pastClear({ drop: true }); onDone() })}>Yes, turn it down</button></div>
      : <div className="actions"><button type="button" className="quiet" onClick={() => setTurning(true)}>Turn it all down</button><span className="grow" /><button type="button" className="primary big" disabled={!keep.length || held.length > 0 || (s.isPublic !== false && !sure)} onClick={go}>{keep.length === files.length ? `Keep all ${files.length}` : `Keep ${keep.length}`}</button></div>}</div>
}
export function HistorySheet() { const { show } = useStore(); return <Sheet wide title="Your history" className="history-sheet"><History onDone={() => show(null)} /></Sheet> }

/** On the home screen: how the import is going, then what it found, then where to begin. */
export function HistoryCard() {
  const { s, show, api, act, phone } = useStore(), p = s.past; if (!p || p.stage === 'empty') return null
  const n = p.counts.reduce((t, c) => t + c.n, 0), files = plural(p.files.length, 'file')
  if (p.stage === 'kept') {
    const best = [...p.files.filter((f) => f.first), ...p.files.filter((f) => !f.first)].slice(0, p.files.length > 3 ? 4 : 2); if (!p.here || phone) return null
    return <section className="recent begin" aria-label="Start here"><h2>Start here<button className="clear" onClick={() => void act(() => api.pastClear({ drop: false }))}>Clear</button></h2><div>{best.map((f) => <button key={f.path} onClick={() => show({ kind: 'page', path: f.path })}><Icon name="page" size={18} /><span className="grow"><strong>{f.title}</strong><small>{f.about}</small></span></button>)}</div></section>
  }
  const [title, line, word] = busy(p) ? [NOW[p.stage]!, n ? `${n} things found so far` : 'It carries on while you work', 'Watch'] : p.stage === 'ready' ? ['Your history is ready', `${files} to look over`, 'Open'] : ['Your history stopped before the end', p.note, 'Open']
  return <button className="brief" disabled={phone} onClick={() => show({ kind: 'history' })}><span className="paper">{busy(p) ? <Plate size={38} grains={420} /> : <Icon name="history" size={20} />}</span><span className="grow"><strong>{title}</strong><small>{line}</small></span><span className="hint">{phone ? 'On your Mac' : word}</span></button>
}
