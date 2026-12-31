import { useCallback, useEffect, useRef, useState } from 'react'
import { CHIEF } from '../../shared/chief'
import { CLOUD, googleSteps, HELP, LISTED, NEW_ORG, ORG_STEPS, orgSteps, welcome, type Home, type Listed, type OrgDraft, type OrgStep, type Policy, type Suggestion } from '../../shared/org'
import { calledKind, POLICY } from '../../shared/orgwords'
import { SEAT, SEATS, type Seat } from '../../shared/path'
import { isGoogle } from '../../shared/services'
import type { RepoCheck } from '../../shared/types'
import { SERVICES } from './Connections'
import { Icon } from './Icon'
import { Arrive, Launch, own } from './Launch'
import { Copy, PeopleList } from './People'
import { Plate } from './Pulse'
import { lookFor, Seal } from './Seal'
import { Logo, LogoPick } from './Brand'
import { KeyForm } from './Settings'
import { Halo } from './Story'
import { useStore } from './store'
import { PC } from '../../shared/computer'

/** One screen of setup: the figure, where we are, and one thing to do. */
export function Frame({ at, step = '', done, back, dense, late, children }: { at: string; step?: string; done: number; back?: (() => void) | null; dense?: boolean; late?: boolean; children: React.ReactNode }) {
  const { s } = useStore(), seat = useRef<HTMLDivElement>(null)
  useEffect(() => { document.querySelector('.setup-mid')?.scrollTo(0, 0) }, [at])
  return <main className={late ? 'setup late' : 'setup'}><Halo seat={seat} done={done} /><div className="drag" />{back && <button type="button" className="step-back" onClick={back}><Icon name="back" size={17} />Back</button>}
    <div className="setup-mid"><div className={dense ? 'setup-one dense' : 'setup-one'}><div ref={seat} className="seat"><Seal look={lookFor(s.settings.looks, null)} size={132} /></div><p className="step" role="status">{step || '\u00a0'}</p><div key={at} className="setup-card">{children}</div></div></div></main>
}
export const Head = ({ title, lead }: { title: string; lead?: string }) => <div className="heading"><h1>{title}</h1>{lead && <p className="lead">{lead}</p>}</div>
export const Wait = ({ children }: { children: React.ReactNode }) => <p className="waiting-on center" role="status"><span className="spin" />{children}</p>
export const Reasons = ({ all }: { all: [string, string][] }) => <ul className="reasons">{all.map(([a, b]) => <li key={a}><Icon name="check" size={17} /><span><strong>{a}</strong><small>{b}</small></span></li>)}</ul>

/** Signing in to GitHub, on GitHub's own page. The code on screen is the only thing to type. */
export function GitHubIn({ onDone }: { onDone: (login: string) => void }) {
  const { api, act, code } = useStore(), [busy, setBusy] = useState(false)
  return <div className="stack">{code && busy ? <div className="code"><p>Type this code on the GitHub page</p><output>{code}</output><button type="button" className="primary big" onClick={() => { void navigator.clipboard.writeText(code); void act(() => api.openExternal({ url: 'https://github.com/login/device' })) }}>Copy it and open GitHub</button><p className="help">This moves on by itself.</p></div>
    : <button type="button" className="primary big full" disabled={busy} onClick={() => { setBusy(true); void act(async () => onDone((await api.githubSignIn()).login)).finally(() => setBusy(false)) }}>Sign in to GitHub</button>}
    <div className="asides"><button type="button" onClick={() => void act(() => api.openExternal({ url: 'https://github.com/signup' }))}>New to GitHub? Create a free account</button></div></div>
}
/** Whether this person is signed in to GitHub. Undefined while that is being asked. */
export function useLogin(): [string | null | undefined, (l: string | null) => void] {
  const { api } = useStore(), [login, setLogin] = useState<string | null | undefined>(undefined)
  useEffect(() => { let on = true; void api.github().then((g) => { if (on) setLogin(g.login) }, () => { if (on) setLogin(null) }); return () => { on = false } }, [api])
  // A busy computer may not answer the first time, and that looks the same as being signed out. So it is asked again, quietly
  useEffect(() => { if (login !== null) return; const t = setInterval(() => void api.github().then((g) => { if (g.login) setLogin((l) => l ?? g.login) }, () => {}), 6000); return () => clearInterval(t) }, [api, login])
  return [login, setLogin]
}

const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const NAMED: OrgStep[] = ['about', 'home', 'claude', 'google', 'connections', 'people', 'workspaces', 'review']
type Part = { d: OrgDraft; put: (p: Partial<OrgDraft>) => void; next: () => void; /** The app is already in use here, and is becoming an organization. */ upgrade: boolean }

/** Everything an administrator decides, once, for everyone who joins. `upgrade` is someone who already uses the app. */
export function OrgSetup({ upgrade = false, first, onLeave }: { upgrade?: boolean; /** Puts an earlier setup aside, just before this one takes its place. */ first?: () => Promise<void>; onLeave: () => void }) {
  const { s, api, act, steps, clearSteps } = useStore(), saved = s.org.draft, [d, setD] = useState<OrgDraft | null>(saved), pending = useRef<Partial<OrgDraft>>({}), timer = useRef(0), [failed, setFailed] = useState<string | null>(null), [notes, setNotes] = useState<string[]>([]), [arriving, setArriving] = useState(false), [launching, setLaunching] = useState(false)
  // A second look at the same draft must not undo what was just typed, so it is read once
  useEffect(() => { if (saved && !d) setD(saved) }, [saved, d])
  const flush = useCallback(async () => { clearTimeout(timer.current); const p = pending.current; if (!Object.keys(p).length) return; pending.current = {}; const { done: _, began: __, ...rest } = p; await api.orgSave(rest) }, [api])
  const put = useCallback((p: Partial<OrgDraft>) => { setD((o) => (o ? { ...o, ...p } : o)); Object.assign(pending.current, p); clearTimeout(timer.current); timer.current = window.setTimeout(() => void act(flush), 300) }, [act, flush])
  useEffect(() => () => { void flush().catch(() => {}) }, [flush])
  if (!d) return null
  const at: OrgStep = launching ? 'launch' : d.at === 'launch' ? 'review' : d.at, to = (x: OrgStep) => { put({ at: x }); void act(flush) }, i = ORG_STEPS.indexOf(at), skip = (x: OrgStep) => x === 'home' && upgrade && s.org.owned === true
  const next = () => { let n = ORG_STEPS[i + 1]!; if (skip(n)) n = ORG_STEPS[i + 2]!; to(n) }, prev = () => { let n = ORG_STEPS[i - 1]!; if (skip(n)) n = ORG_STEPS[i - 2]!; to(n) }
  const launch = () => { clearSteps(); setFailed(null); setLaunching(true); void flush().then(() => first?.()).then(() => api.orgLaunch()).then((r) => { setNotes(r.notes); setD((o) => (o ? { ...o, done: ['home', 'file', 'chat', 'invite'] } : o)) }).catch((e: Error) => setFailed(e.message)) }
  const did = (id: string) => (saved?.done.includes(id) || steps.some((l) => l.id === id && (l.state === 'done' || l.state === 'note'))), all = d.done.includes('invite') || !!saved?.done.includes('invite')
  const goal = all ? 1 : did('home') ? (2 + ['file', 'chat', 'invite'].filter(did).length / 3.2) / 3 : did('repo') || steps.some((l) => l.id === 'folder') ? (1 + 0.9 * ['folder', 'name', 'checks', 'save', 'protect', 'copy'].filter(did).length / 6) / 3 : 0
  if (arriving) return <main className="setup"><div className="drag" /><Arrive chief={lookFor(s.settings.looks, null)} company={d.name} name={d.you.name.split(/\s+/)[0] ?? ''} spaces={s.workspaces.slice(0, 6).map((w) => ({ id: w.id, name: w.name, look: lookFor(s.settings.looks, w) }))} onDone={() => void act(async () => { await api.update({ setupDone: true, introSeen: true }); await api.orgFinish() })} /></main>
  if (at === 'launch') return <main className="setup"><div className="drag" /><Launch work={{ goal, fresh: d.home.how === 'fresh', tools: 0, failed, notes, importing: false, team: d.name }} onRetry={launch} onBack={() => { setFailed(null); setLaunching(false) }} onDone={() => { setLaunching(false); setD((o) => (o ? { ...o, at: 'ready' } : o)) }} /></main>
  const open = () => void act(async () => { if (upgrade) { await api.orgFinish(); return onLeave() } await api.joinDone({ name: d.you.name, title: d.you.title, area: d.you.area }); setArriving(true) })
  const part: Part = { d, put, next, upgrade }, n = NAMED.indexOf(at)
  return <Frame at={at} step={n >= 0 ? `Step ${n + 1} of ${NAMED.length}` : ''} done={Math.max(0, n + (at === 'ready' ? 9 : 0)) / 8} dense back={at === 'ready' ? null : at === 'list' ? onLeave : prev}>
    {at === 'list' && <List d={d} onBegin={next} upgrade={upgrade} />}{at === 'about' && <About {...part} />}{at === 'home' && <Where {...part} />}{at === 'claude' && <Claude {...part} />}{at === 'google' && <Google {...part} />}{at === 'connections' && <Ready {...part} />}
    {at === 'people' && <Who {...part} />}{at === 'workspaces' && <Spaces {...part} />}{at === 'review' && <Review {...part} go={to} onLaunch={launch} />}{at === 'ready' && <Done d={d} onOpen={open} upgrade={upgrade} />}
    {HELP && at !== 'ready' && <div className="asides"><button type="button" onClick={() => void act(() => api.openExternal({ url: HELP }))}>Would you like help?</button></div>}</Frame>
}

function List({ d, onBegin, upgrade }: { d: OrgDraft; onBegin: () => void; upgrade: boolean }) {
  const again = !!d.name && !upgrade
  return <div className="stack">{<Head title="Set up once, for everyone" lead="You do this one time. Everyone else types an ID and starts working. Your place is kept if you stop." />}
    <div className="rows"><div>{([['branch', 'GitHub', 'Where your files are kept, in your organization\u2019s own name.', '5 min'], ['brief', 'Claude key', `What ${CHIEF.name} thinks with.`, '5 min'], ['globe', 'Google Workspace', 'So people can sign in to their mail and calendar. It can wait.', '15 min'], ['people', 'Your people', 'Who to invite, and what each of them starts with.', '5 min']] as const).map(([icon, a, b, c]) => <div key={a} className="set"><Icon name={icon} size={20} /><span><strong>{a}</strong><small>{b}</small></span><em className="mins">{c}</em></div>)}</div></div>
    <p className="help center">Good to have ready: your teammates’ GitHub usernames, and access to manage your Google Workspace, or the name of whoever has it.</p>
    <button className="primary big full" autoFocus onClick={onBegin}>{again ? 'Carry on' : 'Begin'}</button></div>
}

const ZONES = (() => { try { return Intl.supportedValuesOf('timeZone') } catch { return [] } })(), HERE = Intl.DateTimeFormat().resolvedOptions().timeZone
const city = (z: string) => z.split('/').at(-1)!.replaceAll('_', ' ')
function About({ d, put, next }: Part) {
  const { api } = useStore(), [you, setYou] = useState(false), typed = useRef(d.name); typed.current = d.name
  useEffect(() => { if (!d.zones.length && HERE) put({ zones: [HERE] }); if (!d.name) void api.github().then((g) => { if (g.company && !typed.current) put({ name: g.company }) }, () => {}) }, [])
  if (you) return <form key="you" className="stack" onSubmit={(e) => { e.preventDefault(); if (d.you.name.trim()) next() }}><Head title="A little about you" lead={`So ${CHIEF.name} and your people know who set this up.`} />
    <input className="field" autoFocus placeholder="Your name" aria-label="Your name" maxLength={60} value={d.you.name} onChange={(e) => put({ you: { ...d.you, name: e.target.value.replace(/[<>"]/g, '') } })} /><div className="pair"><input className="field" placeholder="Your title" aria-label="Your title" maxLength={60} value={d.you.title} onChange={(e) => put({ you: { ...d.you, title: e.target.value.replace(/[<>]/g, '') } })} /><select className="field" aria-label="What you look after" value={d.you.area} onChange={(e) => put({ you: { ...d.you, area: e.target.value as Seat } })}>{SEATS.map((k) => <option key={k} value={k}>{SEAT[k]}</option>)}</select></div>
    <button className="primary big full" disabled={!d.you.name.trim()}>Continue</button><div className="asides"><button type="button" onClick={() => setYou(false)}>Back to the organization</button></div></form>
  return <form key="org" className="stack" onSubmit={(e) => { e.preventDefault(); if (d.name.trim().length > 1) setYou(true) }}><Head title="About your organization" lead="Nobody who joins is asked for any of this again." />
    <input className="field" autoFocus placeholder="Its name" aria-label="Name of the organization" maxLength={60} value={d.name} onChange={(e) => put({ name: e.target.value.replace(/[<>]/g, '') })} />
    <LogoPick value={d.logo} onPick={(logo) => put({ logo })} />
    <textarea className="field" rows={3} maxLength={6000} placeholder="What it does, and for whom" aria-label="What the organization does" value={d.about} onChange={(e) => put({ about: e.target.value })} />
    <textarea className="field" rows={2} maxLength={2000} placeholder="How the team works: shifts, meetings, who is where" aria-label="How the team works" value={d.works} onChange={(e) => put({ works: e.target.value })} />
    <div className="zones"><span className="help">Time zones</span>{d.zones.map((z) => <button key={z} type="button" className="chip" aria-label={`Remove ${city(z)}`} onClick={() => put({ zones: d.zones.filter((x) => x !== z) })}>{city(z)}<Icon name="close" size={13} /></button>)}{d.zones.length < 12 && <select className="field" aria-label="Add a time zone" value="" onChange={(e) => put({ zones: [...new Set([...d.zones, e.target.value])] })}><option value="" disabled>Add</option>{ZONES.filter((z) => !d.zones.includes(z)).map((z) => <option key={z} value={z}>{z.replaceAll('_', ' ')}</option>)}</select>}</div>
    <button className="primary big full" disabled={d.name.trim().length < 2}>Continue</button></form>
}

/** Where the files live. A new Knowledge Base always goes into a GitHub organization, and the app notices by itself when one has been made. */
function Where({ d, put, next, upgrade }: Part) {
  const { api, act, s } = useStore(), [login, setLogin] = useLogin(), [homes, setHomes] = useState<Home[] | null>(null), [why, setWhy] = useState(''), [mode, setMode] = useState<'' | 'make' | 'link' | 'someone'>(d.home.how === 'link' ? 'link' : ''), [stuck, setStuck] = useState(false), [link, setLink] = useState(d.home.repo && `github.com/${d.home.repo}`), [repo, setRepo] = useState<RepoCheck | null>(null), had = useRef<string[] | null>(null), h = d.home, made = !!d.began
  const look = useCallback(() => api.orgHomes().then((all) => { setHomes(all); setWhy(''); return all }, (e: Error) => { setWhy(e.message); return null }), [api])
  useEffect(() => { if (login) void look() }, [login, look])
  const pick = useCallback((o: string) => put({ home: { ...h, how: upgrade ? 'move' : h.how === 'link' ? 'link' : 'fresh', owner: o, repoName: h.repoName || `${slug(d.name)}-knowledge-base` } }), [put, h, upgrade, d.name])
  // While somebody is on GitHub making one, this looks every few seconds and carries on as soon as it is there
  useEffect(() => { if (mode !== 'make' && mode !== 'someone') return; had.current ??= homes?.map((x) => x.login) ?? []; const t = setInterval(() => void look().then((all) => { const fresh = all?.find((x) => !had.current!.includes(x.login)); if (fresh) { pick(fresh.login); setMode('') } }), 4000); return () => clearInterval(t) }, [mode, look, pick, homes])
  useEffect(() => { setRepo(null); if (mode !== 'link' || !/[\w-]+\/[\w.-]+/.test(link.replace(/^(https?:\/\/)?(www\.)?github\.com\/?/, ''))) return; let on = true; const t = setTimeout(() => void act(async () => { const r = await api.checkRepo({ link }); if (on) setRepo(r) }), 450); return () => { on = false; clearTimeout(t) } }, [link, mode, api, act])
  if (made) return <div className="stack"><Head title="Its home on GitHub" lead="This part is already made, so it stays where it is." /><p className="code-shown plain">{d.began}</p><button className="primary big full" onClick={next}>Continue</button></div>
  if (login === undefined || (login && !homes && !why)) return <div className="stack"><Head title="Its home on GitHub" lead="Checking with GitHub." /><div className="checking" role="status" aria-label="Checking"><Plate size={120} grains={1700} /></div></div>
  if (!login) return <div className="stack"><Head title="Its home on GitHub" lead="GitHub keeps your files safe, with every earlier version. Sign in there once." /><GitHubIn onDone={setLogin} /></div>
  if (why && !homes) return <div className="stack"><Head title="Its home on GitHub" lead={why} /><button className="primary big full" onClick={() => void look()}>Try again</button></div>
  if (mode === 'someone') return <div className="stack"><Head title="Ask someone else to make it" lead="They make it once and add you as an owner. Then this carries on by itself." /><p className="message">{orgSteps(d.name)}</p><Copy text={orgSteps(d.name)} className="primary big full">Copy the message</Copy><Wait>Waiting to see it on GitHub</Wait><div className="asides"><button type="button" onClick={() => setMode('')}>Go back</button></div></div>
  if (mode === 'make') return <div className="stack"><Head title="Create it on GitHub" lead="Two minutes, on GitHub’s own page." />
    <ol className="do"><li><strong>Open GitHub, and choose the free plan.</strong><span>You can move to a paid plan later.</span></li><li><strong>Give it a name.</strong><span>Your company’s name is best. This one may still be free: <Copy text={slug(d.name)} className="chip" label="Copy the suggested name">{slug(d.name) || 'your-company'}</Copy></span></li><li><strong>Enter a contact email, and say it belongs to a business.</strong><span>Skip the page that offers to add people. The app does that.</span></li><li><strong>Come back here.</strong><span>We notice when it is ready.</span></li></ol>
    <button className="primary big full" onClick={() => void act(() => api.openExternal({ url: NEW_ORG }))}>Open GitHub</button><Wait>Waiting to see it on GitHub</Wait>
    {stuck && <div className="notice"><ul><li>GitHub may ask you to confirm your email address first. Look for its message, then try again.</li><li>If the name is taken, add your city or what you do.</li><li>Make it with the account you signed in with here, which is {login}.</li></ul></div>}
    <div className="asides"><button type="button" aria-expanded={stuck} onClick={() => setStuck(!stuck)}>I am stuck here</button><button type="button" onClick={() => setMode('')}>Go back</button></div></div>
  if (mode === 'link') { const mine = !!repo?.ok && repo.repo.split('/')[0]!.toLowerCase() === login.toLowerCase(), can = homes?.filter((x) => x.may !== false) ?? []; return <form className="stack" onSubmit={(e) => { e.preventDefault(); if (repo?.ok && !repo.empty) { put({ home: { ...h, how: 'link', repo: repo.repo, owner: mine ? h.owner : '' } }); next() } }}><Head title="Use the one you have" lead="Paste its link on GitHub." />
    <input className="field" autoFocus spellCheck={false} placeholder="github.com/company/knowledge-base" aria-label="GitHub link of the Knowledge Base" value={link} onChange={(e) => setLink(e.target.value)} /><p className={repo ? (repo.ok && !repo.empty ? 'found good' : 'found') : 'found wait'} role="status">{repo ? repo.empty ? 'There is nothing in it yet. Go back and let the app create one.' : repo.message : link ? 'Looking' : `Signed in to GitHub as ${login}`}</p>
    {repo?.set && <div className="notice">This one is already set up as an organization. To join it, go back to the first question and choose that you are a member.</div>}
    {mine && <div className="rows"><div><div className="set"><span><strong>Move it into an organization</strong><small>It belongs to you personally now. In an organization it outlasts any one person, and its connections can be shared. Links and the ID keep working.</small></span><div className="set-do"><select className="field" aria-label="Move it into an organization" value={h.owner} onChange={(e) => put({ home: { ...h, owner: e.target.value } })}><option value="">Leave it with me</option>{can.map((x) => <option key={x.login} value={x.login}>{x.name}</option>)}</select></div></div></div></div>}
    <button className="primary big full" disabled={!repo?.ok || repo.empty || repo.set}>Continue</button><div className="asides"><button type="button" onClick={() => { setMode(''); put({ home: { ...h, how: upgrade ? 'move' : 'fresh', repo: '' } }) }}>Create a new one instead</button></div></form> }
  const chosen = homes!.find((x) => x.login === h.owner)
  if (!homes!.length) return <div className="stack"><Head title="First, a GitHub organization" lead={upgrade ? 'Your Knowledge Base belongs to you personally now. An organization takes it over, with everything in it.' : 'A home that belongs to the company, not to one person’s account. It is free.'} />
    <Reasons all={[['It outlasts any one person', 'If someone leaves, the files stay with the company.'], ['It keeps your team safe', 'You decide who is in, and can remove anyone in one place.'], ['It lets you share connections', 'Only an organization can hand a connection to a whole team.']]} />
    <button className="primary big full" onClick={() => setMode('make')}>Create one</button><button className="secondary full" onClick={() => void look().then((all) => { if (all && !all.length) setWhy('GitHub does not show one for this account yet. If someone else made it, ask them to add you as an owner.') })}>I already have one</button>{why && <p className="found" role="alert">{why}</p>}
    <div className="asides"><button type="button" onClick={() => setMode('someone')}>Someone else should do this</button>{!upgrade && <button type="button" onClick={() => setMode('link')}>We already have a Knowledge Base</button>}</div></div>
  return <form className="stack" onSubmit={(e) => { e.preventDefault(); if (chosen && chosen.may !== false && (upgrade || slug(h.repoName).length > 1)) { put({ home: { ...h, how: upgrade ? 'move' : 'fresh', repoName: slug(h.repoName) } }); next() } }}><Head title={upgrade ? 'Where should it move to?' : 'Where should it live?'} lead={upgrade ? 'Everything in it, its history and its ID stay the same.' : 'Choose the GitHub organization that will own your files.'} />
    <div className="offers" role="group" aria-label="GitHub organization">{homes!.map((x) => <button key={x.login} type="button" className="offer" disabled={x.may === false} aria-pressed={h.owner === x.login} onClick={() => pick(x.login)}><span className="paper"><Icon name="shop" /></span><span className="grow"><strong>{x.name}</strong><small>{x.may === false ? 'An owner has to let you create things in it first' : `github.com/${x.login}${x.owner ? '' : '. You are a member, not an owner'}`}</small></span><span className="tickmark"><Icon name="check" size={14} /></span></button>)}</div>
    {chosen && !upgrade && <label className="named">What to call the Knowledge Base there<input className="field" maxLength={80} spellCheck={false} value={h.repoName} onChange={(e) => put({ home: { ...h, repoName: e.target.value } })} onBlur={() => put({ home: { ...h, repoName: slug(h.repoName) } })} /></label>}
    {chosen?.plan === 'free' && <div className="notice"><strong>One protection is missing on the free plan</strong><p>Your files are private either way. On the free plan, GitHub cannot stop someone in your team from changing saved files outside this app, without the checks and the approval. The paid Team plan can. You can change plan at any time.</p></div>}
    <button className="primary big full" disabled={!chosen || chosen.may === false || (!upgrade && slug(h.repoName).length < 2)}>Continue</button>
    <div className="asides"><button type="button" onClick={() => { had.current = homes!.map((x) => x.login); setMode('make') }}>Create another</button>{!upgrade && <button type="button" onClick={() => setMode('link')}>We already have a Knowledge Base</button>}{upgrade && <button type="button" onClick={() => { put({ home: { ...h, how: 'move', owner: '' } }); next() }}>Leave it with {s.settings.repo.split('/')[0]}</button>}</div></form>
}

export const POLICY_NOTE: Record<Policy, string> = { company: 'You make a key for each person and send it to them privately.', own: 'Each person makes a key on their own account, and pays for it.', either: 'Whoever has one uses it. You make one for the rest.' }
export const PolicyPick = ({ value, onPick }: { value: Policy; onPick: (p: Policy) => void }) => <div className="offers" role="group" aria-label="Whose Claude key people use">{(['company', 'own', 'either'] as const).map((k) => <button key={k} type="button" className="offer" aria-pressed={value === k} onClick={() => onPick(k)}><span className="grow"><strong>{POLICY[k]}</strong><small>{POLICY_NOTE[k]}</small></span><span className="tickmark"><Icon name="check" size={14} /></span></button>)}</div>
function Claude({ d, put, next }: Part) {
  const { s, api, act } = useStore(), [mine, setMine] = useState(false)
  if (mine) return <div className="stack"><Head title="Your own key" lead={`This one is only for you, on this ${PC}. ${CHIEF.name} cannot answer without it.`} />{s.hasKey ? <><p className="found good">Claude is connected.</p><button className="primary big full" onClick={next}>Continue</button></> : <><KeyForm onDone={next} {...(d.claude === 'either' ? {} : { only: undefined })} /><div className="asides"><button type="button" onClick={next}>Do this later</button></div></>}</div>
  return <div className="stack"><Head title="Which Claude key will people use?" lead="Everyone types a key once, on their own computer. The app never sends one to anybody." /><PolicyPick value={d.claude} onPick={(claude) => put({ claude })} />
    {d.claude !== 'own' && <div className="notice"><strong>One key for each person</strong><p>If someone leaves, you cancel theirs and nobody else notices. To give each key its own monthly limit, make a workspace for each person in the Claude Console first, set its limit, and make the key inside it. <button type="button" className="source" onClick={() => void act(() => api.openExternal({ url: 'https://platform.claude.com/settings/workspaces' }))}>Open the Claude Console</button></p></div>}
    <button className="primary big full" onClick={() => (s.hasKey ? next() : setMine(true))}>Continue</button></div>
}

/** A small drawing of the page someone is about to see, with the thing to press lit up. */
function Picture({ title, rows, press }: { title: string; rows: [string, string?][]; press: string }) {
  return <div className="picture" role="img" aria-label={`The page is called ${title}. The button to press says ${press}.`}><div className="picture-top"><i /><i /><i /><span>{title}</span></div><div className="picture-body">{rows.map(([a, b]) => <div key={a} className={b === '*' ? 'on' : ''}><span>{a}</span>{b && b !== '*' && <b>{b}</b>}</div>)}<em>{press}</em></div></div>
}
const GOOGLE_DO: { title: string; why: string; url: string; open: string; copy?: string; rows: [string, string?][]; page: string; press: string; note?: string }[] = [
  { title: 'Make a project', why: 'Google keeps the settings for each app in a project of its own.', url: CLOUD.project, open: 'Open the page', copy: 'Knowledge Base', page: 'New Project', rows: [['Project name', 'Knowledge Base'], ['Organization', 'Your company']], press: 'Create', note: 'Sign in there with your work account, not a personal one.' },
  { title: 'Turn on what people will read', why: 'Google leaves mail, calendar, files and meetings off until you turn them on.', url: CLOUD.parts, open: 'Open the page', page: 'Enable access to APIs', rows: [['Gmail', '*'], ['Google Calendar', '*'], ['Google Drive', '*'], ['Google Meet', '*']], press: 'Enable', note: 'If Google asks which project, choose Knowledge Base.' },
  { title: 'Say who it is for', why: 'Internal means only your own people can ever sign in with it, and Google does not have to review it.', url: CLOUD.about, open: 'Open the page', copy: 'Knowledge Base', page: 'Google Auth Platform', rows: [['App name', 'Knowledge Base'], ['Support email', 'Your own'], ['Audience: Internal', '*']], press: 'Create', note: 'Press Get started first. If Internal cannot be chosen, you are signed in with a personal account.' },
  { title: 'Make the sign-in', why: 'This is the file that lets the app open Google\u2019s sign-in page.', url: CLOUD.client, open: 'Open the page', copy: 'Knowledge Base', page: 'Create OAuth client ID', rows: [['Application type', 'Desktop app'], ['Name', 'Knowledge Base']], press: 'Create', note: 'Then press Download JSON. The file goes to your Downloads folder.' }
]
/** Google, one small step at a time. The check mark at the end comes only from a real sign-in. */
export function GoogleSteps({ name, onDone, onAsk, onLater, later }: { name: string; onDone: () => void; onAsk?: () => void; onLater: () => void; later: string }) {
  const { s, api, act } = useStore(), [i, setI] = useState(s.googleReady ? 4 : 0), [ask, setAsk] = useState(false), [busy, setBusy] = useState(false), [wrong, setWrong] = useState(''), pick = useRef<HTMLInputElement>(null), g = GOOGLE_DO[i], works = s.connections.some((c) => isGoogle(c.kind) && c.ok)
  const test = () => { setBusy(true); setWrong(''); void api.connectionGoogle({ kinds: ['calendar'], workspaces: null }).then(() => {}, (e: Error) => setWrong(e.message)).finally(() => setBusy(false)) }
  if (ask) return <div className="stack"><Head title="Someone else manages our Google" lead="Send them this. When they give you the file, come back here and add it." /><p className="message">{googleSteps(name)}</p><Copy text={googleSteps(name)} className="primary big full">Copy the message</Copy><button className="secondary full" onClick={() => { (onAsk ?? onLater)() }}>I have sent it, carry on</button><div className="asides"><button type="button" onClick={() => setAsk(false)}>Go back</button><button type="button" onClick={() => { setAsk(false); setI(4) }}>I have the file</button></div></div>
  if (works) return <div className="stack"><Head title="Google works" lead="You signed in for real, so we know it does. Your own mail and calendar stay yours alone." /><p className="found good">Tested with a real sign-in.</p><button className="primary big full" autoFocus onClick={onDone}>Continue</button></div>
  if (g) return <div className="stack google-do" key={i}><Head title={i ? g.title : 'Let Google know this app'} lead={i ? g.why : `First, make a project. ${g.why}`} /><p className="step-of">Part {i + 1} of 5</p><Picture title={g.page} rows={g.rows} press={g.press} />{g.note && <p className="help center">{g.note}</p>}
    <div className="two"><button className="primary big" onClick={() => void act(() => api.openExternal({ url: g.url }))}>{g.open}</button>{g.copy && <Copy text={g.copy} className="secondary big">Copy the name</Copy>}</div><button className="secondary full" onClick={() => setI(i + 1)}>I have done this</button>
    <div className="asides">{i > 0 ? <button type="button" onClick={() => setI(i - 1)}>The part before</button> : <button type="button" onClick={() => setI(4)}>I already have the file</button>}<button type="button" onClick={() => setAsk(true)}>Someone else manages our Google</button><button type="button" onClick={onLater}>{later}</button></div></div>
  return <div className="stack google-do"><Head title={s.googleReady ? 'Now try it' : 'Add the file from Google'} lead={s.googleReady ? 'Sign in once yourself. It only counts when a real sign-in works.' : `It is in your Downloads folder, and its name begins with client_secret. It is kept in this ${PC}\u2019s protected storage.`} /><p className="step-of">Part 5 of 5</p>
    <input ref={pick} type="file" hidden accept=".json" aria-label="The file from Google" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { setWrong(''); void f.text().then((file) => api.googleClient({ file })).catch((x: Error) => setWrong(x.message)) } }} />
    {wrong && <div className="notice" role="alert"><strong>That did not work yet</strong><p>{wrong}</p>{s.googleReady && <p>Check that the project is Internal, that Calendar is turned on, and that you signed in with your work account.</p>}</div>}
    {s.googleReady ? <><button className="primary big full" disabled={busy} onClick={test}>{busy ? 'Waiting for Google' : 'Sign in with Google'}</button><button className="secondary full" onClick={() => pick.current!.click()}>Use another file</button></> : <button className="primary big full" onClick={() => pick.current!.click()}>Choose the file</button>}
    <div className="asides">{!s.googleReady && <button type="button" onClick={() => setI(3)}>The part before</button>}<button type="button" onClick={onLater}>{later}</button></div></div>
}
function Google({ d, put, next }: Part) {
  const [go, setGo] = useState(d.google === 'done')
  if (go) return <GoogleSteps name={d.name} onDone={() => { put({ google: 'done' }); next() }} onAsk={() => { put({ google: 'asked' }); next() }} onLater={() => { put({ google: 'later' }); next() }} later="Finish later" />
  return <div className="stack"><Head title="Do you use Google Workspace?" lead="Google wants to know each app once, before your people can sign in with it. It takes about 15 minutes, and it is free." />
    <div className="paths"><button onClick={() => setGo(true)}><Icon name="globe" size={24} /><strong>Yes, set it up now</strong><small>One small step at a time.</small></button><button onClick={() => { put({ google: 'later' }); next() }}><Icon name="history" size={24} /><strong>Yes, but later</strong><small>It waits for you on the Organization page. Everyone can join without it.</small></button></div>
    <div className="asides"><button type="button" onClick={() => { put({ google: '', connections: d.connections.filter((k) => !isGoogle(k)) }); next() }}>We do not use Google</button></div></div>
}

const COMMON: Listed[] = ['gmail', 'calendar', 'drive', 'meet', 'notion', 'linear', 'clickup', 'calendly', 'quickbooks', 'mercury', 'github', 'airtable']
/** What every person is offered. Nobody's own sign-in is part of it. */
export function KindPick({ value, onPick, google = true }: { value: Listed[]; onPick: (k: Listed[]) => void; google?: boolean }) {
  const [text, setText] = useState(''), can = LISTED.filter((k) => google || !isGoogle(k)), q = text.trim().toLowerCase(), shown = q ? can.filter((k) => calledKind(k).toLowerCase().includes(q)).slice(0, 12) : [...new Set([...COMMON.filter((k) => can.includes(k)), ...value])]
  return <><label className="find"><Icon name="search" size={18} /><input type="search" maxLength={40} spellCheck={false} aria-label="Find an app" placeholder="Find an app" value={text} onChange={(e) => setText(e.target.value)} /></label>
    <div className="services pick" role="group" aria-label="Apps to have ready">{shown.map((k) => { const on = value.includes(k); return <button key={k} type="button" aria-pressed={on} onClick={() => onPick(on ? value.filter((x) => x !== k) : [...value, k])}><Icon name={SERVICES[k].icon} /><span><strong>{calledKind(k)}</strong><small>{SERVICES[k].line}</small></span><span className="tickmark"><Icon name="check" size={14} /></span></button> })}</div>{q && !shown.length && <p className="help center">Nothing here is called “{text.trim()}”.</p>}</>
}
function Ready({ d, put, next }: Part) {
  useEffect(() => { if (d.google && !d.connections.length) put({ connections: ['gmail', 'calendar', 'drive'] }) }, [])
  return <div className="stack"><Head title="What should be ready for them?" lead="These wait on everyone’s list, one click away. Each person signs in as themselves, so nobody sees your mail and you do not see theirs." /><KindPick value={d.connections} onPick={(connections) => put({ connections })} google={d.google !== ''} />
    <button className="primary big full keep" onClick={next}>{d.connections.length ? 'Continue' : 'Continue without apps'}</button></div>
}
function Who({ d, put, next }: Part) {
  return <div className="stack"><Head title="Who is joining?" lead="We check each GitHub username now. Nobody is invited until you launch." /><PeopleList people={d.people} org={d.name} onChange={(people) => put({ people, peopleLater: false, workspaces: null })} />
    <button className="primary big full keep" onClick={() => { put({ peopleLater: !d.people.length }); next() }}>{d.people.length ? 'Continue' : 'Add people later'}</button></div>
}

/** What each area starts with. Taking one away here only means nobody receives it by itself. */
export function SpacePick({ value, onChange }: { value: Suggestion[]; onChange: (w: Suggestion[]) => void }) {
  const [edit, setEdit] = useState<number | null>(null), put = (i: number, p: Partial<Suggestion>) => onChange(value.map((w, j) => (j === i ? { ...w, ...p } : w)))
  return <div className="rows"><div>{value.map((w, i) => <div key={i} className={edit === i ? 'set open' : 'set'}><Seal look={w} size={36} />{edit === i ? <span className="edit"><input className="field" maxLength={40} aria-label="Workspace name" value={w.name} onChange={(e) => put(i, { name: e.target.value.replace(/[<>]/g, '') })} /><textarea className="field" rows={2} maxLength={240} aria-label="What it is for" value={w.purpose} onChange={(e) => put(i, { purpose: e.target.value })} /><button type="button" className="secondary left" disabled={!w.name.trim() || !w.purpose.trim()} onClick={() => setEdit(null)}>Done</button></span>
    : <><span><strong>{w.name}</strong><small>{w.area === 'everyone' ? 'Everyone' : SEAT[w.area]}. {w.purpose}</small></span><div className="set-do"><button type="button" className="icon-only" aria-label={`Change ${w.name}`} onClick={() => setEdit(i)}><Icon name="edit" size={17} /></button><button type="button" className="icon-only" aria-label={`Leave out ${w.name}`} onClick={() => onChange(value.filter((_, j) => j !== i))}><Icon name="close" size={17} /></button></div></>}</div>)}{!value.length && <div className="set"><span><small>Nobody starts with a workspace. Each person can make their own.</small></span></div>}</div></div>
}
function Spaces({ d, put, next }: Part) {
  const { api, act } = useStore(), start = useCallback(() => void act(async () => put({ workspaces: await api.orgSuggest({ areas: [...new Set([d.you.area, ...d.people.map((p) => p.area)])] }) })), [act, api, put, d.you.area, d.people])
  useEffect(() => { if (!d.workspaces) start() }, [d.workspaces, start])
  const fit = (d.workspaces ?? []).every((w) => w.name.trim() && w.purpose.trim())
  return <div className="stack"><Head title="A good place to start" lead="Each person receives the workspaces for their area when they join. They are theirs to change." />{d.workspaces && <SpacePick value={d.workspaces} onChange={(workspaces) => put({ workspaces })} />}
    <button className="primary big full keep" disabled={!d.workspaces || !fit} onClick={next}>Continue</button><div className="asides"><button type="button" onClick={start}>Suggest them again</button></div></div>
}

const list = (all: string[]) => (all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`)
function Review({ d, put, go, onLaunch, upgrade }: Part & { go: (s: OrgStep) => void; onLaunch: () => void }) {
  const { s } = useStore(), h = d.home, ask = d.people.filter((p) => p.login), wait = d.people.filter((p) => !p.login), again = d.done.length > 0 || !!d.began, [open, setOpen] = useState<boolean | null>(upgrade ? s.isPublic : null), { api } = useStore(), where = d.home.how === 'fresh' ? `${h.owner}/${h.repoName}` : h.how === 'link' ? h.repo : s.settings.repo, to = h.how !== 'fresh' && h.owner && h.owner !== where.split('/')[0] ? h.owner : ''
  useEffect(() => { if (h.how === 'link' && h.repo) void api.checkRepo({ link: h.repo }).then((r) => setOpen(r.isPublic), () => {}); else if (h.how === 'fresh') setOpen(false) }, [h.how, h.repo, api])
  const missing: [string, OrgStep][] = [...(d.name.trim().length < 2 || !d.you.name.trim() ? [['Say who you are', 'about'] as [string, OrgStep]] : []), ...(!h.how || (h.how === 'fresh' && (!h.owner || !h.repoName)) || (h.how === 'link' && !h.repo) ? [['Choose its home on GitHub', 'home'] as [string, OrgStep]] : [])]
  const Line = ({ a, b, to: step }: { a: string; b: string; to: OrgStep }) => <div className="set"><span><strong>{a}</strong><small>{b}</small></span><button type="button" className="quiet" aria-label={`Change: ${a}`} onClick={() => go(step)}>Change</button></div>
  return <div className="stack review"><Head title={again ? 'Ready to carry on' : 'Ready to launch'} lead={again ? 'It stopped before the end. Press Launch, and it carries on from there.' : 'Nothing is created or sent until you press this.'} />
    <div className="rows"><h4>{d.home.how === 'fresh' ? 'Create' : 'Set up'}</h4><div><Line a={d.home.how === 'fresh' ? 'A private Knowledge Base' : 'Your Knowledge Base'} b={to ? `${where} moves to ${to}, with everything in it.` : `At github.com/${where}, with the protections your plan allows.`} to={d.began ? 'review' : 'home'} /><div className="set"><span><strong>A private team chat</strong><small>For the people you invite, and nobody else.</small></span></div><Line a="The organization file" b={`${POLICY[d.claude]}. ${d.connections.length ? `${d.connections.length} app${d.connections.length === 1 ? '' : 's'} on everyone\u2019s list` : 'No apps on the list'}. ${d.workspaces?.length ?? 0} suggested workspace${d.workspaces?.length === 1 ? '' : 's'}. No keys are in it.`} to="claude" />{d.google === 'done' && <div className="set"><span><strong>Google sign-in for your people</strong><small>Nobody else has to set Google up. You press Share once for each computer that joins.</small></span></div>}</div></div>
    <div className="rows"><h4>Invite</h4><div><Line a={ask.length ? `${ask.length} ${ask.length === 1 ? 'person' : 'people'}, by GitHub` : 'Nobody yet'} b={ask.length ? `${list(ask.map((p) => p.name))}. Each is invited to the Knowledge Base and the team chat.${ask.some((p) => p.admin) ? ` ${list(ask.filter((p) => p.admin).map((p) => p.name))} as administrator.` : ''}` : 'You can add people on the Organization page at any time.'} to="people" /></div></div>
    {(['later', 'asked'].includes(d.google) || wait.length > 0) && <div className="rows"><h4>Later</h4><div>{['later', 'asked'].includes(d.google) && <Line a="Google Workspace" b="It waits for you on the Organization page." to="google" />}{wait.length > 0 && <Line a={wait.length === 1 ? 'A GitHub username' : `${wait.length} GitHub usernames`} b={`From ${list(wait.map((p) => p.name))}. They are on the list, and not invited yet.`} to="people" />}</div></div>}
    {open && <><div className="notice exposed-note"><strong>Anyone on the internet can read this Knowledge Base</strong><p>So the names of your people, and the apps you use, stay out of it. People can still join, and are asked for their own details.</p></div><label className="tick"><input type="checkbox" checked={d.named} onChange={(e) => put({ named: e.target.checked })} /><span>Name them in it anyway. I understand that anyone can read it.</span></label></>}
    {missing.length > 0 ? missing.map(([m, step]) => <button key={step} className="primary big full" onClick={() => go(step)}>{m}</button>) : <button className="launcher" autoFocus onClick={onLaunch}><i /><i /><i /><span>Launch</span></button>}</div>
}
/** The end of it: one address, and one message to send. */
function Done({ d, onOpen, upgrade }: { d: OrgDraft; onOpen: () => void; upgrade: boolean }) {
  const { s } = useStore(), id = s.org.org?.id ?? '', left = [['later', 'asked'].includes(d.google), d.people.some((p) => !p.login), !d.people.length, !d.people.some((p) => p.admin)].filter(Boolean).length, text = welcome({ name: d.name, id, claude: d.claude })
  return <div className="stack">{d.logo && <div className="logo-top"><Logo src={d.logo} size={56} /></div>}<Head title={`${d.name} is ready`} lead="Send this to your team. It is an address, not a password: it only works for people you invited." /><p className="code-shown big-id" aria-label="Organization ID">{id}</p><Copy text={text} className="primary big full">Copy the welcome message</Copy><Copy text={id} className="secondary full">Copy only the ID</Copy>
    <details className="tech"><summary>Read the message first</summary><p className="message">{text}</p></details>{left > 0 && <p className="help center">{left === 1 ? 'One thing' : `${left} things`} to finish when you have time. {left === 1 ? 'It waits' : 'They wait'} in Settings, under Organization.</p>}
    <div className="asides"><button type="button" onClick={onOpen}>{upgrade ? 'Back to the app' : `Open ${own(d.name)} Knowledge Base`}</button></div></div>
}
