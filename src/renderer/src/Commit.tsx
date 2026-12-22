import { useCallback, useEffect, useState } from 'react'
import type { ChatView, CommitView, WorkSource } from '../../shared/types'
import { Draft } from './Chat'
import { Icon } from './Icon'
import { Sheet } from './Panels'
import { lookFor, Seal } from './Seal'
import { useStore } from './store'
import { Text } from './Text'

export const CommitButton = ({ on, onClick }: { on: boolean; onClick: () => void }) => { const { s } = useStore(); return <button className={on ? 'commit on' : 'commit'} data-tour="commit" title={s.uncommitted ? 'You have new work to commit' : 'Share your work, or get the latest'} onClick={onClick}><Icon name="commit" size={18} />Commit{!!s.uncommitted && <i aria-hidden="true" />}</button> }

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const about = (x: WorkSource) => (x.kind === 'session' ? `${x.name}, ${plural(x.count, 'new item')}` : x.kind === 'team' ? `${plural(x.count, 'new message')} in ${plural(x.chats, 'channel')}` : x.kind === 'private' ? `${plural(x.count, 'new message')}. Off unless you choose it, because only the two of you can read these.` : `${plural(x.count, 'new item')} in ${plural(x.chats, 'chat')}`)
const time = (at: string | null) => (at ? new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '')

/** Both directions in one place: what everyone else saved comes down, and this person's work goes up once they approve it. */
export function Commit() {
  const { s, api, act, chat, open } = useStore(), here = chat?.id ?? null
  const [view, setView] = useState<CommitView | null>(null), [checking, setChecking] = useState(true), [off, setOff] = useState<string[]>(['private']), [ok, setOk] = useState(false), [busy, setBusy] = useState(false), [live, setLive] = useState<ChatView | null>(null)
  const check = useCallback(async () => { setChecking(true); const v = await act(() => api.commitCheck({ chat: here })); if (v) { setView((was) => ({ ...v, arrived: v.arrived.length ? v.arrived : was?.arrived ?? [] })); setLive(null) } setChecking(false) }, [api, act, here])
  useEffect(() => { void check() }, [check])
  const run = view?.run, id = run?.chat
  useEffect(() => (id ? api.on((e) => { if (e.type !== 'chat' || e.chat.id !== id) return; setLive(e.chat); if (!e.chat.busy) void check() }) : undefined), [api, id, check])
  const working = !!run && (live ? live.busy : run.busy), steps = live?.items.flatMap((i) => (i.type === 'activity' ? [i.text] : [])) ?? (run?.doing ? [run.doing] : []), drafts = id ? s.proposals.filter((p) => p.chatId === id && p.status !== 'discarded') : []
  const found = view?.sources ?? [], chosen = found.filter((x) => !off.includes(x.id)), others = chosen.some((x) => x.kind === 'team' || x.kind === 'private') && s.isPublic !== false
  const open_ = drafts.some((p) => ['ready', 'stuck'].includes(p.status))
  const build = () => { setBusy(true); void act(async () => setView(await api.commitBuild({ chat: here, sources: chosen.map((x) => x.id), publicOk: ok }))).finally(() => setBusy(false)) }
  return <Sheet wide title="Commit" foot={!working && !!found.length ? <button className="primary" disabled={!chosen.length || busy || checking || !s.hasKey || (others && !ok)} onClick={build}>{busy ? 'Starting' : 'Build commits'}</button> : undefined}>
    <section className="way"><span className="way-mark"><Icon name="down" size={18} /></span><div className="grow"><h3>Get the latest</h3>
      <p role="status">{checking ? 'Checking with GitHub now' : view?.sync.ok ? `You have everything your team has saved. Checked at ${time(view.sync.at).replace(' ', '\u00a0')}.` : 'GitHub could not be reached, so you may be missing something.'}</p>
      {!!view?.arrived.length && <ul className="arrived">{view.arrived.map((a, i) => <li key={i}><strong>{a.title}</strong><small>{a.by}</small></li>)}</ul>}</div><button className="secondary" disabled={checking} onClick={() => void check()}>{checking ? 'Checking' : 'Get the latest'}</button></section>
    <section className="way"><span className="way-mark up"><Icon name="down" size={18} /></span><div className="grow"><h3>Share your work</h3>
      {working ? <><p>Comparing your work with the Knowledge Base. You can close this and carry on.</p><ol className="doing" aria-live="polite">{steps.slice(-4).map((t, i, all) => <li key={`${steps.length - all.length + i}`} className={i === all.length - 1 ? 'now' : ''}>{t}</li>)}</ol><button className="quiet left" onClick={() => void act(() => api.chatStop({ id: id! }))}>Stop</button></>
        : checking && !view ? <p>Looking for work that is not in the Knowledge Base yet</p>
        : <>{run && (run.failed ? <div className="notice">{run.said || 'That did not finish.'} Nothing was lost. Your work is still listed here.</div> : <>
            {!!drafts.length && <><p>{open_ ? `${plural(drafts.length, 'commit')} built from your work. Nothing is saved until you approve it.` : 'You approved these. Everyone has them once GitHub finishes its checks.'}</p><div className="list cards">{drafts.map((p) => <Draft key={p.id} id={p.id} back="commit" />)}</div></>}
            {run.said && <details className="tech" open={!drafts.length}><summary>What was kept and what was left out</summary><Text>{run.said}</Text></details>}
            {!!run.left && <p className="help">There was more than fits in one go. The rest is listed below for the next one.</p>}<button className="source" onClick={() => open(run.chat)}>Open the full chat</button></>)}
          {found.length ? <><p>{run && !run.failed ? 'New since then:' : 'Not in the Knowledge Base yet, or changed since your last commit. Choose what to include.'}</p><div className="sources">{found.map((x) => <label key={x.id} className="from"><span className="from-mark">{x.kind === 'chief' || x.kind === 'space' ? <Seal look={lookFor(s.settings.looks, s.workspaces.find((w) => `space:${w.id}` === x.id) ?? null)} size={32} /> : <Icon name={x.kind === 'session' ? 'edit' : x.kind === 'team' ? 'people' : 'chat'} size={18} />}</span><span className="grow"><strong>{x.kind === 'session' ? 'This session' : x.name}</strong><small>{about(x)}</small></span><input type="checkbox" aria-label={x.kind === 'session' ? 'This session' : x.name} checked={!off.includes(x.id)} onChange={(e) => setOff(e.target.checked ? off.filter((o) => o !== x.id) : [...off, x.id])} /></label>)}</div>
            {others && <label className="tick"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} /><span>{s.isPublic ? 'Anyone on the internet can read this Knowledge Base.' : 'I could not confirm that this Knowledge Base is private.'} Use team messages anyway. I will check each draft before I approve it.</span></label>}
            <p className="help">What you choose is sent to Claude, compared with your pages, and turned into drafts. It uses a little of your Claude budget.</p></>
            : !run && !checking && <p className="all-in">Nothing new since your last commit.</p>}</>}</div></section>
  </Sheet>
}
