import { useEffect, useState } from 'react'
import type { StoneName, SymbolName } from '../../shared/types'
import { blobOf, COLORS, Mark } from './Stone'

type S = { stone: StoneName; symbol: SymbolName; x: number; y: number; r: number; from: [number, number]; at: number; turn: number }
const STONES: S[] = [
  { stone: 'amber', symbol: 'face-content', x: 600, y: 520, r: 92, from: [0, -620], at: 0.4, turn: -40 },
  { stone: 'moss', symbol: 'face-calm', x: 462, y: 566, r: 56, from: [-520, -120], at: 1.5, turn: -200 },
  { stone: 'tide', symbol: 'face-curious', x: 733, y: 562, r: 60, from: [520, -160], at: 1.8, turn: 190 },
  { stone: 'heather', symbol: 'face-sleepy', x: 376, y: 594, r: 34, from: [-420, 0], at: 2.3, turn: -260 },
  { stone: 'clay', symbol: 'face-cheerful', x: 820, y: 592, r: 37, from: [420, 0], at: 2.5, turn: 260 },
  { stone: 'sand', symbol: 'spark', x: 250, y: 600, r: 27, from: [-300, 0], at: 2.8, turn: -300 },
  { stone: 'slate', symbol: 'wave', x: 948, y: 598, r: 30, from: [300, 0], at: 2.9, turn: 300 }
]
const STEMS = [[528, 604, 'q-6 -90 -34 -148', 3.4, '#86A57D'], [676, 604, 'q10 -120 42 -196', 3.6, '#9DB691'], [418, 612, 'q-4 -80 14 -132', 3.9, '#86A57D'], [784, 610, 'q-2 -70 -18 -112', 4.0, '#769DB1'], [312, 614, 'q-8 -100 -30 -156', 4.2, '#9DB691'], [886, 612, 'q8 -90 26 -140', 4.3, '#86A57D'], [180, 614, 'q4 -70 20 -108', 4.5, '#86A57D'], [1010, 614, 'q-6 -80 -24 -124', 4.6, '#9DB691']] as const
const TIPS = [[494, 456, 'bloom', '#DDA36C'], [718, 408, 'leaf', '#9DB691'], [432, 480, 'leaf', '#86A57D'], [766, 498, 'bloom', '#C2D8E3'], [282, 458, 'bloom', '#DACCE4'], [912, 472, 'leaf', '#86A57D'], [200, 506, 'leaf', '#9DB691'], [986, 490, 'bloom', '#EDC4B5']] as const
const LINES = ['Bring an idea.', 'Watch it take root.', 'Make something beautiful, together.']

/** The first thing anyone sees: a few stones wake up and a small garden grows around them. */
export function Intro({ onDone }: { onDone: () => void }) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const [line, setLine] = useState(still ? 2 : -1), [leaving, setLeaving] = useState(false)
  useEffect(() => {
    if (still) return
    const t = [setTimeout(() => setLine(0), 1300), setTimeout(() => setLine(1), 3700), setTimeout(() => setLine(2), 6100)]
    return () => t.forEach(clearTimeout)
  }, [still])
  const leave = () => { if (leaving) return; setLeaving(true); setTimeout(onDone, still ? 0 : 700) }
  return (
    <div className={`intro${leaving ? ' leaving' : ''}${still ? ' still' : ''}`}>
      <div className="intro-drag" />
      <svg viewBox="0 0 1200 760" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <radialGradient id="glow"><stop offset="0" stopColor="#F3C08C" stopOpacity=".5" /><stop offset=".5" stopColor="#C97F4B" stopOpacity=".16" /><stop offset="1" stopColor="#C97F4B" stopOpacity="0" /></radialGradient>
          <linearGradient id="earth" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2B231C" /><stop offset="1" stopColor="#0C0B0A" /></linearGradient>
          <radialGradient id="shade"><stop offset="0" stopColor="#000" stopOpacity=".55" /><stop offset="1" stopColor="#000" stopOpacity="0" /></radialGradient>
          {STONES.map((s) => { const [, a, b, c] = COLORS[s.stone]; return <radialGradient key={s.stone} id={`i-${s.stone}`} cx="34%" cy="22%" r="88%"><stop offset="0" stopColor={a} /><stop offset=".5" stopColor={b} /><stop offset="1" stopColor={c} /></radialGradient> })}
        </defs>
        <circle className="i-glow" cx="600" cy="500" r="430" fill="url(#glow)" />
        <path className="i-hill far" d="M-60 640C160 556 360 600 560 590S960 548 1260 628V800H-60Z" fill="#1A1613" />
        <path className="i-hill" d="M-60 668C200 606 420 618 640 616S1040 612 1260 664V800H-60Z" fill="url(#earth)" />
        {STEMS.map(([x, y, d, at, c], i) => <path key={i} className="i-stem" d={`M${x} ${y}${d}`} pathLength={1} stroke={c} style={{ animationDelay: `${at}s` }} />)}
        {TIPS.map(([x, y, kind, c], i) => (
          <g key={i} transform={`translate(${x} ${y})`}><g className="i-tip" style={{ animationDelay: `${4.2 + i * 0.14}s` }}><g className="i-sway" style={{ animationDelay: `${i * -0.7}s` }}>
            {kind === 'leaf' ? <><path d="M0 2C-24-2-32-18-30-32-12-32 0-20 0 2Z" fill={c} /><path d="M0 2C22-4 28-18 26-30 10-30 0-18 0 2Z" fill={c} opacity=".75" /></>
              : [0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx="0" cy="-12" rx="7" ry="11" fill={c} opacity=".9" transform={`rotate(${a})`} />).concat(<circle key="c" r="5.500" fill="#F4EFE7" />)}
          </g></g></g>
        ))}
        {STONES.map((s) => (
          <g key={s.stone} transform={`translate(${s.x} ${s.y})`}>
            <ellipse className="i-shade" cy={s.r * 0.92} rx={s.r * 1.1} ry={s.r * 0.2} fill="url(#shade)" style={{ animationDelay: `${s.at + 0.7}s` }} />
            <g className="i-stone" style={{ '--x': `${s.from[0]}px`, '--y': `${s.from[1]}px`, '--turn': `${s.turn}deg`, animationDelay: `${s.at}s` } as React.CSSProperties}>
              <g className="i-breathe" style={{ animationDelay: `${s.at * -1.3}s` }}><g transform={`scale(${s.r / 50}) translate(-50 -50)`}>
                <path d={blobOf(s.stone)} fill={`url(#i-${s.stone})`} />
                <g className="i-face" color="#1B140E" opacity=".86" style={{ animationDelay: `${s.at + 1.5}s` }}><Mark symbol={s.symbol} /></g>
              </g></g>
            </g>
          </g>
        ))}
        {Array.from({ length: 22 }, (_, i) => <circle key={i} className="i-seed" cx={90 + ((i * 197) % 1040)} cy={600 - ((i * 83) % 130)} r={1.4 + (i % 4) * 0.7} fill={['#FBE3C8', '#C6D8BD', '#DACCE4'][i % 3]} style={{ animationDelay: `${3.6 + (i % 11) * 0.62}s`, animationDuration: `${6 + (i % 5)}s` }} />)}
      </svg>
      <div className="intro-words" aria-live="polite">{line >= 0 && <h1 key={line}>{LINES[line]}</h1>}</div>
      <div className="intro-foot">{line === 2 ? <button className="primary big" onClick={leave}>Step inside</button> : <button className="quiet" onClick={leave}>Skip</button>}</div>
    </div>
  )
}
