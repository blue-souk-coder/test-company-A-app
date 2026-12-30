import { _electron, expect, test, type Page } from '@playwright/test'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { unzipSync } from 'fflate'
import { openMenu } from './crew'
import { faults } from './faults'
import { fakeClaude, git, makeWorld } from './world'

// Starting again on one computer, by a person: from Settings, and from the command
const SHOTS = resolve(process.env.SHOTS ?? 'test-results/shots'); mkdirSync(SHOTS, { recursive: true })
const asks = (mac: Page) => (m: string, p?: unknown) => mac.evaluate(async ([m, p]) => { const r = await (window as any).bridge.call(m, p); if (r?.error) throw new Error(`${m}: ${r.error}`); return r.value }, [m, p] as const)

test('starting again shows what goes, keeps a copy, waits for the word, and touches nothing else', async () => {
  const w = makeWorld({ shared: false }), claude = await fakeClaude(() => [{ type: 'text', text: 'Nothing is owed.' }]), start = async (...more: string[]) => { const app = await _electron.launch({ args: ['.', '--use-mock-keychain', ...more], env: { ...process.env, TCA_TEST_DATA: w.data, TCA_TEST_CLAUDE: claude.url, TCA_TEST_PORT: String(Number(process.env.TCA_TEST_PORT ?? 47898) + 90) } as Record<string, string> }); return { app, mac: await app.firstWindow() } }
  const shot = async (mac: Page, name: string) => { await mac.waitForTimeout(700); await mac.screenshot({ path: join(SHOTS, `reset-${name}.png`) }); expect(await faults(mac, [], true), name).toEqual([]) }
  let { app, mac } = await start()
  try {
    let call = asks(mac); await call('connect', { repo: 'acme/test-company-A-KB' }); await call('setKey', { key: 'an-ordinary-stand-in-key' }); await call('update', { name: 'Casey Lane', initials: 'cl', setupDone: true, introSeen: true, tourSeen: true }); await mac.reload(); await expect(mac.locator('.composer')).toBeVisible()
    await mac.locator('.composer textarea').fill('What do we owe?'); await mac.keyboard.press('Enter'); await expect(mac.getByText('Nothing is owed.')).toBeVisible(); await mac.locator('.composer textarea').fill('Half a thought')
    writeFileSync(join(w.data, 'my notes.txt'), 'mine'); const folder = (await call('state')).settings.folder as string, before = git(w.origin, 'for-each-ref'), log = existsSync(join(w.dir, 'gh.log')) ? readFileSync(join(w.dir, 'gh.log'), 'utf8').split('\n').length : 0
    await openMenu(mac); await mac.getByRole('button', { name: 'Settings', exact: true }).click(); await mac.getByRole('tab', { name: 'This app' }).click(); await expect(mac.getByText('Version 1.00 Beta', { exact: true })).toBeVisible(); await mac.getByText('What does not work yet').click(); await shot(mac, 'about'); await mac.getByRole('button', { name: 'See what goes' }).click()
    const card = mac.getByRole('dialog', { name: 'Start again' }), go = card.getByRole('button', { name: 'Start again' }); await expect(card.getByText('1 chat', { exact: true })).toBeVisible(); await expect(card.getByText('Words you typed and did not send')).toBeVisible(); await expect(go).toBeDisabled(); await shot(mac, 'card')
    await card.getByLabel('Type RESET to go ahead').fill('reset'); await expect(go).toBeDisabled(); await mac.keyboard.press('Escape'); await expect(card).toHaveCount(0); await expect(mac.locator('.sheet')).toBeVisible()
    await expect(call('resetNow', { word: 'yes', copy: false })).rejects.toThrow('Type RESET first')
    await mac.getByRole('button', { name: 'See what goes' }).click(); await card.getByRole('button', { name: 'Save a copy' }).click(); await expect(card.getByText(/^Saved in Downloads/)).toBeVisible()
    const kept = readdirSync(w.data).filter((f) => f.endsWith('.zip')); expect(kept).toHaveLength(1); const z = unzipSync(readFileSync(join(w.data, kept[0]!))); expect(Buffer.from(z['Words not sent.txt']!).toString()).toContain('Half a thought'); expect(Object.values(z).map((b) => Buffer.from(b).toString()).join()).not.toContain('stand-in-key')
    // The command, while the app is open: the same question, and nothing has happened yet
    await card.getByRole('button', { name: 'Keep everything' }).click(); await app.evaluate(({ app }) => { app.emit('second-instance', {}, ['x', '--reset']) }); await expect(card).toBeVisible()
    await card.getByLabel('Type RESET to go ahead').fill('RESET'); await shot(mac, 'ready'); const over = new Promise((ok) => app.process().once('exit', ok)); await go.click(); await over
    ;({ app, mac } = await start()); await expect(mac.locator('.intro')).toBeAttached(); call = asks(mac); const s = await call('state'); expect(s.settings.setupDone).toBe(false); expect(s.hasKey).toBe(false); expect(s.chats).toEqual([]); expect(await mac.evaluate(() => localStorage.length)).toBe(0); await mac.waitForTimeout(1500); await mac.screenshot({ path: join(SHOTS, 'reset-first-screen.png') })
    expect(readFileSync(join(w.data, 'my notes.txt'), 'utf8')).toBe('mine'); expect(existsSync(join(w.data, kept[0]!))).toBe(true); expect(existsSync(join(folder, 'AGENTS.md'))).toBe(true); expect(git(folder, 'status', '--porcelain')).toBe(''); expect(git(w.origin, 'for-each-ref')).toBe(before)
    if (log) expect(readFileSync(join(w.dir, 'gh.log'), 'utf8').split('\n').slice(log - 1).filter((l) => /create|merge|edit|"-X"|delete/.test(l))).toEqual([])
    // From the command with the app closed: it opens and asks, and leaving it changes nothing
    await call('update', { introSeen: true, name: 'Casey Lane' }); await app.close(); ({ app, mac } = await start('--reset')); await expect(mac.getByRole('dialog', { name: 'Start again' })).toBeVisible(); await mac.getByRole('button', { name: 'Keep everything' }).click(); await expect(mac.getByRole('dialog', { name: 'Start again' })).toHaveCount(0); expect((await asks(mac)('state')).settings.name).toBe('Casey Lane')
  } finally { await app.close().catch(() => {}); claude.close(); w.done() }
})
