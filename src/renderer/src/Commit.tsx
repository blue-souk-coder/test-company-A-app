import { useCallback, useEffect, useRef, useState } from 'react'
import type { AppState, ChatView, CommitView, WorkSource } from '../../shared/types'
import { Draft } from './Chat'
import { alone, others as company } from '../../shared/path'
import { Icon } from './Icon'
import { Sheet } from './Panels'
import { lookFor, Seal } from './Seal'
import { Plate, Sounding } from './Pulse'
import { useStore } from './store'
import { Text } from './Text'

export const toApprove = (s: AppState) => s.proposals.filter((p) => ['ready', 'stuck'].includes(p.status) && !p.problems.length && !p.behind)
/** Quiet until something is on its way. It fills as a commit is drafted, and changes color when one is ready for a yes. */
export function CommitButton({ on, onClick }: { on: boolean; onClick: () => void }) {
  const { s } = useStore(), n = toApprove(s).length, jobs = s.drafting, share = jobs.length ? jobs.reduce((x, d) => x + d.share, 0) / jobs.length : 0, was = useRef(n), [rang, setRang] = useState(0)
  useEffect(() => { if (n > was.current) setRang((x) => x + 1); was.current = n }, [n])
  const says = [jobs.length ? `drafting ${jobs.length}` : '', n ? `${plural(n, 'draft')} ready to approve` : ''].filter(Boolean).join(', ')
  return <button className={`commit${on ? ' on' : ''}${jobs.length ? ' busy' : ''}${n ? ' ready' : ''}`} data-tour="commit" aria-label={says ? `Commit: ${says}` : 'Commit'} title={n ? `${plural(n, 'draft')} ready for you to approve` : jobs.length ? 'Drafting your commit' : s.uncommitted ? 'You have new work to commit' : 'Share your work, or get the latest'} onClick={onClick}>
    {!!jobs.length && <span className="commit-fill" style={{ transform: `scaleX(${share})`, '--far': `${Math.round(share * 100)}%` } as React.CSSProperties} aria-hidden="true" />}{!!rang && <span key={rang} className="commit-ring" aria-hidden="true" />}<Icon name={n && !jobs.length ? 'check' : 'commit'} size={18} />{jobs.length ? 'Drafting' : n ? 'Ready' : 'Commit'}{n ? <b key={n}>{n}</b> : !jobs.length && !!s.uncommitted && <i aria-hidden="true" />}</button>
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const about = (x: WorkSource) => (x.kind === 'session' ? `${x.name}, ${plural(x.count, 'new item')}` : x.kind === 'team' ? `${plural(x.count, 'new message')} in ${plural(x.chats, 'channel')}` : x.kind === 'private' ? `${plural(x.count, 'new message')}. Off unless you choose it, because only the two of you can read these.` : `${plural(x.count, 'new item')} in ${plural(x.chats, 'chat')}`)
const time = (at: string | null) => (at ? new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '')

/** Both directions in one place: what everyone else saved comes down, and this person's work goes up once they approve it. */
export function Commit() {
  const { s, api, act, chat, open, setChat } = useStore(), solo = alone(s.settings.path), here = chat?.id ?? null
  const [view, setView] = useState<CommitView | null>(null), [checking, setChecking] = useState(true), [off, setOff] = useState<string[]>(['private']), [ok, setOk] = useState(false), [busy, setBusy] = useState(false), [live, setLive] = useState<ChatView | null>(null)
  const check = useCallback(async () => { setChecking(true); const v = await act(() => api.commitCheck({ chat: here })); if (v) { setView((was) => ({ ...v, arrived: v.arrived.length ? v.arrived : was?.arrived ?? [] })); setLive(null) } setChecking(false) }, [api, act, here])
  useEffect(() => { void check() }, [check])
  const run = view?.run, id = run?.chat
  useEffect(() => (id ? api.on((e) => { if (e.type !== 'chat' || e.chat.id !== id) return; setLive(e.chat); if (!e.chat.busy) void check() }) : undefined), [api, id, check])
  const working = !!run && (live ? live.busy : run.busy), steps = live?.items.flatMap((i) => (i.type === 'activity' ? [i.text] : [])) ?? (run?.doing ? [run.doing] : [])
  // Everything ready to approve, wherever it was drafted. Then what is being drafted, and what was finished in this chat and could be.
  const ready = s.proposals.filter((p) => ['ready', 'stuck'].includes(p.status)), sent = s.proposals.filter((p) => !['ready', 'stuck'].includes(p.status)).slice(0, 5), jobs = s.drafting.filter((d) => d.chat !== id), held = ready.length - toApprove(s).length
  const pieces = chat?.items.flatMap((i) => (i.type === 'deliverable' && i.deliverable.state !== 'kept' ? [i.deliverable] : [])) ?? []
  const draft = (one: string, workspace: string | null) => void act(async () => setChat(await api.fileSession({ chat: chat!.id, picks: [{ id: one, workspace }] })))
  const found = view?.sources ?? [], chosen = found.filter((x) => !off.includes(x.id)), others = chosen.some((x) => x.kind === 'team' || x.kind === 'private') && s.isPublic !== false
  const build = () => { setBusy(true); void act(async () => setView(await api.commitBuild({ chat: here, sources: chosen.map((x) => x.id), publicOk: ok }))).finally(() => setBusy(false)) }
  // One press for everything, after showing exactly what it covers. A draft that changed since is refused, and shared rules always need their own look.
  const able = ready.filter((p) => p.status === 'ready' && !p.problems.length && !p.rules && !s.drafting.some((d) => d.chat === p.chatId)), [all, setAll] = useState<typeof able | null>(null), [sent_, setSent] = useState<{ n: number; of: number; done: boolean } | null>(null), [left, setLeft] = useState(0)
  const commitAll = () => { const list = all!; setAll(null); setLeft(0); void (async () => {
    let good = 0; for (const [i, p] of list.entries()) { setSent({ n: i + 1, of: list.length, done: false }); const [r] = await Promise.all([act(() => api.approve({ id: p.id, hash: p.hash, rulesConfirmed: false })), new Promise((r) => setTimeout(r, 1100))]); if (r && r.status !== 'stuck') good++ }
    if (good) { setSent({ n: good, of: list.length, done: true }); await new Promise((r) => setTimeout(r, 2300)) }
    setLeft(list.length - good); setSent(null)
  })() }
  if (sent_) return <Sheet wide title="Commit"><Sounding done={sent_.done} doing={`${sent_.n} of ${sent_.of}, on the way to your Knowledge Base`} title={`${plural(sent_.n, 'commit')} sent. ${solo ? (sent_.n === 1 ? 'It is saved' : 'They are saved') : `Everyone has ${sent_.n === 1 ? 'it' : 'them'}`} once GitHub finishes its checks.`} /></Sheet>
  if (all) return <Sheet wide title="Commit" foot={<><button className="quiet" onClick={() => setAll(null)}>Go back</button><button className="primary go" onClick={commitAll}>Yes, commit {all.length === 1 ? 'it' : `all ${all.length}`}</button></>}><h1 className="review-title">Commit {all.length === 1 ? 'this' : `all ${all.length}`}?</h1><p className="lead">This approves {all.length === 1 ? 'it' : 'every one of them'}, whether you have opened {all.length === 1 ? 'it' : 'them'} or not. {s.isPublic ? 'Anyone on the internet can read this Knowledge Base.' : solo ? 'It goes into your Knowledge Base.' : 'Your whole team will see it.'}</p><ul className="all-of">{all.map((p) => <li key={p.id}><strong>{p.title}</strong><small>{p.summary}</small></li>)}</ul></Sheet>
  return <Sheet wide title="Commit" foot={!working && !!found.length ? <button className="primary" disabled={!chosen.length || busy || checking || !s.hasKey || (others && !ok)} onClick={build}>{busy ? 'Starting' : 'Build commits'}</button> : undefined}>
    <section className="way"><span className="way-mark"><Icon name="down" size={18} /></span><div className="grow"><h3>Get the latest</h3>
      <p role="status">{checking ? 'Checking with GitHub now' : view?.sync.ok ? `You have everything ${solo ? 'that is saved' : `${company(s.settings.path)} has saved`}. Checked at ${time(view.sync.at).replace(' ', '\u00a0')}.` : view?.sync.behind ? view.sync.message : 'GitHub could not be reached, so you may be missing something.'}</p>
      {!!view?.arrived.length && <ul className="arrived">{view.arrived.map((a, i) => <li key={i}><strong>{a.title}</strong><small>{a.by}</small></li>)}</ul>}</div><button className="secondary" disabled={checking} onClick={() => void check()}>{checking ? 'Checking' : 'Get the latest'}</button></section>
    <section className="way"><span className="way-mark up"><Icon name="down" size={18} /></span><div className="grow"><h3>Share your work</h3>
      {!!left && <div className="notice">{plural(left, 'commit')} did not go through. Open {left === 1 ? 'it' : 'each one'} to see why.</div>}
      {!!ready.length && <><div className="ready-head"><p>{[toApprove(s).length ? `${plural(toApprove(s).length, 'commit')} ready for you.` : '', held ? `${plural(held, 'draft')} ${ready.some((p) => p.behind) ? 'need' + (held === 1 ? 's' : '') + ' something from you first' : 'held up by the checks'}. Open ${held === 1 ? 'it' : 'one'} to put it right.` : 'Open one to approve, edit or reject it.'].filter(Boolean).join(' ')}</p>{!!able.length && <button className="primary go" onClick={() => setAll(able)}>{able.length === 1 ? 'Commit it' : `Commit all ${able.length}`}</button>}</div><div className="list cards ready-list">{ready.map((p, i) => <div key={p.id} style={{ animationDelay: `${i * 70}ms` }}><Draft id={p.id} back="commit" /></div>)}</div></>}
      {!!jobs.length && <div className="list cards jobs">{jobs.map((d) => <div key={d.chat} className="card job"><div className="card-top"><span className="paper"><Plate size={38} grains={420} /></span><span className="grow"><strong>{d.title}</strong><small role="status">{d.doing}</small></span>{!d.waiting && <button className="quiet" onClick={() => void act(() => api.chatStop({ id: d.chat }))}>Stop</button>}</div><span className="job-fill" style={{ transform: `scaleX(${d.share})` }} /></div>)}</div>}
      {!!pieces.length && <><p>Finished in this chat. Choose where each one belongs, then draft it.</p><div className="sources">{pieces.map((d) => <div key={d.id} className="from piece"><span className="from-mark"><Icon name="page" size={18} /></span><span className="grow"><strong>{d.title}</strong><select aria-label={`Workspace for ${d.title}`} value={s.workspaces.some((w) => w.id === d.workspace) ? d.workspace! : ''} onChange={(e) => void act(async () => setChat(await api.place({ chat: chat!.id, id: d.id, workspace: e.target.value || null })))}><option value="">For the whole company</option>{s.workspaces.map((w) => <option key={w.id} value={w.id}>For {w.name}</option>)}</select></span><button className="secondary" disabled={!s.hasKey} aria-label={`Draft ${d.title}`} onClick={() => draft(d.id, d.workspace ?? null)}>Draft it</button></div>)}</div></>}
      {working ? <><p>Comparing your work with the Knowledge Base. You can close this and carry on.</p><ol className="doing" aria-live="polite">{steps.slice(-4).map((t, i, all) => <li key={`${steps.length - all.length + i}`} className={i === all.length - 1 ? 'now' : ''}>{t}</li>)}</ol><button className="quiet left" onClick={() => void act(() => api.chatStop({ id: id! }))}>Stop</button></>
        : checking && !view ? <p>Looking for work that is not in the Knowledge Base yet</p>
        : <>{run && (run.failed ? <div className="notice">{run.said || 'That did not finish.'} Nothing was lost. Your work is still listed here.</div> : <>
            {run.said && <details className="tech" open={!ready.length}><summary>What was kept and what was left out</summary><Text>{run.said}</Text></details>}
            {!!run.left && <p className="help">There was more than fits in one go. The rest is listed below for the next one.</p>}<button className="source" onClick={() => open(run.chat)}>Open the full chat</button></>)}
          {found.length ? <><p>{run && !run.failed ? 'New since then:' : 'Other work that is not in the Knowledge Base yet. Choose what to look through.'}</p><div className="sources">{found.map((x) => <label key={x.id} className="from"><span className="from-mark">{x.kind === 'chief' || x.kind === 'space' ? <Seal look={lookFor(s.settings.looks, s.workspaces.find((w) => `space:${w.id}` === x.id) ?? null)} size={32} /> : <Icon name={x.kind === 'session' ? 'edit' : x.kind === 'team' ? 'people' : 'chat'} size={18} />}</span><span className="grow"><strong>{x.kind === 'session' ? 'This session' : x.name}</strong><small>{about(x)}</small></span><input type="checkbox" aria-label={x.kind === 'session' ? 'This session' : x.name} checked={!off.includes(x.id)} onChange={(e) => setOff(e.target.checked ? off.filter((o) => o !== x.id) : [...off, x.id])} /></label>)}</div>
            {others && <label className="tick"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} /><span>{s.isPublic ? 'Anyone on the internet can read this Knowledge Base.' : 'I could not confirm that this Knowledge Base is private.'} Use team messages anyway. I will check each draft before I approve it.</span></label>}
            <p className="help">What you choose is sent to Claude, compared with your files, and turned into drafts. It uses a little of your Claude budget.</p></>
            : !run && !checking && !ready.length && !jobs.length && !pieces.length && <p className="all-in">Nothing new since your last commit.</p>}</>}
      {!!sent.length && <details className="tech"><summary>Already committed</summary><div className="list cards">{sent.map((p) => <Draft key={p.id} id={p.id} back="commit" />)}</div></details>}</div></section>
  </Sheet>
}
