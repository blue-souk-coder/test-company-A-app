// Draws the logo, the Mac app icon and the iPhone home-screen icon. Run with: node scripts/icon.mjs
// The mark is an open book standing up: its two pages meet at the spine and make a house, and part at the foot into a lit doorway.
// Small sizes get their own drawing: a larger mark, a wider doorway and no fine lines, so it stays clear in the Dock and in Finder.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from '@playwright/test'
const page = 'M512 240C444 312 344 372 268 414Q230 436 230 480V628Q230 672 274 676C356 684 420 704 466 752C466 642 479 560 512 484Z'
const mark = (small) => { const w = small ? 62 : 46, l = 512 - w, r = 512 + w, top = small ? 450 : 484; return `<path d="${page}" fill="url(#lit)"/><path d="${page}" transform="translate(1024 0) scale(-1 1)" fill="url(#shade)"/><path d="M512 ${top}C${512 - w * 0.72} 560 ${l} 642 ${l} ${small ? 738 : 752}Q512 ${small ? 792 : 786} ${r} ${small ? 738 : 752}C${r} 642 ${512 + w * 0.72} 560 512 ${top}Z" fill="url(#door)"/>` }
const line = (id, x1, y1, x2, y2, a, b) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`
const paint = line('b', 347, 100, 677, 924, '#1A2D4C', '#050912') + line('lit', 250, 290, 520, 730, '#FAE6C8', '#C79A65') + line('shade', 520, 280, 760, 700, '#B98A57', '#84603A') + line('door', 0, 484, 0, 770, '#FFFBF3', '#F8C27A') + line('edge', 0, 100, 0, 924, 'rgba(219,229,243,.34)', 'rgba(219,229,243,.03)') + '<radialGradient id="h"><stop offset="0" stop-color="#F2B565" stop-opacity=".3"/><stop offset="1" stop-color="#F2B565" stop-opacity="0"/></radialGradient>'
/** Apple's icon shape: straight sides, and corners that ease in instead of starting at once. Kept in step with TILE in night.ts. */
const tile = (() => { const a = 100, b = 924, r = 185.4, k = [1.52866498, 1.08849296, 0.86840694, 0.63149379, 0.07491139, 0.37282383, 0.16905956].map((v) => v * r), corner = (f) => { const p = (x, y) => f(x, y).map((v) => v.toFixed(2)).join(' '); return `L${p(k[0], 0)}C${p(k[1], 0)} ${p(k[2], 0)} ${p(k[3], k[4])}C${p(k[5], k[6])} ${p(k[6], k[5])} ${p(k[4], k[3])}C${p(0, k[2])} ${p(0, k[1])} ${p(0, k[0])}` }; return `M512 100${corner((x, y) => [b - x, a + y])}${corner((x, y) => [b - y, b - x])}${corner((x, y) => [a + x, b - y])}${corner((x, y) => [a + y, a + x])}Z` })()
/** The map from the opening. Kept in step with RINGS in src/renderer/src/night.ts. */
const rings = Array.from({ length: 7 }, (_, k) => { let d = ''; for (let i = 0; i <= 72; i++) { const a = i / 72 * Math.PI * 2, r = (330 + k * 62) * (1 + 0.05 * Math.sin(2 * a + 0.8 + k * 0.12) + 0.035 * Math.sin(3 * a - 1 + k * 0.17)); d += `${i ? 'L' : 'M'}${(512 + Math.cos(a) * r * 1.08).toFixed(1)} ${(520 + Math.sin(a) * r * 0.94).toFixed(1)}` } return `<path d="${d}Z" fill="none" stroke="#9DBEEA" stroke-opacity="${(0.17 - k * 0.018).toFixed(3)}" stroke-width="3"/>` }).join('')
const svg = (size, { back, phone, small } = {}) => { const z = phone ? 1.2 : small ? 1.1 : 1; return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024"><defs>${paint}<clipPath id="c"><path d="${tile}"/></clipPath></defs>${!back ? '' : phone ? `<rect width="1024" height="1024" fill="url(#b)"/>${rings}` : `<path d="${tile}" fill="url(#b)"/>${small ? '' : `<g clip-path="url(#c)">${rings}</g>`}<path d="${tile}" fill="none" stroke="url(#edge)" stroke-width="${small ? 10 : 4}" clip-path="url(#c)"/>`}<g transform="translate(512 512) scale(${z}) translate(-512 -512)">${back ? '<circle cx="512" cy="600" r="320" fill="url(#h)"/>' : ''}${mark(small)}</g></svg>` }
writeFileSync('build/logo.svg', svg(1024))
const browser = await chromium.launch({ channel: 'chrome' }), set = join(mkdtempSync(join(tmpdir(), 'icon-')), 'app.iconset'); mkdirSync(set)
const draw = async (file, size, look) => { const tab = await browser.newPage({ viewport: { width: size, height: size } }); await tab.setContent(`<body style="margin:0">${svg(size, look)}`); await tab.screenshot({ path: file, omitBackground: true }); await tab.close() }
await draw('build/icon.png', 1024, { back: true })
await draw('src/renderer/public/icon-180.png', 180, { back: true, phone: true })
for (const n of [16, 32, 128, 256, 512]) for (const x of [1, 2]) await draw(join(set, `icon_${n}x${n}${x === 2 ? '@2x' : ''}.png`), n * x, { back: true, small: n * x <= 64 })
await browser.close()
execFileSync('iconutil', ['-c', 'icns', set, '-o', 'build/icon.icns'])
rmSync(join(set, '..'), { recursive: true })
