import { FACE, type Face } from '../../shared/types'

/** Base, shade, and the line color that suits both. */
export const SKIN: [string, string, string, string][] = [['Porcelain', '#F0D2BC', '#DDB398', '#8C5A44'], ['Sand', '#E2B690', '#CB986F', '#7E4D33'], ['Honey', '#CD976A', '#B17C50', '#693D25'], ['Amber', '#AD774B', '#905E37', '#4F2D1B'], ['Umber', '#835439', '#693F2A', '#331B11'], ['Espresso', '#5F3D2B', '#482C1E', '#21110B']]
export const TONE: [string, string, string][] = [['Black', '#211D1D', '#4A4343'], ['Brown', '#46301F', '#745238'], ['Chestnut', '#70432A', '#9D6A48'], ['Copper', '#97522F', '#C27F55'], ['Blonde', '#C39C62', '#E3C48F'], ['Silver', '#B5B2AD', '#DDDAD4']]
export const PARTS = {
  hair: { crop: 'Short', part: 'Side part', bob: 'Bob', long: 'Long', bun: 'Pinned up', curls: 'Curls', locs: 'Locs', scarf: 'Headscarf', shaved: 'Shaved' },
  beard: { none: 'None', stubble: 'Stubble', moustache: 'Moustache', goatee: 'Goatee', full: 'Full beard' }, hat: { none: 'None', cap: 'Cap', beanie: 'Beanie', brim: 'Brimmed hat', beret: 'Beret' },
  wear: { jacket: 'Jacket', crew: 'Crew neck', turtleneck: 'Turtleneck', collar: 'Open collar' }, extras: { glasses: 'Glasses', shades: 'Sunglasses', earrings: 'Earrings', necklace: 'Necklace', nose: 'Nose stud', brow: 'Brow piercing', tattoo: 'Tattoos', freckles: 'Freckles' }
} satisfies { [K in 'hair' | 'beard' | 'hat' | 'wear']: Record<Face[K], string> } & { extras: Record<Face['extras'][number], string> }
const person = (build: 1 | 2, hair: Face['hair'], skin: number, tone: number, more: Partial<Face> = {}): Face => ({ build, hair, skin, tone, beard: 'none', hat: 'none', wear: 'jacket', extras: [], ...more })
/** People to start from. */
export const PEOPLE: Face[] = [person(2, 'bun', 3, 0, { extras: ['earrings'] }), person(1, 'crop', 2, 0, { beard: 'stubble', wear: 'collar' }), person(2, 'bob', 1, 3, { extras: ['glasses'], wear: 'turtleneck' }), person(1, 'locs', 5, 0, { beard: 'goatee', wear: 'crew' }), person(2, 'scarf', 2, 0), person(1, 'part', 0, 5, { beard: 'full', extras: ['glasses'] }), person(2, 'curls', 4, 0, { wear: 'crew', extras: ['necklace', 'nose'] }), person(1, 'shaved', 4, 0, { beard: 'full', wear: 'turtleneck' })]
const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]!
export const surprise = (): Face => { const build = pick(FACE.build); return person(build, pick(FACE.hair), pick([0, 1, 2, 3, 4, 5]), pick([0, 0, 1, 2, 3, 4, 5]), { beard: build === 1 || Math.random() < 0.1 ? pick(FACE.beard) : 'none', hat: Math.random() < 0.3 ? pick(FACE.hat) : 'none', wear: pick(FACE.wear), extras: FACE.extras.filter(() => Math.random() < 0.22).filter((x, _, all) => x !== 'glasses' || !all.includes('shades')) }) }
/** Someone to start from, not always the same person. */
export const anyone = () => pick(PEOPLE)
/** A face in words, for anyone who hears the choices instead of seeing them. */
export const inWords = (f: Face) => { const words = [f.hair === 'scarf' ? 'Headscarf' : f.hair === 'shaved' ? 'Shaved head' : `${PARTS.hair[f.hair]}, ${TONE[f.tone]![0].toLowerCase()} hair`, `${SKIN[f.skin]![0].toLowerCase()} skin`, f.beard === 'none' ? '' : PARTS.beard[f.beard].toLowerCase(), f.hat === 'none' ? '' : PARTS.hat[f.hat].toLowerCase(), ...f.extras.map((x) => PARTS.extras[x].toLowerCase()), PARTS.wear[f.wear].toLowerCase()]; return words.filter(Boolean).join(', ') }

const scallop = (cx: number, cy: number, rx: number, ry: number, n: number, from = 0, to = Math.PI * 2) => {
  const at = (i: number) => { const a = from + ((to - from) * i) / n; return `${(cx + Math.cos(a) * rx).toFixed(1)} ${(cy + Math.sin(a) * ry).toFixed(1)}` }
  return `M${at(0)}${Array.from({ length: n }, (_, i) => `A3.9 3.9 0 0 1 ${at(i + 1)}`).join('')}`
}
const BACK: Partial<Record<Face['hair'], string>> = {
  bob: 'M31.500 60C27 34 36 19.500 50 19.500S73 34 68.500 60C66 64.500 60 63 58 60H42C40 63 34 64.500 31.500 60Z', long: 'M29.500 82C25 58 28 19 50 19S75 58 70.500 82C64 87 59 80 58 70H42C41 80 36 87 29.500 82Z',
  locs: 'M31 66C27 34 34 19 50 19S73 34 69 66C69 70 65 70 65 66L64 48H36L35 66C35 70 31 70 31 66Z',
  bun: 'M50 8.500a8 7.500 0 1 1 0 15a8 7.500 0 1 1 0-15Z', curls: `${scallop(50, 36, 20, 19, 17)}Z`
}
const FRONT: Partial<Record<Face['hair'], string>> = {
  crop: 'M36.300 44C33.500 27 41 21.500 50 21.500S66.500 27 63.700 44C63 38 61.500 34.500 57.500 33.200C51 31.500 45 32 41.500 34C38.500 35.500 37 39 36.300 44Z', part: 'M36 46C32 28 40 20.500 51 20.500S68 29 64 46C63.500 40 62 36 59.500 33.500C52 36.500 45.500 35 43 30.500C41.500 35 37.500 38 36 46Z',
  bob: 'M36.500 48C36 36 41 30.500 45.500 28C52 33.500 62 34 63.500 48C68 32 61 21 50 21S32 32 36.500 48Z', long: 'M50 26.500C43 29 38 35 36.500 50C31.500 34 38 20.500 50 20.500S68.500 34 63.500 50C62 35 57 29 50 26.500Z',
  locs: 'M36.300 44C33 28 40 20 50 20S67 28 63.700 44C62 37 58 32 50 32S38 37 36.300 44Z',
  bun: 'M36.300 44C33.500 28 41 21 50 21S66.500 28 63.700 44C62 34.500 57 30.500 50 30.500S38 34.500 36.300 44Z', curls: `${scallop(50, 33, 16.500, 11, 11, Math.PI * 0.93, Math.PI * 2.07)}C62 36 58 32.500 50 32.500S38 36 ${(50 + Math.cos(Math.PI * 0.93) * 16.5).toFixed(1)} ${(33 + Math.sin(Math.PI * 0.93) * 11).toFixed(1)}Z`
}
/** Strands, drawn like the contour lines used everywhere else. */
const STRANDS: Partial<Record<Face['hair'], string>> = {
  crop: 'M39 33C42 27 47 25 53 25M42 32C46 28.500 51 28 57 29', part: 'M44 29C49 24 56 24 61 31M46 32C51 28.500 56 29 60 32', bob: 'M34.500 52C32 38 37 26 47 24M66 54C67.500 40 63 28 52 25M69 0', long: 'M33 74C30 52 32 30 47 23.500M67 74C70 52 68 30 53 23.500M35.500 78C34 66 33.500 58 34 50M64.500 78C66 66 66.500 58 66 50',
  locs: 'M33.300 66C32 50 33 36 38 28M66.700 66C68 50 67 36 62 28M40 34C41 28 44 24 47 22M45.500 32C46 28 47 25 49 22M51 32C52 28 53 25 53 22M57 33.500C57.500 29 57 26 56 23M61.500 37C62 32 61 28 59.500 25',
  bun: 'M39 36C41 28 46 25 50 24.500M61 36C59 28 54 25 50 24.500M45 14C47 11.500 53 11.500 55 14', curls: 'M38 26q3-4 6-1M47 22q3-4 6-1M56 26q3-4 6-1M42 30q3-3 5 0M53 30q3-3 5 0'
}

const GOLD = '#D8B36A', INK = '#24201F'
const CAPS: Record<Exclude<Face['hat'], 'none'>, [string, string, string]> = {
  cap: ['M33.500 37.500C31.500 13 68.500 13 66.500 37.500C56 33.500 44 33.500 33.500 37.500Z', 'M33 38C42 32 60 31.500 74.500 38.500C75 41 72 41 69 40.200C57 36.800 45 36.800 34.500 40Z', 'M50 16V33M41 19C39 24 38 29 38 34M59 19C61 24 62 29 62 34'],
  beanie: ['M33 36C30 9 70 9 67 36Z', 'M32 32.500C43 29 57 29 68 32.500C69.200 35 69.200 38 68 40C57 36.800 43 36.800 32 40C30.800 38 30.800 35 32 32.500Z', 'M42 17C40 21 39 25 39 29M50 15V28.500M58 17C60 21 61 25 61 29'],
  brim: ['M36 33C36 13 43 14 50 17C57 14 64 13 64 33Z', 'M22 35.500C32 30.500 68 30.500 78 35.500C76 40.500 62 37.500 50 37.500S24 40.500 22 35.500Z', 'M36.200 29.500C45 27 55 27 63.800 29.500'],
  beret: ['M32 34C25 21 40 11.500 54 13C70 14.500 77 26 67 35C56 30.500 44 30.500 32 34Z', 'M33.500 33.500C44 29.500 56 29.500 66.500 34.500L66 38C56 34 44 34 34 37.500Z', 'M53 13L54 9.500M40 20C45 16 53 16 58 18']
}

/** One person, drawn in flat shapes and a few fine lines. Every option works with every other. */
export function Portrait({ face: f, id, close }: { face: Face; id: string; close?: boolean }) {
  const [, skin, shade, line] = SKIN[f.skin] ?? SKIN[2]!, [, hair, light] = TONE[f.tone] ?? TONE[0]!, scarf = f.hair === 'scarf', has = (x: Face['extras'][number]) => f.extras.includes(x), two = f.build === 2
  const hat = scarf || f.hat === 'none' ? null : CAPS[f.hat], coat = '#1F1D1C', lapel = '#37332F', cloth = '#EDE5D8', knit = '#3A3733'
  const head = two ? 'M37.300 40C37.300 27.500 62.700 27.500 62.700 40L62 49.500C61 58 55 65.500 50 65.500S39 58 38 49.500Z' : 'M36.800 40C36.800 27.500 63.200 27.500 63.200 40L62.900 51C62.300 59.500 56 65.300 50 65.300S37.700 59.500 37.100 51Z'
  const neck = two ? 'M44.500 56V73C44.500 84 55.500 84 55.500 73V56Z' : 'M42.500 56V73C42.500 85 57.500 85 57.500 73V56Z', wide = two ? 'M13 104C14 86 27 79 43 73.500C46 79.500 54 79.500 57 73.500C73 79 86 86 87 104Z' : 'M7 104C9 84.500 23 78.500 41.500 73C45 80 55 80 58.500 73C77 78.500 91 84.500 93 104Z'
  return <g clipPath={`url(#${id}c)`}><g transform={close ? 'translate(-17 -9) scale(1.340)' : 'translate(-6 0) scale(1.120)'}>
    {BACK[f.hair] && !(hat && f.hair === 'bun') && <path d={BACK[f.hair]} fill={hair} />}
    <path d={neck} fill={shade} />
    {has('tattoo') && <g fill="none" stroke={line} strokeWidth="1" opacity=".95" strokeLinecap="round"><path d={`M${two ? 55.4 : 57.4} 64C52 65.500 51 69.500 54 72.500M${two ? 55.4 : 57.4} 66C54 67 53.500 69.500 55.400 71.300M${two ? 55.4 : 57.4} 62C49.500 63.500 48.500 70 52.300 74`} /></g>}
    <path d={wide} fill={f.wear === 'jacket' ? coat : f.wear === 'collar' ? cloth : knit} />
    {f.wear === 'jacket' && <><path d="M42 73L50 90L58 73C55 79.500 45 79.500 42 73Z" fill={cloth} /><path d="M41.500 73L36 81.500L42.500 84.500L50 99L57.500 84.500L64 81.500L58.500 73L50 90Z" fill={lapel} /></>}
    {f.wear === 'crew' && <path d="M41.500 73C45 81.500 55 81.500 58.500 73" fill="none" stroke="#57524C" strokeWidth="2.200" strokeLinecap="round" />}
    {f.wear === 'turtleneck' && <><path d="M41.300 67.500C45 70.500 55 70.500 58.700 67.500L60 76C54 80 46 80 40 76Z" fill="#45413C" /><path d="M41.500 71C46 74 54 74 58.500 71" fill="none" stroke="#5E5851" strokeWidth=".7" /></>}
    {f.wear === 'collar' && <><path d="M42.500 73L50 87L57.500 73C54 79 46 79 42.500 73Z" fill={shade} /><path d="M41.500 71.500L37 80L45.500 84L50 87.500L54.500 84L63 80L58.500 71.500L50 87.500Z" fill="#D6CCBC" /><path d="M50 88V104" stroke="#BDB2A1" strokeWidth=".8" /></>}
    {has('necklace') && !scarf && <><path d={f.wear === 'turtleneck' ? 'M41 78C44 90 56 90 59 78' : 'M43.300 74C45 82.500 55 82.500 56.700 74'} fill="none" stroke={GOLD} strokeWidth=".9" /><circle cx="50" cy={f.wear === 'turtleneck' ? 87.3 : 81} r="1.400" fill={GOLD} /></>}
    {scarf && <path d="M32 66C26 38 34 19 50 19S74 38 68 66C76 78 70 88 50 90C30 88 24 78 32 66Z" fill={lapel} />}
    {!scarf && <g fill={shade}><ellipse cx="36.700" cy="46.500" rx="2.300" ry="3.700" /><ellipse cx="63.300" cy="46.500" rx="2.300" ry="3.700" /></g>}
    <path d={head} fill={skin} /><path d="M50 65.300C55.500 65.300 62 58 62.500 49.500L62.800 40C63 36 60.500 33 58 32C60.500 43 59 56 50 65.300Z" fill={shade} opacity=".5" />
    {f.hair === 'shaved' && <path d={FRONT.crop} fill={hair} opacity=".18" />}
    {has('freckles') && <g fill={shade}>{[[42.500, 50.500], [44.800, 51.800], [43.300, 53], [46.600, 50.300], [53.600, 50.300], [55.400, 51.800], [57.600, 50.500], [56.800, 53]].map(([x, y]) => <circle key={`${x}`} cx={x} cy={y} r=".55" />)}</g>}
    {!scarf && (f.beard === 'full' || f.beard === 'stubble') && <path d="M37 47C37.300 61 45 68.300 50 68.300S62.700 61 63 47C61.500 53.500 58.500 55.500 55.500 54.800C52 53.600 48 53.600 44.500 54.800C41.500 55.500 38.500 53.500 37 47Z" fill={hair} opacity={f.beard === 'full' ? .95 : .24} />}
    {!scarf && f.beard === 'goatee' && <path d="M44.500 56C47 53.700 53 53.700 55.500 56C56 60 54.500 67.500 50 67.500S44 60 44.500 56Z" fill={hair} opacity=".92" />}
    {!scarf && f.beard === 'moustache' && <path d="M43.500 56.800C45 53.800 48.500 53.300 50 54.300C51.500 53.300 55 53.800 56.500 56.800C54 56.600 52 56.200 50 56.200S46 56.600 43.500 56.800Z" fill={hair} />}
    <g fill="none" stroke={line} strokeLinecap="round" strokeLinejoin="round"><path d="M50.300 46.500C50.300 49.300 51.700 50.900 51.300 51.600C50.900 52.200 49.600 52.300 48.700 51.900" strokeWidth=".85" opacity=".75" />
      {two ? <path d="M46.200 57.800C48 56.900 49.200 56.900 50 57.400C50.800 56.900 52 56.900 53.800 57.800C52 60.200 48 60.200 46.200 57.800Z" fill="#A4544B" stroke="none" opacity=".9" /> : <path d="M46 57.900C48 59.400 52 59.400 54 57.700" strokeWidth="1.150" stroke={['full', 'goatee'].includes(f.beard) && !scarf ? '#E2B7A2' : line} />}
      <path d={two ? 'M41 45.300C42.800 43.200 45.800 43.400 47 45.300M53 45.300C54.200 43.400 57.200 43.200 59 45.300M41 45.300L40 44.300M59 45.300L60 44.300' : 'M41.600 45.200C43 43.600 45.600 43.600 47 45.200M53 45.200C54.400 43.600 57 43.600 58.400 45.200'} strokeWidth="1.050" /></g>
    <g fill={line}><circle cx="44.300" cy="45.800" r="1.350" /><circle cx="55.700" cy="45.800" r="1.350" /></g>
    <path d={two ? 'M41 41.200C43 39.600 45.500 39.600 47 40.500M53 40.500C54.500 39.600 57 39.600 59 41.200' : 'M40.800 41.200C43 40 45.500 39.900 47.300 40.700M52.700 40.700C54.500 39.900 57 40 59.200 41.200'} fill="none" stroke={scarf || f.hair === 'shaved' || f.tone > 3 ? line : hair} strokeWidth={two ? 1.05 : 1.45} strokeLinecap="round" opacity=".9" />
    {FRONT[f.hair] && !hat && <><path d={FRONT[f.hair]} fill={hair} /><path d={STRANDS[f.hair]} fill="none" stroke={light} strokeWidth=".7" strokeLinecap="round" opacity=".75" /></>}
    {hat && f.hair !== 'shaved' && <path d="M36.200 48C35 41 35.500 36 38 33H62C64.500 36 65 41 63.800 48C63.300 44 62.500 41 61.500 38.500H38.500C37.500 41 36.700 44 36.200 48Z" fill={hair} />}
    {hat && ['long', 'bob', 'locs'].includes(f.hair) && <path d="M36.500 38C33 42 33 50 33.500 58L37.800 56C37.300 50 37.500 44 39 38ZM63.500 38C67 42 67 50 66.500 58L62.200 56C62.700 50 62.500 44 61 38Z" fill={hair} />}
    {hat && <><path d={hat[0]} fill="#4A4540" /><path d={hat[1]} fill="#37332F" /><path d={hat[2]} fill="none" stroke="#7A7268" strokeWidth=".7" strokeLinecap="round" /></>}
    {scarf && <><path d="M36.500 44C36 32 43 27 50 27S64 32 63.500 44C66 30 60 22 50 22S34 30 36.500 44Z" fill={lapel} /><path d="M37 50C38 62 46 68 50 68S62 62 63 50C68 64 62 74 50 76C38 74 32 64 37 50Z" fill={lapel} /><path d="M34 60C36 72 46 78 60 79M33 68C38 78 48 84 62 84M36 40C36 30 43 24.500 51 24.500" fill="none" stroke="#F6EFE4" strokeWidth=".7" opacity=".45" strokeLinecap="round" /></>}
    {has('earrings') && !scarf && <g fill="none" stroke={GOLD} strokeWidth=".9"><circle cx="36.300" cy="52.300" r="1.900" /><circle cx="63.700" cy="52.300" r="1.900" /></g>}
    {has('nose') && <circle cx="52.300" cy="50.700" r="1.050" fill={GOLD} stroke={line} strokeWidth=".25" />}{has('brow') && <g fill={GOLD} stroke={line} strokeWidth=".25"><circle cx="58" cy="38.800" r="1" /><circle cx="58.900" cy="42.200" r="1" /></g>}
    {(has('glasses') || has('shades')) && <g fill={has('shades') ? INK : 'none'} fillOpacity=".93" stroke={INK} strokeWidth="1"><rect x="39.400" y="41.900" width="9.400" height="7.900" rx="3.500" /><rect x="51.200" y="41.900" width="9.400" height="7.900" rx="3.500" /><path d="M48.800 45C49.500 44.300 50.500 44.300 51.200 45M39.400 44.500L36.800 44M60.600 44.500L63.200 44" fill="none" /></g>}
  </g></g>
}
