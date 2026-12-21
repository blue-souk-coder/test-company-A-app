// Draws the logo, the Mac app icon and the iPhone home-screen icon. Run with: node scripts/icon.mjs
// One survey line rises off the map, becomes a house, and returns to the ground. A lit doorway inside, layers of ground below.
import { writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
const round = (points, r) => points.map((p, i) => {
  if (!i) return `M${p}`
  if (i === points.length - 1) return `L${p}`
  const to = (o) => { const l = Math.hypot(o[0] - p[0], o[1] - p[1]), k = Math.min(r, l / 2) / l; return p.map((v, n) => (v + (o[n] - v) * k).toFixed(1)) }
  return `L${to(points[i - 1])}Q${p} ${to(points[i + 1])}`
}).join('')
const line = (d, width, opacity = 1) => `<path d="${d}" fill="none" stroke="url(#l)" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" opacity="${opacity}"/>`
const ground = (y, half, width, opacity) => line(`M${512 - half} ${y}Q512 ${y + 22} ${512 + half} ${y}`, width, opacity)
const mark = `${line(round([[186, 640], [288, 640], [288, 462], [512, 252], [736, 462], [736, 640], [838, 640]], 18), 28)}<path d="${round([[450, 640], [450, 534], [512, 476], [574, 534], [574, 640]], 9)}Z" fill="url(#g)"/>${ground(708, 262, 21, 0.72)}${ground(770, 186, 18, 0.45)}`
const paint = `<linearGradient id="b" x1=".2" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#2B2622"/><stop offset="1" stop-color="#0D0C0B"/></linearGradient><linearGradient id="l" gradientUnits="userSpaceOnUse" x1="260" y1="220" x2="780" y2="820"><stop offset="0" stop-color="#F6E3C8"/><stop offset=".5" stop-color="#D3AA7B"/><stop offset="1" stop-color="#8A6540"/></linearGradient><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF3DC"/><stop offset="1" stop-color="#F2B565"/></linearGradient><radialGradient id="h"><stop offset="0" stop-color="#F2B565" stop-opacity=".36"/><stop offset="1" stop-color="#F2B565" stop-opacity="0"/></radialGradient>`
const svg = (size, back) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024"><defs>${paint}</defs>${back}${mark}</svg>`
const tile = (inset, corner) => `<rect x="${inset}" y="${inset}" width="${1024 - inset * 2}" height="${1024 - inset * 2}" rx="${corner}" fill="url(#b)"/><circle cx="512" cy="580" r="250" fill="url(#h)"/>`
writeFileSync('build/logo.svg', svg(1024, ''))
const browser = await chromium.launch({ channel: 'chrome' })
for (const [file, size, inset, corner] of [['build/icon.png', 1024, 100, 185], ['src/renderer/public/icon-180.png', 180, 0, 0]]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  await page.setContent(`<body style="margin:0">${svg(size, tile(inset, corner))}`)
  await page.screenshot({ path: file, omitBackground: true })
}
await browser.close()
