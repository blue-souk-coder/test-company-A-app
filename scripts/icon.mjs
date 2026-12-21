// Draws the app icon and the iPhone home-screen icon. Run with: node scripts/icon.mjs
import { chromium } from '@playwright/test'
const stone = '<defs><radialGradient id="g" cx="34%" cy="24%" r="85%"><stop offset="0" stop-color="#FBE3C8"/><stop offset=".52" stop-color="#DDA36C"/><stop offset="1" stop-color="#A0633A"/></radialGradient><radialGradient id="b" cx="50%" cy="68%" r="75%"><stop offset="0" stop-color="#4A3423"/><stop offset="1" stop-color="#12100E"/></radialGradient></defs>'
const face = '<path d="M52 4C76 3 96 20 96 47C97 76 78 97 50 96C22 97 3 78 4 50C4 22 26 5 52 4Z" fill="url(#g)"/><g fill="#2A1E14"><ellipse cx="37" cy="47" rx="4" ry="4.700"/><ellipse cx="63" cy="47" rx="4" ry="4.700"/></g><path d="M43 59q7 6 14 0" stroke="#2A1E14" stroke-width="4.200" stroke-linecap="round" fill="none"/>'
const draw = (size, inset, round) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024">${stone}<rect x="${inset}" y="${inset}" width="${1024 - inset * 2}" height="${1024 - inset * 2}" rx="${round}" fill="url(#b)"/><g transform="translate(242 242) scale(5.400)">${face}</g></svg>`
const browser = await chromium.launch({ channel: 'chrome' })
for (const [file, size, inset, round] of [['build/icon.png', 1024, 100, 185], ['src/renderer/public/icon-180.png', 180, 0, 0]]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  await page.setContent(`<body style="margin:0">${draw(size, inset, round)}`)
  await page.screenshot({ path: file, omitBackground: true })
}
await browser.close()
