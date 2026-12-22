import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { TeamMessage, TeamState } from '../../shared/types'
import { Icon } from './Icon'
import { Orb } from './Orb'
import { useStore } from './store'
import { Mic } from './Told'

const CHEER: Record<string, string> = { '+1': '👍', heart: '❤️', hooray: '🎉', rocket: '🚀', laugh: '😄', eyes: '👀' }
/** The colors of people's chat icons: a soft color, then a second one rising from below. The first few are the furthest from off-white and from each other. */
const SOFT = [['#C3DAF6', '#A99BEB'], ['#C4E7D0', '#7CC3DC'], ['#DBCFF6', '#EFA3CB'], ['#BFE6E8', '#8FD3A8'], ['#F8CDD6', '#F2A07F'], ['#CBD2FA', '#7FC4EE'], ['#FAD6BF', '#EE9DB6'], ['#F7E0A0', '#8FBFEA']] as const
/** The order colors are given out in: teammates as they joined, so nobody's color moves when someone new arrives, then the person using this. */
export const everyone = (team: TeamState | null) => [...[...(team?.people ?? [])].sort((a, b) => a.joined - b.joined).map((p) => p.login).filter((x) => x !== team?.me), ...(team?.me ? [team.me] : [])]
/** One person's colors. In a team of up to eight, no two people share them. */
export const soft = (login: string, team: string[]) => { const at = team.indexOf(login), [body, glow] = SOFT[at < 0 ? SOFT.length - 1 : at % SOFT.length]!; return { '--body': body, '--glow': glow } }
const letters = (name: string) => name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase()
const Everyone = createContext<string[]>([])
/** A person's chat icon: the same shape, sand and colors wherever it appears, only larger or smaller. */
export function Face({ name, login, size, still }: { name: string; login: string; size?: number; still?: boolean }) { const { s } = useStore(); return <Orb name={login} look={s.settings.orbs} tint={soft(login, useContext(Everyone))} size={size} still={still}><b>{letters(name)}</b></Orb> }
/** A channel's chat icon. */
export function Room({ id, name, size, still }: { id: number; name: string; size?: number; still?: boolean }) { const { s } = useStore(); return <Orb name={`c${id}${name}`} look={s.settings.orbs} size={size} still={still}><b className="hash">#</b></Orb> }
export const Talking = ({ team, children }: { team: TeamState | null; children: ReactNode }) => { const all = useMemo(() => everyone(team), [team]); return <Everyone.Provider value={all}>{children}</Everyone.Provider> }

const time = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }), day = (iso: string) => { const d = new Date(iso), n = new Date(); return d.toDateString() === n.toDateString() ? 'Today' : d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }) }

export function useTeam() {
  const { api } = useStore(), [team, setTeam] = useState<TeamState | null>(null)
  useEffect(() => { void api.team({ near: false }).then(setTeam, () => {}); return api.on((e) => { if (e.type === 'team') setTeam(e.team) }) }, [api])
  return team
}

/** Opens from the top right corner. Words between people, kept apart from the Knowledge Base. */
export function TeamChat({ team, start, onClose }: { team: TeamState | null; start?: number; onClose: () => void }) {
  const { api, act, s } = useStore(), [at, setAt] = useState<number | null>(start ?? null), [text, setText] = useState(''), [sending, setSending] = useState<string | null>(null), [busy, setBusy] = useState(false), [view, setView] = useState<'chat' | 'people' | 'channel'>('chat'), [name, setName] = useState(''), [invites, setInvites] = useState<string[] | null>(null), end = useRef<HTMLDivElement>(null), field = useRef<HTMLTextAreaElement>(null)
  const channel = team?.channels.find((c) => c.id === at) ?? team?.channels[0], messages = team?.messages.filter((m) => m.channel === channel?.id) ?? []
  useEffect(() => { void api.team({ near: true }).catch(() => {}); const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }; addEventListener('keydown', esc); return () => { removeEventListener('keydown', esc); void api.team({ near: false }).catch(() => {}) } }, [api])
  useEffect(() => { if (channel?.unread && view === 'chat') void api.teamRead({ channel: channel.id }).catch(() => {}) }, [channel?.id, channel?.unread, view, api])
  useLayoutEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [messages.length, channel?.id, sending, view])
  const work = (job: () => Promise<unknown>) => { setBusy(true); void act(job).finally(() => setBusy(false)) }
  const send = async () => { const words = text.trim(); if (!words || !channel || sending) return; setText(''); setSending(words); const ok = await act(async () => { await api.teamPost({ channel: channel.id, text: words }); return true }); setSending(null); if (!ok) setText(words); field.current?.focus() }
  const close = <button className="icon" aria-label="Close team chat" title="Close" onClick={onClose}><Icon name="close" /></button>
  if (team?.status !== 'ready') return <section className="team" role="dialog" aria-label="Team chat"><header><h2>Team chat</h2>{close}</header><div className="team-empty"><span className="paper"><Icon name="chat" size={22} /></span>
    {!team || team.status === 'unknown' ? <p>Looking for your team</p> : team.status === 'offline' ? <><strong>Chat is out of reach</strong><p>Check the internet. This reconnects by itself.</p></> : <><strong>Talk to your team, right here</strong><p>Someone sets this up once for the whole company. It makes a private space on GitHub called {team.repo.split('/')[1]}. If a teammate already did, accept their invitation on GitHub.</p><button className="primary" disabled={busy} onClick={() => work(() => api.teamStart())}>{busy ? 'Setting up' : 'Set up team chat'}</button></>}</div></section>
  const people = team.people.filter((p) => p.login !== team.me)
  return <Talking team={team}><section className="team" role="dialog" aria-label="Team chat"><header>{view === 'chat' && (channel?.with ? <Face key={channel.id} name={channel.name} login={channel.with} size={38} /> : channel && <Room key={channel.id} id={channel.id} name={channel.name} size={38} />)}<div className="grow"><h2>{view === 'people' ? 'People' : view === 'channel' ? 'New channel' : channel?.name ?? 'Team chat'}</h2>{view === 'chat' && <small>{channel?.with ? 'Private. Only the two of you can read this.' : `${team.people.length} ${team.people.length === 1 ? 'person' : 'people'}, everyone can read this`}</small>}</div><button className={view === 'people' ? 'icon on' : 'icon'} aria-label="People" title="People" onClick={() => setView(view === 'people' ? 'chat' : 'people')}><Icon name="people" /></button>{close}</header>
    <div className="rooms">{team.channels.map((c) => <button key={c.id} aria-pressed={view === 'chat' && c.id === channel?.id} aria-label={c.with ? undefined : `# ${c.name}`} onClick={() => { setAt(c.id); setView('chat') }}>{c.with ? <><Face name={c.name} login={c.with} size={24} still />{c.name}</> : <><Room id={c.id} name={c.name} size={24} still />{c.name}</>}{!!c.unread && <i className="dot-new" aria-label={`${c.unread} new`} />}</button>)}<button aria-label="New channel" title="New channel" onClick={() => setView('channel')}><Icon name="plus" size={15} /></button></div>
    {view === 'people' ? <div className="team-body people"><h3>{s.settings.team || s.settings.company}</h3>{team.people.map((p) => <button key={p.login} className="row" disabled={p.login === team.me || !p.canWrite || busy} onClick={() => work(async () => { const r = await api.teamPerson({ login: p.login }); setAt(r.channel); setView('chat') })}><Face name={p.card.name} login={p.login} size={40} still /><span className="grow"><strong>{p.card.name}{p.login === team.me ? ' (you)' : ''}</strong><small>{[p.card.title, p.card.company].filter(Boolean).join(', ') || `${p.login} on GitHub`}</small></span>{p.login !== team.me && <span className="hint">Message</span>}</button>)}
        {!people.length && <p className="empty">Teammates appear here once they open team chat in the app.</p>}
        <button className="secondary" disabled={busy} onClick={() => work(async () => setInvites(await api.teamMissing()))}>Invite people from the Knowledge Base</button>{invites && (invites.length ? invites.map((l) => <div key={l} className="row flat"><Face name={l} login={l} size={34} still /><span className="grow"><strong>{l}</strong><small>Can open the Knowledge Base, but not the chat</small></span><button className="quiet" disabled={busy} onClick={() => work(async () => { await api.teamInvite({ login: l }); setInvites(invites.filter((x) => x !== l)) })}>Invite</button></div>) : <p className="empty">Everyone with access is invited.</p>)}
        <p className="help">Messages to one person are locked so only the two of you can read them. Channels are read by everyone in the chat.</p></div>
      : view === 'channel' ? <form className="team-body stack" onSubmit={(e) => { e.preventDefault(); if (name.trim()) work(async () => { await api.teamChannel({ name }); setName(''); setView('chat') }) }}><label>Name<input className="field" autoFocus maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="launch" /></label><button className="primary" disabled={!name.trim() || busy}>Create channel</button></form>
      : <><div className="team-body messages">{messages.map((m, i) => { const last = messages[i - 1], fresh = !last || day(last.at) !== day(m.at), near = (a?: TeamMessage, b?: TeamMessage) => !!a && !!b && a.login === b.login && day(a.at) === day(b.at) && +new Date(b.at) - +new Date(a.at) < 300_000, same = near(last, m), more = near(m, messages[i + 1]); return <div key={m.id}>{fresh && <p className="day"><span>{day(m.at)}</span></p>}<Message m={m} same={same} more={more} mine={m.login === team.me} onCheer={(kind) => void act(() => api.teamCheer({ id: m.id, kind }))} /></div> })}
          {!messages.length && !sending && <div className="team-empty"><p>{channel?.with ? `This is the start of your private conversation with ${channel.name}.` : 'Nothing here yet. Say good morning.'}</p></div>}{sending && <article className="msg own"><div className="grow"><div className="says-mine waiting"><p>{sending}</p></div></div></article>}<div ref={end} /></div>
        <form className="team-write" onSubmit={(e) => { e.preventDefault(); void send() }}><textarea ref={field} rows={1} autoFocus value={text} maxLength={8000} aria-label="Message your team" placeholder={channel?.with ? `Message ${channel.name}` : `Message # ${channel?.name ?? ''}`} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send() } }} /><Mic field={field} small value={text} onChange={setText} /><button className="send" aria-label="Send message" disabled={!text.trim() || !!sending}><Icon name="send" size={17} /></button></form></>}
  </section></Talking>
}
/** Three emoji or fewer, and nothing else, are shown large. */
const cheerful = (t: string) => /^(\p{Extended_Pictographic}[\u{1F3FB}-\u{1F3FF}\uFE0F\u200D]*\s*){1,3}$/u.test(t.trim())
function Words({ text }: { text: string }) {
  const { api, act } = useStore()
  return <p>{text.split(/(https:\/\/[^\s<>"]+[^\s<>".,;:!?)])/g).map((t, i) => (i % 2 ? <button key={i} className="source" title={t} onClick={() => void act(() => api.openExternal({ url: t }))}>{t.replace(/^https:\/\/(www\.)?/, '')}</button> : t))}</p>
}
function Message({ m, same, more, mine, onCheer }: { m: TeamMessage; same: boolean; more: boolean; mine: boolean; onCheer: (k: string) => void }) {
  const cheers = Object.entries(m.cheers)
  return <article className={`${mine ? 'msg own' : 'msg'}${same ? ' same' : ''}${more ? ' more' : ''}${cheerful(m.text) ? ' big' : ''}`}>{!mine && (same ? <span className="face-gap" /> : <Face name={m.card.name} login={m.login} size={34} still />)}<div className="grow">{!same && <p className="who" title={`${m.login} on GitHub`}>{!mine && <strong>{m.card.name}</strong>}{!mine && <span>{[m.card.title, m.card.company].filter(Boolean).join(', ')}</span>}<time>{time(m.at)}</time></p>}<div className={mine ? 'says-mine' : 'says-them'}><Words text={m.text} /><div className="cheer" aria-label="React">{Object.entries(CHEER).map(([k, e]) => <button key={k} aria-label={k} onClick={() => onCheer(k)}>{e}</button>)}</div></div>{!!cheers.length && <div className="cheers">{cheers.map(([k, n]) => <button key={k} onClick={() => onCheer(k)}>{CHEER[k]} {n}</button>)}</div>}</div></article>
}
