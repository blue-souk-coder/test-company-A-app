import { useId, type ReactNode } from 'react'
import type { Look, StoneName, SymbolName, Workspace } from '../../shared/types'

export const COLORS: Record<StoneName, [string, string, string, string]> = {
  amber: ['Amber', '#FBE3C8', '#DDA36C', '#A0633A'], moss: ['Moss', '#C6D8BD', '#86A57D', '#5B7655'], tide: ['Tide', '#C2D8E3', '#769DB1', '#4C6F82'],
  heather: ['Heather', '#DACCE4', '#A48EB6', '#736086'], clay: ['Clay', '#EDC4B5', '#C6826E', '#8E5242'], sand: ['Sand', '#EDE2C6', '#C6B389', '#8B7950'], slate: ['Slate', '#D3D7DB', '#969CA4', '#626870']
}
const BLOBS = ['M52 4C76 3 96 20 96 47C97 76 78 97 50 96C22 97 3 78 4 50C4 22 26 5 52 4Z', 'M44 5C70 0 95 16 97 44C99 70 82 94 54 96C26 99 5 80 3 54C1 30 18 10 44 5Z', 'M56 5C82 8 98 28 95 54C93 80 72 97 46 95C20 94 2 74 4 47C6 20 30 2 56 5Z']
export const blobOf = (s: StoneName) => BLOBS[Object.keys(COLORS).indexOf(s) % 3]!

const LINES: Partial<Record<SymbolName, string>> = {
  card: 'M4 7h16v11H4zM4 11h16M8 15h3', chart: 'M5 19v-8M12 19V5M19 19v-5', calendar: 'M5 6h14v14H5zM5 10h14M9 3v4M15 3v4', leaf: 'M5 19c0-8 6-14 15-14 0 9-6 15-14 15M5 19l7-7',
  compass: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM15.500 8.500l-2 5-5 2 2-5z', box: 'M21 8l-9-5-9 5 9 5zM3 8v8l9 5 9-5V8M12 13v8', people: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM3 20c0-4 2.500-6 6-6s6 2 6 6M16 5a3 3 0 0 1 0 6M18 14c2 .7 3 2.600 3 6',
  book: 'M4 5h6a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h6z', spark: 'M12 3c.6 5 3 8 9 9-6 1-8.400 4-9 9-.6-5-3-8-9-9 6-1 8.400-4 9-9z', sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.400 1.400M17.600 17.600L19 19M5 19l1.400-1.400M17.600 6.400L19 5',
  moon: 'M20 14A8.500 8.500 0 1 1 10 4a7 7 0 0 0 10 10z', wave: 'M2 10c3-4 5-4 7 0s4 4 6 0 4-4 7 0M2 16c3-4 5-4 7 0s4 4 6 0 4-4 7 0', sprout: 'M12 21v-9M12 12c0-4-3-6-8-6 0 4 3 6 8 6zM12 10c0-4 3-6 8-6 0 4-3 6-8 6z',
  cup: 'M4 9h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10h2a2 2 0 0 1 0 5h-2M8 3v2M12 3v2', bulb: 'M9 18h6M10 21h4M8.500 15a6 6 0 1 1 7 0c-.6.500-.5 1.500-.5 3H9c0-1.500 0-2.500-.5-3z', heart: 'M12 20C5 15 3 12 3 8.500A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 9 1.500C21 12 19 15 12 20z'
}
export const NAMES: Record<SymbolName, string> = {
  card: 'Card', chart: 'Chart', calendar: 'Calendar', leaf: 'Leaf', compass: 'Compass', box: 'Box', people: 'People', book: 'Book', spark: 'Spark', sun: 'Sun', moon: 'Moon', wave: 'Waves', sprout: 'Sprout', cup: 'Cup', bulb: 'Idea', heart: 'Heart',
  'face-content': 'Content', 'face-curious': 'Curious', 'face-sleepy': 'Sleepy', 'face-focused': 'Focused', 'face-cheerful': 'Cheerful', 'face-calm': 'Calm'
}
/** Two or three soft marks each. Pebbles with a mood, never people. */
const eye = (x: number, y: number, r = 3.8) => <ellipse key={x} cx={x} cy={y} rx={r} ry={r * 1.15} fill="currentColor" stroke="none" />
const FACES: Partial<Record<SymbolName, ReactNode>> = {
  'face-content': <><g className="blink">{eye(37, 47)}{eye(63, 47)}</g><path d="M43 59q7 6 14 0" /></>,
  'face-curious': <><g className="blink">{eye(38, 45, 4.4)}{eye(64, 42, 4.4)}</g><ellipse cx="52" cy="60" rx="3.6" ry="4.2" strokeWidth="3.4" /></>,
  'face-sleepy': <><path d="M30 48q6 5 12 0M58 48q6 5 12 0" /><path d="M47 61h6" /></>,
  'face-focused': <><path d="M32 46h10M58 46h10" /><path d="M45 60h10" /></>,
  'face-cheerful': <><path d="M30 49q6-8 12 0M58 49q6-8 12 0" /><path d="M41 58q9 10 18 0" /></>,
  'face-calm': <><path d="M30 47q6 5 12 0M58 47q6 5 12 0" /><path d="M42 59q8 6 16 0" /></>
}
export function Mark({ symbol }: { symbol: SymbolName }) {
  const face = FACES[symbol]
  return face
    ? <g stroke="currentColor" strokeWidth="4.200" strokeLinecap="round" fill="none">{face}</g>
    : <g transform="translate(29 29) scale(1.750)" stroke="currentColor" strokeWidth="1.600" strokeLinecap="round" strokeLinejoin="round" fill="none"><path d={LINES[symbol]} /></g>
}
export function Stone({ look, size = 40, busy }: { look: Look; size?: number; busy?: boolean }) {
  const id = useId(), [, light, mid, deep] = COLORS[look.stone]
  return (
    <svg className={busy ? 'stone busy' : 'stone'} width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <defs><radialGradient id={id} cx="34%" cy="24%" r="85%"><stop offset="0" stopColor={light} /><stop offset=".52" stopColor={mid} /><stop offset="1" stopColor={deep} /></radialGradient></defs>
      <path d={blobOf(look.stone)} fill={`url(#${id})`} />
      <g color="#1B140E" opacity=".86"><Mark symbol={look.symbol} /></g>
    </svg>
  )
}
export const CHIEF: Look = { stone: 'amber', symbol: 'face-content' }
export const lookFor = (looks: Record<string, Look>, w: Workspace | null | undefined): Look => looks[w?.id ?? 'chief'] ?? (w ? { stone: w.stone, symbol: w.symbol } : CHIEF)
