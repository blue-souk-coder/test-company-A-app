import { useState } from 'react'
import { CREW, CREWS, SEAT, SEATS, type Path } from '../../shared/path'
import { Icon } from './Icon'

/** Two ways to arrive. The rest of setup, the workspaces and the Chief of Staff follow from this one answer. */
export function Who({ path, onDone, children }: { path: Path; onDone: (p: Path) => void; children: React.ReactNode }) {
  const [kind, setKind] = useState(path.kind), [part, setPart] = useState<string | null>(path.kind === 'owner' ? path.crew : path.kind === 'team' ? path.seat : null)
  const pick = (k: 'owner' | 'team') => { if (k !== kind) { setKind(k); setPart(k === path.kind ? (k === 'owner' ? path.crew : path.seat) : null) } }
  const choices = (kind === 'owner' ? CREWS.map((k) => [k, CREW[k]]) : SEATS.map((k) => [k, SEAT[k]])) as [string, string][]
  return <form className="stack who-for" onSubmit={(e) => { e.preventDefault(); if (kind && part) onDone(kind === 'owner' ? { ...path, kind, crew: part as Path['crew'] } : { ...path, kind, seat: part as Path['seat'] }) }}>{children}
    <div className="paths" role="group" aria-label="What brings you here"><button type="button" aria-pressed={kind === 'owner'} onClick={() => pick('owner')}><Icon name="shop" size={24} /><strong>I’m taking over a business</strong><small>I bought it, inherited it, or I’m stepping in to run it.</small></button>
      <button type="button" aria-pressed={kind === 'team'} onClick={() => pick('team')}><Icon name="globe" size={24} /><strong>I’m part of an asynchronous start-up</strong><small>We work in different places, at different hours.</small></button></div>
    {kind && <div key={kind} className="who-part"><p id="who-part">{kind === 'owner' ? 'Who will be using it?' : 'What do you look after?'}</p><div className="who-choices" role="group" aria-labelledby="who-part">{choices.map(([k, label]) => <button key={k} type="button" aria-pressed={part === k} onClick={() => setPart(k)}>{label}</button>)}</div></div>}
    <button className="primary big full" disabled={!kind || !part}>Continue</button></form>
}
