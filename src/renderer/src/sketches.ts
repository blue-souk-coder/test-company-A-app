import type { Backdrop } from '../../shared/types'
import { contours, land } from './atlas'
import { noise, smooth, span, type Runs } from './pen'
import { PLATES, print, TALL, WIDE, type PlateName } from './plates'

/** The drawings behind the app. Each is on one large sheet that starts where the window starts, at the lower left, and thins out to the right. The land here is lines of equal height. The engravings are in plates.ts. */
type Box = [number, number, number, number]
/** Lines of equal height through any field, in the sheet's own units. */
const rings = (f: (x: number, y: number) => number, levels: number[], box: Box = [-40, 480, 1300, 1640], step = 9): Runs => contours(f, box, step, levels).flatMap((l) => l.runs)
// Topography
const ridges = () => rings((x, y) => { const u = (x * 0.82 + (1600 - y) * 0.57) / 250, v = (-x * 0.57 + (1600 - y) * 0.82) / 640, w = u + 0.42 * Math.sin(v * 3.1 + 0.4) + 0.2 * Math.sin(v * 7 + u); return Math.cos(w * 1.9) ** 2 + 0.3 * noise(u * 1.3 + 4, v * 2.2) }, span(0.1, 1.18, 11))
const river = () => {
  const bed = (x: number) => 1250 + 170 * Math.sin(x / 178 + 0.7) + 60 * Math.sin(x / 83 + 1.9), slope = (x: number) => Math.hypot(1, (bed(x + 2) - bed(x - 2)) / 4), wide = (x: number) => 26 + 12 * Math.sin(x / 260)
  const hills = rings((x, y) => { const d = Math.abs(y - bed(x)) / slope(x) - wide(x); return d < 0 ? 0 : (d / 300) ** 0.8 + 0.62 * (noise(x / 170 + 3, y / 150 + 7) - 0.32) * smooth(0, 190, d) }, [0.045, ...span(0.13, 1.25, 11)])
  return [...hills, ...[-0.55, 0, 0.55].map((k) => Array.from({ length: 200 }, (_, i) => { const x = -20 + i * 7; return [x, bed(x) + k * wide(x) * slope(x)] }).flat())]
}
const islands = () => { const at = [[110, 1400, 1, 175], [360, 1130, 0.9, 140], [30, 1060, 0.7, 100], [590, 1450, 0.8, 130], [660, 980, 0.66, 100], [880, 1260, 0.7, 115], [1110, 1480, 0.6, 95], [300, 800, 0.6, 95], [930, 940, 0.55, 80]].map(([x, y, h, r]) => ({ x: x! / 300, y: y! / 300, h: h!, r: r! / 300 })), high = land(at, 1.9); return rings((x, y) => high(x / 300, y / 300) + 0.1 * (noise(x / 60, y / 60) - 0.5), [0.17, 0.2, 0.235, 0.28, 0.4, 0.52, 0.64, 0.76, 0.88]) }

const DRAW = { ridges, river, islands }

/** Every point joined with a soft curve, written as small as it will go. */
const write = (runs: Runs) => runs.map((r) => { const n = (v: number) => String(Math.round(v * 10) / 10), at = (i: number) => `${n(r[i * 2]!)} ${n(r[i * 2 + 1]!)}`, last = r.length / 2 - 1; if (last < 2) return `M${at(0)}L${at(last)}`; let d = `M${at(0)}`; for (let i = 1; i < last; i++) d += `Q${at(i)} ${n((r[i * 2]! + r[i * 2 + 2]!) / 2)} ${n((r[i * 2 + 1]! + r[i * 2 + 3]!) / 2)}`; return `${d}L${at(last)}` }).join('')
/** The hills the app has always had. */
const HILLS = 'M-40 520c70-90 150-60 170 20s-40 170-120 160-120-90-50-180zM-60 490c90-130 210-90 230 20s-50 240-170 230-150-120-60-250zM-90 460c120-170 280-120 300 20s-60 310-220 300-200-150-80-320zM-120 430c140-210 350-150 370 20s-70 390-270 380-260-190-100-400zM-150 400c170-250 420-180 440 20s-80 460-320 450-300-230-120-470zM-180 370c200-290 490-210 510 20S250 920-30 910s-350-270-150-540zM-210 340c230-330 560-240 580 20S290 990-30 980'
type Land = 'hills' | keyof typeof DRAW
export const isPlate = (name: Backdrop): name is PlateName => name in PLATES
const kept = new Map<Land, string>()
/** One of the lands as a path. Kept once drawn. */
export function sketch(name: Land): string { let d = kept.get(name); if (d === undefined) kept.set(name, d = name === 'hills' ? HILLS : write(DRAW[name]())); return d }
/** One engraving, small and in the app's own color. Drawn larger first, so its finest lines stay even. */
export function proof(c: HTMLCanvasElement, name: PlateName, light: boolean) {
  const big = document.createElement('canvas'); big.width = c.width * 3; big.height = c.height * 3; print(big, name, light, [0, 770, 1080])
  const g = c.getContext('2d')!; g.clearRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(big, 0, 0, c.width, c.height); g.globalCompositeOperation = 'source-in'; g.fillStyle = getComputedStyle(c).color; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'source-over'
}
let turn = 0, shown = ''
/** Puts a drawing behind the app. The hills are already there, in the stylesheet. An engraving is inked for the light or the dark look, and the last drawing stays until it is dry. */
export function hang(name: Backdrop, light: boolean) {
  const root = document.documentElement, mine = ++turn, put = (url: string | null, plate = false) => { if (mine !== turn) return; root.dataset.backdrop = name; if (url) root.style.setProperty('--sketch', `url("${url}")`); else root.style.removeProperty('--sketch'); root.toggleAttribute('data-plate', plate); if (shown) URL.revokeObjectURL(shown); shown = plate ? url! : '' }
  if (name === 'none' || name === 'hills') return put(null)
  if (!isPlate(name)) return put(`data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='${WIDE}' height='${TALL}' fill='none' stroke='%23000' stroke-width='1' stroke-linejoin='round'%3E%3Cpath d='${sketch(name)}'/%3E%3C/svg%3E`)
  const c = document.createElement('canvas'), k = Math.min(2, Math.max(1, devicePixelRatio)); c.width = WIDE * k; c.height = TALL * k; print(c, name, light)
  c.toBlob((b) => { if (!b) return; if (mine === turn) put(URL.createObjectURL(b), true) })
}
