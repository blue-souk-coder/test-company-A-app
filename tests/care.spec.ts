import { _electron, expect, test, type Page } from '@playwright/test'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join, resolve } from 'node:path'
import { openMenu } from './crew'
import { faults } from './faults'
import { fakeClaude, makeWorld } from './world'

// Looking after the app: what people tell us, a crash and what comes back after it, and an update that waits to be asked.
const SHOTS = resolve(process.env.SHOTS ?? 'test-results/shots')
mkdirSync(SHOTS, { recursive: true })
test.describe.configure({ mode: 'parallel' })
const asks = (mac: Page) => (m: string, p?: unknown) => mac.evaluate(async ([m, p]) => { const r = await (window as any).bridge.call(m, p); if (r?.error) throw new Error(`${m}: ${r.error}`); return r.value }, [m, p] as const)
const shots = (mac: Page) => async (name: string, wait = 700) => { await mac.waitForTimeout(wait); await mac.screenshot({ path: join(SHOTS, `care-${name}.png`) }); expect(await faults(mac, [], true), name).toEqual([]) }
const begin = async (n: number, more: Record<string, string> = {}) => {
  const w = makeWorld({ shared: false }), claude = await fakeClaude(() => [{ type: 'text', text: 'Hello.' }])
  const start = async () => { const app = await _electron.launch({ args: ['.', '--use-mock-keychain'], env: { ...process.env, TCA_TEST_DATA: w.data, TCA_TEST_CLAUDE: claude.url, TCA_TEST_PORT: String(Number(process.env.TCA_TEST_PORT ?? 47898) + 70 + n * 2), ...more } as Record<string, string> }); return { app, mac: await app.firstWindow() } }
  const one = await start(), call = asks(one.mac); await call('connect', { repo: 'acme/test-company-A-KB' }); await call('setKey', { key: 'an-ordinary-stand-in-key' }); await call('update', { name: 'Casey Lane', initials: 'cl', setupDone: true, introSeen: true, tourSeen: true }); await one.mac.reload(); await expect(one.mac.locator('.composer')).toBeVisible()
  return { w, start, one, done: () => { claude.close(); w.done() } }
}

test('feedback is shown whole, sent privately, and never lies over the message box', async () => {
  const got: string[] = [], server = createServer((q, r) => { const all: Buffer[] = []; q.on('data', (d) => all.push(d)); q.on('end', () => { got.push(Buffer.concat(all).toString('latin1')); r.end('{}') }) }); await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok))
  const { one: { app, mac }, w, done } = await begin(0, { TCA_TEST_REPORTS: `http://${'c'.repeat(32)}@127.0.0.1:${(server.address() as AddressInfo).port}/7` }), shot = shots(mac), call = asks(mac), bubble = mac.getByRole('button', { name: 'Tell us something', exact: true }), card = mac.getByRole('dialog', { name: 'Tell us something' })
  try {
    const cdp = await mac.context().newCDPSession(mac)
    for (const [width, height] of [[860, 620], [900, 1240], [1320, 860], [2200, 1240]] as const) {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }); await mac.waitForTimeout(1500)
      const [b, c] = await Promise.all([bubble.boundingBox(), mac.locator('.composer').boundingBox()]); expect(b && c && (b.x >= c.x + c.width || b.y >= c.y + c.height || b.y + b.height <= c.y), `the bubble keeps off the message box at ${width}`).toBe(true); expect(b!.x + b!.width).toBeLessThanOrEqual(width); expect(c!.x + c!.width, `the message box keeps its place at ${width}`).toBeGreaterThan(width / 2 + 200); if (width < 980) expect(width - c!.x - c!.width).toBeLessThan(60)
      await mac.screenshot({ path: join(SHOTS, `care-bubble-${width}.png`) })
    }
    await cdp.send('Emulation.clearDeviceMetricsOverride')
    await mac.locator('.composer textarea').fill('Fernhill Supply owes us for October'); await bubble.click(); await expect(card.getByRole('button', { name: 'I have an idea' })).toBeVisible(); await shot('menu')
    await card.getByRole('button', { name: 'Something broke' }).click(); await expect(card.getByRole('button', { name: 'Send', exact: true })).toBeDisabled(); await card.getByLabel('What happened?').fill('I pressed Commit and nothing moved'); await expect(card.getByRole('checkbox', { name: 'Add a picture of this window' })).not.toBeChecked(); await shot('broken')
    await card.getByRole('checkbox', { name: 'Add a picture of this window' }).click(); await expect(card.locator('.posed img')).toBeVisible(); const box = (await card.locator('.posed').boundingBox())!; await mac.mouse.move(box.x + 30, box.y + 30); await mac.mouse.down(); await mac.mouse.move(box.x + 130, box.y + 90, { steps: 4 }); await mac.mouse.up(); await expect(card.locator('.posed i')).toHaveCount(1); await shot('picture')
    await card.getByText('See exactly what is sent').click(); await expect(card.locator('pre')).toContainText('I pressed Commit and nothing moved'); await expect(card.locator('pre')).toContainText('Screen: Chat'); await expect(card.locator('pre')).not.toContainText('Fernhill'); await card.locator('pre').scrollIntoViewIfNeeded(); await shot('exact')
    expect(got).toHaveLength(0); await card.getByRole('button', { name: 'Send', exact: true }).click(); await expect(card.getByText('It is on its way.')).toBeVisible(); await shot('thanks'); await card.getByRole('button', { name: 'Done' }).click(); await expect(card).toHaveCount(0)
    expect(got).toHaveLength(1); expect(got[0]).toContain('I pressed Commit and nothing moved'); expect(got[0]).toContain('image/png'); for (const no of ['Fernhill', 'Casey', 'acme', 'stand-in-key', w.dir]) expect(got[0]).not.toContain(no)
    await expect(mac.locator('.composer textarea')).toHaveValue('Fernhill Supply owes us for October')
    // From Settings: the button moves into the header, and asking for a connection comes here too
    await openMenu(mac); await mac.getByRole('button', { name: 'Settings', exact: true }).click(); await expect(mac.locator('.tell-bubble')).toHaveCount(0); await mac.getByRole('tab', { name: 'Connections' }).click(); await mac.getByRole('button', { name: /^Request another/ }).click(); await expect(card.getByRole('heading', { name: 'Request a connection' })).toBeVisible(); await shot('request'); await mac.keyboard.press('Escape'); await expect(card).toHaveCount(0); await expect(mac.locator('.sheet')).toBeVisible()
    await mac.getByRole('tab', { name: 'This app' }).click(); await expect(mac.getByText('This is a test copy').or(mac.getByText('Get updates by itself', { exact: true })).first()).toBeVisible(); await shot('settings'); await mac.locator('.sheet').getByRole('button', { name: 'Tell us something', exact: true }).first().click(); await expect(card).toBeVisible(); await card.getByRole('button', { name: 'Close feedback' }).click()
    await call('update', { theme: 'light' }); await mac.reload(); await bubble.click(); await card.getByRole('button', { name: 'What do you think of this?' }).click(); await card.getByRole('button', { name: 'I like it' }).click(); await expect(card.getByRole('button', { name: 'Send', exact: true })).toBeEnabled(); await shot('think-light')
  } finally { await app.close(); server.close(); done() }
})

test('after a crash the words come back, and nothing is sent without a yes', async () => {
  const got: string[] = [], server = createServer((q, r) => { const all: Buffer[] = []; q.on('data', (d) => all.push(d)); q.on('end', () => { got.push(Buffer.concat(all).toString()); r.end('{}') }) }); await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok))
  const { one, start, w, done } = await begin(1, { TCA_TEST_REPORTS: `http://${'c'.repeat(32)}@127.0.0.1:${(server.address() as AddressInfo).port}/7` }); let app = one.app
  try {
    await one.mac.locator('.composer textarea').fill('Half a thought about shipping'); await one.mac.waitForTimeout(2500); await asks(one.mac)('crashed', { name: 'TypeError', message: `Cannot read properties of undefined (reading 'Fernhill')`, stack: '' })
    const over = new Promise((ok) => app.process().once('exit', ok)); process.kill(await app.evaluate(() => process.pid), 'SIGKILL') /* On Windows, app.process() is only the shell around it */; await over
    const two = await start(); app = two.app; const mac = two.mac, shot = shots(mac), card = mac.getByRole('dialog', { name: 'The app stopped' }); await expect(card.getByText('The app closed unexpectedly')).toBeVisible(); await expect(mac.locator('.composer textarea')).toHaveValue('Half a thought about shipping')
    await card.getByText('See this report').click(); await expect(card.locator('pre')).toContainText('TypeError'); await expect(card.locator('pre')).not.toContainText('Fernhill'); await shot('crash'); expect(got).toHaveLength(0)
    await card.getByRole('button', { name: 'Yes, send reports' }).click(); await expect.poll(() => got.length).toBeGreaterThan(0); expect(got.join()).not.toContain('Fernhill'); await expect(card.getByRole('button', { name: 'Tell us what you were doing' })).toBeVisible(); await shot('crash-story'); await card.getByRole('button', { name: 'Tell us what you were doing' }).click()
    await mac.getByLabel('What were you doing?').fill('Opening Settings'); await mac.locator('.care-card').getByRole('button', { name: 'Send', exact: true }).click(); await expect(mac.getByText('It is on its way.')).toBeVisible(); await mac.getByRole('button', { name: 'Done' }).click(); await expect(card).toHaveCount(0)
    // A proper goodbye asks nothing
    await app.close(); const three = await start(); app = three.app; await expect(three.mac.locator('.composer')).toBeVisible(); await three.mac.waitForTimeout(1500); await expect(three.mac.locator('.care-card')).toHaveCount(0); expect(existsSync(join(w.data, 'reports.json'))).toBe(true)
    // The window alone fails: it comes back by itself, with the words in it
    await three.mac.locator('.composer textarea').fill('Another thought'); await three.mac.waitForTimeout(2500); await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0]!.webContents.forcefullyCrashRenderer() })
    const back = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.webContents.executeJavaScript(`[document.querySelector('.composer textarea')?.value, document.querySelector('.care-card h2')?.textContent].join('|')`).catch(() => '')); await expect.poll(back, { timeout: 30_000 }).toBe('Another thought|Something in the app stopped')
  } finally { await app.close().catch(() => {}); server.close(); done() }
})

test('an update waits, says what is new, and restarts only from a click', async () => {
  const { one: { app, mac }, w, done } = await begin(2), shot = shots(mac), chip = mac.getByRole('button', { name: 'Update ready' })
  try {
    await expect.poll(async () => !!(await asks(mac)('state') as { care: { update: { looked: string } } }).care.update.looked).toBe(true) /* The app looks once by itself just after it opens. That look has to be over, or it finds this update before the button is pressed */; await expect(chip).toHaveCount(0); writeFileSync(join(w.data, 'update.json'), JSON.stringify({ version: '1.0.0-beta.9', notes: '- The app opens faster\n- Commits explain what changed in fewer words' })); await mac.locator('.composer textarea').fill('Not sent yet')
    await openMenu(mac); await mac.getByRole('button', { name: 'Settings', exact: true }).click(); await mac.getByRole('tab', { name: 'This app' }).click(); await mac.getByRole('button', { name: 'Look now' }).click(); await expect(mac.getByText('Version 1.00 Beta 9 is ready.')).toBeVisible(); await shot('update-settings'); await mac.locator('.sheet').getByRole('button', { name: /^Close/ }).last().click()
    await expect(chip).toBeVisible(); await mac.waitForTimeout(2500); expect(existsSync(join(w.data, 'restarted'))).toBe(false); await chip.click(); await expect(mac.getByText('The app opens faster')).toBeVisible(); await shot('update')
    // A file on an unsent message would be lost, so the restart waits for it
    await mac.keyboard.press('Escape'); await mac.locator('input[type=file][multiple]').setInputFiles('tests/fixtures/files/birch-books.xlsx'); await expect(mac.locator('.attached')).toBeVisible(); await chip.click(); await mac.getByRole('button', { name: 'Restart to update' }).click(); await expect(mac.getByText('A file is waiting on your message.')).toBeVisible(); expect(existsSync(join(w.data, 'restarted'))).toBe(false); await shot('update-waits')
    await mac.locator('.attached button').first().click(); if (!(await mac.getByRole('button', { name: 'Restart to update' }).isVisible())) await chip.click(); await mac.getByRole('button', { name: 'Restart to update' }).click(); await expect.poll(() => existsSync(join(w.data, 'restarted'))).toBe(true); expect(await mac.evaluate(() => localStorage.getItem('unsent'))).toBe('Not sent yet')
  } finally { await app.close(); done() }
})

test('without a private address, feedback opens a filled-in email', async () => {
  const { one: { app, mac }, w, done } = await begin(3), card = mac.getByRole('dialog', { name: 'Tell us something' })
  try {
    await mac.getByRole('button', { name: 'Tell us something', exact: true }).click(); await card.getByRole('button', { name: 'I have an idea' }).click(); await card.getByLabel('What would help?').fill('A calendar beside the brief'); await shots(mac)('mail'); await card.getByRole('button', { name: 'Open the email' }).click(); await expect(card.getByText('Your email is ready')).toBeVisible()
    const url = readFileSync(join(w.data, 'mail.txt'), 'utf8'); expect(url).toMatch(/^mailto:/); expect(decodeURIComponent(url)).toContain('A calendar beside the brief')
  } finally { await app.close(); done() }
})
