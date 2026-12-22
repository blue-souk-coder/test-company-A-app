import { useState } from 'react'
import type { Connection, ConnectionKind } from '../../shared/types'
import { Icon, type IconName } from './Icon'
import { Places } from './Places'
import { useStore } from './store'

type Kind = { name: string; icon: IconName; line: string; help: string; link?: string; key?: string; url?: string }
export const SERVICES: Record<ConnectionKind, Kind> = {
  google: { name: 'Google Workspace', icon: 'mail', line: 'Gmail, Drive, Calendar and notes', key: 'Client secret', link: 'https://console.cloud.google.com/auth/clients', help: 'Your company makes a "Desktop app" client once in Google Cloud, with the Gmail, Drive and Calendar APIs turned on. You then sign in on Google\'s own page. While Google lists your app as "Testing", it asks you to sign in again every 7 days.' },
  mercury: { name: 'Mercury', icon: 'bank', line: 'Balances and transactions', key: 'Read-only API token', link: 'https://app.mercury.com/settings/tokens', help: 'In Mercury, create a token and choose Read Only. A read-only token cannot move money.' },
  supabase: { name: 'Supabase', icon: 'layers', line: 'Tables in your database', key: 'API key', url: 'https://yourproject.supabase.co', link: 'https://supabase.com/dashboard/project/_/settings/api-keys', help: 'Use the publishable key if your tables allow reading with it. A secret key can read everything, so use it only if you need to.' },
  github: { name: 'GitHub', icon: 'branch', line: 'Projects, issues and recent work', help: 'Uses the GitHub sign-in this Mac already has. Nothing to paste.' },
  mcp: { name: 'MCP server', icon: 'plug', line: 'A service with an MCP address', key: 'Access token, if it needs one', url: 'https://', help: 'Only tools the server marks as read-only can be used. Servers that need a browser sign-in are not supported yet.' },
  api: { name: 'Custom API', icon: 'code', line: 'Your own service', key: 'API key, if it needs one', url: 'https://api.example.com/v1', help: 'Paste the address every request starts with. The app only ever reads from it.' }
}

/** What most people use, and what needs someone comfortable with keys and addresses. */
const EVERYDAY: ConnectionKind[] = ['google', 'mercury', 'github'], TECHNICAL: ConnectionKind[] = ['supabase', 'mcp', 'api']
export function WhereTo({ value, onChange }: { value: string[] | null; onChange: (w: string[] | null) => void }) {
  const { s, show } = useStore()
  return <fieldset><legend>Which workspaces can use it</legend><div className="chips"><button type="button" aria-pressed={value === null} onClick={() => onChange(null)}>All of them</button>{s.workspaces.map((w) => { const on = value?.includes(w.id) ?? false; return <button key={w.id} type="button" aria-pressed={on} onClick={() => onChange(on ? value!.filter((x) => x !== w.id) : [...(value ?? []), w.id])}>{w.name}</button> })}{s.settings.setupDone && <button type="button" onClick={() => show({ kind: 'builder' })}><Icon name="plus" size={14} />New workspace</button>}</div><p className="help">Your Chief of Staff can always use it.</p></fieldset>
}

function Add({ kind, onDone }: { kind: ConnectionKind; onDone: (made?: string) => void }) {
  const { api, act, s } = useStore(), k = SERVICES[kind], [name, setName] = useState(k.name), [url, setUrl] = useState(''), [key, setKey] = useState(''), [client, setClient] = useState(''), [header, setHeader] = useState(''), [busy, setBusy] = useState(false)
  const ready = name.trim() && (!k.url || url.trim()) && (!['google', 'mercury', 'supabase'].includes(kind) || key.trim()) && (kind !== 'google' || client.trim())
  return <form className="stack connect-form" onSubmit={(e) => { e.preventDefault(); setBusy(true); void act(async () => { const c = await api.connectionAdd({ kind, name: name.trim(), workspaces: null, ...(url.trim() ? { url: url.trim() } : {}), ...(key.trim() ? { key: key.trim() } : {}), ...(client.trim() ? { client: client.trim() } : {}), ...(header.trim() ? { header: header.trim() } : {}) }); setKey(''); onDone(c.id) }).finally(() => setBusy(false)) }}>
    <p className="help">{k.help} {k.link && <button type="button" className="source" onClick={() => void act(() => api.openExternal({ url: k.link! }))}>Open that page</button>}</p>
    {(kind === 'api' || kind === 'mcp') && <label>Name<input className="field" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /></label>}
    {k.url && <label>Address<input className="field" spellCheck={false} value={url} onChange={(e) => setUrl(e.target.value)} placeholder={k.url} /></label>}
    {kind === 'google' && <label>Client ID<input className="field" spellCheck={false} value={client} onChange={(e) => setClient(e.target.value)} placeholder="Ends in .apps.googleusercontent.com" /></label>}
    {k.key && <label>{k.key}<input className="field" type="password" autoComplete="off" spellCheck={false} value={key} onChange={(e) => setKey(e.target.value)} placeholder="Paste it here" /></label>}
    {kind === 'api' && <details className="tech"><summary>The key goes in a special header</summary><input className="field" aria-label="Header name" spellCheck={false} value={header} onChange={(e) => setHeader(e.target.value)} placeholder="X-Api-Key" /></details>}
    <div className="actions"><button type="button" className="quiet" onClick={() => onDone()}>Cancel</button><button className="primary" disabled={!ready || busy}>{busy ? kind === 'google' ? 'Waiting for Google' : 'Checking' : kind === 'google' ? 'Sign in with Google' : 'Check and connect'}</button></div></form>
}

export const SPANS = [[6, '6 months'], [12, '12 months'], [24, '24 months'], [0, 'All time']] as const
/** Only started by a person, and it ends in a draft they approve. */
export function BringHistory({ c }: { c: Connection }) {
  const { s, api, act, open } = useStore(), [months, setMonths] = useState<0 | 6 | 12 | 24>(6), [sure, setSure] = useState(false), [busy, setBusy] = useState(false)
  return <div className="stack"><div className="seg">{SPANS.map(([m, t]) => <button key={m} type="button" aria-pressed={months === m} onClick={() => setMonths(m)}>{t}</button>)}</div>
    {s.isPublic !== false && <label className="tick"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} /><span>{s.isPublic ? 'Anyone on the internet can read this Knowledge Base. I understand that what I approve becomes public.' : 'I could not confirm this Knowledge Base is private. I understand that what I approve could be public.'}</span></label>}
    <p className="help">Your Chief of Staff reads it and drafts summary files for you to approve. Longer periods use more of your Claude budget, and may take several rounds.</p>
    <button type="button" className="secondary" disabled={!s.hasKey || busy || (s.isPublic !== false && !sure)} onClick={() => { setBusy(true); void act(async () => { const chat = await api.bringHistory({ id: c.id, months, publicOk: sure }); open(chat.id) }).finally(() => setBusy(false)) }}>{busy ? 'Starting' : 'Bring it in'}</button></div>
}

/** Asking goes through GitHub, where the person sees every word before sending it. */
function Request({ onDone }: { onDone: () => void }) {
  const { api, act } = useStore(), [name, setName] = useState(''), [why, setWhy] = useState('')
  const go = () => void act(async () => { await api.openExternal({ url: `https://github.com/blue-souk-coder/test-company-A-app/issues/new?${new URLSearchParams({ title: `Connection request: ${name.trim()}`, body: why.trim() })}` }); onDone() })
  return <form className="stack connect-form" onSubmit={(e) => { e.preventDefault(); go() }}><label>Service<input className="field" autoFocus maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Klaviyo, Shopify, QuickBooks" /></label><label>What you would use it for<input className="field" maxLength={300} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="See how each email campaign did" /></label>
    <p className="help">This opens a GitHub page with your request filled in, and you send it there. The page is public, so leave out anything private. In a hurry? If the service has an API or an MCP address, you can connect it yourself, under For advanced technical teams.</p><div className="actions"><button type="button" className="quiet" onClick={onDone}>Cancel</button><button className="primary" disabled={!name.trim()}>Open the request</button></div></form>
}

export function Connections({ setup }: { setup?: boolean }) {
  const { s, api, act } = useStore(), [adding, setAdding] = useState<ConnectionKind | 'request' | null>(null), [open, setOpen] = useState<string | null>(null), [placing, setPlacing] = useState<string | null>(null)
  const left = (k: ConnectionKind) => ['api', 'mcp'].includes(k) || !s.connections.some((c) => c.kind === k), offer = (k: ConnectionKind) => <button key={k} type="button" onClick={() => setAdding(k)}><Icon name={SERVICES[k].icon} /><span><strong>{SERVICES[k].name}</strong><small>{SERVICES[k].line}</small></span></button>
  const names = (c: Connection) => (c.workspaces === null ? 'All workspaces' : s.workspaces.filter((w) => c.workspaces!.includes(w.id)).map((w) => w.name).join(', ') || 'Chief of Staff only')
  if (placing) return <Places only={placing} onDone={() => setPlacing(null)} />
  return <div className="stack connections">
    {s.connections.map((c) => <div key={c.id} className="tile"><button type="button" className="tile-top" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)}><span className="paper"><Icon name={SERVICES[c.kind].icon} /></span><span className="grow"><strong>{c.name}</strong><small>{setup ? SERVICES[c.kind].line : names(c)}</small></span><span className={c.ok ? 'light' : 'light off'}>{c.ok ? 'Connected' : 'Check the key'}</span></button>
      {open === c.id && <div className="tile-more">{!setup && <><WhereTo value={c.workspaces} onChange={(workspaces) => void act(() => api.connectionAssign({ id: c.id, workspaces }))} />{s.workspaces.length > 0 && <button type="button" className="secondary left" onClick={() => setPlacing(c.id)}>Recommend where it belongs</button>}<h4>Bring in the past</h4><BringHistory c={c} /></>}<button type="button" className="quiet left" onClick={() => void act(() => api.connectionRemove({ id: c.id }))}>Disconnect</button></div>}</div>)}
    {adding === 'request' ? <div className="tile"><div className="tile-top"><span className="paper"><Icon name="plus" /></span><span className="grow"><strong>Request a connection</strong><small>Tell us what is missing</small></span></div><div className="tile-more"><Request onDone={() => setAdding(null)} /></div></div> : adding ? <div className="tile"><div className="tile-top"><span className="paper"><Icon name={SERVICES[adding].icon} /></span><span className="grow"><strong>{SERVICES[adding].name}</strong><small>{SERVICES[adding].line}</small></span></div><div className="tile-more"><Add key={adding} kind={adding} onDone={(made) => { setAdding(null); if (made && !setup && s.settings.setupDone && (s.workspaces.length || s.hasKey)) setPlacing(made) }} /></div></div>
      : <><div className="services">{EVERYDAY.filter(left).map(offer)}<button type="button" onClick={() => setAdding('request')}><Icon name="plus" /><span><strong>Request another</strong><small>Do not see yours? Ask for it</small></span></button></div><details className="technical"><summary><Icon name="code" size={17} />For advanced technical teams<Icon name="back" size={14} /></summary><div className="services">{TECHNICAL.filter(left).map(offer)}</div></details></>}
    <p className="help assure">Connections only read. They cannot send, change or pay for anything. Keys stay in this Mac's Keychain, and what is read is sent to Claude to answer you.</p></div>
}
