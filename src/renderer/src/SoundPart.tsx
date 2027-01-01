import { useEffect, useRef, useState } from 'react'
import type { Settings } from '../../shared/types'
import { hush, loop, loud, stop } from './music'
import { Line, Rows, Toggle } from './Settings'
import { useStore } from './store'

/** Plays while someone works, if they asked for it, and keeps quiet whenever the app is not in front. The opening looks after its own. */
export function Music() {
  const { s } = useStore(), { introSeen, music } = s.settings
  useEffect(() => { loud(music.volume) }, [music.volume])
  useEffect(() => { const seen = () => hush('away', document.hidden || (introSeen && !document.hasFocus())); seen(); const each = ['focus', 'blur'] as const; for (const e of each) addEventListener(e, seen); document.addEventListener('visibilitychange', seen); return () => { for (const e of each) removeEventListener(e, seen); document.removeEventListener('visibilitychange', seen) } }, [introSeen])
  useEffect(() => { if (!introSeen) return; if (music.app) loop('app'); else stop(4) }, [introSeen, music.app])
  return null
}

export function MusicLook({ music, change }: { music: Settings['music']; change: (m: Settings['music']) => void }) {
  const [v, setV] = useState(music.volume), later = useRef(0), now = useRef(music); now.current = music
  const turn = (volume: number) => { setV(volume); loud(volume); clearTimeout(later.current); later.current = window.setTimeout(() => change({ ...now.current, volume }), 300) }
  return <Rows title="Music"><Line title="In the opening"><Toggle label="Play music in the opening" on={music.intro} set={(intro) => change({ ...music, intro, volume: v })} /></Line>
    <Line title="While you work" note="Very quiet. It stops when you dictate or switch to another app."><Toggle label="Play music while I work" on={music.app} set={(app) => change({ ...music, app, volume: v })} /></Line>
    <Line title="Volume"><input className="volume" type="range" min={0.05} max={1} step={0.05} value={v} aria-label="Music volume" aria-valuetext={`${Math.round(v * 100)} percent`} style={{ '--at': `${((v - 0.05) / 0.95) * 100}%` } as React.CSSProperties} onChange={(e) => turn(Number(e.target.value))} /></Line></Rows>
}
