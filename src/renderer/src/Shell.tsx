import { useEffect, useRef, useState } from 'react'
import { Bubbles } from './Bubbles'
import { Chat, Composer } from './Chat'
import { CommitButton } from './Commit'
import { Icon, IconButton } from './Icon'
import { Intro } from './Intro'
import { Landing, landing } from './Launch'
import { Panels } from './Panels'
import { Setup } from './Setup'
import { lookFor, Seal } from './Seal'
import { useStore } from './store'
import { TeamChat, useTeam } from './Team'
import { Tour } from './Tour'

/** The menu folds up like an accordion. Its height is this person's own, and is remembered on this Mac. */
function useRail(open: boolean) {
  const box = useRef<HTMLDivElement>(null), [part, setPart] = useState(() => { const n = Number(localStorage.getItem('menu') ?? 1); return n >= 0 && n <= 1 ? n : 1 }), from = useRef<{ y: number; part: number; moved: boolean } | null>(null), LEAST = 96
  const keep = (n: number) => { const v = Math.min(1, Math.max(0, n)); setPart(v); localStorage.setItem('menu', String(v)) }, room = () => (box.current?.parentElement?.clientHeight ?? 700) - 72 - LEAST, now = open ? 1 : part
  return { box, part: now, small: now < 0.04, height: `calc(${LEAST}px + (100% - ${72 + LEAST}px) * ${now})`, grip: {
    onPointerDown: (e: React.PointerEvent) => { e.currentTarget.setPointerCapture(e.pointerId); from.current = { y: e.clientY, part, moved: false }; box.current!.dataset.held = '' },
    onPointerMove: (e: React.PointerEvent) => { const f = from.current; if (f) { f.moved ||= Math.abs(e.clientY - f.y) > 3; if (f.moved) setPart(Math.min(1, Math.max(0, f.part + (e.clientY - f.y) / room()))) } },
    onPointerUp: () => { delete box.current!.dataset.held; if (from.current?.moved) keep(part < 0.05 ? 0 : part > 0.95 ? 1 : part); from.current = null }, onPointerCancel: () => { delete box.current!.dataset.held; from.current = null },
    onDoubleClick: () => keep(part > 0.5 ? 0 : 1), onKeyDown: (e: React.KeyboardEvent) => { const to = { ArrowUp: part - 0.1, ArrowDown: part + 0.1, Home: 0, End: 1 }[e.key]; if (to !== undefined) { e.preventDefault(); keep(to) } } } }
}

export const useWaiting = () => useStore().s.proposals.filter((p) => ['ready', 'stuck'].includes(p.status) && !p.problems.length).length
/** For workspaces that ask at the end: one line when a new chat starts, about the chat just left. */
export function Gathered() {
  const { s, chat, workspace, open, api, act } = useStore(), [gone, setGone] = useState<string[]>([]), [found, setFound] = useState<{ chat: string; ids: string[] } | null>(null)
  const last = s.chats.find((c) => c.workspace === (workspace?.id ?? null))?.id
  useEffect(() => { setFound(null); if (chat || !last || workspace?.save_prompts !== 'end-of-chat') return; let on = true; void api.chatOpen({ id: last }).then((c) => { const ids = c.items.flatMap((i) => (i.type === 'deliverable' && i.deliverable.state === 'waiting' ? [i.deliverable.id] : [])); if (on && ids.length) setFound({ chat: last, ids }) }, () => {}); return () => { on = false } }, [chat, last, workspace, api])
  if (!found || gone.includes(found.chat)) return null
  return <div className="gathered"><span>You finished {found.ids.length === 1 ? 'something' : `${found.ids.length} things`} last time. Keep {found.ids.length === 1 ? 'it' : 'them'}?</span><button className="quiet" onClick={() => { setGone([...gone, found.chat]); void act(async () => { for (const id of found.ids) await api.deliverable({ chat: found.chat, id, keep: false }) }) }}>Not now</button><button className="secondary" onClick={() => { open(found.chat); void act(() => api.chatSend({ id: found.chat, workspace: null, text: 'Please keep what we finished here in the Knowledge Base.' })); setGone([...gone, found.chat]) }}>Yes, draft it</button></div>
}

export function Shell() {
  const st = useStore(), { s, workspace, chat, panel, show, go, fresh, api, act } = st, set = s.settings, waiting = useWaiting()
  const [names, setNames] = useState(false), [draft, setDraft] = useState(''), [talk, setTalk] = useState<{ at?: number } | null>(null), team = useTeam(), unread = team?.channels.reduce((n, c) => n + c.unread, 0) ?? 0, rail = useRail(st.tour || !set.tourSeen), [, landed] = useState(false), arriving = landing.on
  useEffect(() => {
    const keys = (e: KeyboardEvent) => { if (!e.metaKey || e.shiftKey || e.altKey) return; if (e.key === 'k') { e.preventDefault(); show({ kind: 'search' }) } else if (e.key === 'n') { e.preventDefault(); fresh() } else if (e.key === ',') { e.preventDefault(); show({ kind: 'settings' }) } else if (/^[1-9]$/.test(e.key)) { const w = Number(e.key) === 1 ? null : s.workspaces[Number(e.key) - 2]; if (w !== undefined) { e.preventDefault(); go(w?.id ?? null) } } }
    addEventListener('keydown', keys); return () => removeEventListener('keydown', keys)
  }, [s.workspaces, show, fresh, go])
  if (!set.introSeen) return <Intro setup={!set.setupDone} look={lookFor(set.looks, null)} onDone={() => void act(() => api.update({ introSeen: true }))} />
  if (!set.setupDone) return <Setup />
  const endTour = () => { st.setTour(false); if (!set.tourSeen) void act(() => api.update({ tourSeen: true })) }
  const toggle = (kind: 'past' | 'search' | 'waiting' | 'settings' | 'help' | 'commit') => show(panel?.kind === kind && document.documentElement.dataset.leaving === undefined ? null : { kind })
  return (
    <div className={`shell${names ? ' names' : ''}${arriving ? ' landing' : ''}`}>
      <nav aria-label="Chief of Staff and workspaces"><div className="drag tall" />
        <div className={rail.small ? 'rail small' : 'rail'} style={{ height: rail.height }} ref={rail.box}>
          <button data-tour="chief" className={workspace ? 'seal-button chief dim' : 'seal-button chief'} title="Chief of Staff" aria-label="Chief of Staff" aria-current={!workspace} onClick={() => go(null)}><Seal look={lookFor(set.looks, null)} size={46} /><span className="name">Chief of Staff</span></button>
          <div className="spaces-list" data-tour="spaces">{s.workspaces.map((w) => <button key={w.id} className={workspace && workspace.id !== w.id ? 'seal-button dim' : 'seal-button'} title={w.name} aria-label={`${w.name} workspace`} aria-current={workspace?.id === w.id} onClick={() => go(w.id)}><Seal look={lookFor(set.looks, w)} size={38} /><span className="name">{w.name}</span></button>)}<button className="seal-button add" title="Add a workspace" aria-label="Add a workspace" onClick={() => show({ kind: 'builder' })}><span className="plus"><Icon name="plus" size={17} /></span><span className="name">Add a workspace</span></button></div>
          <div className="tools"><IconButton name="panel" label={names ? 'Hide names' : 'Show names'} onClick={() => setNames(!names)} /><IconButton tour="past" name="history" label="Past chats" on={panel?.kind === 'past'} onClick={() => toggle('past')} /><IconButton tour="search" name="search" label="Search" on={panel?.kind === 'search'} onClick={() => toggle('search')} /><IconButton tour="waiting" name="tray" label="Waiting for you" count={waiting} on={panel?.kind === 'waiting'} onClick={() => toggle('waiting')} /><IconButton name="theme" label={set.theme === 'dark' ? 'Switch to light' : 'Switch to dark'} onClick={() => void act(() => api.update({ theme: set.theme === 'dark' ? 'light' : 'dark' }))} /><IconButton tour="help" name="help" label="Help" on={panel?.kind === 'help'} onClick={() => toggle('help')} /><IconButton tour="settings" name="settings" label="Settings" on={panel?.kind === 'settings'} onClick={() => toggle('settings')} /></div>
          <div className="grip" role="separator" aria-orientation="horizontal" aria-label="Menu height" aria-valuenow={Math.round(rail.part * 100)} aria-valuemin={0} aria-valuemax={100} tabIndex={0} title="Drag to resize. Double-click to fold or open." {...rail.grip}><i /></div>
        </div>
      </nav>
      <main className="page"><header className="drag bar"><span>{chat ? workspace?.name ?? 'Chief of Staff' : ''}</span><div className="bar-end">{chat && <button className="new" onClick={fresh}><Icon name="plus" size={16} />New chat</button>}{!!chat?.items.some((i) => i.type === 'deliverable') && <button className="new" onClick={() => show({ kind: 'file' })}><Icon name="file" size={17} />File this session</button>}<CommitButton on={panel?.kind === 'commit'} onClick={() => toggle('commit')} /><IconButton tour="team" name="chat" label="Team chat" count={unread} on={!!talk} onClick={() => setTalk(talk ? null : {})} /></div></header>
        {s.problem && <div className="notice top">{s.problem}</div>}{!s.sync.ok && !s.problem && <div className="notice top">I could not refresh the Knowledge Base, so answers may be a little out of date.</div>}
        <Chat /><Gathered /><Composer draft={draft} setDraft={setDraft} /></main>
      {talk ? <TeamChat team={team} start={talk.at} onClose={() => setTalk(null)} /> : !panel && <Bubbles team={team} onOpen={(at) => setTalk({ at })} />}
      <Panels change={setDraft} />
      {arriving && <Landing onDone={() => landed(true)} />}
      {!arriving && (st.tour || !set.tourSeen) && <Tour offer={!st.tour} onDone={endTour} />}
    </div>
  )
}
