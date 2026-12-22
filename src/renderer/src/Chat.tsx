import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { about, requests, tools } from '../../shared/notes'
import type { ChatItem } from '../../shared/types'
import { Icon } from './Icon'
import { lookFor, Seal } from './Seal'
import { useReveal, Working } from './Reveal'
import { Mic } from './Told'
import { lift } from './Pulse'
import { useStore } from './store'
import { Text } from './Text'

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening' }
/** Words as they arrive, with a soft edge where they are still being written. */
function Streaming({ text, onBusy, tick }: { text: string; onBusy: (b: boolean) => void; tick: () => void }) {
  const { shown, busy } = useReveal(text, true, tick)
  useLayoutEffect(() => { onBusy(busy) }, [busy])
  useEffect(() => () => onBusy(false), [])
  return <div className={busy ? 'arriving' : 'arrived'}><Text>{shown}</Text></div>
}
/** What has been made or worked on for a workspace, wherever it was done. */
function Recent({ id }: { id: string | null }) {
  const { s, open } = useStore(), here = s.chats.filter((c) => (id ? c.workspace === id || c.homes.includes(id) || c.work.some((d) => d.workspace === id) : c.id !== s.settings.briefChat && !s.workspaces.some((w) => w.id === c.workspace)))
  const work = !id ? [] : here.flatMap((c) => c.work.filter((d) => d.workspace === id).map((d) => ({ ...d, chat: c.id, at: c.updatedAt }))).slice(0, 4), chats = here.slice(0, id ? 3 : 2)
  if (!here.length) return null
  return <section className="recent" aria-label={id ? 'Recent work' : 'Carry on'}><h2>{id ? 'Recent work' : 'Carry on'}</h2><div>{work.map((d) => <button key={d.id} onClick={() => open(d.chat)}><Icon name="page" size={18} /><span className="grow"><strong>{d.title}</strong><small>{d.state === 'kept' ? 'Sent to be saved' : 'Finished, not saved yet'}</small></span></button>)}{chats.map((c) => <button key={c.id} onClick={() => open(c.id)}><Icon name="chat" size={18} /><span className="grow"><strong>{c.title}</strong><small>{c.workspace === id || !id ? 'Chat' : 'With your Chief of Staff'}, {new Date(c.updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</small></span></button>)}</div></section>
}
export function Chat() {
  const { chat, live, workspace, s, phone, send, show, open } = useStore()
  const foot = useRef<HTMLDivElement>(null), box = useRef<HTMLDivElement>(null), stick = useRef(true), slot = useRef<{ chat: string; at: number } | null>(null), [typing, setTyping] = useState(false)
  useLayoutEffect(() => { if (stick.current) foot.current?.scrollIntoView({ block: 'end' }) }, [chat?.items.length, live, chat?.busy])
  useEffect(() => { stick.current = true }, [chat?.id])
  const look = lookFor(s.settings.looks, workspace)
  const own = workspace ? requests(workspace.notes) : [], ideas = !workspace ? ['What is in our Knowledge Base?', 'Help me write down a decision', 'Summarize what changed this month'] : own.length ? own : ['What do we already know?', 'Help me start a document', 'What is missing?']
  const now = new Date(), today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`, ready = s.settings.lastBrief === today && s.chats.some((c) => c.id === s.settings.briefChat)
  if (!chat) return (
    <div className="hello">
      <Seal look={look} size={phone ? 104 : 120} />
      <h1>{workspace ? workspace.name : `${greeting()}${s.settings.name ? `, ${s.settings.name.split(' ')[0]}` : ''}`}</h1>
      <p className={workspace ? 'about' : undefined}>{workspace ? about(workspace.notes) || workspace.purpose : 'How can I help?'}</p>
      {workspace && tools(workspace.notes).length > 0 && <p className="uses">Tools you use: {tools(workspace.notes).join(', ')}</p>}
      {workspace && !phone && <button className="quiet" onClick={() => show({ kind: 'space', id: workspace.id })}><Icon name="settings" size={15} />Workspace settings</button>}
      {!workspace && ready && <button className="brief" onClick={() => open(s.settings.briefChat!)}><span className="paper"><Icon name="brief" size={20} /></span><span className="grow"><strong>Your daily brief is ready</strong><small>Highlights, what is urgent, and what is ahead</small></span><span className="hint">Open</span></button>}
      {!s.hasKey ? <button className="secondary" onClick={() => !phone && show({ kind: 'settings', at: 'claude' })}>{phone ? 'Add your Claude key on the Mac first' : 'Add your Claude key to begin'}</button>
        : <div className="ideas">{ideas.map((t) => <button key={t} onClick={() => void send(t)}>{t}</button>)}</div>}
      {workspace && <Recent id={workspace.id} />}
      {!workspace && <Recent id={null} />}
      {!workspace && !phone && s.hasKey && !s.workspaces.some((w) => w.mine) && <button className="secondary invite" onClick={() => show({ kind: 'builder' })}><Icon name="plus" size={17} />Set up workspaces for your own work</button>}
    </div>
  )
  // The answer being written keeps its place when it is finished, so the words never jump
  if (slot.current?.chat !== chat.id) slot.current = null
  if (live && slot.current?.at !== chat.items.length) slot.current = { chat: chat.id, at: chat.items.length }
  const place = slot.current?.at ?? -1, there = chat.items[place], coming = place < 0 ? '' : there?.type === 'assistant' ? there.text : place === chat.items.length ? live : ''
  const flow = <Streaming key={`s${place}`} text={coming} onBusy={setTyping} tick={() => { if (stick.current) foot.current?.scrollIntoView({ block: 'end' }) }} />
  const groups: (ChatItem | { type: 'looked'; list: string[] })[] = [], from = new Map<unknown, number>()
  for (const [n, i] of chat.items.entries()) { const last = groups.at(-1); if (i.type !== 'activity') { groups.push(i); from.set(i, n) } else if (last?.type === 'looked') last.list.push(i.text); else groups.push({ type: 'looked', list: [i.text] }) }
  const end = groups.at(-1), working = chat.busy && !live && !typing
  return (
    <div className="scroll" ref={box} onScroll={() => { const b = box.current!; stick.current = b.scrollHeight - b.scrollTop - b.clientHeight < 80 }}>
      <div className="talk">{chat.earlier && <div className="notice" role="note">From an earlier setup{chat.earlier && ` of ${chat.earlier}`}. Write here to carry on, and this chat joins the ones you have now.</div>}
        {groups.map((g, i) => {
          if (from.get(g) === place && coming) return flow
          if (typing && (from.get(g) ?? (g === end ? Infinity : -1)) > place) return null
          if (g.type === 'user') return <div key={i} className="mine">{g.text}</div>
          if (g.type === 'assistant') return <Text key={i}>{g.text}</Text>
          if (g.type === 'notice') return <div key={i} className="notice" role="status">{g.text}</div>
          if (g.type === 'looked') return g === end && working ? null : <details key={i} className="looked"><summary>{g.list.length === 1 ? g.list[0] : `Checked ${g.list.length} things`}</summary><ul>{g.list.map((t, n) => <li key={n}>{t}</li>)}</ul></details>
          if (g.type === 'proposal') return <Draft key={i} id={g.proposalId} />
          if (g.type === 'deliverable') return <Work key={i} id={g.deliverable.id} />
          return null
        })}
        {place === chat.items.length && coming && flow}
        {working && <Working said={end?.type === 'looked' ? end.list.at(-1) : undefined} />}
        <div ref={foot} className="foot" />
      </div>
    </div>
  )
}

/** Finished work, with one quiet question. Saying no is the end of it. */
function Work({ id }: { id: string }) {
  const { chat, show, api, act, setChat, s, phone } = useStore(), box = useRef<HTMLDivElement>(null)
  const d = chat!.items.flatMap((i) => (i.type === 'deliverable' && i.deliverable.id === id ? [i.deliverable] : []))[0]
  if (!d) return null
  const answer = (keep: boolean) => void act(async () => { const go = keep ? lift(box.current!) : null; setChat(await api.deliverable({ chat: chat!.id, id, keep })); go?.() })
  const job = s.drafting.find((x) => x.pieces.includes(id)), p = d.draft ? s.proposals.find((x) => x.chatId === d.draft) : undefined, sent = d.state === 'kept' && !!d.draft
  const says = p ? STATUS[p.status] : sent ? 'You turned this draft down' : d.state === 'kept' ? 'Going into the Knowledge Base' : 'Finished'
  // Once drafted it lives in Commit. One quiet line stays here, to say where it went.
  if (job || p) return <button className="in-commit" onClick={() => show(p ? { kind: 'review', id: p.id, ...(phone ? {} : { back: 'commit' as const }) } : phone ? { kind: 'work', id } : { kind: 'commit' })}><Icon name={p && !job ? 'check' : 'commit'} size={16} /><span><strong>{d.title}</strong><small>{job ? 'Drafting in Commit' : p!.status === 'ready' ? 'Ready in Commit' : says}</small></span></button>
  return (
    <div className="card" ref={box}>
      <button className="card-top" onClick={() => show({ kind: 'work', id })}><span className="paper"><Icon name="page" size={21} /></span><span className="grow"><strong>{d.title}</strong><small>{says}{!chat!.workspace && d.workspace ? `, for ${s.workspaces.find((w) => w.id === d.workspace)?.name ?? 'a workspace'}` : ''}</small></span><span className="hint">Open</span></button>
      {d.state === 'asking' && !chat!.busy && !chat!.earlier && <div className="card-ask"><span>{d.said && <small>{d.said}</small>}Shall I commit this to the Knowledge Base?</span><div><button className="quiet" onClick={() => answer(false)}>Not now</button><button className="primary" onClick={() => answer(true)}>Yes, draft it</button></div></div>}
    </div>
  )
}
const STATUS = { ready: 'Ready for you to approve', saving: 'Committing', checking: 'Approved. Final checks are running', 'needs-founders': 'Waiting for both founders', saved: 'Committed to the Knowledge Base', discarded: 'Turned down', stuck: 'Needs your attention' }
export function Draft({ id, back }: { id: string; back?: 'commit' }) {
  const { s, show } = useStore()
  const p = s.proposals.find((x) => x.id === id)
  if (!p) return <div className="looked">A draft you turned down</div>
  return (
    <div className="card"><button className="card-top" onClick={() => show({ kind: 'review', id, ...(back ? { back } : {}) })}>
      <span className={`paper ${p.status}`}><Icon name={p.status === 'saved' ? 'check' : 'edit'} size={20} /></span>
      <span className="grow"><strong>{p.title}</strong><small>{s.drafting.some((x) => x.chat === p.chatId) ? 'Being redrafted' : p.status === 'ready' && p.problems.length ? 'Still being fixed' : STATUS[p.status]}</small></span><span className="hint">{p.status === 'ready' ? 'Review' : 'Open'}</span>
    </button></div>
  )
}

export function Composer({ draft, setDraft }: { draft: string; setDraft: (t: string) => void }) {
  const { chat, send, api, act, s, phone, workspace } = useStore()
  const ref = useRef<HTMLTextAreaElement>(null), [sending, setSending] = useState(false), [files, setFiles] = useState<{ id: string; name: string }[]>([]), [reading, setReading] = useState(false), pick = useRef<HTMLInputElement>(null)
  const add = async (list: FileList | null) => { if (!list?.length) return; setReading(true); for (const f of [...list].slice(0, 5 - files.length)) { const got = await act(async () => { if (f.size > 10 * 1024 * 1024) throw new Error(`${f.name} is too large. The limit is 10 MB.`); const data = await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.onerror = () => no(new Error(`${f.name} could not be read`)); r.readAsDataURL(f) }); return api.attach({ name: f.name, data }) }); if (got) setFiles((x) => [...x, got]) } setReading(false); ref.current?.focus() }
  useLayoutEffect(() => { const t = ref.current; if (t) { t.style.height = 'auto'; t.style.height = `${Math.min(t.scrollHeight, 200)}px` } }, [draft])
  useEffect(() => { if (!phone) ref.current?.focus() }, [chat?.id, workspace?.id, phone])
  const go = async () => { const text = draft.trim(); if (!text || sending || chat?.busy) return; setSending(true); setDraft(''); if (await send(text, files.map((f) => f.id))) setFiles([]); else setDraft(text); setSending(false) }
  return (
    <form data-tour="composer" className="composer" onSubmit={(e) => { e.preventDefault(); void go() }} onDragOver={(e) => { if (!phone && e.dataTransfer.types.includes('Files')) e.preventDefault() }} onDrop={(e) => { if (!phone && e.dataTransfer.files.length) { e.preventDefault(); void add(e.dataTransfer.files) } }}>
      {(!!files.length || reading) && <div className="attached">{files.map((f) => <span key={f.id}><Icon name="page" size={14} />{f.name}<button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles(files.filter((x) => x.id !== f.id))}><Icon name="close" size={12} /></button></span>)}{reading && <span>Reading</span>}</div>}
      {!phone && <><input ref={pick} type="file" hidden multiple accept=".pdf,.docx,.doc,.rtf,.odt,.txt,.md,.csv,.html,.vtt,.srt" onChange={(e) => { void add(e.target.files); e.target.value = '' }} /><button type="button" className="icon clip" aria-label="Add a file" title="Add a file" disabled={!s.hasKey || reading || files.length > 4} onClick={() => pick.current?.click()}><Icon name="clip" /></button></>}
      <textarea ref={ref} rows={1} value={draft} disabled={!s.hasKey} aria-label="Message" placeholder={workspace ? `Ask about ${workspace.name}` : 'Ask a question or describe a task'} onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && !phone) { e.preventDefault(); void go() } }} />
      <Mic field={ref} value={draft} onChange={setDraft} />
      {chat?.busy ? <button type="button" className="send" aria-label="Stop" onClick={() => void act(() => api.chatStop({ id: chat.id }))}><Icon name="stop" size={18} /></button>
        : <button className="send" aria-label="Send" disabled={!draft.trim() || sending}><Icon name="send" size={18} /></button>}
    </form>
  )
}
