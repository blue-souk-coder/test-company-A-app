// Draws the logo, the Mac app icon and the iPhone home-screen icon. Run with: node scripts/icon.mjs
// The mark is an open book standing up: its two pages meet at the spine and make a house, and part at the foot into a lit doorway.
import { writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
const page = 'M512 240C444 312 344 372 268 414Q230 436 230 480V628Q230 672 274 676C356 684 420 704 466 752C466 642 479 560 512 484Z'
const mark = `<path d="${page}" fill="url(#lit)"/><path d="${page}" transform="translate(1024 0) scale(-1 1)" fill="url(#shade)"/><path d="M512 484C479 560 466 642 466 752Q512 786 558 752C558 642 545 560 512 484Z" fill="url(#door)"/>`
const paint = `<linearGradient id="b" x1=".3" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="#16263F"/><stop offset="1" stop-color="#05080F"/></linearGradient><linearGradient id="lit" gradientUnits="userSpaceOnUse" x1="250" y1="290" x2="520" y2="730"><stop offset="0" stop-color="#F7DFBC"/><stop offset="1" stop-color="#BC8D58"/></linearGradient><linearGradient id="shade" gradientUnits="userSpaceOnUse" x1="520" y1="280" x2="240" y2="700"><stop offset="0" stop-color="#A97A48"/><stop offset="1" stop-color="#74502D"/></linearGradient><linearGradient id="door" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF9EE"/><stop offset="1" stop-color="#F6BC6B"/></linearGradient><radialGradient id="h"><stop offset="0" stop-color="#F2B565" stop-opacity=".26"/><stop offset="1" stop-color="#F2B565" stop-opacity="0"/></radialGradient>`
const svg = (size, back) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024"><defs>${paint}</defs>${back}${mark}</svg>`
// The Mac tile has its own corners. The iPhone rounds its own.
const tile = (whole) => `${whole ? '<rect width="1024" height="1024" fill="url(#b)"/>' : '<rect x="100" y="100" width="824" height="824" rx="186" fill="url(#b)"/>'}<circle cx="512" cy="600" r="320" fill="url(#h)"/>`
writeFileSync('build/logo.svg', svg(1024, ''))
const browser = await chromium.launch({ channel: 'chrome' })
for (const [file, size, whole] of [['build/icon.png', 1024, false], ['src/renderer/public/icon-180.png', 180, true]]) {
  const tab = await browser.newPage({ viewport: { width: size, height: size } })
  await tab.setContent(`<body style="margin:0">${svg(size, tile(whole))}`)
  await tab.screenshot({ path: file, omitBackground: true })
}
await browser.close()
