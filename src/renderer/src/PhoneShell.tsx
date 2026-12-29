import { useState } from 'react'
import { CHIEF } from '../../shared/chief'
import { Chat, Composer } from './Chat'
import type { Link } from './client'
import { Icon, IconButton } from './Icon'
import { Intro } from './Intro'
import { Panels } from './Panels'
import { Gathered, useWaiting } from './Shell'
import { FIRST_LOOK, lookFor, Seal } from './Seal'
import { useStore } from './store'
import { Tour } from './Tour'

export function PhoneWaiting({ link }: { link: Link }) {
  return <div className="hello full"><Seal look={FIRST_LOOK} size={104} busy={link === 'connecting'} /><h1>{link === 'expired' ? 'That code has run out' : link === 'unpaired' ? 'Connect to your Mac' : link === 'away' ? 'Your Mac is unavailable' : 'One moment'}</h1><p>{link === 'expired' ? 'Each code works once, for five minutes. On your Mac, open Settings, then iPhone, and scan a new one.' : link === 'unpaired' ? 'On your Mac, open Settings, then iPhone, choose Connect an iPhone, and scan the code with your camera.' : link === 'away' ? 'Wake it, open the app, and stay on the same Wi-Fi. This reconnects by itself.' : 'Finding your Mac.'}</p></div>
}
export function PhoneShell({ link }: { link: Link }) {
  const { s, workspace, chat, show, go, fresh, tour, setTour } = useStore(), set = s.settings, waiting = useWaiting()
  const [seen, setSeen] = useState(() => localStorage.getItem('intro') === '2'), [toured, setToured] = useState(() => !!localStorage.getItem('tour')), [pick, setPick] = useState(false), [draft, setDraft] = useState('')
  if (!seen) return <Intro look={lookFor(s.settings.looks, null)} onDone={() => { localStorage.setItem('intro', '2'); setSeen(true) }} />
  if (!s.ready) return <div className="hello full"><Seal look={FIRST_LOOK} size={104} /><h1>Almost there</h1><p>Finish setting up on your Mac, then come back here.</p></div>
  const choose = (id: string | null) => { go(id); setPick(false) }
  const waitingFor = (id: string | null) => s.proposals.filter((p) => p.status === 'ready' && !p.problems.length && p.chatId && (s.chats.find((c) => c.id === p.chatId || c.work.some((d) => d.draft === p.chatId))?.workspace ?? null) === id).length
  return (
    <div className="phone-shell">
      <header><IconButton tour="past" name="history" label="Past chats" onClick={() => show({ kind: 'past' })} /><button data-tour="chief" className="pill" aria-label="Choose where to work" aria-expanded={pick} onClick={() => setPick(true)}><Seal look={lookFor(set.looks, workspace)} size={34} /><span>{workspace?.name ?? CHIEF.name}</span><Icon name="down" size={13} /></button><IconButton tour="waiting" name="tray" label="Waiting for you" count={waiting} onClick={() => show({ kind: 'waiting' })} /></header>
      {link !== 'ready' && <div className="notice top" role="status">Reconnecting to your Mac</div>}
      <Chat /><Gathered />{chat && !chat.busy && <button className="new center" onClick={fresh}><Icon name="plus" size={15} />New chat</button>}<Composer draft={draft} setDraft={setDraft} />
      {pick && <><button className="veil" aria-label="Close" onClick={() => setPick(false)} /><section className="drawer" role="dialog" aria-label={`${CHIEF.name} and workspaces`}><span className="grab" /><button className="chief-row" onClick={() => choose(null)}><Seal look={lookFor(set.looks, null)} size={74} /><span><strong>{CHIEF.name}</strong><small>Your {CHIEF.title}, for the whole business</small></span></button><hr /><h2>Your workspaces</h2>{s.workspaces.map((w) => { const n = waitingFor(w.id); return <button key={w.id} className="row" onClick={() => choose(w.id)}><Seal look={lookFor(set.looks, w)} size={46} /><span className="grow"><strong>{w.name}</strong></span>{!!n && <span className="hint">{n} to approve</span>}</button> })}<button className="row" onClick={() => { setPick(false); show({ kind: 'search' }) }}><span className="round"><Icon name="search" /></span><span className="grow"><strong>Search the Knowledge Base</strong></span></button><button className="row" onClick={() => { setPick(false); show({ kind: 'help' }) }}><span className="round"><Icon name="help" /></span><span className="grow"><strong>Help and tour</strong></span></button></section></>}
      <Panels />
      {(tour || !toured) && <Tour offer={!tour} onDone={() => { setTour(false); localStorage.setItem('tour', '1'); setToured(true) }} />}
    </div>
  )
}
