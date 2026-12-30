import { useState } from 'react'
import type { Org } from '../../shared/org'
import type { SharedAsk, SharedItem } from '../../shared/shared'
import { Line, Rows } from './Settings'
import { useStore } from './store'

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase(), list = (all: string[]) => (all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`), first = (n: string) => n.split(' ')[0]!
const day = (at: string) => { const d = new Date(at); return Number.isNaN(d.getTime()) ? 'earlier' : d.toDateString() === new Date().toDateString() ? 'today' : `on ${d.toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}` }

/** Everyone sees this. Somebody may have written themselves into the file, and it gives them nothing. */
export function Doubt() {
  const { doubt } = useStore().s.shared; if (!doubt.length) return null
  return <div className="notice" role="alert"><strong>{list(doubt)} {doubt.length === 1 ? 'is' : 'are'} not an administrator on GitHub</strong><p>The organization file says otherwise, so somebody changed it. It gave nobody any access, because the app asks GitHub instead. An administrator can put it right under People.</p></div>
}
/** The code an administrator may ask for, before saying yes to this computer. */
export function ThisComputer() { const { s } = useStore(); return s.shared.can === 'no' && s.shared.code ? <Line title="This computer’s code" note={<>An administrator may ask for it before sharing something with you.<span className="code-shown">{s.shared.code}</span></>} /> : null }

/** One computer that waits for a yes. A second one of somebody's is a reason to check first. */
function Ask({ a, me }: { a: SharedAsk; me: string }) {
  const { api, act } = useStore(), [busy, setBusy] = useState(false), mine = same(a.login, me), n = a.items.length
  return <div className="notice asks"><strong>{mine ? `You are using another computer. Share ${n === 1 ? a.items[0]!.name : `${n} connections`} with it?` : a.again ? `${a.name} is using a new computer. Share ${n === 1 ? a.items[0]!.name : `${n} connections`} again?` : `${a.name} joined. Share ${n === 1 ? a.items[0]!.name : `${n} connections`}?`}</strong>
    <p>{n > 1 && `${list(a.items.map((i) => i.name))}. `}{a.again ? <>{mine ? 'Check that it is really yours.' : `Call or meet ${first(a.name)} first, because somebody could be using that account.`} The code in Settings, Organization on that computer has to be <span className="code-in">{a.code}</span>.</> : <>Key made {day(a.at)} on {first(a.name)}’s computer. Its code is <span className="code-in">{a.code}</span>.</>}</p>
    <div className="actions"><button type="button" className="primary" disabled={busy} onClick={() => { setBusy(true); void act(() => api.shareApprove({ login: a.login, pub: a.pub, ids: a.items.map((i) => i.id) })).finally(() => setBusy(false)) }}>{busy ? 'Sharing' : a.again ? 'I checked, share' : 'Share'}</button></div></div>
}

/** Every computer that waits for a yes, at the top of the page. */
export function Asks({ me }: { me: string }) { return <>{useStore().s.shared.asks.map((a) => <Ask key={a.pub} a={a} me={me} />)}</> }

/** Who gets one connection. It starts with nobody. */
function Who({ item, id, name, org, me, onDone }: { item?: SharedItem; id: string; name: string; org: Org; me: string; onDone: () => void }) {
  const { s, api, act } = useStore(), [all, setAll] = useState(item?.all ?? false), [to, setTo] = useState<string[]>(item ? item.to : []), [busy, setBusy] = useState(false), here = s.shared.people
  const names = [...org.people.filter((p) => p.login && !same(p.login, me)).map((p) => ({ login: p.login, name: p.name })), ...here.filter((h) => !org.people.some((p) => same(p.login, h.login))).map(({ login, name }) => ({ login, name }))], has = (l: string) => all || to.some((x) => same(x, l))
  const now = here.filter((h) => has(h.login) && h.computers.length), later = names.filter((n) => has(n.login) && !now.some((h) => same(h.login, n.login))), doubted = new Set(s.shared.asks.filter((a) => a.again).map((a) => a.pub)), fresh = now.flatMap((h) => h.computers.filter((c) => !doubted.has(c.pub)).map((c) => ({ ...c, login: h.login, name: h.name }))), several = now.filter((h) => fresh.filter((c) => c.login === h.login).length > 1).map((h) => h.name), gone = item ? item.has.filter((l) => !has(l) && !same(l, me)) : [], file = id === 'google-file'
  const go = () => { setBusy(true); void act(async () => { await api.shareSet({ id, all, to: all ? [] : to, computers: fresh.map(({ login, pub }) => ({ login, pub })) }); onDone() }).finally(() => setBusy(false)) }
  return <div className="tile-more edit-part"><fieldset><legend>Who gets {name}</legend><div className="chips"><button type="button" aria-pressed={all} onClick={() => setAll(!all)}>Everyone</button>{!all && names.map((n) => <button key={n.login} type="button" aria-pressed={has(n.login)} onClick={() => setTo(has(n.login) ? to.filter((x) => !same(x, n.login)) : [...to, n.login])}>{n.name}</button>)}</div></fieldset>
    {file ? <p className="help">This file only tells Google which app is asking. Nobody can read your mail with it.</p> : <p className="help">Whoever gets it can read everything this key can read, and could copy the key. The app only ever reads, but the key itself may allow more, so use a read-only one.</p>}
    {fresh.length > 0 && <ul className="goes">{fresh.map((c) => <li key={c.pub}><strong>{c.name}</strong><span className="code-in">{c.code}</span></li>)}</ul>}
    {several.length > 0 && <p className="help">{list(several)} {several.length === 1 ? 'uses' : 'use'} more than one computer. If that surprises you, check with them first.</p>}
    {later.length > 0 && <p className="help">{list(later.map((n) => n.name))} {later.length === 1 ? 'has' : 'have'} no computer here yet. You are asked once more when {later.length === 1 ? 'one appears' : 'they appear'}.</p>}
    {gone.length > 0 && !file && <p className="help">{list(gone.map((l) => names.find((n) => same(n.login, l))?.name ?? l))} already had this key. Replace it afterwards.</p>}
    <div className="actions">{item && <button type="button" className="quiet left" disabled={busy} onClick={() => { setBusy(true); void act(async () => { await api.shareStop({ id }); onDone() }).finally(() => setBusy(false)) }}>Stop sharing</button>}<button type="button" className="quiet" onClick={onDone}>Cancel</button><button type="button" className="primary" disabled={busy || (!all && !to.length)} onClick={go}>{busy ? 'Sharing' : 'Share'}</button></div></div>
}
function Replace({ item, onDone }: { item: SharedItem; onDone: () => void }) {
  const { api, act } = useStore(), [key, setKey] = useState(''), [busy, setBusy] = useState(false)
  return <form className="tile-more edit-part" onSubmit={(e) => { e.preventDefault(); setBusy(true); void act(async () => { await api.shareReplace({ id: item.id, key: key.trim() }); setKey(''); onDone() }).finally(() => setBusy(false)) }}><ol className="steps"><li>At {item.name}, make a new read-only key.</li><li>Paste it here. It is checked, then goes to the same people by itself.</li><li>Cancel the old key at {item.name}. Until then, it still works for anyone who has it.</li></ol>
    <label>The new key<input className="field" type="password" autoComplete="off" spellCheck={false} autoFocus value={key} onChange={(e) => setKey(e.target.value)} placeholder="Paste it here" /></label><div className="actions"><button type="button" className="quiet" onClick={onDone}>Cancel</button><button className="primary" disabled={busy || !key.trim()}>{busy ? 'Checking' : 'Replace it'}</button></div></form>
}

/** The administrator's part of the Organization page: what is shared, with whom, and what needs a yes. */
export function SharedPart({ org, me }: { org: Org; me: string }) {
  const { s, api, act, show } = useStore(), { items, can, google } = s.shared, [open, setOpen] = useState(''), loose = s.connections.filter((c) => c.keyed && !items.some((i) => i.id === c.id))
  if (can === 'unknown' || can === 'no') return null
  if (can === 'person') return loose.length ? <Rows title="Shared connections"><Line title="Sharing needs a GitHub organization" note="One person’s own account holds this Knowledge Base. There, everyone invited can change what others post, so a key would not be safe." /></Rows> : null
  const called = (l: string) => org.people.find((p) => same(p.login, l))?.name ?? l, toggle = (k: string) => setOpen(open === k ? '' : k)
  const who = (i: SharedItem) => (i.all ? `Everyone${i.not.length ? ` except ${list(i.not.map(called))}` : ''}` : list(i.to.map(called)) || 'Nobody')
  return <Rows title="Shared connections">{google && <Line title="Google sign-in" note="The file that lets your people sign in to Google. Only this computer has it."><button type="button" className="secondary" onClick={() => void act(() => api.shareGoogle())}>Share with everyone</button></Line>}
      {items.map((i) => <div key={i.id} className="who-row"><Line title={i.name} note={<>{i.kind === 'google-file' ? `${who(i)}. Lets them sign in to Google as themselves.` : !i.all && !i.to.length ? 'Nobody has it now.' : `${who(i)}. Shared by ${same(i.by.login, me) ? 'you' : i.by.name}.`}{i.had.length > 0 && <small className="needs">Replace this key. {list(i.had.map(called))} already had it.</small>}</>}>{i.mine && i.kind !== 'google-file' && i.had.length > 0 && <button type="button" className="secondary" aria-expanded={open === `new ${i.id}`} onClick={() => toggle(`new ${i.id}`)}>Replace the key</button>}{i.mine ? <button type="button" className="secondary" aria-label={`Change who gets ${i.name}`} aria-expanded={open === i.id} onClick={() => toggle(i.id)}>Change</button> : <button type="button" className="quiet" aria-label={`Stop sharing ${i.name}`} onClick={() => void act(() => api.shareStop({ id: i.id }))}>Stop sharing</button>}</Line>
        {open === i.id && <Who item={i} id={i.id} name={i.name} org={org} me={me} onDone={() => setOpen('')} />}{open === `new ${i.id}` && <Replace item={i} onDone={() => setOpen('')} />}</div>)}
      {loose.map((c) => <div key={c.id} className="who-row"><Line title={c.name} note="Only you use it."><button type="button" className="secondary" aria-label={`Share ${c.name}`} aria-expanded={open === c.id} onClick={() => toggle(c.id)}>Share</button></Line>{open === c.id && <Who id={c.id} name={c.name} org={org} me={me} onDone={() => setOpen('')} />}</div>)}
      <Line title="Connect something to share" note="Services that work with a key. Personal sign-ins, such as email, are never shared."><button type="button" className="secondary" onClick={() => show({ kind: 'settings', at: 'connections' })}>Open Connections</button></Line></Rows>
}
