import { _electron, expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test'
import { openMenu } from './crew'
import { CHIEF } from '../src/shared/chief'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { BARS, BODY, LINE, MONEY, NEGATIVE, NUMBERS, SHARE, SHEETS, STACK, STEPS } from './paper'
import { fakeClaude, makeWorld, type Script, ON_WINDOWS, patient } from './world'

const SHOTS = process.env.SHOTS ?? 'test-results/shots'; mkdirSync(SHOTS, { recursive: true }); test.describe.configure({ mode: 'parallel' })
const drawn = (...all: unknown[]) => all.map((c) => `\`\`\`chart\n${JSON.stringify(c)}\n\`\`\``).join('\n\n')
let quiet = 0
const script = (body: Parameters<Script>[0]): ReturnType<Script> | Promise<ReturnType<Script>> => {
  const last = JSON.stringify(body.messages.at(-1))
  if (body.output_config?.format) return [{ type: 'text', text: '{}' }]
  if (last.includes('tool_result')) return [{ type: 'text', text: 'All four are ready below.' }]
  if (last.includes('every kind of chart')) return [{ type: 'text', text: `Here they are.\n\n${drawn(LINE, BARS, SHARE, NUMBERS, STEPS, NEGATIVE, STACK)}` }]
  if (last.includes('in a graph')) return [{ type: 'text', text: `More came in than went out in three of the four months.\n\n${drawn(MONEY)}\n\nMarch was the exception.` }]
  if (last.includes('Make the files')) return [{ type: 'tool_use', name: 'make_file', input: { kind: 'pdf', title: 'Spring report', body: BODY } }, { type: 'tool_use', name: 'make_file', input: { kind: 'document', title: 'Spring report', body: BODY } }, { type: 'tool_use', name: 'make_file', input: { kind: 'spreadsheet', title: 'Money in and out', sheets: SHEETS } }, { type: 'tool_use', name: 'make_file', input: { kind: 'slides', title: 'Spring review', body: BODY } }]
  if (last.includes('Please order')) return new Promise((ok) => setTimeout(() => ok([{ type: 'text', text: 'Noted.' }]), 1500))
  if (last.includes('Take your time')) return new Promise((ok) => setTimeout(() => ok([{ type: 'text', text: 'Late.' }]), 6000))
  if (last.includes('Say nothing')) { if (last.includes('once') && quiet++) return [{ type: 'text', text: 'Here now.' }]; return [] }
  return [{ type: 'text', text: 'Noted.' }]
}
// Keeps correcting and repeating what it heard, as the real one does, even while it is being told to stop
const VOICE = `#!/usr/bin/env node
const say = (x) => console.log(JSON.stringify(x)), words = 'Please order more boxes before Friday and tell the warehouse team that the new labels are on their way, then remind me to call the carrier about the late parcels from last week and ask what they plan to do about it'.split(' '); let i = 0
setTimeout(() => { say({ state: 'on' }); setInterval(() => say({ level: 0.35 + 0.6 * Math.abs(Math.sin(Date.now() / 130)) }), 50); setInterval(() => say({ text: words.slice(0, i = Math.min(words.length, i + 1)).join(' ') }), 60) }, 200)
process.stdin.resume().on('end', () => { setTimeout(() => { say({ text: words.join(' ') + '.' }); say({ state: 'off' }); process.exit(0) }, 400) })`

async function trial(port: number, go: (x: { mac: Page; app: ElectronApplication; data: string; box: Locator; shot: (name: string, wait?: number) => Promise<void> }) => Promise<void>) {
  const w = makeWorld({ shared: false }), claude = await fakeClaude(script)
  writeFileSync(join(w.data, 'listen'), VOICE, { mode: 0o755 })
  const app = await _electron.launch({ args: ['.', '--use-mock-keychain'], env: { ...process.env, TCA_TEST_DATA: w.data, TCA_TEST_CLAUDE: claude.url, TCA_TEST_PORT: String(Number(process.env.TCA_TEST_PORT ?? 47898) + port) } as Record<string, string> })
  try {
    const mac = await app.firstWindow(), errors: string[] = []; mac.on('pageerror', (e) => errors.push(e.message))
    const shot = async (name: string, wait = 500) => { await mac.waitForTimeout(wait); await mac.screenshot({ path: join(SHOTS, `m-${name}.png`) }) }
    await mac.evaluate(async () => { const call = async (m: string, p?: unknown) => { const r = await (window as any).bridge.call(m, p); if (r?.error) throw new Error(`${m}: ${r.error}`); return r.value }
      await call('connect', { repo: 'acme/test-company-A-KB' }); await call('setKey', { key: 'an-ordinary-stand-in-key' }); await call('update', { name: 'Casey Lane', initials: 'cl' }); await call('addMine', { workspaces: [{ name: 'Finance', purpose: 'Money in and out', symbol: 'chart', stone: 'tide', members: ['Casey Lane'], reads: ['finance/'], always: [], never: [], notes: '', save_prompts: 'never', recurring: [] }] }); await call('update', { setupDone: true, introSeen: true, tourSeen: true }) })
    await mac.reload(); const box = mac.getByRole('textbox', { name: 'Message' }); await expect(box).toBeVisible()
    await go({ mac, app, data: w.data, box, shot }); expect(errors).toEqual([])
  } finally { await app.close(); await claude.close?.() }
}
test('the message bar empties when sent and holds still while it listens', () => trial(7, async ({ mac, box, shot }) => {
    const send = mac.getByRole('button', { name: 'Send', exact: true }), talk = mac.getByRole('button', { name: 'Dictate' }), form = mac.locator('.composer'); await shot('bar-empty')
    // The controls stay where they are while it listens and while the words grow
    const place = async () => { const f = (await form.boundingBox())!, s = (await mac.locator('.composer .send').boundingBox())!, c = (await mac.locator('.composer .clip').boundingBox())!; return { send: [s.width, s.height, f.x + f.width - s.x - s.width, f.y + f.height - s.y - s.height].map(Math.round), clip: [c.width, c.height, c.x - f.x, f.y + f.height - c.y - c.height].map(Math.round) } }, still = await place()
    expect(still.send).toEqual(still.clip)
    if (ON_WINDOWS) { await expect(mac.getByText('Windows + H to speak')).toBeVisible(); await expect(talk).toHaveCount(0); await box.fill('Order more boxes'); await box.press('Enter'); await expect(box).toHaveValue(''); return }
    for (const where of ['chief', 'workspace']) for (const how of ['Enter', 'button', 'after stopping']) {
      if (where === 'workspace') await mac.getByRole('button', { name: 'Finance workspace' }).click()
      else if (how !== 'Enter') await mac.getByRole('button', { name: new RegExp(`^${CHIEF.name}`) }).first().click()
      await expect(box).toHaveValue(''); await talk.click(); await expect(box).toHaveValue(/^Please order more boxes before Friday and tell the/); expect(await place()).toEqual(still)
      if (how === 'button') { await expect(box).toHaveValue(/about it$/); await shot(`bar-listening-${where}`); expect(await place()).toEqual(still) }
      if (how === 'after stopping') await mac.getByRole('button', { name: 'Stop dictating' }).click()
      if (how === 'button') await send.click(); else await box.press('Enter')
      // What was said is the message, and the bar is empty and stays empty
      await expect(mac.locator('.mine').last()).toContainText('Please order more boxes before Friday'); await expect(box).toHaveValue(''); await mac.waitForTimeout(1100); await expect(box).toHaveValue(''); await expect(talk).toBeVisible()
      await expect(send).toBeVisible(); await box.pressSequentially('And one more thing'); await expect(box).toHaveValue('And one more thing'); await box.press('Enter'); await expect(mac.locator('.mine').last()).toHaveText('And one more thing'); await expect(box).toHaveValue(''); await expect(mac.locator('.composer .send[aria-label=Send]')).toBeVisible()
    }
}))
test('what is dictated is answered, however it is sent, and no message is left in silence', () => trial(10, async ({ mac, box, shot }) => {
    const send = mac.getByRole('button', { name: 'Send', exact: true }), answers = mac.locator('.talk .text'), heard = /^Please order more boxes before Friday and tell the/, anew = mac.getByRole('button', { name: 'New chat' }), fresh = async () => { if (await anew.isVisible()) await anew.click(); await expect(mac.locator('.mine')).toHaveCount(0) }
    if (!ON_WINDOWS) for (const how of ['Enter', 'one press', 'two quick presses', 'stop, then Enter', 'stop, then press'] as const) await test.step(how, async () => {
      await fresh(); await expect(box).toHaveValue(''); await mac.getByRole('button', { name: 'Dictate' }).click(); await expect(box).toHaveValue(heard)
      if (how.startsWith('stop')) await mac.getByRole('button', { name: 'Stop dictating' }).click()
      if (how.endsWith('Enter')) await box.press('Enter')
      else { const b = (await send.boundingBox())!, at = [b.x + b.width / 2, b.y + b.height / 2] as const; await mac.mouse.click(...at); if (how.startsWith('two')) { await mac.waitForTimeout(250); await mac.mouse.click(...at) } }
      await expect(mac.locator('.mine')).toHaveCount(1); await expect.soft(answers.filter({ hasText: 'Noted.' }), how).toHaveCount(1, { timeout: 8000 })
    })
    // An empty answer is asked for once more, and then it says so
    const say = async (t: string) => { await fresh(); await box.fill(t); await box.press('Enter') }
    await say('Say nothing once'); await expect(answers.filter({ hasText: 'Here now.' })).toBeVisible({ timeout: 8000 })
    await say('Say nothing'); await expect(mac.getByText('No answer came back')).toBeVisible({ timeout: 8000 })
    // One that is stopped on purpose says that it was
    await say('Take your time'); await mac.waitForTimeout(1500); await mac.getByRole('button', { name: 'Stop', exact: true }).click(); await expect(mac.getByText('You stopped this before an answer came')).toBeVisible(); await shot('stopped')
}))
test('the app carries the company\u2019s name, and a logo when there is one', () => trial(11, async ({ mac, shot }) => {
    const brand = mac.locator('.brand'), set = (p: unknown) => mac.evaluate((p) => (window as any).bridge.call('update', p), p)
    await set({ team: 'Fernhill Rugs' }); await expect(brand).toContainText('Fernhill Rugs'); await expect(brand.locator('img')).toHaveCount(0); await shot('house-name')
    await mac.getByRole('button', { name: 'Finance workspace' }).click(); await expect(brand).toContainText('Fernhill Rugs'); await shot('house-workspace')
    await openMenu(mac)
    await mac.getByRole('button', { name: 'Settings', exact: true }).click(); await mac.locator('input[aria-label=Logo]').setInputFiles({ name: 'logo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><circle cx="100" cy="100" r="90" fill="#2F7192"/><path d="M60 130L100 60L140 130Z" fill="#fff"/></svg>') })
    await expect(brand.locator('img')).toBeVisible(); await shot('house-settings'); await mac.keyboard.press('Escape'); await shot('house-logo')
    await mac.reload(); await expect(brand.locator('img')).toBeVisible(); await set({ logo: '' }); await expect(brand.locator('img')).toHaveCount(0)
    expect(await mac.evaluate(() => (window as any).bridge.call('update', { logo: 'data:image/png;base64,AAAA' })), 'only a sound picture is kept').toMatchObject({ error: expect.any(String) })
    // Somebody working alone who gave no name sees none
    await set({ team: '', path: { kind: 'solo', crew: 'alone', seat: 'lead' } }); await expect(brand).toHaveCount(0)
}))
test('charts are drawn', () => trial(8, async ({ mac, box, shot, app }) => {
    // A chart is drawn, with its figures a click away
    await box.fill('Show me the money in a graph'); await box.press('Enter')
    const chart = mac.locator('figure.chart').first(); await expect(chart).toBeVisible(); await expect(mac.locator('.composer .send[aria-label=Send]')).toBeVisible(); await expect(mac.getByText('March was the exception.')).toBeVisible(); await expect(mac.locator('.text pre')).toHaveCount(0); await shot('chart', 900)
    await chart.locator('svg rect').nth(2).hover(); await expect(chart.locator('.c-read')).toContainText('$13,900'); await shot('chart-read', 200)
    await chart.getByText('See the figures').click(); await expect(chart.getByRole('cell', { name: '$16,800' })).toBeVisible(); await mac.evaluate(() => (window as any).bridge.call('update', { title: 'Founder' })); await mac.waitForTimeout(300); await expect(chart.getByRole('cell', { name: '$16,800' })).toBeVisible(); await shot('chart-figures')
    await box.fill('Now every kind of chart'); await box.press('Enter'); const all = mac.locator('figure.chart'); await expect(all).toHaveCount(8, { timeout: 60_000 }); await expect(mac.locator('.composer .send[aria-label=Send]')).toBeVisible()
    expect(await all.nth(2).locator('text').evaluateAll((t) => t.filter((x) => getComputedStyle(x).opacity !== '1').length)).toBe(0); await expect(all.nth(2).getByText('Wool blankets').first()).toBeVisible()
    for (const mode of ['dark', 'light']) { await mac.evaluate((m) => (window as any).bridge.call('update', { theme: m }), mode); await expect(mac.locator('html')).toHaveAttribute('data-theme', mode); for (let i = 1; i < 8; i++) { await all.nth(i).scrollIntoViewIfNeeded(); await mac.waitForTimeout(250); await expect(all.nth(i).locator('.c-plot')).toBeVisible(); await all.nth(i).screenshot({ path: join(SHOTS, `m-${mode}-${i}.png`) }) } }
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(860, 620)); await shot('small')
}))
test('files are made', () => trial(9, async ({ mac, box, shot, data }) => {
    // All four kinds of file, made for real
    await box.fill('Make the files'); await box.press('Enter'); const files = mac.locator('.made-file'); await expect(files).toHaveCount(4, { timeout: patient(60_000) }); await expect(mac.getByText('All four are ready below.')).toBeVisible(); await shot('files')
    for (const [i, name] of ['Spring report.pdf', 'Spring report.docx', 'Money in and out.xlsx', 'Spring review.pptx'].entries()) { await files.nth(i).getByRole('button', { name: 'Save a copy' }).click(); await expect(files.nth(i)).toContainText('Saved in'); const at = join(data, name); expect(existsSync(at)).toBe(true); expect(statSync(at).size).toBeGreaterThan(4000); if (process.env.MADE) { mkdirSync(process.env.MADE, { recursive: true }); writeFileSync(join(process.env.MADE, `app-${name}`), readFileSync(at)) } }
    // Only a chat's own files can be asked for
    expect(await mac.evaluate(() => (window as any).bridge.call('madeSave', { chat: '../../..', id: 'x' }))).toMatchObject({ error: expect.any(String) })
}))
