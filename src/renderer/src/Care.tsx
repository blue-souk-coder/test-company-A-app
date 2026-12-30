import { createPortal } from 'react-dom'
import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { PARTS_ASKED, RATINGS, TOLD, versionName, type KeptReport, type PartAsked, type Rating, type Told } from '../../shared/care'
import type { AppState, Client } from '../../shared/types'
import { PC } from '../../shared/computer'
import { Icon, IconButton } from './Icon'
import { useKept } from './kept'
import { useStore, type Panel } from './store'

/** Opens the feedback card from anywhere, on one of its questions or on all of them. */
export const tellUs = (kind?: Told) => void dispatchEvent(new CustomEvent('tell-us', { detail: kind }))
export const TellIcon = () => <IconButton name="tell" label="Tell us something" onClick={() => tellUs()} />
/** Files on a message that is not sent yet. They are held only while the app runs, so a restart waits for them. */
export const holding = { files: 0 }

const PLACES: Partial<Record<NonNullable<Panel>['kind'], string>> = { past: 'Past chats', search: 'Search', waiting: 'Waiting for you', help: 'Help', builder: 'New workspaces', commit: 'Commit', history: 'History', org: 'Organization setup', earlier: 'Earlier setup', settings: 'Settings', review: 'Review', page: 'A file', work: 'Finished work', space: 'A workspace' }
/** The screen in the app's own words. It never holds the name of a chat, a file or a workspace. */
export const screenOf = (panel: Panel, talk: boolean) => (panel ? PLACES[panel.kind] ?? 'Chat' : talk ? 'Team chat' : 'Chat')

/** A picture of the window. The words in it are dots unless the person turns that off, and the card itself is never in it. */
async function take(api: Client, words: boolean): Promise<string> {
  const root = document.documentElement; root.classList.add('posing'); if (!words) root.classList.add('hush')
  try { await new Promise<void>((ok) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(ok, 120)))); return (await api.tellPicture()).picture } finally { root.classList.remove('posing', 'hush') }
}
type Box = { x: number; y: number; w: number; h: number }
/** Covers are painted into the picture itself, so what is under them is gone and not only hidden. */
async function covered(picture: string, boxes: Box[]): Promise<string> {
  const img = new Image(); img.src = picture; await img.decode(); const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; const g = c.getContext('2d')!; g.drawImage(img, 0, 0); g.fillStyle = '#10131A'
  for (const b of boxes) g.fillRect(Math.floor(b.x * c.width), Math.floor(b.y * c.height), Math.ceil(b.w * c.width), Math.ceil(b.h * c.height))
  return c.toDataURL('image/png')
}
function Picture({ src, boxes, set }: { src: string; boxes: Box[]; set: (b: Box[]) => void }) {
  const from = useRef<{ x: number; y: number } | null>(null), [now, setNow] = useState<Box | null>(null)
  const at = (e: React.PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(); return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) } }
  return <div className="posed" onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); from.current = at(e) }} onPointerMove={(e) => { const f = from.current; if (!f) return; const p = at(e); setNow({ x: Math.min(f.x, p.x), y: Math.min(f.y, p.y), w: Math.abs(p.x - f.x), h: Math.abs(p.y - f.y) }) }}
    onPointerUp={() => { if (now && now.w > 0.01 && now.h > 0.01) set([...boxes, now]); from.current = null; setNow(null) }} onPointerCancel={() => { from.current = null; setNow(null) }}>
    <img src={src} alt="The picture that would be sent" draggable={false} />{[...boxes, ...(now ? [now] : [])].map((b, i) => <i key={i} style={{ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%` }} />)}</div>
}

const THANKS = { sent: ['Thank you', 'It is on its way.'], kept: ['Thank you', `It is kept on this ${PC}, and goes when you are back online.`], mail: ['Your email is ready', 'It opened in your email app, with everything filled in. Send it from there.'], copied: ['Your email is ready', 'It opened in your email app. Your words are copied, so paste them in and send.'] } as const
/** One question, one box. Everything that would go can be read first. */
function Tell({ kind, screen, start, onBack, onClose }: { kind: Told; screen: string; start?: { about: PartAsked; rating: Rating }; onBack: () => void; onClose: () => void }) {
  const { api, act, s } = useStore(), care = s.care!, words = TOLD[kind], [text, setText] = useKept(`telling-${kind}`), [rating, setRating] = useState<Rating | undefined>(start?.rating), [who, setWho] = useState(false), [name, setName] = useState(s.settings.name), [email, setEmail] = useState('')
  const [shot, setShot] = useState<string | null>(null), [open, setOpen] = useState(false), [boxes, setBoxes] = useState<Box[]>([]), [busy, setBusy] = useState(false), [seen, setSeen] = useState<{ id: string; at: string; text: string } | null>(null), [done, setDone] = useState<{ how: keyof typeof THANKS; picture?: string } | null>(null), field = useRef<HTMLTextAreaElement>(null)
  const all = useCallback(() => ({ kind, text, screen, ...(rating ? { rating } : {}), ...(start ? { about: start.about } : {}), ...(who ? { name, email } : {}) }), [kind, text, screen, rating, start, who, name, email])
  useEffect(() => { field.current?.focus() }, [])
  const same = useRef<{ id: string; at: string } | null>(null)
  useEffect(() => { let on = true; const t = setTimeout(() => void api.tell({ ...all(), ...(shot ? { picture: shot } : {}), ...(same.current ?? {}), send: false }).then((r) => { if (on) { same.current ??= { id: r.id, at: r.at }; setSeen(r) } }, () => {}), 200); return () => { on = false; clearTimeout(t) } }, [api, all, shot])
  const pose = (words: boolean) => { setBusy(true); void act(async () => { const p = await take(api, words); setShot(p); setOpen(words); setBoxes([]) }).finally(() => setBusy(false)) }
  const send = () => { setBusy(true); void act(async () => { const r = await api.tell({ ...all(), ...(shot ? { picture: await covered(shot, boxes) } : {}), ...(same.current ?? {}), send: true }); setText(''); setDone({ how: r.done!, ...(r.picture ? { picture: r.picture } : {}) }); if (kind === 'crash') await api.crashTold() }).finally(() => setBusy(false)) }
  if (done) return <div className="stack told-us"><h2>{THANKS[done.how][0]}</h2><p role="status">{THANKS[done.how][1]}{done.picture && ` Your picture is in Downloads, called ${done.picture}. Add it to the email if you like.`}</p><button className="primary" autoFocus onClick={onClose}>Done</button></div>
  return <form className="stack" onSubmit={(e) => { e.preventDefault(); send() }}><header>{!start && kind !== 'crash' && <IconButton name="back" label="Back" onClick={onBack} />}<h2>{start ? `What do you think of ${PARTS_ASKED[start.about]}?` : words.title}</h2><IconButton name="close" label="Close feedback" onClick={onClose} /></header>
    {kind === 'think' && <div className="seg rate" role="group" aria-label="Your rating">{RATINGS.map((r) => <button key={r} type="button" aria-pressed={rating === r} onClick={() => setRating(r)}>{r}</button>)}</div>}
    <label>{words.ask}<textarea ref={field} className="field" rows={4} maxLength={4000} value={text} placeholder={words.hint} onChange={(e) => setText(e.target.value)} /></label>
    <label className="tick"><input type="checkbox" checked={!!shot} disabled={busy} onChange={(e) => (e.target.checked ? pose(false) : setShot(null))} /><span>Add a picture of this window</span></label>
    {shot && <div className="stack posing-for"><Picture src={shot} boxes={boxes} set={setBoxes} /><p className="help">{open ? 'Your words can be read in this picture. Drag over anything you want to cover.' : 'The words are dots and photos are hidden, so nobody can make them out. Drag over anything else you want to cover.'}</p><div className="asides">{!!boxes.length && <button type="button" onClick={() => setBoxes(boxes.slice(0, -1))}>Remove the last cover</button>}<button type="button" disabled={busy} onClick={() => pose(!open)}>{open ? 'Hide the words' : 'Show the words'}</button></div></div>}
    <label className="tick"><input type="checkbox" checked={who} onChange={(e) => setWho(e.target.checked)} /><span>Add my name and email, for a reply</span></label>
    {who && <div className="pair"><label className="grow">Name<input className="field" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></label><label className="grow">Email<input className="field" type="email" maxLength={120} value={email} onChange={(e) => setEmail(e.target.value)} /></label></div>}
    <details className="tech exact"><summary>See exactly what is sent</summary><pre tabIndex={0}>{seen?.text}</pre></details>
    <p className="help">{care.way === 'here' ? 'Only the people who make this app can read it.' : 'This opens in your email app, and you send it from there.'} Your chats and files are never added.</p>
    <button className="primary" disabled={busy || (!text.trim() && !rating)}>{care.way === 'here' ? 'Send' : 'Open the email'}</button></form>
}

/** After the app stopped by itself: what is safe, one question about reports, and an offer to say more. */
function Stopped({ onStory }: { onStory: () => void }) {
  const { api, act, s } = useStore(), care = s.care!, crash = care.crash!, [kept, setKept] = useState<KeptReport | null>(null), asks = crash.ask && care.way === 'here'
  useEffect(() => { void api.kept().then((l) => setKept(l.filter((r) => !r.story).at(-1) ?? null), () => {}) }, [api])
  return <div className="stack"><h2>{crash.last ? 'The app closed unexpectedly' : 'Something in the app stopped'}</h2><p>{crash.last ? 'Your chats and drafts are safe, and what you were writing is back.' : 'Your work is safe, and you can carry on.'}{care.careful && ' It opened more simply this time, to be on the safe side.'}</p>
    {asks ? <><p>When this happens, may the app send us a short report? It says what failed inside the app, and never what you wrote or opened.</p>{kept && <details className="tech exact"><summary>See this report</summary><pre tabIndex={0}>{kept.text}</pre></details>}<div className="actions"><button className="quiet" onClick={() => void act(() => api.crashAnswer({ yes: false }))}>No</button><button className="primary" onClick={() => void act(() => api.crashAnswer({ yes: true }))}>Yes, send reports</button></div></>
      : <div className="actions"><button className="quiet" onClick={() => void act(() => api.crashTold())}>Not now</button><button className="primary" onClick={onStory}>Tell us what you were doing</button></div>}</div>
}

/** Notices the first time one of the bigger parts is used, while the app is open. Someone who used it before is not asked. */
function usePart(s: AppState, calm: boolean): [PartAsked | null, () => void] {
  const { api } = useStore(), was = useRef<Set<PartAsked> | null>(null), [next, setNext] = useState<PartAsked | null>(null), [shown, setShown] = useState<PartAsked | null>(null), care = s.care
  const used = ([s.proposals.some((p) => p.status === 'saved') && 'commit', s.connections.length > 0 && 'connection'] as (PartAsked | false)[]).filter((x): x is PartAsked => !!x).join()
  const note = useCallback((p: PartAsked) => setNext((n) => n ?? p), [])
  useEffect(() => { const now = new Set(used.split(',').filter(Boolean) as PartAsked[]); if (was.current && s.settings.setupDone) for (const p of now) if (!was.current.has(p)) note(p); was.current = now }, [used, s.settings.setupDone, note])
  useEffect(() => { const f = (e: Event) => note((e as CustomEvent<PartAsked>).detail); addEventListener('first-use', f); return () => removeEventListener('first-use', f) }, [note])
  useEffect(() => { if (!next || shown || !calm || !care?.asks || care.asked.includes(next)) return; const t = setTimeout(() => { setShown(next); setNext(null); void api.tellAsk({ seen: next }).catch(() => {}) }, 6000); return () => clearTimeout(t) }, [next, shown, calm, care, api])
  return [shown, () => setShown(null)]
}
export const usedFirst = (part: PartAsked) => void dispatchEvent(new CustomEvent('first-use', { detail: part }))

/** A quiet bubble in the corner, and the card it opens. `under` is set while something else lies over that corner and carries the button itself. */
export function CareCorner({ screen, under, calm }: { screen: string; under?: boolean; calm?: boolean }) {
  const { s, api, act } = useStore(), [open, setOpen] = useState<Told | 'menu' | null>(null), [start, setStart] = useState<{ about: PartAsked; rating: Rating }>(), care = s.care, box = useRef<HTMLDivElement>(null), [asking, hush] = usePart(s, !!calm && !open), here = useRef(screen); if (!open) here.current = screen
  useEffect(() => { const f = (e: Event) => { setStart(undefined); setOpen((e as CustomEvent<Told | undefined>).detail ?? 'menu') }; addEventListener('tell-us', f); return () => removeEventListener('tell-us', f) }, [])
  // Escape closes this card and leaves whatever lies under it
  useEffect(() => { if (!open) return; const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); setOpen(null) } }; addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true) }, [open])
  useEffect(() => { if (open === 'menu') box.current?.querySelector<HTMLElement>('.asks button')?.focus() }, [open])
  if (!care) return null
  return <div className="care" ref={box}>
    {open ? <section className="care-card" role="dialog" aria-label="Tell us something">{open === 'menu' ? <><header><h2>Tell us something</h2><IconButton name="close" label="Close feedback" onClick={() => setOpen(null)} /></header><div className="asks">{([['broken', 'close'], ['idea', 'brief'], ['think', 'chat']] as const).map(([k]) => <button key={k} onClick={() => setOpen(k)}><span>{TOLD[k].title}</span><Icon name="back" size={15} /></button>)}</div></>
      : <Tell key={`${open}${start?.about}`} kind={open} screen={here.current} {...(start ? { start } : {})} onBack={() => setOpen('menu')} onClose={() => { setOpen(null); setStart(undefined) }} />}</section>
      : care.crash && calm !== undefined ? <section className="care-card" role="dialog" aria-label="The app stopped"><Stopped onStory={() => setOpen('crash')} /></section>
      : asking && !under ? <section className="care-card small" aria-label="A quick question"><header><h2>What do you think of {PARTS_ASKED[asking]}?</h2><IconButton name="close" label="Close this question" onClick={hush} /></header><div className="seg rate">{RATINGS.map((r) => <button key={r} onClick={() => { setStart({ about: asking, rating: r }); setOpen('think'); hush() }}>{r}</button>)}</div><button className="source" onClick={() => { hush(); void act(() => api.tellAsk({ on: false })) }}>Do not ask me again</button></section> : null}
    {!under && <button className="tell-bubble" aria-label="Tell us something" title="Tell us something" aria-expanded={!!open} onClick={() => setOpen(open ? null : 'menu')}><Icon name="tell" size={19} /></button>}
  </div>
}

/** A new version, downloaded and waiting. It installs when somebody says so. */
export function UpdateReady() {
  const { s, api, act } = useStore(), u = s.care?.update, [open, setOpen] = useState(false), [busy, setBusy] = useState(false)
  useEffect(() => { if (!open) return; const away = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !(e.target as HTMLElement).closest?.('.update,.update-card')) setOpen(false) }; addEventListener('pointerdown', away); addEventListener('keydown', away); return () => { removeEventListener('pointerdown', away); removeEventListener('keydown', away) } }, [open])
  if (u?.state !== 'ready') return null
  return <div className="update"><button className="update-chip" aria-expanded={open} onClick={() => setOpen(!open)}><i aria-hidden="true" />Update ready</button>{open && createPortal(<section className="care-card update-card" role="dialog" aria-label="Update"><div className="stack"><h2>{versionName(u.version)}</h2>{!!u.notes.length && <ul>{u.notes.map((n) => <li key={n}>{n}</li>)}</ul>}<p className="help">The app closes and opens again. Your chats, drafts and unsent messages stay as they are.</p>
    <div className="actions"><button className="quiet" onClick={() => setOpen(false)}>Later</button><button className="primary" disabled={busy} onClick={() => { setBusy(true); void act(async () => { if (holding.files) throw new Error('A file is waiting on your message. Send it or take it off first, then restart.'); await api.updateRestart() }).finally(() => setBusy(false)) }}>Restart to update</button></div></div></section>, document.body)}</div>
}

/** What the window shows when a screen fails. The rest of the app, and everything saved, is untouched. */
export class Safe extends Component<{ api: Client; children: ReactNode }, { fell: boolean }> {
  override state = { fell: false }
  static getDerivedStateFromError() { return { fell: true } }
  override componentDidCatch(e: Error) { void this.props.api.crashed({ name: e.name, message: String(e.message).slice(0, 4000), stack: String(e.stack).slice(0, 20_000) }).catch(() => {}) }
  override render() { return this.state.fell ? <div className="hello full"><h1>This screen stopped</h1><p>Your work is safe. Open it again to carry on.</p><button className="primary" autoFocus onClick={() => location.reload()}>Open it again</button></div> : this.props.children }
}
