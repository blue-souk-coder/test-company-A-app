import { useEffect, useRef, useState } from 'react'
import { versionName } from '../../shared/care'
import { PC } from '../../shared/computer'
import { NEWS } from './AppCare'
import { flat } from './Intro'
import { useStore } from './store'
import { house } from './Brand'
import { coast } from './terrain'

/** The first thing on screen each time the app is opened: what is new, whether an update is waiting, and the way in. Nobody ever has to wait for it. */
export function Launcher() {
  const { s, api, act } = useStore(), care = s.care!, u = care.update, land = useRef<HTMLCanvasElement>(null), sky = useRef<HTMLCanvasElement>(null), over = useRef<HTMLCanvasElement>(null), [leaving, setLeaving] = useState(false), [busy, setBusy] = useState(false), /** The outline waits for somebody who moves by keyboard. */ [keys, setKeys] = useState(false), [news, setNews] = useState(false), box = useRef<HTMLDivElement>(null)
  const home = s.settings.setupDone ? house(s) : null, gone = useRef(false); gone.current = leaving // While the window grows, the picture only fades
  // The last picture of the opening, drawn once. It stands still, so it costs nothing while it waits
  useEffect(() => { const paint = coast(land.current!, sky.current!, over.current!) ?? flat(sky.current!), draw = () => { if (!gone.current) paint(14) }; draw(); addEventListener('resize', draw); return () => removeEventListener('resize', draw) }, [])
  useEffect(() => { if (!news) return; const away = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node) && !(e.target as HTMLElement).closest?.('[aria-expanded]')) setNews(false) }; addEventListener('pointerdown', away); addEventListener('keydown', away); return () => { removeEventListener('pointerdown', away); removeEventListener('keydown', away) } }, [news])
  const go = () => { if (leaving) return; setLeaving(true); setTimeout(() => void act(() => api.launcherLeave()).finally(() => setLeaving(false)), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 280) }
  const next = versionName(u.version), coming = (u.state === 'getting' || u.state === 'ready') && u.notes.length > 0
  const [says, more] = !u.on ? ['This is a test copy', 'New versions come as a file to install.'] : u.state === 'ready' ? [`${next} is ready`, 'The app closes and opens again by itself.'] : u.state === 'getting' ? [`Getting ${next}, ${u.done}%`, 'You can open the app meanwhile.'] : u.wrong ? ['No update this time', u.wrong]
    : u.state === 'looking' ? ['Looking for a new version', ''] : u.missed ? ['I could not look for a new version', `Everything on this ${PC} works as usual.`] : u.looked ? ['You have the newest version', ''] : u.auto ? ['Looking for a new version', ''] : ['Updates by themselves are off', '']
  return <main className={`intro doorway${leaving ? ' leaving' : ''}${keys ? '' : ' still'}`} onKeyDown={(e) => { if (e.key === 'Tab') setKeys(true) }}><div className="intro-drag" /><canvas ref={sky} aria-hidden="true" /><canvas ref={land} aria-hidden="true" /><canvas ref={over} aria-hidden="true" />
    <header>{home && <strong className="door-home">{home.name}</strong>}<h1>Knowledge Base</h1><p>{versionName(care.version)}</p></header>
    {news && <section className="door-news" ref={box} aria-label={coming ? `Coming in ${next}` : 'What is new'}><h2>{coming ? `Coming in ${next.replace('Version', 'version')}` : 'What is new'}</h2><ul>{(coming ? u.notes : NEWS).slice(0, 5).map((n) => <li key={n}>{n}</li>)}</ul></section>}
    <footer className="door-foot">{u.state === 'getting' && <div className="door-bar" role="progressbar" aria-label={`Getting ${next}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={u.done}><i style={{ transform: `scaleX(${u.done / 100})` }} /></div>}
      <div role="status"><strong>{says}</strong>{more && <small>{more}</small>}</div>
      <button className="quiet" aria-expanded={news} onClick={() => setNews(!news)}>What is new</button>
      {u.on && u.state === 'idle' && (u.missed || !!u.wrong || (!u.auto && !u.looked)) && <button className="secondary" onClick={() => void act(() => api.updateLook())}>Look now</button>}
      <button className={u.state === 'ready' ? 'secondary' : 'primary'} autoFocus onClick={go}>{u.state === 'ready' ? 'Not now' : 'Open'}</button>
      {u.state === 'ready' && <button className="primary" disabled={busy} onClick={() => { setBusy(true); void act(() => api.updateRestart()).finally(() => setBusy(false)) }}>Update now</button>}</footer>
  </main>
}
