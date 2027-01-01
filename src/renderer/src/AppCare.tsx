import { useEffect, useState } from 'react'
import { versionName, type KeptReport } from '../../shared/care'
import { PC } from '../../shared/computer'
import { tellUs } from './Care'
import { Line, Rows, Toggle } from './Settings'
import { useStore } from './store'
import { startAgain } from './Reset'
import { read } from './Papers'
import news from '../../../build/release-notes.md?raw'
import troubles from '../../../docs/known-problems.md?raw'

/** The same plain lines people get with an update, kept in one file each. */
const lines = (text: string) => text.split('\n').filter((l) => l.startsWith('- ')).map((l) => l.slice(2).replace(/[*`]/g, ''))

export const NEWS = lines(news)
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })
/** The version, its updates, and everything the app may tell the people who make it. */
export function AppCare() {
  const { s, api, act } = useStore(), care = s.care, [kept, setKept] = useState<KeptReport[]>([]), n = care?.kept
  useEffect(() => { void api.kept().then(setKept, () => {}) }, [api, n]); if (!care) return null
  const u = care.update, stands = !u.on ? 'This is a test copy, so it does not update itself.' : u.wrong || (u.state === 'ready' ? `${versionName(u.version)} is ready. It installs when you restart.` : u.state === 'getting' ? `Getting ${versionName(u.version)}.` : u.state === 'looking' ? 'Looking for a new one.' : u.looked ? `This is the newest. Last looked ${when(u.looked)}.` : 'It has not looked yet.')
  return <><Rows title="Updates"><Line title={versionName(care.version)} note={stands}>{u.on && (u.state === 'ready' ? <button className="primary" onClick={() => void act(() => api.updateRestart())}>Restart to update</button> : <button className="secondary" disabled={u.state !== 'idle'} onClick={() => void act(() => api.updateLook())}>Look now</button>)}</Line>
      {u.on && <Line title="Get updates by itself" note="It looks once a day and downloads quietly. It never restarts by itself."><Toggle label="Get updates by itself" on={u.auto} set={(on) => void act(() => api.updateAuto({ on }))} /></Line>}
      <Line title="Launcher" note="The screen you open the app from. It shows what is new and whether an update is waiting."><div className="seg">{([['always', 'Every time'], ['news', 'After an update']] as const).map(([k, t]) => <button key={k} aria-pressed={care.launcher.show === k} onClick={() => void act(() => api.launcherShow({ show: k }))}>{t}</button>)}</div></Line></Rows>
    <Rows title="About"><Line title="What is new" note={<details className="tech"><summary>In {versionName(care.version).replace('Version', 'version')}</summary><ul>{NEWS.map((l) => <li key={l}>{l}</li>)}</ul></details>} />
      <Line title="Known problems" note={<details className="tech"><summary>What does not work yet</summary><ul>{lines(troubles).map((l) => <li key={l}>{l}</li>)}</ul></details>} />
      {([['privacy', 'Privacy policy', 'What leaves this computer, where it goes, and why.'], ['agreement', 'Beta agreement', 'What to expect from an early version, and what stays yours.']] as const).map(([k, title, note]) => <Line key={k} title={title} note={note}><button className="secondary" aria-label={`Read the ${title}`} onClick={() => read(k)}>Read it</button></Line>)}</Rows>
    <Rows title="Telling us"><Line title="Feedback" note={care.way === 'here' ? 'Something broke, or you have an idea. Only the people who make the app can read it.' : 'Something broke, or you have an idea. It opens an email for you to send.'}><button className="secondary" onClick={() => tellUs()}>Tell us something</button></Line>
      <Line title="Ask what I think" note="A small question the first time you use something new. Once for each, and never while you work."><Toggle label="Ask what I think of new things" on={care.asks} set={(on) => void act(() => api.tellAsk({ on }))} /></Line>
      <Line title="Send crash reports" note={`What failed inside the app, and never what you wrote or opened.${care.way === 'mail' ? ` There is nowhere to send them yet, so they stay on this ${PC}.` : ''}`}><Toggle label="Send crash reports" on={care.crashes === 'yes'} set={(yes) => void act(() => api.crashAnswer({ yes }))} /></Line></Rows>
    {!!kept.length && <Rows title={`Kept on this ${PC}`}>{kept.map((k) => <Line key={k.id} title={k.title} note={<><span>{when(k.at)}</span><details className="tech exact"><summary>See what it says</summary><pre tabIndex={0}>{k.text}</pre></details></>}><button className="quiet" onClick={() => void act(() => api.keptDrop({ id: k.id }))}>Delete</button></Line>)}</Rows>}
    <Rows title={`On this ${PC}`}><Line title="Start again" note={`Takes the app on this ${PC} back to its first screen. You see what goes first, and can keep a copy. Nothing on GitHub changes.`}><button className="secondary" onClick={startAgain}>See what goes</button></Line></Rows></>
}
