import { _electron, chromium, expect, test, type Page } from '@playwright/test'
import { existsSync, mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fakeClaude, git, makeWorld, PAGE, type Script } from './world'

const SHOTS = resolve(process.env.SHOTS ?? 'test-results/shots')
mkdirSync(SHOTS, { recursive: true })
const REPORT = '# Why shipping cost more in November\n\nShipping rose because more orders went by **express**, not because Carrier B raised its price.\n\n| Service | October | November |\n| --- | --- | --- |\n| Standard | 412 | 398 |\n| Express | 61 | 140 |\n\n## What to do\n\n- Offer express only when a customer asks.\n- Check again at the end of January.\n'
const script: Script = (body) => {
  const last = JSON.stringify(body.messages.at(-1)), all = JSON.stringify(body.messages)
  if (last.includes('tool_result')) {
    if (last.includes('proposal_id')) return [{ type: 'text', text: 'The page is drafted. Look it over, and approve it if it reads right.' }]
    if (last.includes('Shown to the person')) return [{ type: 'text', text: 'Here is the short version. The rise came from express orders, which more than doubled. The full report is below.' }]
    return [{ type: 'finish', name: 'finish_deliverable' } as never].map(() => ({ type: 'tool_use' as const, name: 'finish_deliverable', input: { title: 'Why shipping cost more in November', body: REPORT } }))
  }
  if (last.includes('Please keep') && all.includes('November')) return [{ type: 'tool_use', name: 'propose_change', input: { title: 'Keep the November shipping report', summary: 'Records why shipping cost more in November. Source: the carrier page and this chat.', files: [{ path: 'operations/november-shipping-costs.md', content: PAGE('november-shipping-costs', 'Why shipping cost more in November', REPORT.replace(/^# .+\n\n/, '').trim()) }] } }]
  if (last.includes('shipping')) return [{ type: 'text', text: 'Let me look at what we have.' }, { type: 'tool_use', name: 'search', input: { text: 'shipping carriers' } }, { type: 'tool_use', name: 'read_file', input: { path: 'operations/shipping-carriers.md' } }]
  return [{ type: 'text', text: 'Happy to. Where shall we start?' }]
}

test('first open on the Mac, then the iPhone', async () => {
  const w = makeWorld(), claude = await fakeClaude(script)
  const app = await _electron.launch({ args: ['.', '--use-mock-keychain'], env: { ...process.env, TCA_TEST_DATA: w.data, TCA_TEST_CLAUDE: claude.url, TCA_TEST_PORT: '47898', TCA_SLOW: '1' } as Record<string, string> })
  const browser = await chromium.launch({ channel: 'chrome' })
  const errors: string[] = []
  let n = 0
  const watch = (p: Page) => { p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.text()} ${m.location().url}`) }) }
  try {
    const mac = await app.firstWindow(); watch(mac)
    const shot = async (page: Page, name: string, wait = 700) => { await page.waitForTimeout(wait); await page.screenshot({ path: join(SHOTS, `${String(++n).padStart(2, '0')}-${name}.png`) }) }
    // The opening scene, as it plays
    await shot(mac, 'mac-opening-a', 1500); await shot(mac, 'mac-opening-b', 2300)
    await expect(mac.getByRole('button', { name: 'Step inside' })).toBeVisible({ timeout: 10_000 })
    await shot(mac, 'mac-opening-c', 1200)
    await mac.getByRole('button', { name: 'Step inside' }).click()

    await mac.getByLabel('Your name').fill('Casey Lane')
    await mac.getByRole('button', { name: 'Curious' }).click()
    await shot(mac, 'mac-setup-you'); await mac.getByRole('button', { name: 'Continue' }).click()
    await expect(mac.getByText('Python')).toBeVisible({ timeout: 20_000 }); await shot(mac, 'mac-setup-tools'); await mac.getByRole('button', { name: 'Continue' }).click()
    await expect(mac.getByText('Signed in as test-user')).toBeVisible({ timeout: 20_000 }); await mac.getByRole('button', { name: 'Continue' }).click()
    const link = mac.getByLabel("Your company's GitHub link")
    await link.fill('github.com/acme/missing'); await mac.getByRole('button', { name: 'Find it' }).click()
    await expect(mac.getByText('GitHub cannot find it')).toBeVisible(); await expect(mac.getByRole('button', { name: 'Continue' })).toBeDisabled()
    await link.fill('https://github.com/acme/test-company-A-KB'); await mac.getByRole('button', { name: 'Find it' }).click()
    await expect(mac.getByText('Found it')).toBeVisible(); await shot(mac, 'mac-setup-link'); await mac.getByRole('button', { name: 'Continue' }).click()
    await shot(mac, 'mac-setup-folder-working', 400)
    await expect(mac.getByText('Found 3 workspaces')).toBeVisible({ timeout: 200_000 }); await shot(mac, 'mac-setup-folder')
    const folder = join(w.home, 'test-company-A-KB'); expect(existsSync(join(folder, 'AGENTS.md'))).toBe(true)
    await mac.getByRole('button', { name: 'Continue' }).click()
    await mac.getByLabel('Claude key').fill('this-key-is-the-wrong-one'); await mac.getByRole('button', { name: 'Check and store it' }).click()
    await expect(mac.getByText('was not accepted')).toBeVisible()
    await mac.getByLabel('Claude key').fill('a-stand-in-key-for-the-test'); await mac.getByRole('button', { name: 'Check and store it' }).click()
    await expect(mac.getByText('Everything is in place')).toBeVisible(); await mac.getByRole('button', { name: 'Connect an iPhone' }).click()
    await expect(mac.getByAltText(/Code to scan/)).toBeVisible(); await shot(mac, 'mac-setup-phone')
    await mac.getByRole('button', { name: 'Step inside' }).click()

    await expect(mac.getByText(/, Casey/)).toBeVisible(); await shot(mac, 'mac-home')
    await mac.getByRole('button', { name: 'Financial analysis workspace' }).click(); await shot(mac, 'mac-workspace')
    await mac.getByRole('textbox', { name: 'Message' }).fill('Why did shipping cost more last month?'); await mac.keyboard.press('Enter')
    await expect(mac.getByText('Shall I keep this in the Knowledge Base?')).toBeVisible({ timeout: 30_000 }); await shot(mac, 'mac-answer')
    await mac.getByRole('button', { name: 'Yes, draft it' }).click()
    await mac.getByRole('button', { name: /Keep the November shipping report/ }).click({ timeout: 40_000 })
    await expect(mac.getByText('All checks passed')).toBeVisible({ timeout: 20_000 }); await shot(mac, 'mac-review')
    await mac.keyboard.press('Escape')
    const before = git(w.origin, 'rev-parse', 'main')

    // The iPhone picks up the same work
    const { value } = await mac.evaluate(() => (window as any).bridge.call('phone', { action: 'pair', useAddress: true }))
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' })
    const phone = await ctx.newPage(); watch(phone)
    await phone.goto(String(value.url).replace(/\/\/[^:]+:/, '//127.0.0.1:'))
    await shot(phone, 'phone-opening-a', 1700); await expect(phone.getByRole('button', { name: 'Step inside' })).toBeVisible({ timeout: 12_000 }); await shot(phone, 'phone-opening-c', 1200)
    expect(phone.url()).toContain('#d=')
    await phone.getByRole('button', { name: 'Step inside' }).tap(); await expect(phone.getByText(/, Casey/)).toBeVisible(); await shot(phone, 'phone-home')
    await phone.getByRole('button', { name: 'Choose where to work' }).tap(); await shot(phone, 'phone-switcher'); await phone.getByRole('dialog').getByText('Payroll').tap()
    await phone.getByRole('button', { name: /Waiting for you/ }).tap(); await phone.getByRole('button', { name: /Keep the November shipping report/ }).tap(); await shot(phone, 'phone-review')
    await phone.getByRole('button', { name: 'Approve and save' }).tap(); expect(git(w.origin, 'rev-parse', 'main')).toBe(before)
    await phone.getByRole('button', { name: 'Yes, save it' }).tap()
    await expect.poll(() => git(w.origin, 'rev-parse', 'main'), { timeout: 40_000 }).not.toBe(before)
    expect(git(w.origin, 'show', 'main:operations/november-shipping-costs.md')).toContain('express')
    await expect(phone.getByText('Saved. Everyone has it.')).toBeVisible({ timeout: 40_000 }); await shot(phone, 'phone-saved')
    await phone.reload(); await expect(phone.getByRole('button', { name: 'Choose where to work' })).toBeVisible({ timeout: 10_000 })
    await phone.getByRole('button', { name: 'Past chats' }).tap(); await phone.getByRole('button', { name: /Why did shipping/ }).tap(); await shot(phone, 'phone-chat')

    // The rest of the Mac
    await mac.getByRole('button', { name: 'Show names' }).click(); await mac.getByRole('button', { name: 'Settings' }).click(); await shot(mac, 'mac-settings')
    await mac.getByRole('button', { name: /^Payroll Prepare|^Payroll/ }).last().click(); await expect(mac.getByRole('tab', { name: 'Guiding principles' })).toBeVisible(); await shot(mac, 'mac-workspace-editor')
    await mac.getByRole('tab', { name: 'Recurring tasks' }).click(); await shot(mac, 'mac-recurring')
    await mac.keyboard.press('Escape'); await mac.keyboard.press('Meta+k'); await mac.getByLabel('Find a page').fill('carrier'); await expect(mac.locator('.list .row').first()).toBeVisible(); await mac.locator('.list .row').first().click(); await shot(mac, 'mac-page')
    await mac.getByRole('button', { name: 'Switch to light' }).click(); await mac.keyboard.press('Escape'); await mac.getByRole('button', { name: 'Hide names' }).click(); await shot(mac, 'mac-light')
    expect(errors).toEqual([])
  } finally { await browser.close(); await app.close(); claude.close(); w.done() }
})
