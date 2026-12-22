import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { PageHit, PageView } from '../../shared/types'
import { Draft } from './Chat'
import { IconButton } from './Icon'
import { Settings } from './Settings'
import { SpaceEditor } from './Space'
import { lookFor, Seal } from './Seal'
import { Builder } from './Builder'
import { Commit } from './Commit'
import { FileSession } from './File'
import { Help } from './Tour'
import { useStore } from './store'
import { Text } from './Text'

export const FOLDER: Record<string, string> = { strategy: 'Strategy', governance: 'Governance', business: 'Business', finance: 'Finance', product: 'Product', market: 'Market', operations: 'Operations', people: 'People', legal: 'Legal', brand: 'Brand', data: 'Data', security: 'Security', meetings: 'Meetings', docs: 'Guides', archive: 'Archive', '.claude': 'Workspaces' }
export const place = (path: string) => (path.includes('/') ? FOLDER[path.split('/')[0]!] ?? path.split('/')[0]! : 'Main page')

export function Sheet({ title, children, foot, wide, className = '' }: { title: string; children: ReactNode; foot?: ReactNode; wide?: boolean; className?: string }) {
  const { show } = useStore(), ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    ref.current?.focus()
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') show(null) }
    addEventListener('keydown', esc)
    return () => { removeEventListener('keydown', esc); before?.focus?.() }
  }, [show])
  return <section ref={ref} tabIndex={-1} className={`sheet${wide ? ' wide' : ''} ${className}`} role="dialog" aria-label={title}><header><h2>{title}</h2><IconButton name="close" label="Close" onClick={() => show(null)} /></header><div className="sheet-body">{children}</div>{foot && <footer>{foot}</footer>}</section>
}

export function Panels({ change }: { change: (t: string) => void }) {
  const { panel, chat, show, setTour } = useStore()
  if (!panel) return null
  switch (panel.kind) {
    case 'past': return <Past />
    case 'search': return <Search />
    case 'waiting': return <Waiting />
    case 'settings': return <Settings at={panel.at} />
    case 'help': return <Help onTour={() => { show(null); setTour(true) }} />
    case 'builder': return <Sheet wide title="New workspaces"><Builder onDone={() => show(null)} /></Sheet>
    case 'file': return <FileSession />
    case 'commit': return <Commit />
    case 'space': return <SpaceEditor key={panel.id} id={panel.id} />
    case 'review': return <Review key={panel.id} id={panel.id} back={panel.back} change={change} />
    case 'page': return <Page key={panel.path} path={panel.path} />
    case 'work': { const d = chat?.items.flatMap((i) => (i.type === 'deliverable' && i.deliverable.id === panel.id ? [i.deliverable] : []))[0]; return d ? <Sheet title={d.title}><Text>{d.body}</Text></Sheet> : null }
  }
}

function Past() {
  const { s, open, fresh } = useStore()
  return <Sheet title="Past chats"><button className="secondary full" onClick={fresh}>New chat</button><div className="list">{s.chats.map((c) => { const w = s.workspaces.find((x) => x.id === c.workspace); return (
    <button key={c.id} className="row" onClick={() => open(c.id)}><Seal look={lookFor(s.settings.looks, w)} size={34} /><span className="grow"><strong>{c.title}</strong><small>{w?.name ?? 'Chief of Staff'}, {new Date(c.updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</small></span></button>) })}
    {!s.chats.length && <p className="empty">Your chats will appear here. They stay on this Mac.</p>}</div></Sheet>
}
function Search() {
  const { api, show } = useStore(), [text, setText] = useState(''), [hits, setHits] = useState<PageHit[] | null>(null)
  useEffect(() => { let live = true; const t = setTimeout(() => { if (text.trim()) api.search({ text }).then((h) => live && setHits(h), () => live && setHits([])); else setHits(null) }, 180); return () => { live = false; clearTimeout(t) } }, [text, api])
  return <Sheet title="Search"><input className="field" autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Find a page" aria-label="Find a page" /><div className="list">{hits?.map((h) => <button key={h.path} className="row" onClick={() => show({ kind: 'page', path: h.path })}><span className="grow"><strong>{h.title}</strong><small>{h.excerpt}</small></span><span className="hint">{place(h.path)}</span></button>)}{hits && !hits.length && <p className="empty">Nothing found. Try fewer words, or ask the Chief of Staff.</p>}</div></Sheet>
}
function Waiting() {
  const { s } = useStore()
  const now = s.proposals.filter((p) => ['ready', 'stuck'].includes(p.status)), sent = s.proposals.filter((p) => !['ready', 'stuck'].includes(p.status)).slice(0, 15)
  return <Sheet title="Waiting for you"><div className="list cards">{now.map((p) => <Draft key={p.id} id={p.id} />)}{!now.length && <p className="empty">Nothing needs you right now.</p>}</div>{!!sent.length && <><h3>Already approved</h3><div className="list cards">{sent.map((p) => <Draft key={p.id} id={p.id} />)}</div></>}</Sheet>
}
function Page({ path }: { path: string }) {
  const { api } = useStore(), [page, setPage] = useState<PageView | null>(null), [error, setError] = useState('')
  useEffect(() => { api.page({ path }).then(setPage, (e: Error) => setError(e.message.includes('ENOENT') ? 'That page is not in the Knowledge Base.' : e.message)) }, [api, path])
  return <Sheet title={page?.title ?? 'Page'}>{error && <p className="empty">{error}</p>}{page && <>{page.warnings.map((w) => <div key={w} className="notice">{w}</div>)}<p className="meta">{[place(page.path), page.owner && `Kept by ${page.owner}`, page.updated && `Updated ${page.updated}`].filter(Boolean).join(' · ')}</p><Text from={page.path}>{page.body.replace(/^\s*# .+\n/, '')}</Text></>}</Sheet>
}

/** What a changed page gains and loses, without the settings block at the top. */
function changes(diff: string, path: string) {
  const part = diff.split(/^diff --git /m).find((d) => d.includes(` b/${path}\n`)) ?? ''
  return part.split('\n').filter((l) => /^[+-](?![+-]{2} )/.test(l) && l.slice(1).trim() && !/^.(last_updated|id|status|tags):/.test(l)).map((l) => ({ add: l[0] === '+', text: l.slice(1).replace(/^#+ /, '').trim() }))
}
function Review({ id, back, change }: { id: string; back?: 'commit'; change: (t: string) => void }) {
  const { s, api, act, show, phone, open, chat } = useStore()
  const p = s.proposals.find((x) => x.id === id)
  const [both, setBoth] = useState(false), [sure, setSure] = useState(false), [busy, setBusy] = useState(false)
  useEffect(() => setSure(false), [p?.hash])
  if (!p) return null
  const open_ = ['ready', 'stuck'].includes(p.status), blocked = p.problems.length > 0 || (p.rules && !both) || busy
  const approve = async () => { if (phone && !sure) return setSure(true); setBusy(true); const done = await act(() => api.approve({ id, hash: p.hash, rulesConfirmed: both })); if (done && back) return show({ kind: back }); setBusy(false); setSure(false) }
  return (
    <Sheet wide title={open_ ? 'Look it over' : p.title} foot={open_ ? <>
      <button className="quiet" disabled={busy} onClick={() => void act(async () => { await api.discard({ id }); show(back ? { kind: back } : null) })}>Set aside</button>
      {p.chatId && <button className="secondary" disabled={busy} onClick={() => { if (chat?.id !== p.chatId) open(p.chatId!); else show(null); change(`In "${p.title}", please change `) }}>Change something</button>}
      <button className="primary" disabled={blocked} onClick={() => void approve()}>{busy ? 'Saving' : phone && sure ? 'Yes, save it' : 'Approve and save'}</button></> : undefined}>
      {back && <button className="source" onClick={() => show({ kind: back })}>Back to your commits</button>}
      {open_ ? <><h1 className="review-title">{p.title}</h1><p className="lead">{p.summary}</p></> : <div className="notice good">{STATUS_LONG[p.status] ?? ''}</div>}
      {p.note && <div className="notice">{p.note}</div>}
      {!!p.problems.length && <div className="notice"><strong>Not ready yet</strong><ul>{p.problems.map((x) => <li key={x}>{x}</li>)}</ul></div>}
      {open_ && !p.problems.length && <p className="ok">All checks passed. Your team sees this once you approve.</p>}
      {p.files.map((f) => { const lines = f.isNew ? [] : changes(p.diff, f.path); return (
        <article key={f.path} className="leaf"><p className="meta">{f.isNew ? 'New page' : 'Changed page'} in {place(f.path)}</p>
          {f.isNew ? <Text from={f.path}>{f.body}</Text> : <><h3>{f.title}</h3>{lines.map((l, i) => <p key={i} className={l.add ? 'added' : 'removed'}><span className="sr">{l.add ? 'Added: ' : 'Removed: '}</span>{l.text}</p>)}{!lines.length && <p className="empty">Only small details about the page change.</p>}</>}
        </article>) })}
      {p.rules && open_ && <label className="tick"><input type="checkbox" checked={both} onChange={(e) => setBoth(e.target.checked)} /><span>This changes how things work for everyone. Both founders have agreed to it.</span></label>}
      <details className="tech"><summary>Show technical details</summary><pre>{p.diff}</pre></details>
      {p.url && (phone ? <a className="source" href={p.url} target="_blank" rel="noreferrer noopener">See it on GitHub</a> : <button className="source" onClick={() => void act(() => api.openExternal({ url: p.url! }))}>See it on GitHub</button>)}
    </Sheet>
  )
}
const STATUS_LONG: Record<string, string> = { saving: 'Saving now.', checking: 'Approved. GitHub is running the final checks, then it saves by itself.', 'needs-founders': 'Sent to GitHub, where both founders sign off.', saved: 'Saved. Everyone has it.' }
