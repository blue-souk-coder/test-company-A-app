import { useEffect, useState } from 'react'
import { STONES, type Look, type PhoneInfo } from '../../shared/types'
import { Connections } from './Connections'
import { Sheet } from './Panels'
import { COLORS, lookFor, NAMES, PERSONAL, Seal, SHARED } from './Seal'
import { PersonPicker } from './Person'
import { useStore } from './store'

export function LookPicker({ look, onPick, shared }: { look: Look; onPick: (l: Look) => void; shared?: boolean }) {
  return <div className="look"><fieldset><legend>Color</legend><div className="picks">{STONES.map((stone) => <button key={stone} type="button" aria-label={COLORS[stone][0]} title={COLORS[stone][0]} aria-pressed={look.stone === stone} onClick={() => onPick({ ...look, stone })}><Seal look={{ ...look, stone }} size={40} /></button>)}</div></fieldset>
    <fieldset><legend>Symbol</legend><div className="picks">{(shared ? SHARED : PERSONAL).map((symbol) => <button key={symbol} type="button" aria-label={NAMES[symbol]} title={NAMES[symbol]} aria-pressed={look.symbol === symbol} onClick={() => onPick({ ...look, symbol })}><Seal look={{ ...look, symbol }} size={40} /></button>)}</div></fieldset></div>
}

export function KeyForm({ onDone }: { onDone?: () => void }) {
  const { api, act } = useStore(), [key, setKey] = useState(''), [ask, setAsk] = useState(false), [space, setSpace] = useState(''), [busy, setBusy] = useState(false)
  return <form className="stack key" onSubmit={(e) => { e.preventDefault(); setBusy(true); void act(async () => { const r = await api.setKey({ key: key.trim(), ...(ask && space.trim() ? { space: space.trim() } : {}) }); if (r.needsWorkspace) return setAsk(true); setKey(''); setSpace(''); setAsk(false); onDone?.() }).finally(() => setBusy(false)) }}>
    <label>Your Company's Claude API Key<input className="field" type="password" autoComplete="off" spellCheck={false} value={key} onChange={(e) => setKey(e.target.value)} placeholder="Paste the key here" /></label>
    {ask && <><p className="notice" role="status">Your key is real. It covers your whole organization, so Claude also needs to know which workspace to use.</p><label>Workspace ID<input className="field" autoFocus autoComplete="off" spellCheck={false} value={space} onChange={(e) => setSpace(e.target.value)} placeholder="wrkspc_" /></label><p className="help">Copy it from the ID column on your <button type="button" className="source" onClick={() => void act(() => api.openExternal({ url: 'https://platform.claude.com/settings/workspaces' }))}>Claude workspaces page</button>. Any one will do, including Default.</p></>}
    <button className="primary" disabled={key.trim().length < 20 || (ask && !space.trim()) || busy}>{busy ? 'Checking' : 'Check and store it'}</button>
    <p className="help">Use a key from your company's own Claude account, so your company controls the budget. It is kept in this Mac's Keychain and never goes into the Knowledge Base. <button type="button" className="source" onClick={() => void act(() => api.openExternal({ url: 'https://platform.claude.com/keys/api-keys' }))}>Get a key</button></p></form>
}

export function PhonePair() {
  const { api, act, s } = useStore(), [info, setInfo] = useState<PhoneInfo | null>(null), [left, setLeft] = useState(0)
  const call = (p: Parameters<typeof api.phone>[0]) => void act(async () => setInfo(await api.phone(p)))
  useEffect(() => { void api.phone({ action: 'status' }).then((i) => setInfo((o) => ({ ...i, qr: i.devices.length > (o?.devices.length ?? 99) ? undefined : o?.qr, url: o?.url, expiresAt: o?.expiresAt })), () => {}) }, [api, s])
  useEffect(() => { if (!info?.expiresAt) return; const t = setInterval(() => setLeft(Math.max(0, Math.round((info.expiresAt! - Date.now()) / 1000))), 500); return () => clearInterval(t) }, [info?.expiresAt])
  if (!info) return null
  const showing = info.qr && (info.expiresAt ?? 0) > Date.now()
  return <div className="stack">
    {showing ? <div className="qr"><img src={info.qr} alt="Code to scan with your iPhone camera" width={200} height={200} /><ol><li>Join the same Wi-Fi on your iPhone.</li><li>Open Camera and point it here.</li><li>Tap Share, then Add to Home Screen.</li></ol><p className="help">Works once, for {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')} more. <button className="source" onClick={() => call({ action: 'pair', useAddress: true })}>Not opening? Try another code</button></p></div>
      : <button className="secondary" onClick={() => call({ action: 'pair' })}>Connect an iPhone</button>}
    {info.devices.map((d) => <div key={d.id} className="row flat"><span className="grow"><strong>{d.name}</strong><small>Last here {new Date(d.seen).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</small></span><button className="quiet" onClick={() => call({ action: 'remove', id: d.id })}>Remove</button></div>)}
    <p className="help">Your Mac needs to be awake with this app open. Your Claude key and GitHub sign-in never leave the Mac.</p>
    {info.on && <button className="quiet left" onClick={() => call({ action: 'off' })}>Turn off phone access</button>}
  </div>
}

/** Name always shows. The rest is each person's choice, with a preview of what teammates see. */
type Card = { title: boolean; company: boolean }
/** What teammates see, exactly as they see it. */
export function CardLook({ name, title, team, card, onCard }: { name: string; title: string; team: string; card: Card; onCard: (c: Card) => void }) {
  const more = [card.title && title.trim(), card.company && team.trim()].filter(Boolean).join(', ')
  return <div className="card-look"><div className="as-seen"><small>Teammates see</small><strong>{name.trim() || 'Your name'}</strong><span>{more || '\u00a0'}</span></div><div className="chips"><button type="button" aria-pressed disabled>Name</button><button type="button" aria-pressed={card.title} onClick={() => onCard({ ...card, title: !card.title })}>Title</button><button type="button" aria-pressed={card.company} onClick={() => onCard({ ...card, company: !card.company })}>Company</button></div></div>
}
export function CardFields({ name, title, team, card, onTitle, onTeam, onCard }: { name: string; title: string; team: string; card: Card; onTitle: (t: string) => void; onTeam: (t: string) => void; onCard: (c: Card) => void }) {
  return <><div className="pair"><input className="field" value={title} maxLength={60} placeholder="Your title" aria-label="Your title" onChange={(e) => onTitle(e.target.value)} /><input className="field" value={team} maxLength={60} placeholder="Your company" aria-label="Your company" onChange={(e) => onTeam(e.target.value)} /></div><CardLook name={name} title={title} team={team} card={card} onCard={onCard} /></>
}

export function Settings() {
  const { s, api, act, show, open, setTour } = useStore(), set = s.settings
  const [pick, setPick] = useState('chief'), [name, setName] = useState(set.name), [initials, setInitials] = useState(set.initials), [title, setTitle] = useState(set.title), [team, setTeam] = useState(set.team), [limit, setLimit] = useState(String(set.monthlyLimit))
  const w = s.workspaces.find((x) => x.id === pick), look = lookFor(set.looks, w)
  return <Sheet title="Settings" wide>
    <section className="group"><h3>Appearance</h3><div className="tabs">{[null, ...s.workspaces].map((x) => <button key={x?.id ?? 'chief'} aria-pressed={pick === (x?.id ?? 'chief')} onClick={() => setPick(x?.id ?? 'chief')}><Seal look={lookFor(set.looks, x)} size={30} />{x?.name ?? 'Chief of Staff'}</button>)}</div>{pick === 'chief' ? <><div className="center"><Seal look={look} size={132} /></div><PersonPicker look={look} onPick={(l) => void act(() => api.setLook({ workspace: pick, look: l }))} /></> : <LookPicker look={look} onPick={(l) => void act(() => api.setLook({ workspace: pick, look: l }))} />}<p className="help">Only you see these choices.</p>
      <div className="switch"><span>Theme</span><div className="seg">{(['dark', 'light'] as const).map((t) => <button key={t} aria-pressed={set.theme === t} onClick={() => void act(() => api.update({ theme: t }))}>{t === 'dark' ? 'Dark' : 'Light'}</button>)}</div></div>
      <div className="switch"><span>Tour of the app</span><button className="secondary" onClick={() => { show(null); setTour(true) }}>Take the tour</button></div>
      <div className="switch"><span>Opening scene</span><button className="secondary" onClick={() => { show(null); void act(() => api.update({ introSeen: false })) }}>Replay</button></div></section>
    <section className="group"><h3>You</h3><form className="pair" onSubmit={(e) => { e.preventDefault(); void act(() => api.update({ name, initials, title, team })) }}><input className="field" value={name} onChange={(e) => setName(e.target.value)} aria-label="Your name" /><input className="field short" value={initials} maxLength={4} onChange={(e) => setInitials(e.target.value)} aria-label="Your initials" /><button className="secondary" disabled={name === set.name && initials === set.initials && title === set.title && team === set.team}>Save</button></form><CardFields name={name} title={title} team={team} card={set.card} onTitle={setTitle} onTeam={setTeam} onCard={(card) => void act(() => api.update({ card }))} /></section>
    <section className="group" id="connections"><h3>Connections</h3><Connections /></section>
    <section className="group"><h3>Daily rhythm</h3><p className="help">Your Mac needs to be awake with this app open. If it was not, both catch up when you are back.</p>
      <label className="tick"><input type="checkbox" checked={set.brief.on} onChange={(e) => void act(() => api.update({ brief: { ...set.brief, on: e.target.checked } }))} /><span>Write my daily brief every morning. It uses a little of your Claude budget.</span></label>
      <div className="switch"><label htmlFor="brief-at">Daily brief</label><span className="pair tight"><input id="brief-at" className="field time" type="time" value={set.brief.at} disabled={!set.brief.on} onChange={(e) => e.target.value && void act(() => api.update({ brief: { ...set.brief, at: e.target.value } }))} /><button className="secondary" disabled={!s.hasKey} onClick={() => void act(async () => open((await api.briefNow()).id))}>Write one now</button></span></div>
      <label className="tick"><input type="checkbox" checked={set.live} onChange={(e) => void act(() => api.update({ live: e.target.checked }))} /><span>Keep everything in sync all the time</span></label>
      <p className="help">{set.live ? 'What your team saves reaches you within about a minute. What you approve goes out right away, or as soon as you are back online.' : 'Your Mac now syncs when the app opens and at these two times. What you approve still goes out right away.'}</p>
      {!set.live && <div className="switch"><span>Sync with GitHub</span><span className="pair tight">{set.syncAt.map((t, i) => <input key={i} className="field time" type="time" aria-label={i ? 'Evening sync' : 'Morning sync'} value={t} onChange={(e) => e.target.value && void act(() => api.update({ syncAt: set.syncAt.map((x, n) => (n === i ? e.target.value : x)) }))} />)}</span></div>}
      <h4>Work that starts by itself</h4><p className="help">Off until you choose. Each uses a little of your Claude budget, and leaves its result for you to look over.</p>
      {([['meetings', 'File my meeting notes, weekdays at 5 PM', s.connections.some((c) => c.kind === 'google') ? `Turns Gemini notes and transcripts into pages with owners and due dates.${s.isPublic === false ? '' : ' Your Knowledge Base may be public, so check each draft before you approve it.'}` : 'Connect Google Workspace first, above.'], ['sweep', 'Check for pages that disagree, Fridays at 4 PM', 'Finds contradictions and pages that are due for a review.']] as const).map(([k, t, d]) => { const able = s.hasKey && (k !== 'meetings' || s.connections.some((c) => c.kind === 'google')); return <div key={k} className="switch"><label className="tick"><input type="checkbox" checked={set.routines[k].on} disabled={!able && !set.routines[k].on} onChange={(e) => void act(() => api.routine({ id: k, on: e.target.checked }))} /><span>{t}<small>{d}</small></span></label><button className="secondary" disabled={!able} onClick={() => void act(async () => { const c = await api.routine({ id: k, on: set.routines[k].on, now: true }); if (c) open(c.id) })}>Run now</button></div> })}</section>
    <section className="group"><h3>iPhone</h3><PhonePair /></section>
    <section className="group"><h3>Workspaces</h3><p className="help">Yours are only on this Mac. Shared ones belong to the whole team, so changing one takes approval.</p>{s.workspaces.map((x) => <button key={x.id} className="row" onClick={() => show({ kind: 'space', id: x.id })}><Seal look={lookFor(set.looks, x)} size={36} /><span className="grow"><strong>{x.name}</strong><small>{x.purpose}</small></span><span className="hint">{x.mine ? 'Yours' : 'Shared'}</span></button>)}<button className="secondary" onClick={() => show({ kind: 'builder' })}>Add a workspace</button></section>
    <section className="group"><h3>Claude</h3>{s.hasKey ? <div className="switch"><span>Your key is stored and working</span><button className="quiet" onClick={() => void act(() => api.removeKey())}>Remove it</button></div> : <KeyForm />}</section>
    <section className="group"><h3>Knowledge Base</h3><p>{set.company}</p><p className="help">Your folder is {set.folder}. {s.sync.ok && s.sync.at ? `Refreshed ${new Date(s.sync.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}.` : 'Could not refresh.'}</p><div className="switch"><button className="secondary" onClick={() => void act(() => api.sync())}>Refresh now</button><button className="quiet" onClick={() => void act(() => api.update({ setupDone: false }))}>Run setup again</button></div></section>
    <section className="group"><h3>Behind the scenes</h3><p className="help">Your Chief of Staff hands work to these agents when it helps. They can look at pages, and never save.</p>{s.crew.map((c) => <div key={c.id} className="row flat agent"><span className={c.ready ? 'light' : 'light off'}>{c.ready ? 'Ready' : 'Missing'}</span><span className="grow"><strong>{c.job}</strong><small>{c.id}</small></span></div>)}</section>
    <details className="group"><summary><h3>Advanced</h3></summary>
      <div className="switch"><label htmlFor="limit">Monthly spending limit, in dollars. ${s.spent.toFixed(2)} used, estimated</label><input id="limit" className="field short" inputMode="numeric" value={limit} onChange={(e) => setLimit(e.target.value)} onBlur={() => { const n = Number(limit); if (n >= 1) void act(() => api.update({ monthlyLimit: n })); else setLimit(String(set.monthlyLimit)) }} /></div>
      <label className="tick"><input type="checkbox" checked={set.fallback} onChange={(e) => void act(() => api.update({ fallback: e.target.checked }))} /><span>If Claude's main model declines a request, let another Claude model try</span></label>
      {s.workspaces.some((x) => x.recurring.length) && <><p>Run recurring work on this Mac, while the app is open</p>{s.workspaces.filter((x) => x.recurring.length).map((x) => <label key={x.id} className="tick"><input type="checkbox" checked={set.runHere.includes(x.id)} onChange={(e) => void act(() => api.update({ runHere: e.target.checked ? [...set.runHere, x.id] : set.runHere.filter((y) => y !== x.id) }))} /><span>{x.name}: {x.recurring.map((r) => `${r.name}${r.enabled ? '' : ' (switched off in the workspace)'}`).join(', ')}</span></label>)}</>}
      <p className="help mono">{s.sync.message}</p></details>
  </Sheet>
}
