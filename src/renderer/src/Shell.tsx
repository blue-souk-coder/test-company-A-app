import { Launcher } from './Launcher'
import { useEffect, useRef, useState } from 'react'
import { CHIEF, named } from '../../shared/chief'
import { Bubbles } from './Bubbles'
import { CareCorner, screenOf, UpdateReady } from './Care'
import { useKept } from './kept'
import { Chat, Composer } from './Chat'
import { BriefPop, useBriefPop } from './BriefPop'
import { CommitButton } from './Commit'
import { Icon, IconButton } from './Icon'
import { Intro } from './Intro'
import { Brand } from './Brand'
import { Landing, landing, own } from './Launch'
import { OrgSetup } from './OrgSetup'
import { Panels } from './Panels'
import { lift } from './Pulse'
import { Setup } from './Setup'
import { FORMER } from './Portrait'
import { FIRST_LOOK, lookFor, Seal } from './Seal'
import { useStore } from './store'
import { Crowd } from './Seen'
import { NOBODY, TeamChat, useTeam } from './Team'
import { Tour } from './Tour'
import { held } from '../../shared/computer'

/** The menu folds up like an accordion. Its height is this person's own, and is remembered on this Mac. */
function useRail(open: boolean, spaces: number, at: string | null) {
  const box = useRef<HTMLDivElement>(null), [part, setPart] = useState(() => { const n = Number(localStorage.getItem('menu') ?? 1); return n >= 0 && n <= 1 ? n : 1 }), from = useRef<{ y: number; part: number; moved: boolean } | null>(null), LEAST = 138
  const keep = (n: number) => { const v = Math.min(1, Math.max(0, n)); setPart(v); localStorage.setItem('menu', String(v)) }, room = () => (box.current?.parentElement?.clientHeight ?? 700) - 72 - LEAST, now = open ? 1 : part
  // The icons rise from the Menu button. They stay up where there is room for them, and cover the workspaces for a moment where there is not.
  const TOOLS = 296, [tall, setTall] = useState(innerHeight), [kept, setKept] = useState(() => localStorage.getItem('tools') === 'up'), [up, setUp] = useState(false), lifted = useRef<number | null>(null)
  useEffect(() => { const f = () => setTall(innerHeight); addEventListener('resize', f); return () => removeEventListener('resize', f) }, [])
  const high = LEAST + (tall - 14 - 72 - LEAST) * now, fits = high >= 58 + (spaces + 1) * 54 + 14 + TOOLS + 66, shown = at !== null ? fits || at === 'waiting' : fits ? kept || up : up, over = shown && !fits
  const stay = (v: boolean) => { setKept(v); localStorage.setItem('tools', v ? 'up' : 'down') }
  const drop = () => { setUp(false); if (lifted.current !== null) { setPart(lifted.current); lifted.current = null } }
  const press = () => { if (shown) { if (fits && lifted.current === null) stay(false); return drop() } setUp(true); if (high < 58 + TOOLS + 66) { lifted.current = part; setPart(1) } else if (fits) stay(true) }
  useEffect(() => {
    if (!over || at !== null) return
    const away = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest?.('.tools,.menu-button')) drop() }, key = (e: KeyboardEvent) => { if (e.key === 'Escape') drop() }
    addEventListener('pointerdown', away); addEventListener('keydown', key); return () => { removeEventListener('pointerdown', away); removeEventListener('keydown', key) }
  }, [over, at])
  return { box, shown, over, press, used: () => { if (over) drop() }, part: now, small: now < 0.04, height: `calc(${LEAST}px + (100% - ${72 + LEAST}px) * ${now})`, grip: {
    onPointerDown: (e: React.PointerEvent) => { e.currentTarget.setPointerCapture(e.pointerId); from.current = { y: e.clientY, part, moved: false }; box.current!.dataset.held = '' },
    onPointerMove: (e: React.PointerEvent) => { const f = from.current; if (f) { f.moved ||= Math.abs(e.clientY - f.y) > 3; if (f.moved) setPart(Math.min(1, Math.max(0, f.part + (e.clientY - f.y) / room()))) } },
    onPointerUp: () => { delete box.current!.dataset.held; if (from.current?.moved) keep(part < 0.05 ? 0 : part > 0.95 ? 1 : part); from.current = null }, onPointerCancel: () => { delete box.current!.dataset.held; from.current = null },
    onDoubleClick: () => keep(part > 0.5 ? 0 : 1), onKeyDown: (e: React.KeyboardEvent) => { const to = { ArrowUp: part - 0.1, ArrowDown: part + 0.1, Home: 0, End: 1 }[e.key]; if (to !== undefined) { e.preventDefault(); keep(to) } } } }
}

export const useWaiting = () => useStore().s.proposals.filter((p) => ['ready', 'stuck'].includes(p.status) && !p.problems.length).length
/** For workspaces that ask at the end: one line when a new chat starts, about the chat just left. */
export function Gathered() {
  const { s, chat, workspace, api, act } = useStore(), [gone, setGone] = useState<string[]>([]), [found, setFound] = useState<{ chat: string; picks: { id: string; workspace: string | null }[] } | null>(null)
  const last = s.chats.find((c) => c.workspace === (workspace?.id ?? null))?.id
  useEffect(() => { setFound(null); if (chat || !last || workspace?.save_prompts !== 'end-of-chat') return; let on = true; void api.chatOpen({ id: last }).then((c) => { const ids = c.items.flatMap((i) => (i.type === 'deliverable' && i.deliverable.state === 'waiting' ? [{ id: i.deliverable.id, workspace: i.deliverable.workspace ?? null }] : [])); if (on && ids.length) setFound({ chat: last, picks: ids }) }, () => {}); return () => { on = false } }, [chat, last, workspace, api])
  if (!found || gone.includes(found.chat)) return null
  return <div className="gathered"><span>You finished {found.picks.length === 1 ? 'something' : `${found.picks.length} things`} last time. Shall I commit {found.picks.length === 1 ? 'it' : 'them'} to the Knowledge Base?</span><button className="quiet" onClick={() => { setGone([...gone, found.chat]); void act(async () => { for (const { id } of found.picks) await api.deliverable({ chat: found.chat, id, keep: false }) }) }}>Not now</button><button className="secondary" onClick={(e) => { const go = lift(e.currentTarget.parentElement!); void act(async () => { await api.fileSession({ chat: found.chat, picks: found.picks }); go(); setGone([...gone, found.chat]) }) }}>Yes, draft it</button></div>
}

export function Shell() {
  const st = useStore(), { s, workspace, chat, panel, show, go, fresh, api, act } = st, set = s.settings, waiting = useWaiting(), popped = useBriefPop()
  const [names, setNames] = useState(false), self = set.path.kind === 'solo', [draft, setDraft] = useKept('unsent'), [talk, setTalk] = useState<{ at?: number; n?: number } | null>(null), team = useTeam(), unread = team?.channels.reduce((n, c) => n + c.unread, 0) ?? 0, [stop, setStop] = useState(''), touring = st.tour || !set.tourSeen, rail = useRail(touring, s.workspaces.length, touring ? stop : null), [, landed] = useState(false), arriving = landing.on
  useEffect(() => api.on((e) => { if (e.type === 'talk') setTalk({ at: e.channel, n: Date.now() }) }), [api])
  useEffect(() => {
    const keys = (e: KeyboardEvent) => { if (!held(e) || e.shiftKey || e.altKey) return; if (e.key === 'k') { e.preventDefault(); show({ kind: 'search' }) } else if (e.key === 'n') { e.preventDefault(); fresh() } else if (e.key === ',') { e.preventDefault(); show({ kind: 'settings' }) } else if (/^[1-9]$/.test(e.key)) { const w = Number(e.key) === 1 ? null : s.workspaces[Number(e.key) - 2]; if (w !== undefined) { e.preventDefault(); go(w?.id ?? null) } } }
    addEventListener('keydown', keys); return () => removeEventListener('keydown', keys)
  }, [s.workspaces, show, fresh, go])
  // The first face is kept from the start, so it is the same everywhere. Someone already set up who never chose one keeps the face they know.
  const unmet = !set.looks.chief
  useEffect(() => { if (unmet) void act(() => api.setLook({ workspace: 'chief', look: { ...FIRST_LOOK, ...(set.setupDone || set.before ? { face: FORMER } : {}) } })) }, [unmet])
  const whose = s.org.org?.name; useEffect(() => { document.title = whose ? `${own(whose)} Knowledge Base` : 'Knowledge Base' }, [whose])
  if (!set.introSeen) return <Intro setup={!set.setupDone} again={set.setupDone} music={{ on: set.music.intro, set: (intro) => void act(() => api.update({ music: { ...set.music, intro } })) }} look={lookFor(set.looks, null)} onDone={() => void act(() => api.update({ introSeen: true }))} />
  if (!set.setupDone) return <><Setup /><CareCorner screen="Setup" /></>
  if (s.care?.launcher.on) return <Launcher />
  if (panel?.kind === 'org') return <><OrgSetup upgrade onLeave={() => show(null)} /><CareCorner screen="Organization setup" /></>
  const endTour = () => { st.setTour(false); if (!set.tourSeen) void act(() => api.update({ tourSeen: true })) }
  const toggle = (kind: 'past' | 'search' | 'waiting' | 'settings' | 'help' | 'commit') => show(panel?.kind === kind && document.documentElement.dataset.leaving === undefined ? null : { kind })
  return (
    <Crowd.Provider value={team?.people ?? NOBODY}><div className={`shell${names ? ' names' : ''}${arriving ? ' landing' : ''}`}>
      <nav aria-label={`${CHIEF.name} and workspaces`}><div className="drag tall" />
        <div className={rail.small ? 'rail small' : 'rail'} style={{ height: rail.height }} ref={rail.box}>
          <button data-tour="chief" className={workspace ? 'seal-button chief dim' : 'seal-button chief'} title={named()} aria-label={CHIEF.name} aria-current={!workspace} onClick={() => go(null)}><Seal look={lookFor(set.looks, null)} size={46} /><span className="name">{CHIEF.name}</span></button>
          <div className="spaces-list" data-tour="spaces">{s.workspaces.map((w) => <button key={w.id} className={workspace && workspace.id !== w.id ? 'seal-button dim' : 'seal-button'} title={w.name} aria-label={`${w.name} workspace`} aria-current={workspace?.id === w.id} onClick={() => go(w.id)}><Seal look={lookFor(set.looks, w)} size={38} /><span className="name">{w.name}</span></button>)}<button className="seal-button add" title="Add a workspace" aria-label="Add a workspace" onClick={() => show({ kind: 'builder' })}><span className="plus"><Icon name="plus" size={17} /></span><span className="name">Add a workspace</span></button></div>
          <div id="tools" className={`tools${rail.shown ? ' up' : ''}${rail.over ? ' over' : ''}`} onClick={rail.used}><IconButton name="panel" label={names ? 'Hide names' : 'Show names'} onClick={() => setNames(!names)} /><IconButton tour="past" name="history" label="Past chats" on={panel?.kind === 'past'} onClick={() => toggle('past')} /><IconButton tour="search" name="search" label="Search" on={panel?.kind === 'search'} onClick={() => toggle('search')} /><IconButton tour="waiting" name="tray" label="Waiting for you" count={waiting} on={panel?.kind === 'waiting'} onClick={() => toggle('waiting')} /><IconButton name="theme" label={set.theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'} onClick={() => void act(() => api.update({ theme: set.theme === 'dark' ? 'light' : 'dark' }))} /><IconButton tour="help" name="help" label="Help" on={panel?.kind === 'help'} onClick={() => toggle('help')} /><IconButton tour="settings" name="settings" label="Settings" on={panel?.kind === 'settings'} onClick={() => toggle('settings')} /></div>
          <button className="menu-button" aria-expanded={rail.shown} aria-controls="tools" aria-label="Menu" title={rail.shown ? 'Hide the menu' : 'Show the menu'} onClick={rail.press}><Icon name="down" size={14} /><span>Menu</span></button>
          <div className="grip" role="separator" aria-orientation="horizontal" aria-label="Menu height" aria-valuenow={Math.round(rail.part * 100)} aria-valuemin={0} aria-valuemax={100} tabIndex={0} title="Drag to resize. Double-click to fold or open." {...rail.grip}><i /></div>
        </div>
      </nav>
      <main className={workspace ? 'page' : 'page chiefs'}><header className={s.org.org ? 'drag bar branded' : 'drag bar'}>{s.org.org && <Brand name={s.org.org.name} logo={s.org.org.logo} />}<span>{chat ? workspace?.name ?? CHIEF.name : ''}</span><div className="bar-end">{chat && <button className="new" onClick={fresh}><Icon name="plus" size={16} />New chat</button>}{workspace && <IconButton name="settings" label="Workspace settings" onClick={() => show({ kind: 'space', id: workspace.id })} />}<UpdateReady /><CommitButton on={panel?.kind === 'commit'} onClick={() => toggle('commit')} />{!self && <button data-tour="team" className={talk ? 'talk-button on' : 'talk-button'} aria-label={unread ? `Team chat: ${unread}` : 'Team chat'} title="Team chat" onClick={() => setTalk(talk ? null : {})}><Icon name="chats" size={25} />{!!unread && <span className="count" key={unread}>{unread}</span>}</button>}</div></header>
        {s.problem && <div className="notice top">{s.problem}</div>}{s.isPublic === true && set.publicFor !== set.repo && !s.problem && <div className="notice top exposed"><span>Anyone on the internet can read this Knowledge Base. Nothing is saved until you choose who can.</span><button className="secondary" onClick={() => show({ kind: 'settings', at: 'kb' })}>Choose</button></div>}{s.shared.swap && !s.problem && s.shared.swap.to.login.toLowerCase() === s.settings.github.replace(/^\d+\+/, '').toLowerCase() && <div className="notice top exposed"><span>{s.shared.swap.from.name} is putting you in charge of your organization.</span><button className="secondary" onClick={() => show({ kind: 'settings', at: 'org' })}>See the steps</button></div>}{s.shared.asks.length > 0 && !s.problem && <div className="notice top exposed"><span>{s.shared.asks.length === 1 ? `${s.shared.asks[0]!.name} is waiting for something you share.` : `${s.shared.asks.length} computers are waiting for something you share.`}</span><button className="secondary" onClick={() => show({ kind: 'settings', at: 'org' })}>Look</button></div>}{!s.sync.ok && !s.problem && <div className="notice top">I could not refresh the Knowledge Base, so answers may be a little out of date.</div>}
        <Chat /><Gathered /><Composer draft={draft} setDraft={setDraft} /></main>
      {self ? null : talk ? <TeamChat key={`${talk.at} ${talk.n}`} team={team} start={talk.at} onClose={() => setTalk(null)} /> : !panel && set.bubbles.float && <Bubbles team={team} onOpen={(at) => setTalk({ at })} />}
      <Panels />
      {!arriving && !touring && <CareCorner screen={screenOf(panel, !!talk)} under={!!panel || !!talk} calm={!popped && !panel && !talk && !draft.trim() && !chat?.busy} />}
      {!arriving && !touring && !panel && !talk && <BriefPop />}
      {arriving && <Landing onDone={() => landed(true)} />}
      {!arriving && (st.tour || !set.tourSeen) && <Tour offer={!st.tour} onDone={endTour} onStop={setStop} />}
    </div></Crowd.Provider>
  )
}
