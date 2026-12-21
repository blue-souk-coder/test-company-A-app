import { useEffect, useState } from 'react'
import { Chat, Composer } from './Chat'
import { Icon, IconButton } from './Icon'
import { Intro } from './Intro'
import { Panels } from './Panels'
import { Setup } from './Setup'
import { lookFor, Seal } from './Seal'
import { useStore } from './store'
import { Tour } from './Tour'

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
  const [names, setNames] = useState(false), [draft, setDraft] = useState('')
  useEffect(() => {
    const keys = (e: KeyboardEvent) => { if (!e.metaKey || e.shiftKey || e.altKey) return; if (e.key === 'k') { e.preventDefault(); show({ kind: 'search' }) } else if (e.key === 'n') { e.preventDefault(); fresh() } else if (e.key === ',') { e.preventDefault(); show({ kind: 'settings' }) } else if (/^[1-9]$/.test(e.key)) { const w = Number(e.key) === 1 ? null : s.workspaces[Number(e.key) - 2]; if (w !== undefined) { e.preventDefault(); go(w?.id ?? null) } } }
    addEventListener('keydown', keys); return () => removeEventListener('keydown', keys)
  }, [s.workspaces, show, fresh, go])
  if (!set.introSeen) return <Intro look={lookFor(set.looks, null)} onDone={() => void act(() => api.update({ introSeen: true }))} />
  if (!set.setupDone) return <Setup />
  const endTour = () => { st.setTour(false); if (!set.tourSeen) void act(() => api.update({ tourSeen: true })) }
  const toggle = (kind: 'past' | 'search' | 'waiting' | 'settings' | 'help') => show(panel?.kind === kind ? null : { kind })
  return (
    <div className={names ? 'shell names' : 'shell'}>
      <nav aria-label="Chief of Staff and workspaces"><div className="drag tall" />
        <button data-tour="chief" className={workspace ? 'seal-button chief dim' : 'seal-button chief'} title="Chief of Staff" aria-label="Chief of Staff" aria-current={!workspace} onClick={() => go(null)}><Seal look={lookFor(set.looks, null)} size={46} /><span className="name">Chief of Staff</span></button><hr />
        <div className="spaces-list" data-tour="spaces">{s.workspaces.map((w) => <button key={w.id} className={workspace && workspace.id !== w.id ? 'seal-button dim' : 'seal-button'} title={w.name} aria-label={`${w.name} workspace`} aria-current={workspace?.id === w.id} onClick={() => go(w.id)}><Seal look={lookFor(set.looks, w)} size={38} /><span className="name">{w.name}</span></button>)}<button className="seal-button add" title="Add a workspace" aria-label="Add a workspace" onClick={() => show({ kind: 'builder' })}><span className="plus"><Icon name="plus" size={17} /></span><span className="name">Add a workspace</span></button></div>
        <div className="tools"><IconButton name="panel" label={names ? 'Hide names' : 'Show names'} onClick={() => setNames(!names)} /><IconButton tour="past" name="history" label="Past chats" on={panel?.kind === 'past'} onClick={() => toggle('past')} /><IconButton tour="search" name="search" label="Search" on={panel?.kind === 'search'} onClick={() => toggle('search')} /><IconButton tour="waiting" name="tray" label="Waiting for you" count={waiting} on={panel?.kind === 'waiting'} onClick={() => toggle('waiting')} /><IconButton name="theme" label={set.theme === 'dark' ? 'Switch to light' : 'Switch to dark'} onClick={() => void act(() => api.update({ theme: set.theme === 'dark' ? 'light' : 'dark' }))} /><IconButton tour="help" name="help" label="Help" on={panel?.kind === 'help'} onClick={() => toggle('help')} /><IconButton tour="settings" name="settings" label="Settings" on={panel?.kind === 'settings'} onClick={() => toggle('settings')} /></div>
      </nav>
      <main className="page"><header className="drag bar"><span>{chat ? workspace?.name ?? 'Chief of Staff' : ''}</span>{chat && <button className="new" onClick={fresh}><Icon name="plus" size={16} />New chat</button>}</header>
        {s.problem && <div className="notice top">{s.problem}</div>}{!s.sync.ok && !s.problem && <div className="notice top">I could not refresh the Knowledge Base, so answers may be a little out of date.</div>}
        <Chat /><Gathered /><Composer draft={draft} setDraft={setDraft} /></main>
      <Panels change={setDraft} />
      {(st.tour || !set.tourSeen) && <Tour onDone={endTour} />}
    </div>
  )
}
