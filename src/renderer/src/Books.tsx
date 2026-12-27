import { useRef, useState, type ReactNode } from 'react'
import type { Book } from '../../shared/types'
import { Icon } from './Icon'
import { useStore } from './store'

export const ACCEPT = '.xlsx,.xlsm,.xls,.numbers,.csv,.tsv,.ofx,.qfx,.qbo,.qif,.iif,.pdf,.docx,.doc,.rtf,.odt,.txt,.md,.html,.vtt,.srt'
export const asData = (f: File) => { if (f.size > 10 * 1024 * 1024) throw new Error(`${f.name} is too large. The limit is 10 MB.`); return new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.onerror = () => no(new Error(`${f.name} could not be read`)); r.readAsDataURL(f) }) }
/** Takes in files, from a button or dropped on it. They wait on this Mac until the person starts on one. */
export function Bring({ className, children, onAdded }: { className?: string; children: (reading: boolean) => ReactNode; onAdded?: () => void }) {
  const { api, act } = useStore(), pick = useRef<HTMLInputElement>(null), [reading, setReading] = useState(false), [over, setOver] = useState(false)
  const add = async (list: FileList) => { const files = [...list]; setReading(true); let n = 0; for (const f of files) if (await act(async () => api.bookAdd({ name: f.name, data: await asData(f) }))) n++; setReading(false); if (n) onAdded?.() }
  return <><input ref={pick} type="file" hidden multiple accept={ACCEPT} aria-label="Choose a file to bring" onChange={(e) => { if (e.target.files?.length) void add(e.target.files); e.target.value = '' }} />
    <button type="button" className={`${className ?? ''}${over ? ' over' : ''}`} disabled={reading} onClick={() => pick.current!.click()} onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true) } }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files.length) void add(e.dataTransfer.files) }}>{children(reading)}</button></>
}
/** One file, what it holds, and what could be made of it. In setup the choice waits. Anywhere else it begins at once. */
export function BookTile({ b, later }: { b: Book; later?: boolean }) {
  const { api, act, open, s } = useStore(), [going, setGoing] = useState(false)
  const choose = (n: number) => { if (later) return void act(() => api.bookPick({ id: b.id, offer: b.picked === n ? null : n })); setGoing(true); void act(async () => open((await api.bookStart({ id: b.id, offer: n })).id)).finally(() => setGoing(false)) }
  return <section className="tile book" aria-label={b.name}><div className="tile-top"><span className="paper"><Icon name="file" /></span><span className="grow"><strong>{b.name}</strong><small>{b.about}</small></span><button type="button" className="icon" aria-label={`Let ${b.name} go`} title="Let it go" onClick={() => void act(() => api.bookRemove({ id: b.id }))}><Icon name="close" size={15} /></button></div>
    <div className="tile-more"><p className="help">{later ? 'What would help most? Your choice will be waiting on your home screen.' : 'What would help most?'}</p><div className="offers">{b.offers.map((o, n) => <button key={o.title} type="button" className="offer" aria-pressed={later ? b.picked === n : undefined} disabled={going || (!later && !s.hasKey)} onClick={() => choose(n)}><span className="grow"><strong>{o.title}</strong><small>{o.why}</small></span>{later ? <span className="tickmark"><Icon name="check" size={14} /></span> : <span className="hint">Start</span>}</button>)}</div></div></section>
}
/** On the home screen: the files that wait, each with the choice made in setup first. */
export function HomeBooks() {
  const { s, api, act, open, phone } = useStore(), [going, setGoing] = useState(false); if (phone || !s.hasKey || !s.books.length) return null
  const start = (b: Book, n: number) => { setGoing(true); void act(async () => open((await api.bookStart({ id: b.id, offer: n })).id)).finally(() => setGoing(false)) }
  return <>{s.books.slice(0, 2).map((b) => <section key={b.id} className="recent begin" aria-label={b.name}><h2>{b.name}<button className="clear" onClick={() => void act(() => api.bookRemove({ id: b.id }))}>Clear</button></h2><div>{b.offers.map((o, n) => [o, n] as const).sort((x, y) => Number(y[1] === b.picked) - Number(x[1] === b.picked)).slice(0, b.picked === null ? 3 : 1).map(([o, n]) => <button key={n} disabled={going} onClick={() => start(b, n)}><Icon name="file" size={18} /><span className="grow"><strong>{o.title}</strong><small>{o.why}</small></span><span className="hint">Start</span></button>)}</div></section>)}</>
}
