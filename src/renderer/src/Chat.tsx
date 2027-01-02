import { holding, usedFirst } from './Care'
import { createPortal } from 'react-dom'
import { Fragment, memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { CHIEF } from '../../shared/chief'
import { about, requests } from '../../shared/notes'
import type { AppState, Offer, ChatItem, Made } from '../../shared/types'
import { ACCEPT, asData, HomeBooks } from './Books'
import { firstAsks } from '../../shared/path'
import { Icon } from './Icon'
import { lookFor, Seal } from './Seal'
import { useReveal, Working } from './Reveal'
import { Mic } from './Told'
import { useBriefPop } from './BriefPop'
import { busy, HistoryCard } from './History'
import { lift, Plate } from './Pulse'
import { useLive, useStore } from './store'
import { settle, Text } from './Text'
import { WINDOWS } from '../../shared/computer'

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening' }
/** Words as they arrive, with a soft edge where they are still being written. */
function Streaming({ text, onBusy, tick }: { text: string; onBusy: (b: boolean) => void; tick: () => void }) {
  const { shown, busy } = useReveal(text, true)
  useLayoutEffect(tick, [shown]) // Once the new words have taken their place, so the view never trails them
  useLayoutEffect(() => { onBusy(busy) }, [busy])
  useEffect(() => () => onBusy(false), [])
  return <div className={busy ? 'arriving' : 'all-here'}><Text>{busy ? settle(shown) : shown}</Text></div>
}
/** What has been made or worked on for a workspace, wherever it was done. */
function Recent({ id }: { id: string | null }) {
  const { s, open } = useStore(), here = s.chats.filter((c) => (id ? c.workspace === id || c.homes.includes(id) || c.work.some((d) => d.workspace === id) : c.id !== s.settings.briefChat && !/^(Commit|Daily brief)\b/.test(c.title) && !s.workspaces.some((w) => w.id === c.workspace)))
  const work = !id ? [] : here.flatMap((c) => c.work.filter((d) => d.workspace === id).map((d) => ({ ...d, chat: c.id, at: c.updatedAt }))).slice(0, 4), chats = here.slice(0, id ? 3 : 2)
  if (!here.length) return null
  return <details className="recent"><summary>Recent work</summary><div>{work.map((d) => <button key={d.id} onClick={() => open(d.chat)}><Icon name="page" size={18} /><span className="grow"><strong>{d.title}</strong><small>{d.state === 'kept' ? 'Sent to be saved' : 'Finished, not saved yet'}</small></span></button>)}{chats.map((c) => <button key={c.id} onClick={() => open(c.id)}><Icon name="chat" size={18} /><span className="grow"><strong>{c.title}</strong><small>{new Date(c.updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}{c.workspace === id || !id ? '' : `, with ${CHIEF.name}`}</small></span></button>)}</div></details>
}
const first = (t: string) => /^[\s\S]*?[.!?](?=\s|$)/.exec(t)?.[0] ?? t
/** What this workspace's services had to say, short enough to take in at a glance. One written at length keeps its first points here, and the rest one press away. */
function News({ n, pulling }: { n: AppState['updates'][number]; pulling: boolean }) {
  const { s, api, act, open, phone } = useStore(), at = new Date(n.at), here = at.toDateString() === new Date().toDateString(), points = n.text.split('\n').filter((l) => /^\s*([-*]|\d+\.) /.test(l)), long = /^#{1,3} /m.test(n.text) || n.text.length > 1100
  return <section className="news" aria-label="What is new"><header><span className="grow" role="status">{pulling ? 'Gathering what is new' : here ? at.getHours() < 12 ? 'This morning' : 'Today' : at.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</span>{!phone && s.settings.pulls[n.workspace]?.on && <button className="quiet" disabled={pulling || !s.hasKey} onClick={() => void act(() => api.pullNow({ workspace: n.workspace }))}>{pulling ? 'One moment' : 'Refresh'}</button>}</header>
    <Text>{long ? points.slice(0, 4).join('\n') || `${n.text.replace(/^#+ .*$/gm, '').trim().slice(0, 500)}` : n.text}</Text><button className="source" onClick={() => open(n.chat)}>{long ? 'Read all of it' : 'Ask about this'}</button></section>
}
/** An area of work that keeps coming up, offered as a workspace of its own. */
function Idea() {
  const { s, api, act, go } = useStore(), f = s.idea!, [busy, setBusy] = useState(false), feeds = f.connections.length > 0 && s.isPublic === false
  return <div className="brief idea"><Seal look={f.workspace} size={38} /><span className="grow"><strong>Worth its own workspace: {f.workspace.name}</strong><small>{f.why}</small></span><button className="quiet" onClick={() => void act(() => api.ideaLater())}>Not now</button><button className="secondary" disabled={busy} onClick={() => { setBusy(true); void act(async () => go((await api.grow({ ...f, pull: feeds, publicOk: false })).id)).finally(() => setBusy(false)) }}>Create it</button></div>
}
/** Drawn again when the conversation changes, and not for every letter typed below it. */
export const Chat = memo(function Chat() {
  const live = useLive(), { chat, workspace, s, phone, send, show, open } = useStore()
  const box = useRef<HTMLDivElement>(null), stick = useRef(true), last = useRef({ top: 0, tall: 0 }), [far, setFar] = useState(false), slot = useRef<{ chat: string; at: number } | null>(null), [typing, setTyping] = useState(false)
  // Follows the words as they are written, until someone scrolls up to read. Reaching the end again, or the arrow, takes it up once more.
  const follow = useCallback(() => { const b = box.current; if (b && stick.current) b.scrollTop = b.scrollHeight }, [])
  const asked = chat?.items.reduce((n, i) => n + Number(i.type === 'user'), 0) ?? 0
  useLayoutEffect(() => { stick.current = true; follow() }, [chat?.id, asked, follow])
  useLayoutEffect(follow, [chat?.items.length, live, chat?.busy, s.sessions, follow])
  const moved = () => { const b = box.current!, was = last.current, gap = b.scrollHeight - b.scrollTop - b.clientHeight; if (gap < 24) stick.current = true; else if (b.scrollTop < was.top - 1 && b.scrollHeight >= was.tall) stick.current = false; last.current = { top: b.scrollTop, tall: b.scrollHeight }; setFar(gap > 160 && !stick.current) }
  // The question rising below, or a longer message, makes this shorter. The last words stay in view.
  useEffect(() => { const b = box.current; if (!b) return; const o = new ResizeObserver(follow); o.observe(b); return () => o.disconnect() }, [chat?.id, follow])
  const look = lookFor(s.settings.looks, workspace)
  const own = workspace ? requests(workspace.notes) : [], ideas = !workspace && s.past?.here && s.past.asks.length > 1 ? s.past.asks : !workspace ? firstAsks(s.settings.path) : own.length ? own : ['What do we already know?', 'Help me start a document', 'What is missing?']
  const now = new Date(), popped = useBriefPop(), news = workspace ? s.updates.find((u) => u.workspace === workspace.id) : undefined, today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`, ready = s.settings.lastBrief === today && s.chats.some((c) => c.id === s.settings.briefChat), pulling = !!workspace && s.pulling.includes(workspace.id)
  if (!chat) return (
    <div className="hello">
      <Seal look={look} size={workspace ? 76 : phone ? 104 : 112} />
      <h1>{workspace ? workspace.name : `${greeting()}${s.settings.name ? `, ${s.settings.name.split(' ')[0]}` : ''}`}</h1>
      {!workspace ? <p>How can I help?</p> : news ? <News n={news} pulling={pulling} /> : <p className="about" role={pulling ? 'status' : undefined}>{pulling ? 'Gathering what is new' : first(about(workspace.notes) || workspace.purpose)}</p>}
      {!workspace && !popped && ready && <button className="brief" onClick={() => open(s.settings.briefChat!)}><span className="paper"><Icon name="brief" size={20} /></span><span className="grow"><strong>{CHIEF.name} has your morning brief</strong></span><span className="hint">Open</span></button>}
      {!workspace && !ready && (s.brief.writing || s.brief.note) && <p className="uses" role="status">{s.brief.writing ? 'Writing your morning brief' : `Your morning brief is not here yet. ${s.brief.note} It is tried again by itself.`}</p>}
      {!workspace && <HistoryCard />}
      {!workspace && <HomeBooks />}
      {!workspace && !phone && s.idea && !busy(s.past) && <Idea />}
      {!s.hasKey ? <button className="secondary" onClick={() => !phone && show({ kind: 'settings', at: 'claude' })}>{phone ? 'Add your Claude key on the Mac first' : 'Add your Claude key to begin'}</button>
        : <div className="ideas">{ideas.slice(0, 2).map((t) => <button key={t} onClick={() => void send(t)}>{t}</button>)}</div>}
      {workspace && <Recent id={workspace.id} />}
      {!workspace && <Recent id={null} />}
      {!workspace && !phone && s.hasKey && !s.workspaces.some((w) => w.mine) && <button className="secondary invite" onClick={() => show({ kind: 'builder' })}><Icon name="plus" size={17} />Set up workspaces for your own work</button>}
    </div>
  )
  // The answer being written keeps its place when it is finished, so the words never jump
  if (slot.current?.chat !== chat.id) slot.current = null
  if (live && slot.current?.at !== chat.items.length) slot.current = { chat: chat.id, at: chat.items.length }
  const place = slot.current?.at ?? -1, there = chat.items[place], coming = place < 0 ? '' : there?.type === 'assistant' ? there.text : place === chat.items.length ? live : ''
  const flow = <Streaming key={`s${place}`} text={coming} onBusy={setTyping} tick={follow} />
  const groups: (ChatItem | { type: 'looked'; list: string[] })[] = [], from = new Map<unknown, number>()
  for (const [n, i] of chat.items.entries()) { const last = groups.at(-1); if (i.type !== 'activity') { groups.push(i); from.set(i, n) } else if (last?.type === 'looked') last.list.push(i.text); else groups.push({ type: 'looked', list: [i.text] }) }
  const end = groups.at(-1), working = chat.busy && !live && !typing
  return (
    <><div className="scroll" ref={box} onScroll={moved} onWheel={(e) => { if (e.deltaY < 0 && box.current!.scrollTop > 0) stick.current = false }}>
      <div className="talk">{chat.earlier && <div className="notice" role="note">From an earlier setup{chat.earlier && ` of ${chat.earlier}`}. Write here to carry on, and this chat joins the ones you have now.</div>}
        {groups.map((g, i) => {
          const it = (() => {
            if (from.get(g) === place && coming) return flow
            if (typing && (from.get(g) ?? (g === end ? Infinity : -1)) > place) return null
            if (g.type === 'user') return <div key={i} className="mine">{g.text}</div>
            if (g.type === 'assistant') return <Text key={i}>{g.text}</Text>
            if (g.type === 'notice') return <div key={i} className="notice" role="status">{g.text}</div>
            if (g.type === 'looked') return g === end && working ? null : <details key={i} className="looked"><summary>{g.list.length === 1 ? g.list[0] : `Checked ${g.list.length} things`}</summary><ul>{g.list.map((t, n) => <li key={n}>{t}</li>)}</ul></details>
            if (g.type === 'proposal') return <Draft key={i} id={g.proposalId} />
            if (g.type === 'made') return <MadeFile key={i} made={g.made} />
            if (g.type === 'deliverable') return <Work key={i} id={g.deliverable.id} />
            return null
          })()
          // Whichever workspace this is, the Chief of Staff is the one answering
          return g.type !== 'user' && g.type !== 'notice' && (!i || groups[i - 1]!.type === 'user') ? <Fragment key={i}><FromChief />{it}</Fragment> : it
        })}
        {end?.type === 'user' && (working || !!coming) && <FromChief />}
        {place === chat.items.length && coming && flow}
        {working && <Working said={end?.type === 'looked' ? end.list.at(-1) : undefined} />}
        <div className="foot" />
      </div>
    </div>
    <div className="to-end">{far && <button aria-label="Go to the latest" title="Go to the latest" onClick={() => { const b = box.current!; stick.current = true; setFar(false); b.scrollTo({ top: b.scrollHeight, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }}><Icon name="down" size={18} />{(chat.busy || typing) && <i aria-hidden="true" />}</button>}</div><Ask key={chat.id} resting={!chat.busy && !typing} /></>
  )
})

function FromChief() { const { s } = useStore(); return <div className="from-chief"><Seal look={lookFor(s.settings.looks, null)} size={30} /><span>{CHIEF.name}</span></div> }

/** The mark of a commit, drawn finer than the one in the menu: a point of sand held on a line. */
const Bead = () => <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M1.500 9H5.250M12.750 9h3.750" /><circle className="held" cx="9" cy="9" r="3.750" /><circle className="grain" cx="9" cy="9" r="1.550" /></svg>
/** Chats where Not now was the answer. They are not asked again. The small icon stays. */
const later = new Set<string>()
/** The space between the words and the message box. When an answer is finished, the question rises here. Until then, and after Not now, it is one small icon in the message box that says what it does when pointed at. It never covers the words. */
function Ask({ resting }: { resting: boolean }) {
  const { s, chat, workspace, api, act, show, phone } = useStore(), me = s.sessions[chat!.id], box = useRef<HTMLDivElement>(null), [put, setPut] = useState(later.has(chat!.id)), [slot, setSlot] = useState<Element | null>(null)
  useLayoutEffect(() => setSlot(document.querySelector('.composer .commit-slot')))
  if (!me || chat!.earlier) return <div className="dock" />
  if (!me.ask) return <div className="dock"><button className="ask-line" disabled={phone} onClick={() => show({ kind: 'commit' })}>{me.said}</button></div>
  const go = () => { const fly = lift(box.current!); void act(async () => { await api.commitSession({ chat: chat!.id }); fly() }) }
  if (!resting || put || (!!workspace && workspace.save_prompts !== 'when-finished')) {
    // On the computer it sits beside the paperclip, so nothing stands between the words and the message box
    const nub = <div className={phone ? 'nub open' : 'nub'} ref={box}><button type="button" aria-label="Commit this session" onClick={go}><Bead /><span>Commit your session now?</span></button></div>
    return <div className="dock">{phone ? nub : slot && createPortal(nub, slot)}</div>
  }
  return <div className="dock asking"><div><div className="ask" ref={box} role="group" aria-label="Commit this session"><span className="ask-mark"><Plate size={34} grains={420} still /></span><span className="grow">{me.said && <small>{me.said}</small>}Shall we commit your work to the Knowledge Base now?</span><div><button className="quiet" onClick={() => { later.add(chat!.id); setPut(true) }}>Not now</button><button className="primary" onClick={go}>Yes, draft it</button></div></div></div></div>
}
const MADE = { pdf: 'PDF', document: 'Word document', spreadsheet: 'Spreadsheet', slides: 'Slides' }
/** A file made in this chat. It opens in the Mac's own apps, and a copy goes wherever the person says. */
function MadeFile({ made: m }: { made: Made }) {
  const { chat, api, act, phone } = useStore(), [kept, setKept] = useState(''), id = { chat: chat!.id, id: m.id }
  return <div className="card made-file"><span className="paper" data-kind={m.kind}><Icon name={m.kind === 'spreadsheet' ? 'chartbars' : m.kind === 'slides' ? 'panel' : 'page'} size={21} /></span><span className="grow"><strong>{m.title}</strong><small role="status">{kept ? `Saved in ${kept}` : phone ? `${MADE[m.kind]}, ready on your Mac` : MADE[m.kind]}</small></span>{!phone && <><button className="quiet" onClick={() => void act(async () => { const to = await api.madeSave(id); if (to) { setKept(to); usedFirst('files') } })}>Save a copy</button><button className="secondary" onClick={() => void act(() => api.madeOpen(id))}>Open</button></>}</div>
}
/** Finished work. The question about keeping it is asked once, for the whole session. */
function Work({ id }: { id: string }) {
  const { chat, show, s, phone } = useStore()
  const d = chat!.items.flatMap((i) => (i.type === 'deliverable' && i.deliverable.id === id ? [i.deliverable] : []))[0]
  if (!d) return null
  const job = s.drafting.find((x) => x.pieces.includes(id)), all = d.draft ? s.proposals.filter((x) => x.chatId === d.draft) : [], p = all.find((x) => x.status === 'ready') ?? all[0], sent = d.state === 'kept' && !!d.draft
  const says = p ? STATUS[p.status] : sent ? 'You turned this draft down' : d.state === 'kept' ? 'Going into the Knowledge Base' : 'Finished'
  // Once drafted it lives in Commit. One quiet line stays here, to say where it went.
  if (job || p) return <button className="in-commit" onClick={() => show(p && (all.length === 1 || phone) ? { kind: 'review', id: p.id, ...(phone ? {} : { back: 'commit' as const }) } : phone ? { kind: 'work', id } : { kind: 'commit' })}><Icon name={p && !job ? 'check' : 'commit'} size={16} /><span><strong>{d.title}</strong><small>{job ? 'Drafting in Commit' : p!.status === 'ready' ? 'Ready in Commit' : says}</small></span></button>
  return (
    <div className="card">
      <button className="card-top" onClick={() => show({ kind: 'work', id })}><span className="paper"><Icon name="page" size={21} /></span><span className="grow"><strong>{d.title}</strong><small>{says}{!chat!.workspace && d.workspace ? `, for ${s.workspaces.find((w) => w.id === d.workspace)?.name ?? 'a workspace'}` : ''}</small></span><span className="hint">Open</span></button>
      {d.said && d.state === 'asking' && <div className="card-ask"><small>{d.said}</small></div>}
    </div>
  )
}
export const STATUS = { ready: 'Ready for you to approve', saving: 'Committing', checking: 'Approved. Final checks are running', 'needs-founders': 'Waiting for sign-off', saved: 'Committed to the Knowledge Base', discarded: 'Turned down', stuck: 'Needs your attention' }
export function Draft({ id, back }: { id: string; back?: 'commit' }) {
  const { s, show } = useStore()
  const p = s.proposals.find((x) => x.id === id)
  if (!p) return <div className="looked">A draft you turned down</div>
  return (
    <div className="card"><button className="card-top" onClick={() => show({ kind: 'review', id, ...(back ? { back } : {}) })}>
      <span className={`paper ${p.status}`}><Icon name={p.status === 'saved' ? 'check' : 'edit'} size={20} /></span>
      <span className="grow"><strong>{p.title}</strong><small>{s.drafting.some((x) => x.chat === p.chatId) ? 'Being redrafted' : p.status === 'ready' && p.problems.length ? 'Held up by the checks' : STATUS[p.status]}</small></span><span className="hint">{p.status === 'ready' ? 'Review' : 'Open'}</span>
    </button></div>
  )
}

export function Composer({ draft, setDraft }: { draft: string; setDraft: (t: string) => void }) {
  const { chat, send, api, act, s, phone, workspace } = useStore()
  const ref = useRef<HTMLTextAreaElement>(null), [sending, setSending] = useState(false), [files, setFiles] = useState<{ id: string; name: string; about: string; offers: Offer[] }[]>([]), [reading, setReading] = useState(false), pick = useRef<HTMLInputElement>(null)
  const add = async (list: FileList | null) => { if (!list?.length) return; setReading(true); for (const f of [...list].slice(0, 5 - files.length)) { const got = await act(async () => api.attach({ name: f.name, data: await asData(f) })); if (got) setFiles((x) => [...x, got]) } setReading(false); ref.current?.focus() }
  useEffect(() => { holding.files = files.length + (reading ? 1 : 0) }, [files.length, reading]); useEffect(() => () => { holding.files = 0 }, [])
  useLayoutEffect(() => { const t = ref.current; if (t) { t.style.height = 'auto'; t.style.height = `${Math.min(t.scrollHeight, 200)}px` } }, [draft])
  useEffect(() => { if (!phone) ref.current?.focus() }, [chat?.id, workspace?.id, phone])
  // Stop takes the place of Send the moment a message goes. A second press meant for Send, or for the microphone, is not a wish to stop
  const sent = useRef(0), halt = () => { if (Date.now() - sent.current > 1000) void act(() => api.chatStop({ id: chat!.id })) }
  const go = async () => { const text = draft.trim(); if (!text || sending || chat?.busy) return
    // Letting go of the box first ends any word the Mac itself is still putting in, so the box empties for good
    if (!phone) { ref.current?.blur(); ref.current?.focus() }
    sent.current = Date.now(); setSending(true); setDraft(''); if (await send(text, files.map((f) => f.id))) setFiles([]); else setDraft(text); setSending(false) }
  return (
    <form data-tour="composer" className="composer" onSubmit={(e) => { e.preventDefault(); void go() }} onDragOver={(e) => { if (!phone && e.dataTransfer.types.includes('Files')) e.preventDefault() }} onDrop={(e) => { if (!phone && e.dataTransfer.files.length) { e.preventDefault(); void add(e.dataTransfer.files) } }}>
      {(!!files.length || reading) && <div className="attached">{files.map((f) => <span key={f.id}><Icon name="page" size={14} />{f.name}<button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles(files.filter((x) => x.id !== f.id))}><Icon name="close" size={12} /></button></span>)}{reading && <span>Reading</span>}</div>}
      {files.length === 1 && !draft.trim() && !reading && !chat?.busy && <div className="could" aria-label="What this could become"><p className="help">{files[0]!.about} What would help?</p><div className="chips">{files[0]!.offers.map((o) => <button key={o.title} type="button" title={o.why} disabled={sending} onClick={() => { setSending(true); void send(o.ask, [files[0]!.id]).then((ok) => { if (ok) setFiles([]); setSending(false) }) }}>{o.title}</button>)}</div></div>}
      {!phone && <><input ref={pick} type="file" hidden multiple accept={ACCEPT} onChange={(e) => { void add(e.target.files); e.target.value = '' }} /><button type="button" className="icon clip" aria-label="Add a file" title="Add a file" disabled={!s.hasKey || reading || files.length > 4} onClick={() => pick.current?.click()}><Icon name="clip" /></button><span className="commit-slot" /></>}
      <textarea ref={ref} rows={1} value={draft} disabled={!s.hasKey} aria-label="Message" placeholder={workspace ? `Ask about ${workspace.name}` : 'Ask a question or describe a task'} onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && !phone) { e.preventDefault(); void go() } }} />
      <Mic field={ref} small={!WINDOWS} value={draft} onChange={setDraft} />
      {chat?.busy ? <button key="stop" type="button" className="send" aria-label="Stop" onClick={halt}><Icon name="stop" size={18} /></button>
        : <button key="send" className="send" aria-label="Send" disabled={!draft.trim() || sending}><Icon name="send" size={18} /></button>}
    </form>
  )
}
