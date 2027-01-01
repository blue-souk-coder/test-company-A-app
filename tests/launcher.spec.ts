import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { openMenu } from './crew'
import { faults } from './faults'
import { fakeClaude, makeWorld } from './world'

// The launcher, with an update that arrives in pieces
const SHOTS = resolve(process.env.SHOTS ?? 'test-results/shots'); mkdirSync(SHOTS, { recursive: true })
const asks = (mac: Page) => (m: string, p?: unknown) => mac.evaluate(async ([m, p]) => { const r = await (window as any).bridge.call(m, p); if (r?.error) throw new Error(`${m}: ${r.error}`); return r.value }, [m, p] as const)
const begin = async () => {
  const w = makeWorld({ shared: false }), claude = await fakeClaude(() => [{ type: 'text', text: 'Carrier A.' }]), wrong: string[] = []
  const open = async () => { const app = await _electron.launch({ args: ['.', '--use-mock-keychain'], env: { ...process.env, TCA_TEST_DATA: w.data, TCA_TEST_CLAUDE: claude.url, TCA_TEST_LAUNCHER: '1', TCA_TEST_PORT: String(Number(process.env.TCA_TEST_PORT ?? 47898) + test.info().parallelIndex + 120) } as Record<string, string> }), mac = await app.firstWindow(); mac.on('pageerror', (e) => wrong.push(e.message)); return { app, mac } }
  const first = await open(), call = asks(first.mac); await expect(first.mac.locator('.cover')).toBeVisible(); await expect(first.mac.locator('.doorway')).toHaveCount(0) // Somebody new meets the opening, not this
  await call('connect', { repo: 'acme/test-company-A-KB' }); await call('setKey', { key: 'an-ordinary-stand-in-key' }); await call('update', { name: 'Casey Lane', initials: 'cl', setupDone: true, introSeen: true, tourSeen: true }); await first.mac.reload(); await expect(first.mac.locator('.composer')).toBeVisible(); await first.app.close()
  return { w, open, wrong, done: () => { claude.close(); w.done() } }
}
const size = (app: ElectronApplication) => app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]!; return [...w.getSize(), w.isResizable()] })
const shot = async (mac: Page, name: string) => { await mac.waitForTimeout(900); await mac.screenshot({ path: join(SHOTS, `launcher-${name}.png`) }); expect(await faults(mac, [], true), name).toEqual([]) }

test('the launcher gets an update while you watch, and installs it when you say so', async () => {
  const { w, open, wrong, done } = await begin(); writeFileSync(join(w.data, 'update.json'), JSON.stringify({ version: '1.0.0-beta.99', notes: '- Answers arrive sooner\n- Clearer names for your commits', slow: 6000 })); const { app, mac } = await open()
  try {
    const go = mac.getByRole('button', { name: 'Open', exact: true }), bar = mac.getByRole('progressbar'); await expect(go).toBeFocused(); await expect(bar).toBeVisible({ timeout: 10_000 }); await expect.poll(async () => Number(await bar.getAttribute('aria-valuenow'))).toBeGreaterThan(20); await expect(mac.locator('.door-news')).toHaveCount(0); await mac.getByRole('button', { name: 'What is new' }).click(); await expect(mac.getByText('Answers arrive sooner')).toBeVisible(); await expect(go).toBeEnabled(); await shot(mac, 'getting')
    await expect(mac.getByText('Version 1.00 Beta 99 is ready')).toBeVisible({ timeout: 15_000 }); await shot(mac, 'ready'); expect(existsSync(join(w.data, 'restarted'))).toBe(false)
    expect(await size(app)).toEqual([920, 580, false]); await mac.getByRole('button', { name: 'Update now' }).click(); await expect.poll(() => existsSync(join(w.data, 'restarted'))).toBe(true)
    await mac.getByRole('button', { name: 'Not now' }).click(); await expect(mac.locator('.composer')).toBeVisible(); const big = await size(app); expect(big[0]).toBeGreaterThan(920); expect(big[2]).toBe(true); await shot(mac, 'grown'); await expect(mac.getByRole('button', { name: 'Update ready' })).toBeVisible(); expect(wrong).toEqual([])
  } finally { await app.close(); done() }
})
test('the launcher opens with one press, comes back next time, and can be kept for updates only', async () => {
  const { w, open, wrong, done } = await begin(); writeFileSync(join(w.data, 'updates.json'), JSON.stringify({ auto: true, show: 'always', seen: '1.0.0-beta.1' })); let { app, mac } = await open()
  try {
    await expect(mac.getByText('You have the newest version')).toBeVisible({ timeout: 15_000 }); await expect(mac.locator('.door-news'), 'nothing is open until somebody asks').toHaveCount(0); await shot(mac, 'clean'); await mac.getByRole('button', { name: 'What is new' }).click(); await expect(mac.locator('.door-news li').first()).toBeVisible(); await shot(mac, 'news'); await mac.keyboard.press('Escape'); await expect(mac.locator('.door-news')).toHaveCount(0); await shot(mac, 'newest'); await mac.getByRole('button', { name: 'Open', exact: true }).focus(); await mac.keyboard.press('Enter'); await expect(mac.locator('.composer')).toBeVisible(); await mac.reload(); await expect(mac.locator('.composer')).toBeVisible()
    await openMenu(mac); await mac.getByRole('button', { name: 'Settings', exact: true }).click(); await mac.getByRole('tab', { name: 'This app' }).click(); await mac.getByRole('button', { name: 'After an update' }).click(); await expect(mac.getByRole('button', { name: 'After an update' })).toHaveAttribute('aria-pressed', 'true'); await shot(mac, 'setting'); await app.close()
    ;({ app, mac } = await open()); await expect(mac.locator('.composer')).toBeVisible(); await expect(mac.locator('.doorway')).toHaveCount(0); await app.close()
    const at = join(w.data, 'updates.json'); writeFileSync(at, JSON.stringify({ ...JSON.parse(readFileSync(at, 'utf8')), seen: '1.0.0-beta.1' })); ({ app, mac } = await open()); await expect(mac.locator('.doorway')).toBeVisible(); await app.close()
    // No way to look, and somebody who switched looking off: the way in is the same
    writeFileSync(join(w.data, 'update.json'), 'not json'); ({ app, mac } = await open()); await expect(mac.getByText('I could not look for a new version')).toBeVisible({ timeout: 15_000 }); await shot(mac, 'missed'); rmSync(join(w.data, 'update.json')); await mac.getByRole('button', { name: 'Look now' }).click(); await expect(mac.getByText('You have the newest version')).toBeVisible(); await app.close()
    writeFileSync(at, JSON.stringify({ auto: false, show: 'always', seen: '' })); ({ app, mac } = await open()); await expect(mac.getByText('Updates by themselves are off')).toBeVisible(); await mac.waitForTimeout(2500); await expect(mac.getByRole('button', { name: 'Look now' })).toBeVisible(); await mac.getByRole('button', { name: 'Open', exact: true }).click(); await expect(mac.locator('.composer')).toBeVisible(); expect(wrong).toEqual([])
  } finally { await app.close().catch(() => {}); done() }
})
