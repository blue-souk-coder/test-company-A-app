// Draws the app icon and the iPhone home-screen icon. Run with: node scripts/icon.mjs
import { chromium } from '@playwright/test'
const line = (i) => {
  const r = 92 + i * 62, wander = 5 + i * 6, points = []
  for (let n = 0; n < 180; n++) {
    const a = (n / 180) * Math.PI * 2, d = wander * (0.6 * Math.sin(2 * a + 0.7 + i * 0.12) + 0.4 * Math.sin(3 * a - 1.1 + i * 0.1))
    points.push(`${(512 + Math.cos(a) * (r + d)).toFixed(1)} ${(512 + Math.sin(a) * (r + d)).toFixed(1)}`)
  }
  return `<path d="M${points.join('L')}Z" fill="none" stroke="url(#l)" stroke-width="${i ? 17 : 21}" opacity="${1 - i * 0.13}"/>`
}
const draw = (size, inset, round) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024"><defs><linearGradient id="b" x1=".2" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#2B2622"/><stop offset="1" stop-color="#0D0C0B"/></linearGradient><linearGradient id="l" gradientUnits="userSpaceOnUse" x1="200" y1="160" x2="840" y2="880"><stop offset="0" stop-color="#F6E3C8"/><stop offset=".5" stop-color="#C99F70"/><stop offset="1" stop-color="#6E4D2E"/></linearGradient></defs><rect x="${inset}" y="${inset}" width="${1024 - inset * 2}" height="${1024 - inset * 2}" rx="${round}" fill="url(#b)"/>${[0, 1, 2, 3].map(line).join('')}</svg>`
const browser = await chromium.launch({ channel: 'chrome' })
for (const [file, size, inset, round] of [['build/icon.png', 1024, 100, 185], ['src/renderer/public/icon-180.png', 180, 0, 0]]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  await page.setContent(`<body style="margin:0">${draw(size, inset, round)}`)
  await page.screenshot({ path: file, omitBackground: true })
}
await browser.close()
