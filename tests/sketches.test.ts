import { beforeAll, expect, test } from 'vitest'
import { BACKDROPS } from '../src/shared/types'
import type * as Sketches from '../src/renderer/src/sketches'

let made: typeof Sketches
beforeAll(async () => { Object.assign(globalThis, { Path2D: class { moveTo() {} quadraticCurveTo() {} lineTo() {} closePath() {} } }); made = await import('../src/renderer/src/sketches') })

test('every background is a real drawing that starts at the left and stays light enough to show at once', () => {
  for (const name of BACKDROPS) {
    const d = made.sketch(name); if (name === 'none') { expect(d).toBe(''); continue }
    expect(d, name).toMatch(/^M/); expect(d, name).not.toMatch(/NaN|undefined|Infinity/); expect(d, name).not.toMatch(/["'#%<>]/); expect(d.length, name).toBeLessThan(500_000)
    if (name === 'hills') continue
    const starts = [...d.matchAll(/M(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const); expect(starts.length, name).toBeGreaterThan(20); expect(Math.min(...starts.map(([x]) => x)), name).toBeLessThan(80)
    for (const [x, y] of starts) { expect(x, name).toBeGreaterThan(-700); expect(x, name).toBeLessThan(made.SHEET[0]); expect(y, name).toBeLessThan(made.SHEET[1] + 420) }
  }
})
