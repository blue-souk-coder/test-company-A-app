import { useEffect, useRef, useState, type ReactNode } from 'react'
import { CHIEF } from '../../shared/chief'
import type { EarlierSetup, ProposalFile, PageHit, PageView } from '../../shared/types'
import { Draft } from './Chat'
import { alone, others, signers } from '../../shared/path'
import { TellIcon } from './Care'
import { Icon, IconButton } from './Icon'
import { Settings } from './Settings'
import { SpaceEditor } from './Space'
import { lookFor, Seal } from './Seal'
import { Builder } from './Builder'
import { Commit, toApprove } from './Commit'
import { Sounding } from './Pulse'
import { Mic } from './Told'
import { HistorySheet } from './History'
import { Help } from './Tour'
import { useStore } from './store'
import { Text } from './Text'
import { PC, held } from '../../shared/computer'

export const FOLDER: Record<string, string> = { strategy: 'Strategy', governance: 'Governance', business: 'Business', finance: 'Finance', product: 'Product', market: 'Market', operations: 'Operations', people: 'People', legal: 'Legal', brand: 'Brand', data: 'Data', security: 'Security', meetings: 'Meetings', docs: 'Guides', archive: 'Archive', '.claude': 'Workspaces' }
export const place = (path: string) => (path.startsWith('.claude/agents/') ? 'Helpers' : path.includes('/') ? FOLDER[path.split('/')[0]!] ?? path.split('/')[0]! : 'Main file')

export function Sheet({ title, children, foot, wide, className = '' }: { title: string; children: ReactNode; foot?: ReactNode; wide?: boolean; className?: string }) {
  const { show, phone } = useStore(), ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    ref.current?.focus()
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') show(null) }
    addEventListener('keydown', esc)
    return () => { removeEventListener('keydown', esc); before?.focus?.() }
  }, [show])
  return <section ref={ref} tabIndex={-1} className={`sheet${wide ? ' wide' : ''} ${className}`} role="dialog" aria-label={title}><header><h2 className="grow">{title}</h2>{!phone && <TellIcon />}<IconButton name="close" label="Close" onClick={() => show(null)} /></header><div className="sheet-body">{children}</div>{foot && <footer>{foot}</footer>}</section>
}

export function Panels() {
  const { panel, chat, show, setTour } = useStore()
  if (!panel) return null
  switch (panel.kind) {
    case 'past': return <Past />
    case 'search': return <Search />
    case 'waiting': return <Waiting />
    case 'settings': return <Settings at={panel.at} />
    case 'help': return <Help onTour={() => { show(null); setTour(true) }} />
    case 'builder': return <Sheet wide title="New workspaces"><Builder onDone={() => show(null)} /></Sheet>
    case 'org': return null // It fills the window, so the shell draws it
    case 'history': return <HistorySheet />
    case 'commit': return <Commit />
    case 'earlier': return <Earlier key={panel.id} id={panel.id} />
    case 'space': return <SpaceEditor key={panel.id} id={panel.id} />
    case 'review': return <Review key={panel.id} id={panel.id} back={panel.back} />
    case 'page': return <Page key={panel.path} path={panel.path} />
    case 'work': { const d = chat?.items.flatMap((i) => (i.type === 'deliverable' && i.deliverable.id === panel.id ? [i.deliverable] : []))[0]; return d ? <Sheet title={d.title}><Text>{d.body}</Text></Sheet> : null }
  }
}

function Past() {
  const { s, open, fresh, show } = useStore(), [find, setFind] = useState(''), [more, setMore] = useState(60), q = find.trim().toLowerCase(), all = q ? s.chats.filter((c) => c.title.toLowerCase().includes(q)) : s.chats
  return <Sheet title="Past chats"><button className="secondary full" onClick={fresh}>New chat</button>{s.chats.length > 12 && <label className="find"><Icon name="search" size={18} /><input type="search" maxLength={60} aria-label="Find a chat" placeholder="Find a chat" value={find} onChange={(e) => { setFind(e.target.value); setMore(60) }} /></label>}<div className="list">{all.slice(0, more).map((c) => { const w = s.workspaces.find((x) => x.id === c.workspace); return (
    <button key={c.id} className="row" onClick={() => open(c.id)}><Seal look={lookFor(s.settings.looks, w)} size={34} /><span className="grow"><strong>{c.title}</strong><small>{new Date(c.updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, {w ? w.name : `with ${CHIEF.name}`}</small></span></button>) })}
    {all.length > more && <button className="secondary full" onClick={() => setMore(more + 200)}>Show older chats</button>}{!!q && !all.length && <p className="empty">No chat is called that.</p>}{!s.chats.length && <p className="empty">Your chats will appear here. They stay on this {PC}.</p>}</div>{!!s.earlier && <button className="source" onClick={() => show({ kind: 'settings', at: 'spaces' })}>Chats from an earlier setup</button>}</Sheet>
}
/** One setup from the archive. Everything in it can be opened, and brought back piece by piece or whole. */
function Earlier({ id }: { id: string }) {
  const { s, api, act, show, open } = useStore(), [all, setAll] = useState<EarlierSetup[] | null>(null), [busy, setBusy] = useState(false), [sure, setSure] = useState(false)
  useEffect(() => { void api.setups().then(setAll, () => {}) }, [api, s])
  const x = all?.find((k) => k.id === id); if (!x) return null
  const work = (job: () => Promise<unknown>, then?: () => void) => { setBusy(true); void act(async () => { await job(); then?.() }).finally(() => setBusy(false)) }, day = (at: string) => new Date(at).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })
  return <Sheet wide title={`Setup until ${day(x.at)}`}><button className="source" onClick={() => show({ kind: 'settings', at: 'spaces' })}>Back to workspaces</button>
    <p className="lead">{x.here ? 'Team chat and the Knowledge Base carried on, because the company is the same.' : `This was for ${x.company}. Its Knowledge Base and team chat are safe on GitHub, and come back when you switch to it.`}</p>
    {!!x.workspaces.length && <><h3>Workspaces</h3><div className="list">{x.workspaces.map((w) => <div key={w.id} className="row still"><Seal look={w} size={36} /><span className="grow"><strong>{w.name}</strong><small>{w.purpose}</small></span><button className="secondary" disabled={busy} aria-label={`Bring back ${w.name}`} onClick={() => work(() => api.workspaceReturn({ id, workspace: w.id }))}>Bring back</button></div>)}</div></>}
    <h3>Chats</h3>{x.chats.length ? <><div className="list">{x.chats.map((c) => <button key={c.id} className="row" onClick={() => open(c.id)}><span className="grow"><strong>{c.title}</strong><small>{day(c.updatedAt)}, {x.workspaces.find((w) => w.id === c.workspace)?.name ?? `with ${CHIEF.name}`}</small></span><span className="hint">Open</span></button>)}</div><button className="secondary left" disabled={busy} onClick={() => work(() => api.setupJoin({ id }))}>Bring {x.chats.length === 1 ? 'this chat' : `all ${x.chats.length} chats`} into my setup</button></> : <p className="empty">{x.came ? 'Its chats are with you, under Past chats.' : 'It had no chats.'}</p>}
    <section className="swap"><h3>Go back to this setup</h3><p>Everything here becomes your setup again. The one you have now takes its place in the archive.</p>{sure ? <div className="actions"><button className="quiet" disabled={busy} onClick={() => setSure(false)}>Cancel</button><button className="primary" disabled={busy} onClick={() => work(() => api.setupReturn({ id }), () => location.reload())}>{busy ? 'Switching' : 'Yes, switch'}</button></div> : <button className="secondary left" onClick={() => setSure(true)}>Switch back</button>}</section>
  </Sheet>
}
function Search() {
  const { api, show } = useStore(), [text, setText] = useState(''), [hits, setHits] = useState<PageHit[] | null>(null)
  useEffect(() => { let live = true; const t = setTimeout(() => { if (text.trim()) api.search({ text }).then((h) => live && setHits(h), () => live && setHits([])); else setHits(null) }, 180); return () => { live = false; clearTimeout(t) } }, [text, api])
  return <Sheet title="Search"><input className="field" autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Find a file" aria-label="Find a file" /><div className="list">{hits?.map((h) => <button key={h.path} className="row" onClick={() => show({ kind: 'page', path: h.path })}><span className="grow"><strong>{h.title}</strong><small>{h.excerpt}</small></span><span className="hint">{place(h.path)}</span></button>)}{hits && !hits.length && <p className="empty">Nothing found. Try fewer words, or bring the question to {CHIEF.name}.</p>}</div></Sheet>
}
function Waiting() {
  const { s } = useStore()
  const now = s.proposals.filter((p) => ['ready', 'stuck'].includes(p.status)), sent = s.proposals.filter((p) => !['ready', 'stuck'].includes(p.status)).slice(0, 15)
  return <Sheet title="Waiting for you"><div className="list cards">{now.map((p) => <Draft key={p.id} id={p.id} />)}{!now.length && <p className="empty">Nothing needs you right now.</p>}</div>{!!sent.length && <><h3>Already approved</h3><div className="list cards">{sent.map((p) => <Draft key={p.id} id={p.id} />)}</div></>}</Sheet>
}
function Page({ path }: { path: string }) {
  const { api } = useStore(), [page, setPage] = useState<PageView | null>(null), [error, setError] = useState('')
  useEffect(() => { api.page({ path }).then(setPage, (e: Error) => setError(e.message.includes('ENOENT') ? 'That file is not in the Knowledge Base.' : e.message)) }, [api, path])
  return <Sheet title={page?.title ?? 'File'}>{error && <p className="empty">{error}</p>}{page && <>{page.warnings.map((w) => <div key={w} className="notice">{w}</div>)}<p className="meta">{[place(page.path), page.owner && `Kept by ${page.owner}`, page.updated && `Updated ${page.updated}`].filter(Boolean).join(' · ')}</p><Text from={page.path}>{page.body.replace(/^\s*# .+\n/, '')}</Text></>}</Sheet>
}

/** What a changed file gains and loses, without the settings block at the top. */
function changes(diff: string, path: string) {
  const part = diff.split(/^diff --git /m).find((d) => d.includes(` b/${path}\n`)) ?? ''
  return part.split('\n').filter((l) => /^[+-](?![+-]{2} )/.test(l) && l.slice(1).trim() && !/^.\s*\|[\s|:-]+$/.test(l) && !/^.(last_updated|id|status|tags):/.test(l)).map((l) => ({ add: l[0] === '+', text: l.slice(1).replace(/^#+ /, '').trim().replace(/^([a-z]+(?:_[a-z]+)*): /, (_, k: string) => `${LABEL[k] ?? `${k.charAt(0).toUpperCase()}${k.slice(1).replace(/_/g, ' ')}`}: `) }))
}
/** The labels at the top of a file, as a person would say them. */
const LABEL: Record<string, string> = { pii: 'Personal details', primary_domain: 'Part of the company', review_cadence: 'Looked over', next_review: 'Next look', legal_entity: 'Company' }
/** What the checker said, in plain words, with files that lack the same thing told together. Anything it does not know stays as it was. */
export function inWords(problems: string[]): string[] {
  const alike = new Map<string, string[]>(), rest: string[] = []
  for (const x of problems) {
    const m = /^([^\s:]+\.md):.*?(?:'([\w-]+)' is a required property|('[^']*') is not one of)/.exec(x); if (!m) { rest.push(x); continue }
    const what = m[2] ? `a setting this Knowledge Base asks for: ${m[2].replaceAll('_', ' ')}` : `an allowed value in place of ${m[3]}`; alike.set(what, [...(alike.get(what) ?? []), m[1]!])
  }
  return [...[...alike].map(([what, f]) => `${f.length === 1 ? `${f[0]} needs` : `${f.length} files need`} ${what}`), ...rest]
}
/** Why a draft cannot be approved yet, and one press that puts it right. Nothing is saved by it. */
export function Held({ id, problems, can }: { id: string; problems: string[]; can: boolean }) {
  const { api, act, phone } = useStore(), [on, setOn] = useState(false), [tried, setTried] = useState(false), said = inWords(problems)
  return <div className="notice held" role="status"><strong>{on ? 'Putting it right' : 'Not ready yet'}</strong><ul>{said.slice(0, 12).map((x) => <li key={x}>{x}</li>)}</ul>{said.length > 12 && <p>And {said.length - 12} more.</p>}{tried && !on && <p>This is what is left. Press Edit and say how to fill it in, or try again.</p>}
    {can && !phone && <button type="button" className="secondary" disabled={on} onClick={() => { setOn(true); void act(() => api.mend({ id })).finally(() => { setOn(false); setTried(true) }) }}>{on ? 'One moment' : 'Put it right'}</button>}</div>
}
/** Something saved after this draft changed the same words. One press joins the two, and the person looks it over again. */
function Behind({ id }: { id: string }) {
  const { api, act, phone } = useStore(), [on, setOn] = useState(false)
  return <div className="notice held" role="status"><strong>{on ? 'Bringing it up to date' : 'Something newer is saved'}</strong><p>{on ? 'Joining this with what was saved meanwhile. It takes a moment.' : `Another commit changed the same part of a file first. Your draft is safe. ${phone ? 'Open it on your computer to bring it up to date.' : 'Bring it up to date, then look it over again.'}`}</p>{!phone && <button type="button" className="secondary" disabled={on} onClick={() => { setOn(true); void act(() => api.freshen({ id })).finally(() => setOn(false)) }}>{on ? 'One moment' : 'Bring it up to date'}</button>}</div>
}
/** The point of a draft in a sentence or two. The rest is there for whoever wants it. */
function Gist({ text }: { text: string }) {
  const [all, setAll] = useState(false), two = /^(?:[\s\S]*?[.!?](?=\s|$)){1,2}/.exec(text)?.[0] ?? text, short = two.length > 260 ? `${two.slice(0, 240).replace(/\s+\S*$/, '')}...` : two
  return <p className="lead">{all ? text : short}{!all && short.trim() !== text.trim() && <> <button className="more" onClick={() => setAll(true)}>More</button></>}</p>
}
/** One file, closed until somebody wants to read it. What it says now comes first, and what was taken out only when asked for. */
function Leaf({ f, lines }: { f: ProposalFile; lines: { add: boolean; text: string }[] }) {
  const [old, setOld] = useState(false), now = lines.filter((l) => l.add), gone = lines.filter((l) => !l.add)
  return <details className="leaf" open={f.turns ? true : undefined}><summary><span className="grow"><strong>{f.title}</strong><small>{f.isNew ? 'New file' : 'Updated'}{f.path.includes('/') && !f.turns ? ` in ${place(f.path)}` : ''}</small></span><span className="hint">Read</span></summary>
    {f.isNew ? <Text from={f.path}>{f.body}</Text> : <div className="now">{now.length > 0 ? now.map((l, i) => <p key={i}>{l.text}</p>) : <p className="empty">{gone.length ? 'Something was taken out, and nothing was added.' : 'Only small details about the file change.'}</p>}
      {gone.length > 0 && <button className="source" aria-expanded={old} onClick={() => setOld(!old)}>{old ? 'Hide the old wording' : `See the old wording (${gone.length} ${gone.length === 1 ? 'line' : 'lines'})`}</button>}{old && <div className="was">{gone.map((l, i) => <p key={i}>{l.text}</p>)}</div>}</div>}</details>
}
function Review({ id, back }: { id: string; back?: 'commit' }) {
  const { s, api, act, show, phone } = useStore()
  const p = s.proposals.find((x) => x.id === id)
  const [both, setBoth] = useState(false), [sure, setSure] = useState(false), [stage, setStage] = useState<'look' | 'sending' | 'sent'>('look'), [edit, setEdit] = useState<string | null>(null), words = useRef<HTMLTextAreaElement>(null)
  useEffect(() => setSure(false), [p?.hash])
  useEffect(() => { if (stage !== 'sent') return; const t = setTimeout(() => show(back || (!phone && toApprove(s).length) ? { kind: 'commit' } : null), 2300); return () => clearTimeout(t) }, [stage])
  if (!p) return null
  const solo = alone(s.settings.path), team = others(s.settings.path) || 'your team'
  const job = s.drafting.find((d) => d.chat === p.chatId), busy = stage !== 'look', open_ = ['ready', 'stuck'].includes(p.status), blocked = p.problems.length > 0 || ((p.rules || p.policy) && !both) || busy || !!job, leave = () => show(back ? { kind: back } : null)
  const approve = async () => { if (phone && !sure) return setSure(true); setStage('sending'); const [done] = await Promise.all([act(() => api.approve({ id, hash: p.hash, rulesConfirmed: both })), new Promise((r) => setTimeout(r, 1500))]); setSure(false); setStage(done && done.status !== 'stuck' ? 'sent' : 'look') }
  const revise = () => { const text = edit!.trim(); if (text) void act(async () => { await api.revise({ id, text }); setEdit(null) }) }
  if (busy) return <Sheet wide title="Commit"><Sounding done={stage === 'sent'} title={p.rules && !p.first ? `${signers(s.settings.path).sign} on GitHub, then ${solo ? 'it is saved' : 'everyone has it'}.` : `${p.title}. ${solo ? 'It is saved' : 'Everyone has it'} once GitHub finishes its checks.`} /></Sheet>
  return (
    <Sheet wide title={open_ ? 'Look it over' : p.title} foot={open_ && edit === null ? <>
      <button className="quiet" onClick={() => void act(async () => { await api.discard({ id }); leave() })}>Reject</button>
      {p.chatId && !p.behind && <button className="secondary" disabled={!!job} onClick={() => setEdit('')}>Edit</button>}
      {!p.behind && <button className="primary go" disabled={blocked} onClick={() => void approve()}>{phone && sure ? 'Yes, commit it' : 'Approve and commit'}</button>}</> : undefined}>
      {back && <button className="source" onClick={() => show({ kind: back })}>Back</button>}
      {edit !== null && <div className="told revise"><label>What should change?<textarea ref={words} autoFocus className="field" rows={3} maxLength={6000} value={edit} placeholder="Say who decided this, and shorten the first part." onChange={(e) => setEdit(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && e.metaKey) revise() }} /></label><Mic field={words} small value={edit} onChange={setEdit} /><div className="actions"><button className="quiet" onClick={() => setEdit(null)}>Cancel</button><button className="primary" disabled={edit.trim().length < 2} onClick={revise}>Redraft it</button></div></div>}
      {job && <div className="notice" role="status"><strong>Redrafting</strong>{job.doing}<span className="job-fill" style={{ transform: `scaleX(${job.share})` }} /></div>}
      {open_ ? <><h1 className="review-title">{p.title}</h1><Gist text={p.summary} /></> : <div className="notice good">{STATUS_LONG[p.status] ?? ''}</div>}
      {p.behind ? <Behind id={p.id} /> : p.note && <div className="notice">{p.note}</div>}
      {!!p.problems.length && <Held id={p.id} problems={p.problems} can={open_ && !job} />}
      <div className="leaves">{[...p.files].sort((a, b) => Number(a.path.startsWith('.')) - Number(b.path.startsWith('.'))).map((f) => <Leaf key={f.path} f={f} lines={f.isNew ? [] : f.turns ?? changes(p.diff, f.path)} />)}</div>
      {(p.rules || p.policy) && open_ && !p.problems.length && <label className="tick"><input type="checkbox" checked={both} onChange={(e) => setBoth(e.target.checked)} /><span>This changes how things work for everyone. {p.first ? 'I have looked these files over.' : p.rules ? signers(s.settings.path).agreed : 'I have looked it over.'}</span></label>}
      {open_ && !p.behind && !p.problems.length && <p className="ok">{solo ? 'Saved once you approve.' : `${team.charAt(0).toUpperCase()}${team.slice(1)} sees this once you approve.`}</p>}
      <details className="tech"><summary>Technical details</summary><pre>{p.diff.replace(/(data:image\/png;base64,)[A-Za-z0-9+/=]+/g, '$1 (a picture)')}</pre>{p.url && (phone ? <a className="source" href={p.url} target="_blank" rel="noreferrer noopener">See it on GitHub</a> : <button className="source" onClick={() => void act(() => api.openExternal({ url: p.url! }))}>See it on GitHub</button>)}</details>
    </Sheet>
  )
}
const STATUS_LONG: Record<string, string> = { saving: 'Committing now.', checking: 'Approved. GitHub is running the final checks, then it is committed by itself.', 'needs-founders': 'Sent to GitHub, where a rules change is signed off.', saved: 'Committed. It is in your Knowledge Base.' }
