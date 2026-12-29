import { useId } from 'react'
import { FORMER, PEOPLE, Portrait } from './Portrait'
import { SIGNS, signTitle, type SignName } from '../../shared/signs'
import { SYMBOLS, type BackName, type Look, type SymbolName, type Workspace } from '../../shared/types'
import { DRAWN } from './Sign'

/** Name, lit edge, body, shade. The keys are what the Knowledge Base stores. */
export const COLORS: Record<BackName, [string, string, string, string]> = {
  pearl: ['Off-white', '#DCC48E', '#FFFEFC', '#F3ECDD'], amber: ['Midnight', '#8FB4E3', '#33558C', '#16294A'], moss: ['Pine', '#7FB0A4', '#3B6E66', '#1F3F3C'], tide: ['Harbor', '#7CB4CF', '#2F7192', '#173C52'],
  heather: ['Violet', '#9D93CF', '#5A4F93', '#2F2858'], clay: ['Berry', '#B98AA6', '#7A4766', '#43273A'], sand: ['Frost', '#C3D2E8', '#71859F', '#36455C'], slate: ['Graphite', '#8D9298', '#54595F', '#303438']
}
const LINES: Partial<Record<SymbolName, string>> = {
  contour: 'M12.300 9.600c1.700-.2 2.900.9 2.800 2.500-.1 1.500-1.400 2.500-2.900 2.400-1.600-.1-2.600-1.300-2.500-2.700.1-1.200 1.100-2.100 2.600-2.200zM12.500 6.400c3.400-.3 5.900 2.100 5.800 5.400-.1 3.500-2.700 6-6.300 5.900-3.500-.1-5.700-2.600-5.500-5.700.2-3.100 2.700-5.300 6-5.600zM12.700 3.200c5.100-.4 8.900 3.300 8.800 8.500-.1 5.400-4.200 9.400-9.700 9.200-5.300-.2-8.800-4-8.500-8.800.3-4.900 4.200-8.500 9.400-8.900z',
  card: 'M3.500 6.500h17v11h-17zM3.500 10.500h17M7 14.500h3.500', chart: 'M4 20h16M7 20v-6M12 20V6M17 20v-9', calendar: 'M4.500 6h15v14h-15zM4.500 10.500h15M8.500 3.500V8M15.500 3.500V8', leaf: 'M5 19c0-8 6-14 15-14 0 9-6 15-14 15M5 19l8-8',
  compass: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17zM15.500 8.500l-2 5-5 2 2-5z', box: 'M20.500 8L12 3.500 3.500 8 12 12.500zM3.500 8v8l8.500 4.500 8.500-4.500V8M12 12.500v8', people: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM3 20c0-4 2.500-6 6-6s6 2 6 6M16 4.500a3 3 0 0 1 0 6M18 14c2 .7 3 2.600 3 6',
  book: 'M4 5h6a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h6z', bulb: 'M9 18h6M10 21h4M8.500 15a6 6 0 1 1 7 0c-.6.500-.5 1.500-.5 3H9c0-1.500 0-2.500-.5-3z', wave: 'M3 8c3-3 6-3 9 0s6 3 9 0M3 13c3-3 6-3 9 0s6 3 9 0M3 18c3-3 6-3 9 0s6 3 9 0',
  briefcase: 'M3.500 8h17v11.500h-17zM9 8V4.500h6V8M3.500 13h17', building: 'M5 20.500v-17h9v17M14 9h5v11.500M3 20.500h18M8 7.500h3M8 11.500h3M8 15.500h3', scales: 'M12 4v16M8 20h8M5 7h14M5 7l-2.500 6.500h5zM19 7l-2.500 6.500h5z', shield: 'M12 3.500l7.500 3v5c0 4.500-3 7.500-7.500 9-4.500-1.500-7.500-4.500-7.500-9v-5zM9 12l2.200 2.200L15.200 10',
  globe: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17zM3.500 12h17M12 3.500c3 2.500 4 5.500 4 8.500s-1 6-4 8.500c-3-2.500-4-5.500-4-8.500s1-6 4-8.500z', pen: 'M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19zM13.500 7l3.500 3.500', target: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 12h.01', layers: 'M12 4l8.500 4.500L12 13 3.500 8.500zM3.500 12.500L12 17l8.500-4.500M3.500 16.500L12 21l8.500-4.500',
  flag: 'M5.500 21V4M5.500 5h12l-2.500 4 2.500 4h-12', folder: 'M3.500 6h6l2 2.500h9V19h-17z',
  // Kept so older choices still draw.
  spark: 'M12 4c.5 5 3 7.500 8 8-5 .5-7.500 3-8 8-.5-5-3-7.500-8-8 5-.5 7.500-3 8-8z', sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2', moon: 'M20 14A8.500 8.500 0 1 1 10 4a7 7 0 0 0 10 10z', sprout: 'M12 21v-9M12 12c0-4-3-6-8-6 0 4 3 6 8 6zM12 10c0-4 3-6 8-6 0 4-3 6-8 6z', cup: 'M4 9h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10h2a2 2 0 0 1 0 5h-2', heart: 'M12 20C5 15 3 12 3 8.500A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 9 1.500C21 12 19 15 12 20z'
}
export const NAMES: Partial<Record<SymbolName, string>> = {
  contour: 'Contour', card: 'Card', chart: 'Chart', calendar: 'Calendar', leaf: 'Leaf', compass: 'Compass', box: 'Box', people: 'People', book: 'Book', bulb: 'Ideas', wave: 'Waves',
  briefcase: 'Briefcase', building: 'Building', scales: 'Scales', shield: 'Shield', globe: 'Globe', pen: 'Pen', target: 'Target', layers: 'Layers', flag: 'Flag', folder: 'Folder'
}
/** What a shared workspace may use, as the Knowledge Base's own check allows. */
export const SHARED: SymbolName[] = ['card', 'chart', 'calendar', 'compass', 'box', 'people', 'book', 'bulb', 'leaf', 'wave']
export const PERSONAL: SymbolName[] = ['contour', ...SHARED, 'briefcase', 'building', 'scales', 'shield', 'globe', 'pen', 'target', 'layers', 'flag', 'folder']
/** For a person's own workspaces. */
export const EVERY: SymbolName[] = [...PERSONAL, ...SYMBOLS.slice(SYMBOLS.indexOf('folder') + 1)]
export const nameOf = (s: SymbolName) => NAMES[s] ?? signTitle(s as SignName)
/** Drawn here first, and otherwise borrowed from the team chat's symbols. */
const Mark = ({ symbol, color, width }: { symbol: SymbolName; color: string; width: number }) => { const Drawn = !LINES[symbol] && SIGNS.includes(symbol as SignName) ? DRAWN[symbol as SignName] : null; return Drawn ? <Drawn x={27} y={27} width={46} height={46} color={color} strokeWidth={width} /> : <g transform="translate(25 25) scale(2.083)" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" fill="none"><path d={LINES[symbol] ?? LINES.contour} /></g> }

/** The opening keeps its own warm colors, whatever the app around it wears. */
const WARM: Partial<Record<BackName, [string, string, string, string]>> = { amber: ['Bronze', '#C49A6C', '#8A6238', '#553A1F'] }

export function Seal({ look, size = 40, busy, warm }: { look: Look; size?: number; busy?: boolean; warm?: boolean }) {
  const id = useId(), [, light, mid, deep] = (warm && WARM[look.stone]) || COLORS[look.stone], thin = size > 70 ? 1.05 : size > 44 ? 1.25 : 1.5
  return (
    <svg className={busy ? 'seal busy' : 'seal'} width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}b`} x1=".2" y1="0" x2=".8" y2="1"><stop offset="0" stopColor={mid} /><stop offset="1" stopColor={deep} /></linearGradient>
        <linearGradient id={`${id}e`} x1=".2" y1="0" x2=".8" y2="1"><stop offset="0" stopColor={light} /><stop offset=".55" stopColor={light} stopOpacity=".15" /><stop offset="1" stopColor={light} stopOpacity=".35" /></linearGradient>
      </defs>
      <circle cx="50" cy="50" r="48" fill={`url(#${id}b)`} /><circle cx="50" cy="50" r="47.200" fill="none" stroke={`url(#${id}e)`} strokeWidth="1.600" />
      {look.face ? <><clipPath id={`${id}c`}><circle cx="50" cy="50" r="46.400" /></clipPath><Portrait face={look.face} id={id} close={size < 60} /></> : <Mark symbol={look.symbol} color={look.stone === 'pearl' ? '#17191E' : '#EEF3FA'} width={thin} />}
    </svg>
  )
}
/** How the assistant looks until someone chooses. */
export const FIRST_LOOK: Look = { stone: 'pearl', symbol: 'contour', face: PEOPLE[0] }
/** The first, simple faces were retired. Anyone who had chosen one gets a portrait in the same color. */
export const lookFor = (looks: Record<string, Look>, w: Workspace | null | undefined): Look => {
  const look = looks[w?.id ?? 'chief'] ?? (w ? { stone: w.stone, symbol: w.symbol } : FIRST_LOOK)
  return look.symbol.startsWith('face-') ? { ...look, symbol: w && !w.symbol.startsWith('face-') ? w.symbol : 'contour', ...(w ? {} : { face: FORMER }) } : look
}
