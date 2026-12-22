// Draws the logo, the Mac app icon and the iPhone home-screen icon. Run with: node scripts/icon.mjs
// The mark is the house from the opening, in white gold sand: one line makes the walls and the roof, and stops on each side of a lit doorway.
// Small sizes get their own drawing: solid, a heavier line and no map, so it stays clear in the Dock and in Finder.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from '@playwright/test'
/** Kept in step with MARK in src/renderer/src/night.ts. */
const house = 'M404 764H318Q274 764 274 721V474Q274 450 294 433L481 267Q512 241 543 267L730 433Q750 450 750 474V721Q750 764 706 764H620', door = 'M512 435C468 560 442 668 442 783H582C582 668 556 560 512 435Z'
const browser = await chromium.launch({ channel: 'chrome' })
/** The same grains the app draws, as SVG paths. */
const grains = await (async () => { const tab = await browser.newPage(), out = await tab.evaluate(([house, door]) => { const c = document.createElement('canvas').getContext('2d'), H = new Path2D(house), D = new Path2D(door), r = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s) }, out = { house: '', door: '' }; c.lineCap = c.lineJoin = 'round'
  for (let k = 0, n = 0; n < 9000 && k < 120000; k++) { const x = 240 + r(k, 21) * 544, y = 215 + r(k, 22) * 580; c.lineWidth = r(k, 25) < 0.8 ? 32 : r(k, 25) < 0.96 ? 42 : 54; const p = c.isPointInPath(D, x, y) ? 'door' : c.isPointInStroke(H, x, y) ? 'house' : ''; if (!p) continue; const a = r(k, 23) * Math.PI, l = 0.8 + 2 * r(k, 24), X = Math.cos(a) * l, Y = Math.sin(a) * l; out[p] += `M${(x - X).toFixed(1)} ${(y - Y).toFixed(1)}L${(x + X).toFixed(1)} ${(y + Y).toFixed(1)}`; n++ } return out }, [house, door]); await tab.close(); return out })()
const stroke = (d, width, more = '') => `<path d="${d}" fill="none" stroke="url(#lit)" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`
// Made of sand where grains can be seen, and solid where they cannot
const mark = (small) => small ? `${stroke(house.replace('M404', 'M386').replace('H620', 'H638'), 58)}<path d="${door}" fill="url(#door)"/>` : `${stroke(house, 32, 'opacity=".5"')}${stroke(grains.house, 3)}<path d="${door}" fill="url(#door)" opacity=".56"/><path d="${grains.door}" stroke="url(#door)" stroke-width="3" stroke-linecap="round"/>`
const line = (id, x1, y1, x2, y2, a, b) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`
const paint = line('b', 347, 100, 677, 924, '#1B3157', '#050912') + line('lit', 290, 240, 740, 780, '#FFFDF5', '#DECBA3') + line('door', 0, 435, 0, 783, '#FFFFFF', '#F0DCB2') + line('edge', 0, 100, 0, 924, 'rgba(219,229,243,.34)', 'rgba(219,229,243,.03)') + '<radialGradient id="h"><stop offset="0" stop-color="#EBD9B8" stop-opacity=".3"/><stop offset="1" stop-color="#EBD9B8" stop-opacity="0"/></radialGradient>'
/** Apple's icon shape: straight sides, and corners that ease in instead of starting at once.  */
const tile = (() => { const a = 100, b = 924, r = 185.4, k = [1.52866498, 1.08849296, 0.86840694, 0.63149379, 0.07491139, 0.37282383, 0.16905956].map((v) => v * r), corner = (f) => { const p = (x, y) => f(x, y).map((v) => v.toFixed(2)).join(' '); return `L${p(k[0], 0)}C${p(k[1], 0)} ${p(k[2], 0)} ${p(k[3], k[4])}C${p(k[5], k[6])} ${p(k[6], k[5])} ${p(k[4], k[3])}C${p(0, k[2])} ${p(0, k[1])} ${p(0, k[0])}` }; return `M512 100${corner((x, y) => [b - x, a + y])}${corner((x, y) => [b - y, b - x])}${corner((x, y) => [a + x, b - y])}${corner((x, y) => [a + y, a + x])}Z` })()
/** The map from the opening, very quiet. */
const rings = Array.from({ length: 7 }, (_, k) => { let d = ''; for (let i = 0; i <= 72; i++) { const a = i / 72 * Math.PI * 2, r = (330 + k * 62) * (1 + 0.05 * Math.sin(2 * a + 0.8 + k * 0.12) + 0.035 * Math.sin(3 * a - 1 + k * 0.17)); d += `${i ? 'L' : 'M'}${(512 + Math.cos(a) * r * 1.08).toFixed(1)} ${(520 + Math.sin(a) * r * 0.94).toFixed(1)}` } return `<path d="${d}Z" fill="none" stroke="#9DBEEA" stroke-opacity="${(0.13 - k * 0.014).toFixed(3)}" stroke-width="3"/>` }).join('')
const svg = (size, { back, phone, small } = {}) => { const z = phone ? 1.2 : small ? 1.1 : 1; return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024"><defs>${paint}<clipPath id="c"><path d="${tile}"/></clipPath></defs>${!back ? '' : phone ? `<rect width="1024" height="1024" fill="url(#b)"/>${rings}` : `<path d="${tile}" fill="url(#b)"/>${small ? '' : `<g clip-path="url(#c)">${rings}</g>`}<path d="${tile}" fill="none" stroke="url(#edge)" stroke-width="${small ? 10 : 4}" clip-path="url(#c)"/>`}<g transform="translate(512 512) scale(${z}) translate(-512 -512)">${back ? '<circle cx="512" cy="600" r="320" fill="url(#h)"/>' : ''}${mark(small)}</g></svg>` }
writeFileSync('build/logo.svg', svg(1024))
const set = join(mkdtempSync(join(tmpdir(), 'icon-')), 'app.iconset'); mkdirSync(set)
const draw = async (file, size, look) => { const tab = await browser.newPage({ viewport: { width: size, height: size } }); await tab.setContent(`<body style="margin:0">${svg(size, look)}`); await tab.screenshot({ path: file, omitBackground: true }); await tab.close() }
await draw('build/icon.png', 1024, { back: true })
await draw('src/renderer/public/icon-180.png', 180, { back: true, phone: true })
for (const n of [16, 32, 128, 256, 512]) for (const x of [1, 2]) await draw(join(set, `icon_${n}x${n}${x === 2 ? '@2x' : ''}.png`), n * x, { back: true, small: n * x <= 64 })
await browser.close()
execFileSync('iconutil', ['-c', 'icns', set, '-o', 'build/icon.icns'])
rmSync(join(set, '..'), { recursive: true })
