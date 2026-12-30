import { beforeAll, expect, test } from 'vitest'
import { BACKDROPS, REDRAWN } from '../src/shared/types'
import type * as Sketches from '../src/renderer/src/sketches'
import { PLATES, print, TALL, WIDE, type PlateName } from '../src/renderer/src/plates'

let made: typeof Sketches
beforeAll(async () => { Object.assign(globalThis, { Path2D: class { moveTo() {} quadraticCurveTo() {} lineTo() {} closePath() {} } }); made = await import('../src/renderer/src/sketches') })

test('every land is a real drawing that starts at the left and stays light enough to show at once', () => {
  for (const name of ['hills', 'ridges', 'river', 'islands'] as const) {
    const d = made.sketch(name); expect(d, name).toMatch(/^M/); expect(d, name).not.toMatch(/NaN|undefined|Infinity/); expect(d, name).not.toMatch(/["'#%<>]/); expect(d.length, name).toBeLessThan(500_000)
    if (name === 'hills') continue
    const starts = [...d.matchAll(/M(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const); expect(starts.length, name).toBeGreaterThan(20); expect(Math.min(...starts.map(([x]) => x)), name).toBeLessThan(80)
    for (const [x, y] of starts) { expect(x, name).toBeGreaterThan(-700); expect(x, name).toBeLessThan(WIDE); expect(y, name).toBeLessThan(TALL + 420) }
  }
})

test('every engraving is drawn whole, in both looks, and always the same', () => {
  const drawn = (name: PlateName, light: boolean) => {
    let marks = 0, sum = 0, wrong = 0, left = 1e9; const note = (...n: number[]) => { marks++; for (const v of n) if (Number.isFinite(v)) sum += v; else wrong++ }
    const g = new Proxy({ createLinearGradient: (...n: number[]) => { note(...n); return { addColorStop: (at: number) => note(at) } } } as Record<string, unknown>, { get: (o, k: string) => k in o ? o[k] : (...n: number[]) => { note(...n); if (k === 'moveTo' || k === 'arc' || k === 'fillRect') left = Math.min(left, n[0]!) }, set: (o, k: string, v) => { if (typeof v === 'number') note(v); o[k] = v; return true } })
    print({ width: WIDE, height: TALL, getContext: () => g } as unknown as HTMLCanvasElement, name, light); return { marks, sum, wrong, left }
  }
  for (const name of Object.keys(PLATES) as PlateName[]) for (const light of [false, true]) { const one = drawn(name, light); expect(one.wrong, name).toBe(0); expect(one.marks, name).toBeGreaterThan(1000); expect(one.left, name).toBeLessThan(420); expect(drawn(name, light), name).toEqual(one) }
}, 120_000)

test('every choice can be drawn, and an old choice leads to a new drawing', () => {
  for (const b of BACKDROPS) expect(b === 'none' || made.isPlate(b) || made.sketch(b as 'hills').length > 0, b).toBe(true)
  for (const [was, now] of Object.entries(REDRAWN)) { expect(BACKDROPS).not.toContain(was); expect(BACKDROPS).toContain(now) }
})
