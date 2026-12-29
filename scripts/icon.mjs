// Draws the logo, the Mac app icon and the iPhone home-screen icon. Run with: node scripts/icon.mjs
// The mark is the house from the opening, in white gold sand: one line makes the walls and the roof, and stops on each side of a lit doorway.
// A grain is only as sharp as the pixels under it, so the edges are clean and the sand lies inside them: fine when the picture has the room, coarser for the Dock and the phone,
// and for the lists in Finder solid, with a heavier line and no map. Loose grains across the edge turn into a blur at the sizes people see.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from '@playwright/test'
/** Kept in step with MARK in src/renderer/src/night.ts. */
const house = 'M404 764H318Q274 764 274 721V474Q274 450 294 433L481 267Q512 241 543 267L730 433Q750 450 750 474V721Q750 764 706 764H620', door = 'M512 435C468 560 442 668 442 783H582C582 668 556 560 512 435Z'
const browser = await chromium.launch({ channel: 'chrome' })
const stroke = (d, width) => `<path d="${d}" fill="none" stroke="url(#lit)" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`
const solid = (width, d = house) => `${stroke(d, width)}<path d="${door}" fill="url(#door)"/>`
/** Sand seen from further away: a few larger grains, a little darker than the line they lie in, and none of them across its edge. */
const flecks = async (many) => { const tab = await browser.newPage(), out = await tab.evaluate(([house, door, many]) => { const c = document.createElement('canvas').getContext('2d'), H = new Path2D(house), D = new Path2D(door), r = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s) }; let out = ''; c.lineWidth = 26; c.lineCap = c.lineJoin = 'round'
  for (let k = 0, n = 0; n < many && k < many * 100; k++) { const x = 240 + r(k, 31) * 544, y = 215 + r(k, 32) * 580; if (!c.isPointInStroke(H, x, y) && ![[-9, 0], [9, 0], [0, -20], [0, 7]].every(([dx, dy]) => c.isPointInPath(D, x + dx, y + dy))) continue; out += `M${x.toFixed(1)} ${y.toFixed(1)}h.01`; n++ } return out }, [house, door, many]); await tab.close(); return out }, coarse = await flecks(620), fine = await flecks(5200)
const mark = (look) => look === 'small' ? solid(58, house.replace('M404', 'M386').replace('H620', 'H638')) : look === 'middle' ? `${solid(40)}<path d="${coarse}" stroke="#8E7A55" stroke-opacity=".3" stroke-width="6" stroke-linecap="round"/>` : `${solid(40)}<path d="${fine}" stroke="#8E7A55" stroke-opacity=".42" stroke-width="2.4" stroke-linecap="round"/>`
const line = (id, x1, y1, x2, y2, a, b) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`
const paint = line('b', 347, 100, 677, 924, '#1B3157', '#050912') + line('lit', 290, 240, 740, 780, '#FFFDF5', '#DECBA3') + line('door', 0, 435, 0, 783, '#FFFFFF', '#F0DCB2') + line('edge', 0, 100, 0, 924, 'rgba(219,229,243,.34)', 'rgba(219,229,243,.03)') + '<radialGradient id="h"><stop offset="0" stop-color="#EBD9B8" stop-opacity=".3"/><stop offset="1" stop-color="#EBD9B8" stop-opacity="0"/></radialGradient>'
/** Apple's icon shape: straight sides, and corners that ease in instead of starting at once.  */
const tile = (() => { const a = 100, b = 924, r = 185.4, k = [1.52866498, 1.08849296, 0.86840694, 0.63149379, 0.07491139, 0.37282383, 0.16905956].map((v) => v * r), corner = (f) => { const p = (x, y) => f(x, y).map((v) => v.toFixed(2)).join(' '); return `L${p(k[0], 0)}C${p(k[1], 0)} ${p(k[2], 0)} ${p(k[3], k[4])}C${p(k[5], k[6])} ${p(k[6], k[5])} ${p(k[4], k[3])}C${p(0, k[2])} ${p(0, k[1])} ${p(0, k[0])}` }; return `M512 100${corner((x, y) => [b - x, a + y])}${corner((x, y) => [b - y, b - x])}${corner((x, y) => [a + x, b - y])}${corner((x, y) => [a + y, a + x])}Z` })()
/** The map from the opening, very quiet. */
const rings = Array.from({ length: 7 }, (_, k) => { let d = ''; for (let i = 0; i <= 72; i++) { const a = i / 72 * Math.PI * 2, r = (330 + k * 62) * (1 + 0.05 * Math.sin(2 * a + 0.8 + k * 0.12) + 0.035 * Math.sin(3 * a - 1 + k * 0.17)); d += `${i ? 'L' : 'M'}${(512 + Math.cos(a) * r * 1.08).toFixed(1)} ${(520 + Math.sin(a) * r * 0.94).toFixed(1)}` } return `<path d="${d}Z" fill="none" stroke="#9DBEEA" stroke-opacity="${(0.13 - k * 0.014).toFixed(3)}" stroke-width="3"/>` }).join('')
const svg = (size, { back, phone, look } = {}) => { const small = look === 'small', z = phone ? 1.2 : small ? 1.1 : 1; return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024"><defs>${paint}<clipPath id="c"><path d="${tile}"/></clipPath></defs>${!back ? '' : phone ? `<rect width="1024" height="1024" fill="url(#b)"/>${rings}` : `<path d="${tile}" fill="url(#b)"/>${small ? '' : `<g clip-path="url(#c)">${rings}</g>`}<path d="${tile}" fill="none" stroke="url(#edge)" stroke-width="${small ? 10 : 4}" clip-path="url(#c)"/>`}<g transform="translate(512 512) scale(${z}) translate(-512 -512)">${back ? '<circle cx="512" cy="600" r="320" fill="url(#h)"/>' : ''}${mark(look)}</g></svg>` }
writeFileSync('build/logo.svg', svg(1024))
const set = join(mkdtempSync(join(tmpdir(), 'icon-')), 'app.iconset'); mkdirSync(set)
const draw = async (file, size, look) => { const tab = await browser.newPage({ viewport: { width: size, height: size } }); await tab.setContent(`<body style="margin:0">${svg(size, look)}`); await tab.screenshot({ path: file, omitBackground: true }); await tab.close() }
await draw('build/icon.png', 1024, { back: true })
for (const n of [180, 512, 1024]) await draw(`src/renderer/public/icon-${n}.png`, n, { back: true, phone: true, look: n < 512 && 'middle' })
for (const n of [16, 32, 128, 256, 512]) for (const x of [1, 2]) await draw(join(set, `icon_${n}x${n}${x === 2 ? '@2x' : ''}.png`), n * x, { back: true, look: n * x <= 64 ? 'small' : n * x < 512 && 'middle' })
await browser.close()
execFileSync('iconutil', ['-c', 'icns', set, '-o', 'build/icon.icns'])
rmSync(join(set, '..'), { recursive: true })
