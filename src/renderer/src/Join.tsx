import { useCallback, useEffect, useRef, useState } from 'react'
import { CHIEF } from '../../shared/chief'
import { DOWNLOAD, inviteMe, type Joined, type JoinView } from '../../shared/org'
import { SEAT, SEATS, type Seat } from '../../shared/path'
import { Logo } from './Brand'
import { Icon, type IconName } from './Icon'
import { Arrive } from './Launch'
import { Frame, GitHubIn, Head, useLogin, Wait } from './OrgSetup'
import { Copy } from './People'
import { Plate } from './Pulse'
import { ReadyApps } from './ReadyApps'
import { lookFor } from './Seal'
import { KeyForm } from './Settings'
import { useStore } from './store'

type Step = 'find' | 'done' | 'you' | 'key' | 'apps' | 'see'
const ORDER: Step[] = ['find', 'done', 'you', 'key', 'apps', 'see']
const SLIDES: [IconName, string, string][] = [
  ['chat', 'Start with a question', `${CHIEF.name} has read your organization\u2019s files. Write the way you would to a colleague, and every answer shows where it came from.`],
  ['check', 'Nothing is saved without you', 'When something is worth keeping, it is drafted for you to look over. It reaches everyone only after you approve it.'],
  ['chats', 'Your team is already here', 'Team chat sits at the top right. Everyone in your organization can read it, so it stays with the work.']
]
/** Someone who was invited, from their ID to the open app. They are never asked for anything their administrator already answered. */
export function Join({ id, first, onLeave }: { id: string; /** Puts an earlier setup aside, just before this one takes its place. */ first: () => Promise<void>; onLeave: () => void }) {
  const { s, api, act } = useStore(), [login, setLogin] = useLogin(), [at, setAt] = useState<Step>('find'), [view, setView] = useState<JoinView | null>(null), [other, setOther] = useState(false), [got, setGot] = useState<Joined | null>(null), [failed, setFailed] = useState(''), [saying, setSaying] = useState(false), [entering, setEntering] = useState(false), [slide, setSlide] = useState(0), [arriving, setArriving] = useState(false), busy = useRef(false)
  const [you, setYou] = useState<{ name: string; title: string; area: Seat | '' }>({ name: s.settings.name, title: s.settings.title, area: '' })
  const look = useCallback(() => api.joinLook({ id }).then(setView, () => setView({ state: 'offline' })), [api, id])
  const enter = useCallback(async () => {
    if (busy.current) return; busy.current = true; setEntering(true); setFailed('')
    try { await first(); const j = await api.joinEnter({ id }); setGot(j); if (j.you) setYou({ name: j.you.name, title: j.you.title, area: j.you.area }); setAt('done') } catch (e) { setFailed((e as Error).message) } finally { busy.current = false; setEntering(false) }
  }, [api, id, first])
  useEffect(() => { if (login && !other) void look() }, [login, other, look])
  // Waiting for an invitation, or for the internet, needs nobody to press anything
  useEffect(() => { if (at !== 'find' || other || !view || !['none', 'expired', 'offline', 'signed-out'].includes(view.state)) return; const t = setInterval(() => void look(), view.state === 'offline' ? 4000 : 6000); return () => clearInterval(t) }, [at, other, view, look])
  useEffect(() => { if (at === 'find' && view?.state === 'ready' && !got && !failed && !other) void enter() }, [at, view, got, failed, other, enter])
  const accept = () => { setSaying(true); void act(async () => { await api.joinAccept({ id }); await enter() }).finally(() => setSaying(false)) }
  const org = got?.org ?? null, by = org?.by?.name ?? '', admin = by || 'Your administrator', apps = org?.connections.map((c) => c.kind) ?? []
  const next = () => setAt((x) => { let n = ORDER[ORDER.indexOf(x) + 1]!; if (n === 'apps' && !apps.length) n = 'see'; return n })
  const back = at === 'find' ? onLeave : at === 'done' ? null : at === 'see' && slide ? () => setSlide(slide - 1) : () => setAt(at === 'see' && !apps.length ? 'key' : ORDER[ORDER.indexOf(at) - 1]!)
  const open = () => void act(async () => { await api.joinDone({ name: you.name.trim(), title: you.title.trim(), area: you.area || 'other' }); localStorage.removeItem('joining'); setArriving(true) })
  if (arriving) return <main className="setup"><div className="drag" /><Arrive chief={lookFor(s.settings.looks, null)} company={org?.name || s.settings.team || s.settings.company} name={you.name.trim().split(/\s+/)[0] ?? ''} spaces={s.workspaces.slice(0, 6).map((w) => ({ id: w.id, name: w.name, look: lookFor(s.settings.looks, w) }))} onDone={() => void act(() => api.update({ setupDone: true, introSeen: true }))} /></main>
  const n = at === 'find' ? 1 : at === 'done' ? 2 : at === 'you' ? 3 : at === 'key' ? 4 : 5
  const Again = <div className="asides"><button type="button" onClick={onLeave}>Type another ID</button><button type="button" onClick={() => setOther(true)}>Use another GitHub account</button></div>
  return <Frame at={`${at}${slide}${view?.state ?? ''}${other}`} step={at === 'see' ? '' : `Step ${n} of 5`} done={(ORDER.indexOf(at) + 0.5) / 6} back={back} dense={at === 'apps' || at === 'key' || at === 'done'}>
    {at === 'find' && (other ? <div className="stack"><Head title="Use another account" lead="Your browser may still be signed in as the first one. Sign out on github.com there first, then sign in here." /><GitHubIn onDone={(l) => { setLogin(l); setView(null); setFailed(''); setOther(false) }} /><div className="asides"><button type="button" onClick={() => setOther(false)}>Stay with {login}</button></div></div>
      : login === null || view?.state === 'signed-out' ? <div className="stack"><Head title="Sign in to GitHub" lead="It is where your organization keeps its files, and how it knows that you are you." /><GitHubIn onDone={(l) => { setLogin(l); setView(null); void look() }} /></div>
      : entering || (view?.state === 'ready' && !failed) ? <div className="stack"><Head title={'Getting you access to your company\u2019s Knowledge Base'} lead="Your administrator set it up. This brings a copy to this computer, once, and takes a moment." /><div className="checking" role="status" aria-label="Bringing everything here"><Plate size={120} grains={1700} /></div></div>
      : failed ? <div className="stack"><Head title="That did not finish" lead="Nothing was lost. It carries on from here." /><p className="found" role="alert">{failed}</p><button className="primary big full" autoFocus onClick={() => void enter()}>Try again</button>{Again}</div>
      : !view ? <div className="stack"><Head title="Looking for your invitation" /><div className="checking" role="status" aria-label="Looking"><Plate size={120} grains={1700} /></div></div>
      : view.state === 'offline' ? <div className="stack"><Head title="No connection to GitHub" lead="Check your internet. Your place is kept." /><Wait>Trying again by itself</Wait><button className="secondary full" onClick={() => void look()}>Try now</button></div>
      : view.state === 'wrong' ? <div className="stack"><Head title="That ID is not quite right" lead="Check each letter and number with the person who gave it to you." /><button className="primary big full" onClick={onLeave}>Type it again</button></div>
      : view.state === 'invited' ? <div className="stack"><Head title={`${view.by.name} invited you`} lead={`You are signed in to GitHub as ${view.login}.`} />
          <div className="rows"><div><div className="set"><Icon name="page" size={20} /><span><strong>The Knowledge Base</strong><small>Your organization{'\u2019'}s files, and {CHIEF.name}.</small></span></div>{view.chat && <div className="set"><Icon name="chats" size={20} /><span><strong>The team chat</strong><small>Private to the people who were invited.</small></span></div>}</div></div>
          <button className="primary big full" autoFocus disabled={saying} onClick={accept}>{saying ? 'One moment' : view.chat ? 'Accept both' : 'Accept'}</button><div className="asides"><button type="button" onClick={() => setOther(true)}>This is not my account</button></div></div>
      : view.state === 'expired' ? <div className="stack"><Head title="Your invitation ran out" lead={`GitHub keeps one for seven days. Ask ${view.by || 'your administrator'} to send it again.`} /><Message login={view.login} text={`Hi, my invitation to our Knowledge Base ran out. Could you send it again? My GitHub username is ${view.login}.`} />{Again}</div>
      : view.state === 'none' ? <div className="stack"><Head title="Ask your administrator" lead={`There is no invitation for ${view.login.replace(/-/g, '\u2011')} yet, or this ID is wrong.`} /><Message login={view.login} text={inviteMe(view.login)} />{Again}</div> : null)}

    {at === 'done' && got && (got.state === 'newer' ? <div className="stack"><Head title="This app is too old" lead="Your organization was set up with a newer version. Get the latest one and open it. You will not have to start again." /><button className="primary big full" onClick={() => void act(() => api.openExternal({ url: DOWNLOAD }))}>Get the latest version</button></div>
      : got.state !== 'set' ? <div className="stack"><Head title={got.state === 'unfinished' ? 'Setup is not finished yet' : 'One file could not be read'} lead={got.state === 'unfinished' ? 'You are in, and the files are here. Your administrator has not filled in the rest for you.' : 'You are in, and the files are here. Tell your administrator that the organization file is damaged.'} /><button className="primary big full" autoFocus onClick={next}>Carry on without it</button><button className="secondary full" onClick={() => void enter()}>Look again</button></div>
      : <div className="stack">{org!.logo && <div className="logo-top"><Logo src={org!.logo} size={56} /></div>}<Head title="Already done for you" lead={by ? `${by} set up ${org!.name}.` : `${org!.name} is set up.`} />
          <ul className="reasons done-for">{([[org!.name, org!.about || 'Your organization'], ['The Knowledge Base', 'All of it is on this computer, and stays up to date by itself.'], ...(got.chat ? [['Team chat', 'You are in it.']] : []), ...(apps.length ? [['Your apps', `${apps.length} on your list, ready for you to sign in.`]] : [])] as [string, string][]).map(([a, b]) => <li key={a}><Icon name="check" size={17} /><span><strong>{a}</strong><small>{b}</small></span></li>)}</ul>
          <button className="primary big full" autoFocus onClick={next}>Continue</button></div>)}
    {at === 'you' && <form className="stack" onSubmit={(e) => { e.preventDefault(); if (you.name.trim() && you.area) next() }}><Head title="A little about you" lead={got?.you ? `${admin} filled this in. Change anything that is not right.` : `So ${CHIEF.name} and your team know who you are.`} />
      <input className="field" autoFocus placeholder="Your name" aria-label="Your name" maxLength={60} value={you.name} onChange={(e) => setYou({ ...you, name: e.target.value.replace(/[<>"]/g, '') })} /><input className="field" placeholder="Your title" aria-label="Your title" maxLength={60} value={you.title} onChange={(e) => setYou({ ...you, title: e.target.value.replace(/[<>]/g, '') })} />
      <select className="field" aria-label="What you look after" value={you.area} onChange={(e) => setYou({ ...you, area: e.target.value as Seat })}><option value="" disabled>What you look after</option>{SEATS.map((k) => <option key={k} value={k}>{SEAT[k]}</option>)}</select>
      <button className="primary big full" disabled={!you.name.trim() || !you.area}>Continue</button></form>}
    {at === 'key' && <div className="stack"><Head title="Your Claude key" lead={org?.claude === 'company' ? `${CHIEF.name} thinks with Claude, and a key connects the two. ${admin} gives you yours.` : org?.claude === 'either' ? `${CHIEF.name} thinks with Claude. Use the key ${by || 'your administrator'} gave you, or one of your own.` : `${CHIEF.name} thinks with Claude. In your organization, each person uses a key of their own.`} />
      {s.hasKey ? <><p className="found good">Claude is connected.</p><button className="primary big full" autoFocus onClick={next}>Continue</button></> : <><KeyForm onDone={next} {...(org?.claude === 'own' || org?.claude === 'company' ? { only: org.claude } : {})} /><div className="asides">{org?.claude === 'company' && <Copy className="" text="Hi, could you send me my Claude key for our Knowledge Base? Please send it privately.">Copy a message asking for it</Copy>}<button type="button" onClick={next}>Do this later</button></div></>}</div>}
    {at === 'apps' && <div className="stack"><Head title="Sign in to your apps" lead={`Each one is yours alone. Nobody else sees your mail or files, and ${CHIEF.name} only reads.`} /><ReadyApps kinds={apps} by={admin} /><button className="primary big full" onClick={next}>{s.connections.length ? 'Continue' : 'Continue, and do this later'}</button></div>}
    {at === 'see' && <div className="stack slide"><Icon name={SLIDES[slide]![0]} size={34} /><Head title={SLIDES[slide]![1]} lead={SLIDES[slide]![2]} /><div className="dots" aria-hidden="true">{SLIDES.map(([, t], i) => <i key={t} className={i === slide ? 'on' : ''} />)}</div><button className="primary big full" autoFocus onClick={() => (slide < SLIDES.length - 1 ? setSlide(slide + 1) : open())}>{slide < SLIDES.length - 1 ? 'Next' : 'Open the app'}</button>{slide < SLIDES.length - 1 && <div className="asides"><button type="button" onClick={open}>Skip this</button></div>}</div>}
  </Frame>
}
const Message = ({ text }: { login: string; text: string }) => <><p className="message">{text}</p><Copy text={text} className="primary big full">Copy the message</Copy><Wait>This moves on by itself once you are invited</Wait></>
