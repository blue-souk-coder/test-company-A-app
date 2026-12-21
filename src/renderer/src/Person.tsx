import { useState } from 'react'
import { FACE, STONES, type Face, type Look } from '../../shared/types'
import { PARTS, PEOPLE, SKIN, surprise, TONE } from './Portrait'
import { COLORS, NAMES, PERSONAL, Seal } from './Seal'

const TABS = { people: 'People', face: 'Face', hair: 'Hair', extras: 'Accessories', back: 'Background', mark: 'Symbol instead' } as const
/** Makes the Chief of Staff look like someone. Only this person sees it. */
export function PersonPicker({ look, onPick }: { look: Look; onPick: (l: Look) => void }) {
  const [tab, setTab] = useState<keyof typeof TABS>(look.face ? 'people' : 'mark'), f = look.face ?? PEOPLE[0]!
  const set = (p: Partial<Face>) => onPick({ ...look, face: { ...f, ...p } })
  const row = <K extends 'hair' | 'beard' | 'hat' | 'wear'>(title: string, key: K) => <fieldset><legend>{title}</legend><div className="picks">{(FACE[key] as unknown as readonly Face[K][]).map((v) => <button key={v} type="button" title={(PARTS[key] as Record<string, string>)[v]} aria-label={(PARTS[key] as Record<string, string>)[v]} aria-pressed={f[key] === v} onClick={() => set({ [key]: v } as Partial<Face>)}><Seal look={{ ...look, face: { ...f, [key]: v } }} size={58} /></button>)}</div></fieldset>
  const dots = (title: string, key: 'skin' | 'tone', list: [string, string, ...string[]][]) => <fieldset><legend>{title}</legend><div className="picks">{list.map(([name, color], i) => <button key={name} type="button" title={name} aria-label={name} aria-pressed={f[key] === i} onClick={() => set({ [key]: i })}><span className="dot" style={{ background: color }} /></button>)}</div></fieldset>
  return <div className="look person"><div className="tabs" role="tablist">{Object.entries(TABS).map(([k, t]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k as keyof typeof TABS)}>{t}</button>)}</div>
    {tab === 'people' && <fieldset><legend>Start from someone, then change anything</legend><div className="picks">{PEOPLE.map((p, i) => <button key={i} type="button" aria-label={`Person ${i + 1}`} aria-pressed={JSON.stringify(p) === JSON.stringify(look.face)} onClick={() => onPick({ ...look, face: p })}><Seal look={{ ...look, face: p }} size={58} /></button>)}<button type="button" className="word" onClick={() => onPick({ ...look, face: surprise() })}>Surprise me</button></div></fieldset>}
    {tab === 'face' && <><fieldset><legend>Gender</legend><div className="seg">{FACE.build.map((b) => <button key={b} type="button" aria-pressed={f.build === b} onClick={() => set({ build: b })}>Gender {b}</button>)}</div></fieldset>{dots('Skin tone', 'skin', SKIN)}{row('Beard', 'beard')}</>}
    {tab === 'hair' && <>{row('Hair', 'hair')}{dots('Hair color', 'tone', TONE)}</>}
    {tab === 'extras' && <>{row('Hat', 'hat')}{row('Clothes', 'wear')}<fieldset><legend>Details</legend><div className="chips">{FACE.extras.map((x) => { const on = f.extras.includes(x); return <button key={x} type="button" aria-pressed={on} onClick={() => set({ extras: on ? f.extras.filter((y) => y !== x) : [...f.extras.filter((y) => !(x === 'glasses' && y === 'shades') && !(x === 'shades' && y === 'glasses')), x] })}>{PARTS.extras[x]}</button> })}</div></fieldset></>}
    {tab === 'back' && <fieldset><legend>Background color</legend><div className="picks">{STONES.map((stone) => <button key={stone} type="button" title={COLORS[stone][0]} aria-label={COLORS[stone][0]} aria-pressed={look.stone === stone} onClick={() => onPick({ ...look, stone })}><Seal look={{ ...look, stone }} size={58} /></button>)}</div></fieldset>}
    {tab === 'mark' && <fieldset><legend>Use a symbol instead of a person</legend><div className="picks">{PERSONAL.map((symbol) => <button key={symbol} type="button" title={NAMES[symbol]} aria-label={NAMES[symbol]} aria-pressed={!look.face && look.symbol === symbol} onClick={() => onPick({ stone: look.stone, symbol })}><Seal look={{ stone: look.stone, symbol }} size={40} /></button>)}</div></fieldset>}</div>
}
