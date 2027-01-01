import { useState } from 'react'
import { fromId, tidy } from '../../shared/orgid'
import { CREW, CREWS, SEAT, SEATS, type Path } from '../../shared/path'
import { Icon, type IconName } from './Icon'
import { Agree } from './Papers'
import { Copy } from './People'

/** Asked of a member. The ID is all they need, and someone without it gets the words to ask for it. */
export function HasId({ id, onId, children }: { id: string; onId: (id: string) => void; children: React.ReactNode }) {
  const [typed, setTyped] = useState(id), [wrong, setWrong] = useState(false), [none, setNone] = useState(false)
  return <form className="stack" onSubmit={(e) => { e.preventDefault(); if (fromId(typed)) onId(tidy(typed)); else setWrong(true) }}>{children}
    <input className="field code-field" autoFocus spellCheck={false} autoCapitalize="characters" maxLength={24} placeholder="FERN-14SC-0PJ6" aria-label="Organization ID" value={typed} onChange={(e) => { setTyped(e.target.value); setWrong(false) }} />
    {wrong && <p className="found" role="alert">That ID is not quite right. Check each letter and number with the person who gave it to you.</p>}
    <button className="primary big full" disabled={!typed.trim()}>Continue</button>{none ? <div className="no-id"><p className="message">{ASK}</p><Copy text={ASK} className="secondary full">Copy the message</Copy></div> : <button type="button" className="secondary full" onClick={() => setNone(true)}>I don’t have it yet</button>}</form>
}

const ASK = 'Hi, could you send me the Organization ID for our Knowledge Base? You will find it in Settings, under Organization.'
type Kind = Path['kind'] | 'member'
const KINDS: [Exclude<Kind, ''>, IconName, string, string][] = [
  ['solo', 'edit', 'I work for myself', 'One person, no team.'],
  ['owner', 'shop', 'I own a business', 'I run it, I’m buying it, or I’m taking it over.'],
  ['team', 'people', 'I’m the administrator for an organization', 'The full setup. You do it once, for everyone.'],
  ['member', 'chats', 'I’m a member of an organization', 'The short way in. Your administrator did the rest.']
]
const partOf = (p: Path) => (p.kind === 'owner' ? p.crew : p.kind === 'team' ? p.seat : null)
/** How this person will use it. The rest of setup, the workspaces and the assistant follow from the answer. Someone joining is only asked for their part. */
export function Who({ path, joining, onDone, onMember, children }: { path: Path; joining?: boolean; onMember: () => void; onDone: (p: Path) => void; children: React.ReactNode }) {
  const first: Kind = joining ? 'team' : path.kind, [kind, setKind] = useState<Kind>(first), [part, setPart] = useState<string | null>(first === path.kind ? partOf(path) : null)
  const pick = (k: typeof kind) => { if (k !== kind) { setKind(k); setPart(k === path.kind ? partOf(path) : null) } }
  const choices = (kind === 'owner' ? CREWS.map((k) => [k, CREW[k]]) : SEATS.map((k) => [k, SEAT[k]])) as [string, string][], ready = kind === 'solo' || kind === 'member' || (!!kind && !!part)
  const done = () => { const { runs: _, ...rest } = path; if (kind === 'member') onMember(); else if (kind === 'solo') onDone({ ...rest, kind }); else if (kind === 'owner') onDone({ ...path, kind, crew: part as Path['crew'] }); else if (kind) onDone({ ...rest, kind, seat: part as Path['seat'] }) }
  return <form className="stack who-for" onSubmit={(e) => { e.preventDefault(); if (ready) done() }}>{children}
    {!joining && <div className="paths four" role="group" aria-label="How will you use it?">{KINDS.map(([k, icon, title, line]) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => pick(k)}><Icon name={icon} size={24} /><strong>{title}</strong><small>{line}</small></button>)}</div>}
    {(kind === 'owner' || kind === 'team') && <div key={kind} className="who-part">{!joining && <p id="who-part">{kind === 'owner' ? 'Who will be using it?' : 'What do you look after?'}</p>}<div className="who-choices" role="group" {...(joining ? { 'aria-label': 'What do you look after?' } : { 'aria-labelledby': 'who-part' })}>{choices.map(([k, label]) => <button key={k} type="button" aria-pressed={part === k} onClick={() => setPart(k)}>{label}</button>)}</div></div>}
    <button className="primary big full" disabled={!ready}>Continue</button>{!joining && <Agree />}</form>
}

/** Asked of an owner, and answered with one tap: nobody is assumed to be new to the business. */
export function IsNew({ path, told, onDone, children }: { path: Path; told: boolean; onDone: (runs: boolean) => void; children: React.ReactNode }) {
  const [over, runs] = path.crew === 'helper' ? ['The owner is taking it over', 'The owner already runs it'] : ['I\u2019m taking it over', 'I already run it']
  return <div className="stack who-for">{children}<div className="paths" role="group" aria-label="Is the business new to you?">{([[false, 'history', over, 'What came with it still has to be found and checked.'], [true, 'shop', runs, 'How it works is known, and should be written down.']] as const).map(([k, icon, title, line]) => <button key={title} type="button" aria-pressed={told && !!path.runs === k} onClick={() => onDone(k)}><Icon name={icon} size={24} /><strong>{title}</strong><small>{line}</small></button>)}</div></div>
}
