import { useState } from 'react'
import { BACKS, FACE, type Face, type Look } from '../../shared/types'
import { inWords, PARTS, PEOPLE, SKIN, surprise, TONE } from './Portrait'
import { COLORS, NAMES, PERSONAL, Seal } from './Seal'

const TABS = { people: 'People', face: 'Face', hair: 'Hair', extras: 'Accessories', back: 'Background' } as const
/** What each tab holds. One of these shows at a time, so there is never more than one thing to choose. */
const GROUPS = { people: [], face: ['Skin tone', 'Gender', 'Beard'], hair: ['Style', 'Color'], extras: ['Hats', 'Clothes', 'Details'], back: [] } as const
type Tab = keyof typeof TABS
/** Makes the Chief of Staff look like someone. Only this person sees it. */
export function PersonPicker({ look, onPick }: { look: Look; onPick: (l: Look) => void }) {
  const [tab, setTab] = useState<Tab>('people'), [part, setPart] = useState(0), [mark, setMark] = useState(!look.face), f = look.face ?? PEOPLE[0]!, group: string = GROUPS[tab][part] ?? tab
  const set = (p: Partial<Face>) => onPick({ ...look, face: { ...f, ...p } }), open = (t: Tab) => { setTab(t); setPart(0) }
  const row = <K extends 'hair' | 'beard' | 'hat' | 'wear'>(key: K) => <div className="picks">{(FACE[key] as unknown as readonly Face[K][]).map((v) => <button key={v} type="button" title={(PARTS[key] as Record<string, string>)[v]} aria-label={v === 'none' ? `No ${key}` : (PARTS[key] as Record<string, string>)[v]} aria-pressed={f[key] === v} onClick={() => set({ [key]: v } as Partial<Face>)}><Seal look={{ ...look, face: { ...f, [key]: v } }} size={66} /></button>)}</div>
  const dots = (key: 'skin' | 'tone', list: [string, string, ...string[]][]) => <div className="picks">{list.map(([name, color], i) => <button key={name} type="button" title={name} aria-label={`${name} ${key === 'skin' ? 'skin' : 'hair'}`} aria-pressed={f[key] === i} onClick={() => set({ [key]: i })}><span className="dot" style={{ background: color }} /></button>)}</div>
  if (mark) return <div className="look person"><div className="choices"><div className="picks">{PERSONAL.map((symbol) => <button key={symbol} type="button" title={NAMES[symbol]} aria-label={NAMES[symbol]} aria-pressed={!look.face && look.symbol === symbol} onClick={() => onPick({ stone: look.stone, symbol })}><Seal look={{ stone: look.stone, symbol }} size={44} /></button>)}</div></div><button type="button" className="instead" onClick={() => setMark(false)}>Use a person instead</button></div>
  return <div className="look person"><div className="tabs" role="tablist" aria-label="What to change">{(Object.keys(TABS) as Tab[]).map((k) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => open(k)}>{TABS[k]}</button>)}</div>
    <div className="choices" key={group}>
      {GROUPS[tab].length > 0 && <div className="groups" role="group" aria-label={TABS[tab]}>{GROUPS[tab].map((g, i) => <button key={g} type="button" aria-pressed={part === i} onClick={() => setPart(i)}>{g}</button>)}</div>}
      {group === 'people' && <><div className="picks four">{PEOPLE.map((p, i) => <button key={i} type="button" aria-label={inWords(p)} aria-pressed={JSON.stringify(p) === JSON.stringify(look.face)} onClick={() => onPick({ ...look, face: p })}><Seal look={{ ...look, face: p }} size={66} /></button>)}</div><button type="button" className="word" onClick={() => onPick({ ...look, face: surprise() })}>Surprise me</button></>}
      {group === 'Skin tone' && dots('skin', SKIN)}
      {group === 'Gender' && <div className="chips">{FACE.build.map((b) => <button key={b} type="button" aria-label={`Gender ${b}: ${b === 1 ? 'broader shoulders and a stronger brow' : 'narrower shoulders and a softer brow'}`} aria-pressed={f.build === b} onClick={() => set({ build: b })}>Gender {b}</button>)}</div>}
      {group === 'Beard' && row('beard')}
      {group === 'Style' && row('hair')}
      {group === 'Color' && dots('tone', TONE)}
      {group === 'Hats' && row('hat')}
      {group === 'Clothes' && row('wear')}
      {group === 'Details' && <div className="chips">{FACE.extras.map((x) => { const on = f.extras.includes(x); return <button key={x} type="button" aria-pressed={on} onClick={() => set({ extras: on ? f.extras.filter((y) => y !== x) : [...f.extras.filter((y) => !(x === 'glasses' && y === 'shades') && !(x === 'shades' && y === 'glasses')), x] })}>{PARTS.extras[x]}</button> })}</div>}
      {group === 'back' && <div className="picks">{BACKS.map((stone) => <button key={stone} type="button" title={COLORS[stone][0]} aria-label={`${COLORS[stone][0]} background`} aria-pressed={look.stone === stone} onClick={() => onPick({ ...look, stone })}><Seal look={{ ...look, stone }} size={66} /></button>)}</div>}
    </div>
    <button type="button" className="instead" onClick={() => setMark(true)}>Use a symbol instead</button></div>
}
