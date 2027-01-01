import { useCallback, useEffect, useRef, useState } from 'react'
import { CHIEF } from '../../shared/chief'
import type { AppState, CommitView, Drafting, Proposal, WorkSource } from '../../shared/types'
import { STATUS } from './Chat'
import { alone } from '../../shared/path'
import { Icon } from './Icon'
import { Sheet } from './Panels'
import { Plate, Sounding } from './Pulse'
import { useStore } from './store'

export const toApprove = (s: AppState) => s.proposals.filter((p) => ['ready', 'stuck'].includes(p.status) && !p.problems.length && !p.behind)
/** Quiet until something is on its way. It fills as a commit is drafted, and changes color when one is ready for a yes. */
export function CommitButton({ on, onClick }: { on: boolean; onClick: () => void }) {
  const { s } = useStore(), n = toApprove(s).length, jobs = s.drafting, share = jobs.length ? jobs.reduce((x, d) => x + d.share, 0) / jobs.length : 0, was = useRef(n), [rang, setRang] = useState(0)
  useEffect(() => { if (n > was.current) setRang((x) => x + 1); was.current = n }, [n])
  const go = s.sending && !s.sending.done ? s.sending : null, says = [go ? `sending ${go.n} of ${go.of}` : '', jobs.length ? `drafting ${jobs.length}` : '', n ? `${plural(n, 'draft')} ready to approve` : ''].filter(Boolean).join(', ')
  const far = go ? (go.n - 0.5) / go.of : share
  return <button className={`commit${on ? ' on' : ''}${jobs.length || go ? ' busy' : ''}${n ? ' ready' : ''}`} data-tour="commit" aria-label={says ? `Commit: ${says}` : 'Commit'} title={go ? 'Your commits are on their way' : n ? `${plural(n, 'draft')} ready for you to approve` : jobs.length ? 'Drafting your commit' : s.uncommitted ? 'You have new work to commit' : 'Share your work, or get the latest'} onClick={onClick}>
    {(!!jobs.length || go) && <span className="commit-fill" style={{ transform: `scaleX(${far})`, '--far': `${Math.round(far * 100)}%` } as React.CSSProperties} aria-hidden="true" />}{!!rang && <span key={rang} className="commit-ring" aria-hidden="true" />}<Icon name={n && !jobs.length && !go ? 'check' : 'commit'} size={18} />{go ? 'Sending' : jobs.length ? 'Drafting' : n ? 'Ready' : 'Commit'}{go ? <b>{go.n}/{go.of}</b> : n ? <b key={n}>{n}</b> : !jobs.length && !!s.uncommitted && <i aria-hidden="true" />}</button>
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const time = (at: string | null) => (at ? new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '')

/** Both directions in one place, one thing at a time: what is ready for a yes, or else what could be drafted. The rest is folded away. */
export function Commit() {
  const { s, api, act, chat, open, show, setChat } = useStore(), solo = alone(s.settings.path), here = chat?.id ?? null
  const [view, setView] = useState<CommitView | null>(null), [checking, setChecking] = useState(true), [off, setOff] = useState<string[]>([]), [ok, setOk] = useState(false), [busy, setBusy] = useState(false)
  const check = useCallback(async () => { setChecking(true); const v = await act(() => api.commitCheck({ chat: here })); if (v) setView((was) => ({ ...v, arrived: v.arrived.length ? v.arrived : was?.arrived ?? [] })); setChecking(false) }, [api, act, here])
  useEffect(() => { void check() }, [check])
  const run = view?.run, id = run?.chat, jobs = s.drafting, go = s.sending
  useEffect(() => (id ? api.on((e) => { if (e.type === 'chat' && e.chat.id === id && !e.chat.busy) void check() }) : undefined), [api, id, check])
  const ready = s.proposals.filter((p) => ['ready', 'stuck'].includes(p.status)), sent = s.proposals.filter((p) => !['ready', 'stuck'].includes(p.status)).slice(0, 5)
  // One press covers what is on the screen. A draft that changed since is refused, and a shared rule always needs its own look.
  const able = ready.filter((p) => p.status === 'ready' && !p.problems.length && !p.rules && !p.policy && !p.behind && !jobs.some((d) => d.chat === p.chatId))
  const pieces = chat?.items.flatMap((i) => (i.type === 'deliverable' && i.deliverable.state !== 'kept' ? [i.deliverable] : [])) ?? []
  const draft = (one: string, workspace: string | null) => void act(async () => setChat(await api.fileSession({ chat: chat!.id, picks: [{ id: one, workspace }] })))
  // Team messages are other people's words, so they join in by themselves only where strangers cannot read the result. Private ones never do.
  const found = view?.sources ?? [], open_ = s.isPublic !== false, first = (x: WorkSource) => !(x.kind === 'private' || (x.kind === 'team' && open_)), kept = (x: WorkSource) => first(x) !== off.includes(x.id), chosen = found.filter(kept), others = open_ && chosen.some((x) => x.kind === 'team' || x.kind === 'private')
  const build = () => { setBusy(true); void act(async () => setView(await api.commitBuild({ chat: here, sources: chosen.map((x) => x.id), publicOk: ok }))).finally(() => setBusy(false)) }
  const sending = !!go && !go.done, why = (p: string) => go?.left.find((x) => x.id === p)?.why
  if (go && (sending || !go.left.length)) return <Sheet title="Commit"><Sounding done={go.done} doing={`${go.n} of ${go.of}. You can close this, and it carries on.`} title={solo ? 'Saved in your Knowledge Base.' : `${plural(go.went, 'commit')} on the way to everyone.`} /></Sheet>
  const more = !ready.length && !jobs.length, building = !!run && jobs.some((d) => d.chat === id)
  const drafting = <button className={more ? 'primary' : 'secondary'} disabled={!chosen.length || busy || checking || !s.hasKey || (others && !ok)} onClick={build}>{busy ? 'Starting' : more ? 'Draft my work' : 'Draft this too'}</button>
  return <Sheet title="Commit" foot={able.length ? <button className="primary go" onClick={() => void act(() => api.commitAll({ drafts: able.map(({ id, hash }) => ({ id, hash })) }))}>{able.length === 1 ? 'Commit it' : `Commit all ${able.length}`}</button> : more && found.length ? drafting : undefined}>
    {ready.length > 0 && <><h1 className="review-title">{able.length ? `${able.length} ready to commit` : 'Something needs you first'}</h1>{s.isPublic && <p className="help">Anyone on the internet can read this Knowledge Base.</p>}
      <div className="ready-list" role="list">{ready.map((p) => <div role="listitem" key={p.id}><button className={able.includes(p) ? 'line' : 'line wants'} onClick={() => show({ kind: 'review', id: p.id, back: 'commit' })}><i aria-hidden="true" /><span className="grow"><strong>{p.title}</strong><small>{why(p.id) || state(p, jobs)}</small></span><Icon name="down" size={15} /></button></div>)}</div></>}
    {jobs.map((d) => <div key={d.chat} className="writing"><Plate size={34} grains={420} /><span className="grow"><strong>{d.waiting ? d.doing : 'Writing your draft'}</strong><small role="status">{d.waiting ? d.title : 'You can close this, and it carries on.'}</small></span>{!d.waiting && <button className="quiet" onClick={() => void act(() => api.chatStop({ id: d.chat }))}>Stop</button>}<span className="job-fill" style={{ transform: `scaleX(${d.share})` }} /></div>)}
    {run?.failed && !building && <div className="notice">{run.said || 'The last draft did not finish.'} Nothing was lost.</div>}
    {more && <div className="calm">{checking && !view ? <p role="status">Looking for new work</p> : found.length ? <><h1 className="review-title">You have new work</h1><p>{chosen.length ? `${CHIEF.name} writes it up. You look it over before anything is saved.` : 'Choose what to include first. Messages with other people are never added by themselves here.'}</p></> : <><h1 className="review-title">All saved</h1><p>Nothing new since your last commit.</p></>}</div>}
    {!more && !building && found.length > 0 && <div className="also"><span className="grow">There is newer work as well.</span>{drafting}</div>}
    {others && <label className="tick"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} /><span>{s.isPublic ? 'Anyone on the internet can read this Knowledge Base.' : 'I could not confirm that this Knowledge Base is private.'} Use team messages anyway.</span></label>}
    <div className="folds">
      {!building && (found.length > 0 || pieces.length > 0) && <details className="tech" open={more && found.length > 0 && !found.some(first)}><summary>Choose what to include</summary><div className="sources">{found.map((x) => <label key={x.id} className="from"><span className="grow"><strong>{x.kind === 'session' ? 'This session' : x.name}</strong><small>{x.kind === 'private' ? 'Only the two of you can read these' : plural(x.count, x.kind === 'team' ? 'message' : 'new item')}</small></span><input type="checkbox" aria-label={x.kind === 'session' ? 'This session' : x.name} checked={kept(x)} onChange={() => setOff(off.includes(x.id) ? off.filter((o) => o !== x.id) : [...off, x.id])} /></label>)}
        {pieces.map((d) => <div key={d.id} className="from piece"><span className="grow"><strong>{d.title}</strong><select aria-label={`Workspace for ${d.title}`} value={s.workspaces.some((w) => w.id === d.workspace) ? d.workspace! : ''} onChange={(e) => void act(async () => setChat(await api.place({ chat: chat!.id, id: d.id, workspace: e.target.value || null })))}><option value="">For the whole company</option>{s.workspaces.map((w) => <option key={w.id} value={w.id}>For {w.name}</option>)}</select></span><button className="secondary" disabled={!s.hasKey} aria-label={`Draft ${d.title}`} onClick={() => draft(d.id, d.workspace ?? null)}>Draft it</button></div>)}</div></details>}
      {(sent.length > 0 || (run?.said && !run.failed)) && !building && <details className="tech"><summary>Earlier commits</summary>{sent.map((p) => <button key={p.id} className="line done" onClick={() => show({ kind: 'review', id: p.id, back: 'commit' })}><i aria-hidden="true" /><span className="grow"><strong>{p.title}</strong><small>{STATUS[p.status]}</small></span></button>)}{run?.said && !run.failed && <button className="source" onClick={() => open(run.chat)}>What was kept, and what was left out</button>}</details>}
    </div>
    <footer className="latest"><span className="grow" role="status">{checking ? 'Getting the latest' : view?.sync.ok ? view.arrived.length ? `New from ${solo ? 'GitHub' : 'your team'}: ${view.arrived.slice(0, 2).map((a) => a.title).join(', ')}${view.arrived.length > 2 ? `, and ${view.arrived.length - 2} more` : ''}` : `Up to date, ${time(view.sync.at)}` : view?.sync.behind ? view.sync.message : 'GitHub could not be reached'}</span><button className="quiet" disabled={checking} onClick={() => void check()}>Get the latest</button></footer>
  </Sheet>
}
/** What a draft is waiting for, in a few words. */
const state = (p: Proposal, jobs: Drafting[]) => { const n = p.files.filter((f) => f.isNew).length, c = p.files.length - n; return jobs.some((d) => d.chat === p.chatId) ? 'Being written again' : p.behind ? 'Needs to be brought up to date' : p.problems.length ? 'Needs a fix' : p.status === 'stuck' ? p.note || 'Did not go through' : p.rules || p.policy ? 'Changes a shared rule, so open it first' : [n && plural(n, 'new file'), c && `${plural(c, 'file')} updated`].filter(Boolean).join(', ') }
