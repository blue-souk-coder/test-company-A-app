import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { openMenu } from './crew'
import { faults } from './faults'
import { fakeClaude, makeWorld } from './world'

// The music, measured where it leaves the app. The computer running this stays silent
const SHOTS = resolve(process.env.SHOTS ?? 'test-results/shots'); mkdirSync(SHOTS, { recursive: true })
const asks = (mac: Page) => (m: string, p?: unknown) => mac.evaluate(async ([m, p]) => { const r = await (window as any).bridge.call(m, p); if (r?.error) throw new Error(`${m}: ${r.error}`); return r.value }, [m, p] as const)
const open = async (data: string, claude: string, n: number) => {
  const app = await _electron.launch({ args: ['.', '--use-mock-keychain'], env: { ...process.env, TCA_TEST_DATA: data, TCA_TEST_CLAUDE: claude, TCA_TEST_PORT: String(Number(process.env.TCA_TEST_PORT ?? 47898) + n) } as Record<string, string> }), mac = await app.firstWindow()
  await mac.addInitScript(() => {
    const w = window as any; w.starts = []; w.letGo = 0; w.front = true; document.hasFocus = () => w.front
    const join = AudioNode.prototype.connect as any; AudioNode.prototype.connect = function (this: AudioNode, to: any, ...x: any[]) { if (to instanceof AudioDestinationNode) { w.ear = this.context.createAnalyser(); w.ear.fftSize = 8192; join.call(this, w.ear) } return join.call(this, to, ...x) } as any
    const start = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (when?: number, from?: number) { w.starts.push({ from: from ?? 0, long: this.buffer!.duration, loop: this.loop }); return start.call(this, when, from) }
    const close = AudioContext.prototype.close; AudioContext.prototype.close = function () { w.letGo++; return close.call(this) }
  }); await mac.reload(); return { app, mac }
}
const plays = (mac: Page, what: string) => expect.poll(() => mac.evaluate(() => document.documentElement.dataset.music ?? ''), { timeout: 15_000 }).toBe(what)
const heard = (mac: Page) => mac.evaluate(() => { const e = (window as any).ear as AnalyserNode, x = new Float32Array(e.fftSize); e.getFloatTimeDomainData(x); return Math.sqrt(x.reduce((a, b) => a + b * b, 0) / x.length) })
const starts = (mac: Page) => mac.evaluate(() => (window as any).starts as { from: number; long: number; loop: boolean }[])
const shot = async (mac: Page, name: string) => { await mac.screenshot({ path: join(SHOTS, `music-${name}.png`) }); expect(await faults(mac, [], true), name).toEqual([]) }

test('music in the opening: it starts with Open, follows the story, can be turned off, and ends with it', async () => {
  const w = makeWorld({ shared: false }), claude = await fakeClaude(() => []); let app: ElectronApplication | undefined
  try {
    const at = await open(w.data, claude.url, 98); app = at.app; const { mac } = at, call = asks(mac), button = mac.getByRole('button', { name: 'Music' })
    expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.webContents.isAudioMuted())).toBe(true)
    await expect(button).toHaveAttribute('aria-pressed', 'true'); await plays(mac, ''); expect(await starts(mac)).toEqual([]); await shot(mac, 'cover')
    await mac.getByRole('button', { name: 'Open' }).click(); await plays(mac, 'bed'); await expect.poll(() => heard(mac), { timeout: 10_000 }).toBeGreaterThan(0.002); expect(await heard(mac)).toBeLessThan(0.2)
    await mac.getByRole('button', { name: 'Continue' }).click({ timeout: 40_000 }); await plays(mac, 'story'); await mac.waitForTimeout(2500); await shot(mac, 'story')
    // Somebody who skips ahead takes the music along
    for (let i = 0; i < 3; i++) { await mac.keyboard.press('ArrowRight'); await mac.waitForTimeout(400) } await expect.poll(async () => (await starts(mac)).at(-1)!.from, { timeout: 5000 }).toBeGreaterThan(15); await expect.poll(() => heard(mac)).toBeGreaterThan(0.002)
    await button.click(); await expect(button).toHaveAttribute('aria-pressed', 'false'); await plays(mac, ''); await expect.poll(() => mac.evaluate(() => (window as any).letGo)).toBe(1); expect((await call('state')).settings.music).toEqual({ intro: false, app: false, volume: 0.6 })
    await button.click(); await plays(mac, 'story'); expect((await starts(mac)).at(-1)!.from).toBeGreaterThan(15)
    for (let i = 0; i < 5; i++) { await mac.keyboard.press('ArrowRight'); await mac.waitForTimeout(400) } await expect(mac.locator('.chief-says h1')).toBeVisible({ timeout: 20_000 }); await plays(mac, 'bed'); const last = (await starts(mac)).at(-1)!; expect(last.loop).toBe(true); expect(Math.abs(last.long - 8 * 6 * 60 / 104)).toBeLessThan(0.002); await shot(mac, 'end')
    await mac.locator('.chief-says button.primary').click(); await expect(mac.locator('.intro')).toHaveCount(0, { timeout: 15_000 }); await plays(mac, ''); await expect.poll(() => mac.evaluate(() => (window as any).letGo), { timeout: 10_000 }).toBe(2)
  } finally { await app?.close().catch(() => {}); claude.close(); w.done() }
})

test('music while working: off until asked for, quiet when nobody is looking, and remembered', async () => {
  const w = makeWorld({ shared: false }), claude = await fakeClaude(() => []); let app: ElectronApplication | undefined
  try {
    const at = await open(w.data, claude.url, 99); app = at.app; const { mac } = at, call = asks(mac)
    await call('connect', { repo: 'acme/test-company-A-KB' }); await call('setKey', { key: 'an-ordinary-stand-in-key' }); await call('update', { name: 'Casey Lane', initials: 'cl', setupDone: true, introSeen: true, tourSeen: true }); await mac.reload(); await expect(mac.locator('.composer')).toBeVisible(); await plays(mac, ''); expect(await starts(mac)).toEqual([])
    await openMenu(mac); await mac.getByRole('button', { name: 'Settings', exact: true }).click(); await mac.getByRole('tab', { name: 'Appearance' }).click(); const on = mac.getByRole('switch', { name: 'Play music while I work' }); await on.scrollIntoViewIfNeeded(); await expect(on).not.toBeChecked(); await on.click(); await plays(mac, 'app'); await expect.poll(() => heard(mac), { timeout: 10_000 }).toBeGreaterThan(0.0005); await shot(mac, 'settings')
    const slide = mac.getByRole('slider', { name: 'Music volume' }); await slide.focus(); const soft = await heard(mac); for (let i = 0; i < 8; i++) await slide.press('ArrowRight'); await expect.poll(async () => (await call('state')).settings.music).toEqual({ intro: true, app: true, volume: 1 }); await expect.poll(() => heard(mac)).toBeGreaterThan(soft)
    const front = (yes: boolean) => mac.evaluate((yes) => { (window as any).front = yes; dispatchEvent(new Event(yes ? 'focus' : 'blur')) }, yes)
    await front(false); await plays(mac, ''); await expect.poll(() => mac.evaluate(() => (window as any).ear.context.state)).toBe('suspended'); const n = (await starts(mac)).length; await front(true); await plays(mac, 'app'); expect(await starts(mac)).toHaveLength(n); await expect.poll(() => mac.evaluate(() => (window as any).ear.context.state)).toBe('running')
    await mac.reload(); await expect(mac.locator('.composer')).toBeVisible(); await plays(mac, 'app')
    await call('update', { music: { intro: true, app: false, volume: 1 } }); await plays(mac, ''); await expect.poll(() => mac.evaluate(() => (window as any).letGo), { timeout: 10_000 }).toBe(1)
  } finally { await app?.close().catch(() => {}); claude.close(); w.done() }
})
