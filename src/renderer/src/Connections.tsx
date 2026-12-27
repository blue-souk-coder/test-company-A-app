import { useRef, useState } from 'react'
import { CHIEF, named } from '../../shared/chief'
import { GOOGLE_KINDS, isGoogle, SIGN_IN, signsIn, type GoogleKind, type SignInKind } from '../../shared/services'
import type { Connection, ConnectionKind } from '../../shared/types'
import { Icon, type IconName } from './Icon'
import { BringHistory } from './History'
import { Places } from './Places'
import { useStore } from './store'

type Kind = { name: string; icon: IconName; line: string; help: string; link?: string; key?: string; url?: string }
const page = (kind: SignInKind, icon: IconName, line: string): Kind => ({ name: SIGN_IN[kind].name, icon, line, help: `${SIGN_IN[kind].name}'s own page opens in your browser. Sign in there and say yes. Nothing to paste.` })
export const SERVICES: Record<ConnectionKind, Kind> = {
  gmail: { name: 'Gmail', icon: 'mail', line: 'Your email', help: '' },
  calendar: { name: 'Google Calendar', icon: 'calendar', line: 'Meetings, past and ahead', help: '' },
  meet: { name: 'Google Meet notes', icon: 'video', line: 'What Gemini wrote down', help: '' },
  drive: { name: 'Google Drive', icon: 'file', line: 'Docs, Sheets and PDFs', help: '' },
  google: { name: 'Google Workspace', icon: 'mail', line: 'Gmail, Drive, Calendar and notes', help: '' },
  notion: page('notion', 'page', 'Pages and databases'),
  mercury: { name: 'Mercury', icon: 'bank', line: 'Balances and transactions', help: 'Mercury\'s own page opens in your browser. Sign in there and say yes. We ask only to read, which can never move money.' },
  github: { name: 'GitHub', icon: 'branch', line: 'Projects, issues and recent work', help: 'Uses the GitHub sign-in this Mac already has. Nothing to paste.' },
  granola: page('granola', 'mic', 'Meeting notes'), fireflies: page('fireflies', 'mic', 'Meeting transcripts'), airtable: page('airtable', 'layers', 'Tables and records'), attio: page('attio', 'people', 'Customers and deals'),
  linear: page('linear', 'branch', 'Projects and issues'), klaviyo: page('klaviyo', 'chartbars', 'Email campaigns and results'), calendly: page('calendly', 'calendar', 'Who booked time with you'), clickup: page('clickup', 'check', 'Tasks and projects'), todoist: page('todoist', 'check', 'Your tasks'),
  supabase: { name: 'Supabase', icon: 'layers', line: 'Tables in your database', key: 'API key', url: 'https://yourproject.supabase.co', link: 'https://supabase.com/dashboard/project/_/settings/api-keys', help: 'Use the publishable key if your tables allow reading with it. A secret key can read everything, so use it only if you need to.' },
  mcp: { name: 'MCP server', icon: 'plug', line: 'A service with an MCP address', key: 'Access token, if you have one', url: 'https://', help: 'Paste the address. If the service has its own sign-in page, it opens by itself. Only tools the service marks as read-only can be used.' },
  api: { name: 'Custom API', icon: 'code', line: 'Your own service', key: 'API key, if it needs one', url: 'https://api.example.com/v1', help: 'Paste the address every request starts with. The app only ever reads from it.' }
}

/** What most people use, and what needs someone comfortable with keys and addresses. */
const EVERYDAY: ConnectionKind[] = [...GOOGLE_KINDS, 'notion', 'mercury', 'github'], MORE: ConnectionKind[] = ['granola', 'fireflies', 'airtable', 'attio', 'klaviyo', 'calendly', 'linear', 'clickup', 'todoist'], TECHNICAL: ConnectionKind[] = ['supabase', 'mcp', 'api']
export function WhereTo({ value, onChange }: { value: string[] | null; onChange: (w: string[] | null) => void }) {
  const { s, show } = useStore()
  return <fieldset><legend>Which workspaces can use it</legend><div className="chips"><button type="button" aria-pressed={value === null} onClick={() => onChange(null)}>All of them</button>{s.workspaces.map((w) => { const on = value?.includes(w.id) ?? false; return <button key={w.id} type="button" aria-pressed={on} onClick={() => onChange(on ? value!.filter((x) => x !== w.id) : [...(value ?? []), w.id])}>{w.name}</button> })}{s.settings.setupDone && <button type="button" onClick={() => show({ kind: 'builder' })}><Icon name="plus" size={14} />New workspace</button>}</div><p className="help">{CHIEF.name} can always use it.</p></fieldset>
}

/** Google, in one sign-in. The part someone tapped is ticked, and the rest can come along. */
function AddGoogle({ first, onDone }: { first: GoogleKind; onDone: (made?: string) => void }) {
  const { api, act, s } = useStore(), left = GOOGLE_KINDS.filter((k) => !s.connections.some((c) => c.kind === k)), [on, setOn] = useState<GoogleKind[]>([first]), [busy, setBusy] = useState(false)
  if (!s.googleReady) return <Introduce onCancel={() => onDone()} />
  const go = () => { setBusy(true); void act(async () => { const made = await api.connectionGoogle({ kinds: on, workspaces: null }); onDone(made.length === 1 ? made[0]!.id : 'all') }).finally(() => setBusy(false)) }
  return <div className="stack connect-form"><p className="help">Google's own page opens in your browser. Sign in there and say yes. Add the others in the same sign-in, if you like.</p>
    <div className="offers">{left.map((k) => <button key={k} type="button" className="offer" aria-pressed={on.includes(k)} onClick={() => setOn(on.includes(k) ? on.filter((x) => x !== k) : [...on, k])}><span className="paper"><Icon name={SERVICES[k].icon} /></span><span className="grow"><strong>{SERVICES[k].name}</strong><small>{SERVICES[k].line}</small></span><span className="tickmark"><Icon name="check" size={14} /></span></button>)}</div>
    {on.includes('meet') && !on.includes('drive') && <p className="help">For meeting notes, Google's page speaks of all your Drive files, because it has no smaller permission. This app opens only the notes and transcripts.</p>}
    <details className="tech"><summary>Google says it has not checked this app</summary><p className="help">That is normal for a new app that Google has not reviewed yet. If you trust whoever gave you this app, choose Advanced, then Go to Knowledge Base.</p></details>
    <div className="actions"><button type="button" className="quiet" onClick={() => onDone()}>Cancel</button><button type="button" className="primary" disabled={!on.length || busy} onClick={go}>{busy ? 'Waiting for Google' : 'Sign in with Google'}</button></div></div>
}
/** Shown only when whoever built this copy of the app left Google out. */
function Introduce({ onCancel }: { onCancel: () => void }) {
  const { api, act } = useStore(), pick = useRef<HTMLInputElement>(null)
  return <div className="stack connect-form"><p>Google wants to know every app before people can sign in with it. This copy has not been introduced yet.</p><p className="help">It takes one person about ten minutes, once, and it is free. Whoever looks after your tools can do it. After that, everyone who has that file just signs in.</p>
    <details className="tech"><summary>How to introduce it</summary><ol className="steps"><li>Open Google Cloud and make a project called Knowledge Base.</li><li>Switch on the Gmail, Google Calendar, Google Drive and Google Meet APIs.</li><li>Under Branding, name the app. Under Audience, choose Internal if everyone uses your company's Google accounts.</li><li>Under Clients, make a new one, choose Desktop app, and download its file.</li><li>Choose that file here.</li></ol><button type="button" className="source" onClick={() => void act(() => api.openExternal({ url: 'https://console.cloud.google.com/auth/overview' }))}>Open Google Cloud</button></details>
    <input ref={pick} type="file" hidden accept=".json" aria-label="The file from Google" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void act(async () => api.googleClient({ file: await f.text() })) }} />
    <div className="actions"><button type="button" className="quiet" onClick={onCancel}>Not now</button><button type="button" className="primary" onClick={() => pick.current!.click()}>Choose the file from Google</button></div></div>
}
function Add({ kind, onDone }: { kind: ConnectionKind; onDone: (made?: string) => void }) {
  const { api, act } = useStore(), k = SERVICES[kind], [name, setName] = useState(k.name), [url, setUrl] = useState(''), [key, setKey] = useState(''), [header, setHeader] = useState(''), [busy, setBusy] = useState(false), byPage = signsIn(kind) || (kind === 'mercury' && !key.trim())
  const ready = name.trim() && (!k.url || url.trim()) && (kind !== 'supabase' || key.trim())
  return <form className="stack connect-form" onSubmit={(e) => { e.preventDefault(); setBusy(true); void act(async () => { const c = await api.connectionAdd({ kind, name: name.trim(), workspaces: null, ...(url.trim() ? { url: url.trim() } : {}), ...(key.trim() ? { key: key.trim() } : {}), ...(header.trim() ? { header: header.trim() } : {}) }); setKey(''); onDone(c.id) }).finally(() => setBusy(false)) }}>
    <p className="help">{k.help} {k.link && <button type="button" className="source" onClick={() => void act(() => api.openExternal({ url: k.link! }))}>Open that page</button>}</p>
    {(kind === 'api' || kind === 'mcp') && <label>Name<input className="field" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /></label>}
    {k.url && <label>Address<input className="field" spellCheck={false} value={url} onChange={(e) => setUrl(e.target.value)} placeholder={k.url} /></label>}
    {k.key && <label>{k.key}<input className="field" type="password" autoComplete="off" spellCheck={false} value={key} onChange={(e) => setKey(e.target.value)} placeholder="Paste it here" /></label>}
    {kind === 'mercury' && <details className="tech"><summary>Use a token instead</summary><p className="help">In Mercury, create a token and choose Read Only. <button type="button" className="source" onClick={() => void act(() => api.openExternal({ url: 'https://app.mercury.com/settings/tokens' }))}>Open that page</button></p><input className="field" type="password" autoComplete="off" spellCheck={false} aria-label="Read-only API token" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Paste it here" /></details>}
    {kind === 'api' && <details className="tech"><summary>The key goes in a special header</summary><input className="field" aria-label="Header name" spellCheck={false} value={header} onChange={(e) => setHeader(e.target.value)} placeholder="X-Api-Key" /></details>}
    <div className="actions"><button type="button" className="quiet" onClick={() => onDone()}>Cancel</button><button className="primary" disabled={!ready || busy}>{busy ? byPage ? `Waiting for ${k.name}` : 'Checking' : byPage ? `Sign in to ${k.name}` : 'Check and connect'}</button></div></form>
}

/** Asking goes through GitHub, where the person sees every word before sending it. */
function Request({ onDone }: { onDone: () => void }) {
  const { api, act } = useStore(), [name, setName] = useState(''), [why, setWhy] = useState('')
  const go = () => void act(async () => { await api.openExternal({ url: `https://github.com/blue-souk-coder/test-company-A-app/issues/new?${new URLSearchParams({ title: `Connection request: ${name.trim()}`, body: why.trim() })}` }); onDone() })
  return <form className="stack connect-form" onSubmit={(e) => { e.preventDefault(); go() }}><label>Service<input className="field" autoFocus maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Klaviyo, Shopify, QuickBooks" /></label><label>What you would use it for<input className="field" maxLength={300} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="See how each email campaign did" /></label>
    <p className="help">This opens a GitHub page with your request filled in, and you send it there. The page is public, so leave out anything private. In a hurry? Look under More apps, or connect it yourself under For advanced technical teams.</p><div className="actions"><button type="button" className="quiet" onClick={onDone}>Cancel</button><button className="primary" disabled={!name.trim()}>Open the request</button></div></form>
}

export function Connections({ setup }: { setup?: boolean }) {
  const { s, api, act } = useStore(), [adding, setAdding] = useState<ConnectionKind | 'request' | null>(null), [open, setOpen] = useState<string | null>(null), [placing, setPlacing] = useState<string | null>(null)
  const left = (k: ConnectionKind) => ['api', 'mcp'].includes(k) || !s.connections.some((c) => c.kind === k), offer = (k: ConnectionKind) => <button key={k} type="button" onClick={() => setAdding(k)}><Icon name={SERVICES[k].icon} /><span><strong>{SERVICES[k].name}</strong><small>{SERVICES[k].line}</small></span></button>
  const names = (c: Connection) => (c.workspaces === null ? 'All workspaces' : s.workspaces.filter((w) => c.workspaces!.includes(w.id)).map((w) => w.name).join(', ') || `Only ${named()}`)
  const added = (made?: string) => { setAdding(null); if (made && !setup && s.settings.setupDone && (s.workspaces.length || s.hasKey)) setPlacing(made) }
  if (placing) return <Places {...(placing === 'all' ? {} : { only: placing })} onDone={() => setPlacing(null)} />
  return <div className="stack connections">
    {s.connections.map((c) => <div key={c.id} className="tile"><button type="button" className="tile-top" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)}><span className="paper"><Icon name={SERVICES[c.kind].icon} /></span><span className="grow"><strong>{c.name}</strong><small>{setup ? SERVICES[c.kind].line : names(c)}</small></span><span className={c.ok ? 'light' : 'light off'}>{c.ok ? 'Connected' : 'Connect again'}</span></button>
      {open === c.id && <div className="tile-more">{!setup && <><WhereTo value={c.workspaces} onChange={(workspaces) => void act(() => api.connectionAssign({ id: c.id, workspaces }))} />{s.workspaces.length > 0 && <button type="button" className="secondary left" onClick={() => setPlacing(c.id)}>Recommend where it belongs</button>}</>}{!c.ok && isGoogle(c.kind) && <button type="button" className="secondary left" onClick={() => void act(() => api.connectionGoogle({ kinds: [c.kind as GoogleKind], workspaces: c.workspaces }))}>Sign in with Google again</button>}<button type="button" className="quiet left" onClick={() => void act(() => api.connectionRemove({ id: c.id }))}>Disconnect</button></div>}</div>)}
    {adding === 'request' ? <div className="tile"><div className="tile-top"><span className="paper"><Icon name="plus" /></span><span className="grow"><strong>Request a connection</strong><small>Tell us what is missing</small></span></div><div className="tile-more"><Request onDone={() => setAdding(null)} /></div></div> : adding ? <div className="tile"><div className="tile-top"><span className="paper"><Icon name={isGoogle(adding) ? 'plug' : SERVICES[adding].icon} /></span><span className="grow"><strong>{isGoogle(adding) ? 'Google' : SERVICES[adding].name}</strong><small>{isGoogle(adding) ? 'One sign-in for all of it' : SERVICES[adding].line}</small></span></div><div className="tile-more">{isGoogle(adding) ? <AddGoogle key={adding} first={adding} onDone={added} /> : <Add key={adding} kind={adding} onDone={added} />}</div></div>
      : <><div className="services">{EVERYDAY.filter(left).map(offer)}<button type="button" onClick={() => setAdding('request')}><Icon name="plus" /><span><strong>Request another</strong><small>Do not see yours? Ask for it</small></span></button></div><details className="technical"><summary><Icon name="plus" size={17} />More apps<Icon name="back" size={14} /></summary><div className="services">{MORE.filter(left).map(offer)}</div></details><details className="technical"><summary><Icon name="code" size={17} />For advanced technical teams<Icon name="back" size={14} /></summary><div className="services">{TECHNICAL.filter(left).map(offer)}</div></details></>}
    {!setup && s.connections.length > 0 && <section className="bring"><h3>Bring in your history</h3><p className="help">Every tool is read at once, and what they agree on becomes one set of files for you to look over.</p><BringHistory /></section>}
    <p className="help assure">Connections only read. They cannot send, change or pay for anything. Keys stay in this Mac's Keychain, and what is read is sent to Claude to answer you.</p></div>
}
