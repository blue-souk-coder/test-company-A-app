import { useEffect, useState } from 'react'
import { askFor, readPeople, type Person } from '../../shared/org'
import { SEAT, SEATS, type Seat } from '../../shared/path'
import { Icon } from './Icon'
import { useStore } from './store'

/** Copies a ready message, and says so for a moment. */
export function Copy({ text, children, className = 'secondary', label }: { text: string; children: React.ReactNode; className?: string; label?: string }) {
  const [done, setDone] = useState(false)
  useEffect(() => { if (!done) return; const t = setTimeout(() => setDone(false), 1800); return () => clearTimeout(t) }, [done])
  return <button type="button" className={className} aria-label={label} onClick={() => { void navigator.clipboard.writeText(text); setDone(true) }}>{done ? 'Copied' : children}</button>
}
export type Found = { login: string; name: string; picture: string } | null | undefined
const first = (name: string) => name.trim().split(/\s+/)[0] ?? name
/** Who a GitHub username belongs to. Asked once for each name, and remembered while the window is open. */
const met = new Map<string, Found>()
export function useFound(login: string): Found {
  const { api } = useStore(), k = login.toLowerCase(), [, turn] = useState(0)
  useEffect(() => { if (!k || met.has(k)) return; let on = true; void api.orgPerson({ login }).then((f) => { met.set(k, f); if (on) turn((n) => n + 1) }, () => {}); return () => { on = false } }, [k, api, login])
  return k ? met.get(k) : undefined
}
export const Face = ({ login, name }: { login: string; name: string }) => { const f = useFound(login); return f?.picture ? <img className="face" src={f.picture} alt="" /> : <span className="face" aria-hidden="true">{first(name).charAt(0).toUpperCase()}</span> }

/** One person, to fill in or to change. A username is looked up before it is accepted, so an invitation never goes to a stranger by a typing mistake. */
export function PersonForm({ person, taken, save, onDone, admins = true }: { person?: Person; taken: string[]; save: (p: Person) => void; onDone: () => void; admins?: boolean }) {
  const { api } = useStore(), [p, set] = useState<Person>(person ?? { login: '', name: '', title: '', area: 'operations', admin: false }), [busy, setBusy] = useState(false), [wrong, setWrong] = useState(''), login = p.login.trim().replace(/^@/, '').replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '').replace(/\/$/, '')
  const [seen, setSeen] = useState<Found>(undefined), sure = !login || seen?.login.toLowerCase() === login.toLowerCase()
  const go = async () => {
    if (sure) return save({ ...p, name: p.name.trim(), title: p.title.trim(), login: seen && login ? seen.login : '' })
    if (taken.some((t) => t.toLowerCase() === login.toLowerCase())) return setWrong('That person is already on the list.')
    setBusy(true); setWrong(''); try { const f = await api.orgPerson({ login }); met.set(login.toLowerCase(), f); if (f) setSeen(f); else setWrong('GitHub knows nobody by that username. Check the spelling with them, or leave it empty for now.') } catch (e) { setWrong((e as Error).message) } finally { setBusy(false) }
  }
  return <form className="tile person-form" onSubmit={(e) => { e.preventDefault(); if (p.name.trim() && !busy) void go() }}><div className="tile-more">
    <input className="field" autoFocus maxLength={60} placeholder="Name" aria-label="Name" value={p.name} onChange={(e) => set({ ...p, name: e.target.value.replace(/[<>]/g, '') })} />
    <div className="pair"><input className="field" maxLength={60} placeholder="Title" aria-label="Title" value={p.title} onChange={(e) => set({ ...p, title: e.target.value.replace(/[<>]/g, '') })} /><select className="field" aria-label="Area of work" value={p.area} onChange={(e) => set({ ...p, area: e.target.value as Seat })}>{SEATS.map((k) => <option key={k} value={k}>{SEAT[k]}</option>)}</select></div>
    <input className="field" maxLength={80} spellCheck={false} autoCapitalize="none" placeholder="GitHub username, if you know it" aria-label="GitHub username" value={p.login} onChange={(e) => { set({ ...p, login: e.target.value }); setWrong(''); setSeen(undefined) }} />
    {wrong && <p className="found" role="alert">{wrong}</p>}
    {seen && sure && <div className="is-this" role="status">{seen.picture ? <img className="face" src={seen.picture} alt="" /> : <span className="face" aria-hidden="true">{seen.name.charAt(0).toUpperCase()}</span>}<span><strong>{seen.name}</strong><small>Is this the right person? The invitation goes to this account.</small></span></div>}
    {admins && <label className="tick"><input type="checkbox" checked={p.admin} onChange={(e) => set({ ...p, admin: e.target.checked })} /><span>Administrator. They can invite and remove people, and change how the organization is set up.</span></label>}
    <div className="actions"><button type="button" className="quiet" onClick={onDone}>Cancel</button><button className="primary" disabled={!p.name.trim() || busy}>{busy ? 'Looking' : !sure ? 'Look them up' : login ? 'Yes, that is them' : person ? 'Save' : 'Add without a username'}</button></div></div></form>
}
/** Where the list comes from another file or message. Nothing is sent by it. */
export function PastePeople({ taken, onAdd, onDone }: { taken: Person[]; onAdd: (p: Person[]) => void; onDone: () => void }) {
  const [text, setText] = useState(''), found = readPeople(text).filter((p) => !taken.some((t) => (p.login ? t.login.toLowerCase() === p.login.toLowerCase() : t.name === p.name)))
  return <form className="tile person-form" onSubmit={(e) => { e.preventDefault(); if (found.length) onAdd(found) }}><div className="tile-more"><label>One person on each line<textarea className="field" autoFocus rows={5} maxLength={40_000} value={text} placeholder={'Theo Lind, Operations manager, theo-lind\nPriya Raman, Marketing lead, @priya-raman'} onChange={(e) => setText(e.target.value)} /></label>
    <p className="help">Name, title, area and GitHub username, in any order after the name. You can paste straight from a spreadsheet.</p><div className="actions"><button type="button" className="quiet" onClick={onDone}>Cancel</button><button className="primary" disabled={!found.length}>{found.length ? `Add ${found.length} ${found.length === 1 ? 'person' : 'people'}` : 'Add them'}</button></div></div></form>
}
/** Everybody who will be invited, with what still has to be found out about each. */
export function PeopleList({ people, org, onChange }: { people: Person[]; org: string; onChange: (p: Person[]) => void }) {
  const [form, setForm] = useState<'add' | 'paste' | number | null>(people.length ? null : 'add'), taken = (not?: number) => people.filter((_, i) => i !== not).map((p) => p.login).filter(Boolean)
  return <div className="stack people-list">
    {people.length > 0 && <div className="rows"><div>{people.map((p, i) => form === i ? <PersonForm key={`${i}f`} person={p} taken={taken(i)} onDone={() => setForm(null)} save={(n) => { onChange(people.map((x, j) => (j === i ? n : x))); setForm(null) }} /> : <Row key={p.login || p.name} p={p} org={org} onEdit={() => setForm(i)} onRemove={() => onChange(people.filter((_, j) => j !== i))} />)}</div></div>}
    {form === 'add' ? <><PersonForm taken={taken()} onDone={() => setForm(null)} save={(p) => { onChange([...people, p]); setForm(null) }} />{!people.length && <div className="asides"><button type="button" onClick={() => setForm('paste')}>Paste a list of people</button></div>}</> : form === 'paste' ? <PastePeople taken={people} onDone={() => setForm(null)} onAdd={(p) => { onChange([...people, ...p]); setForm(null) }} />
      : <div className="asides"><button type="button" onClick={() => setForm('add')}>Add a person</button><button type="button" onClick={() => setForm('paste')}>Paste a list of people</button></div>}</div>
}
/** What somebody does, said once when their title and their area are the same word. */
export const does = (p: Pick<Person, 'title' | 'area'>) => (p.title && p.title !== SEAT[p.area] ? `${p.title}, ${SEAT[p.area]}` : SEAT[p.area])
function Row({ p, org, onEdit, onRemove }: { p: Person; org: string; onEdit: () => void; onRemove: () => void }) {
  const f = useFound(p.login), odd = p.login && f === null
  return <div className="set"><Face login={p.login} name={p.name} /><span><strong>{p.name}{p.admin && <em className="mark">Administrator</em>}</strong><small>{does(p)}</small><small className={odd || !p.login ? 'needs' : ''}>{!p.login ? 'GitHub username still needed' : odd ? `GitHub knows nobody called ${p.login}` : f ? `Confirmed on GitHub as ${f.login}` : `Checking ${p.login}`}</small></span>
    <div className="set-do">{!p.login && <Copy text={askFor(org)} className="quiet">Ask {first(p.name)}</Copy>}<button type="button" className="icon-only" aria-label={`Change ${p.name}`} onClick={onEdit}><Icon name="edit" size={17} /></button><button type="button" className="icon-only" aria-label={`Take ${p.name} off the list`} onClick={onRemove}><Icon name="close" size={17} /></button></div></div>
}
