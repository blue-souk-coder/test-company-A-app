import { _electron, chromium, expect, test, type Page } from '@playwright/test'
import { existsSync, mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { sign } from '../src/main/team'
import { fakeClaude, fakeGitHub, git, makeWorld, PAGE, type Script } from './world'

const SHOTS = resolve(process.env.SHOTS ?? 'test-results/shots')
mkdirSync(SHOTS, { recursive: true })
test.describe.configure({ mode: 'parallel' })
const REPORT = '# Why shipping cost more in November\n\nShipping rose because more orders went by **express**, not because Carrier B raised its price.\n\n| Service | October | November |\n| --- | --- | --- |\n| Standard | 412 | 398 |\n| Express | 61 | 140 |\n\n## What to do\n\n- Offer express only when a customer asks.\n- Check again at the end of January.\n'
const space = (name: string, purpose: string, symbol: string, folders: string[], deliverables: string[], requests: string[], about: string, tools: string[] = []) => ({ name, about, tools, purpose, symbol, folders, deliverables, requests, watches: ['Figures that changed', 'Dates that are close'], always: ['Start with the numbers that changed.', 'Link each figure to its page.', 'Keep it to one page.'], never: ['Guess at a missing figure.', 'Share customer names.'] })
const DRAFTS = JSON.stringify({ workspaces: [
  space('Investor Relations', 'Write a clear monthly update that shows progress, problems and what is needed.', 'chart', ['finance', 'strategy', 'meetings'], ['Monthly investor update', 'Key figures table', 'Questions to expect'], ['Outline this month\'s update', 'What figures are missing?', 'Why did shipping cost more last month?'], 'Your monthly investor update, ready to review before it is due. It brings together sales from Shopify, spending and progress since the last one, and flags any figure that changed.', ['Shopify']),
  space('Client Proposals', 'Prepare customer proposals that are accurate, short and ready to send.', 'book', ['product', 'business', 'market'], ['Customer proposal', 'Pricing summary', 'Follow-up note'], ['Start a new proposal'], 'Proposals for the homeowners and designers you sell to, accurate and ready to send. It keeps track of what you promised and when to follow up.'),
  space('Finance and Accounting', 'Track what is spent and how long the money lasts.', 'compass', ['finance', 'operations'], ['Monthly spending review', 'Runway forecast', 'Cost saving ideas'], ['Review last month'], 'A clear view of what you spend and how long the money lasts. It prepares your monthly review and runway forecast from what you export out of QuickBooks, and watches for costs that climb.', ['QuickBooks', 'Shopify', 'Salesforce']),
  space('People & Culture', 'Write job descriptions and keep track of candidates.', 'people', ['people'], ['Job description'], ['Draft a job description'], 'Job descriptions and notes on candidates, for when you are ready to grow the team of four.')
] })
const BRIEF = `## Highlights\n- Carrier B takes over West Coast orders from January 11. See [the carrier review](meetings/2026/12/2026-12-10-carrier-review.md).\n- Shipping reached 14 percent of sales this quarter.\n\n## Urgent\n- **Confirm Carrier B pickup times.** Jordan has this, due January 5.\n\n## On the horizon\n- Express orders are growing faster than sales. That changes what each order earns.\n\n## What you may be missing\n- No page says who approves a carrier change.\n\n## Ideas for today\n- **Offer express only on request.** First step: ask for a one-page proposal.\n- **Write a carrier scorecard.** First step: list the three numbers that matter.`
const script: Script = (body) => {
  if (body.output_config?.format) return [{ type: 'text', text: DRAFTS }]
  if (JSON.stringify(body.messages.at(-1)).includes('Write the description')) return [{ type: 'text', text: 'Your investor update, drafted before the board meets.' }]
  if (JSON.stringify(body.messages.at(-1)).includes('Write my daily brief')) return [{ type: 'text', text: BRIEF }]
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

/** The house, the title and the button share one center line, once the view has settled. */
async function centered(page: Page) {
  const at = await page.evaluate(() => {
    const el = document.querySelectorAll<HTMLCanvasElement>('.intro canvas')[2]!, d = el.getContext('2d')!.getImageData(0, 0, el.width, el.height).data, box = (r: DOMRect) => r.left + r.width / 2
    let left = Infinity, right = -1
    for (let i = 0; i < d.length; i += 4) if (d[i + 3]! > 240 && d[i]! > 235 && d[i + 1]! > 215 && d[i + 2]! > 185) { const x = (i / 4) % el.width; left = Math.min(left, x); right = Math.max(right, x) }
    const words = document.createRange(); words.selectNodeContents(document.querySelector('.intro-words h1')!.firstChild!)
    return { middle: innerWidth / 2, house: ((left + right + 1) / 2) * (el.clientWidth / el.width), title: box(words.getBoundingClientRect()), button: box(document.querySelector('.intro-foot button')!.getBoundingClientRect()) }
  })
  const [words, stop] = await page.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('.intro-words h1')!.firstChild!); return [[...r.getClientRects()].at(-1)!.bottom, document.querySelector('.intro-words .stop')!.getBoundingClientRect().bottom] })
  expect(Math.abs(words! - stop!), 'the full stop stays on the last line').toBeLessThan(2)
  const high = await page.evaluate(() => { const r = document.querySelector('.intro-words')!.getBoundingClientRect(); return (r.top + r.height / 2) / innerHeight })
  expect(Math.abs(high - 0.382), 'the title sits on the golden section').toBeLessThan(0.01)
  console.log('center line', JSON.stringify(at))
  for (const k of ['house', 'title', 'button'] as const) expect(Math.abs(at[k] - at.middle), k).toBeLessThanOrEqual(1)
}

test('first open, setup and the walkthrough', async () => {
  const w = makeWorld({ shared: false }), claude = await fakeClaude(script), github = await fakeGitHub()
  const app = await _electron.launch({ args: ['.', '--use-mock-keychain'], env: { ...process.env, TCA_TEST_DATA: w.data, TCA_TEST_CLAUDE: claude.url, TCA_TEST_GITHUB: github.url, TCA_TEST_PORT: process.env.TCA_TEST_PORT ?? '47898', TCA_SLOW: '1' } as Record<string, string> })
  const browser = await chromium.launch({ channel: 'chrome' })
  const errors: string[] = []
  let n = 0
  const watch = (p: Page) => { p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.text()} ${m.location().url}`) }) }
  try {
    const mac = await app.firstWindow(); watch(mac)
    // Remembers every key and click, so a stray one from the person at this Mac can be told apart from a fault
    await mac.evaluate(() => { const seen: string[] = []; Object.assign(window, { inputs: seen }); for (const t of ['keydown', 'click']) addEventListener(t, (e) => seen.push(`${Math.round(performance.now())} ${t} ${(e as KeyboardEvent).metaKey ? 'cmd+' : ''}${(e as KeyboardEvent).key ?? (e.target as Element).closest('button')?.textContent ?? ''}`), true) })
    const shot = async (page: Page, name: string, wait = 700) => { await page.waitForTimeout(wait); await page.screenshot({ path: join(SHOTS, `a${String(++n).padStart(2, '0')}-${name}.png`) }) }
    // The opening scene, as it plays
    await shot(mac, 'mac-opening-a', 1300); await shot(mac, 'mac-opening-b', 2300)
    await expect(mac.getByText('Welcome to Knowledge Base.')).toBeVisible({ timeout: 12_000 }); await shot(mac, 'mac-opening-welcome', 2000)
    await mac.waitForTimeout(2500); await shot(mac, 'mac-opening-settled'); await centered(mac); expect(await mac.evaluate(() => { const h = document.querySelector('.intro-words h1')!; return h.clientHeight / parseFloat(getComputedStyle(h).lineHeight) }), 'the title stays on one line').toBeLessThan(1.5); await mac.getByRole('button', { name: 'Continue' }).click()
    // The second scene: the problem, then the answer, each on its own beat, then on by itself
    for (const [i, words] of ['Small teams lose hours', 'And someone is always asleep', 'So we gave it all one home', 'Each morning, a brief is waiting', 'The library keeps itself in order', 'And everyone sees the same clear picture', 'And one Chief of Staff'].entries()) { await expect(mac.getByRole('heading', { name: words })).toBeVisible({ timeout: 9000 }); await shot(mac, `mac-story-${i + 1}`, i === 6 ? 1800 : 4500) }
    await expect(mac.getByRole('heading', { name: 'Meet your Chief of Staff' })).toBeVisible(); await expect(mac.getByRole('button', { name: 'Get started' })).toBeInViewport({ ratio: 1 })
    await shot(mac, 'mac-meet', 2200)
    await mac.getByRole('button', { name: 'Get started' }).click(); await expect(mac.getByText("Let's set it all up, step by step.")).toBeVisible(); await shot(mac, 'mac-lead-in', 1300)

    // Step 1: you
    await expect(mac.getByText('Step 1 of 4')).toBeVisible(); await mac.getByLabel('Your name').fill('Casey Lane'); await mac.getByLabel('Your title').fill('Operations lead'); await mac.getByLabel('Your company').fill('Acme'); await shot(mac, 'mac-setup-1', 900)
    await mac.getByRole('button', { name: 'What teammates see' }).click(); await expect(mac.locator('.as-seen')).toContainText('Operations lead, Acme'); await mac.locator('.card-look').getByRole('button', { name: 'Company' }).click(); await expect(mac.locator('.as-seen')).not.toContainText('Acme'); await shot(mac, 'mac-setup-1-card')
    await mac.getByRole('button', { name: 'Choose their look' }).click(); await mac.getByRole('button', { name: 'Person 3' }).click(); await mac.getByRole('tab', { name: 'Accessories' }).click(); await mac.getByRole('button', { name: 'Beret' }).click(); await mac.getByRole('button', { name: 'Tattoos' }).click(); await shot(mac, 'mac-setup-1-look'); await mac.getByRole('button', { name: 'Done' }).click(); await mac.getByRole('button', { name: 'Continue' }).click()
    // Step 2: the Knowledge Base. The Mac checks itself, and the link is looked up as it is pasted.
    const link = mac.getByLabel("Your company's GitHub link")
    await expect(mac.getByText('Signed in to GitHub as test-user')).toBeVisible({ timeout: 20_000 }); await link.fill('github.com/acme/missing')
    await expect(mac.getByText('GitHub cannot find it')).toBeVisible(); await expect(mac.getByRole('button', { name: 'Connect' })).toBeDisabled(); await mac.getByRole('button', { name: 'We do not have one yet' }).click(); await expect(mac.getByLabel('Company name')).toHaveValue('Acme'); await shot(mac, 'mac-setup-2-new'); await mac.getByRole('button', { name: 'We already have one' }).click()
    await link.fill('https://github.com/acme/test-company-A-KB'); await expect(mac.getByText('Found it')).toBeVisible(); await shot(mac, 'mac-setup-2'); await mac.getByRole('button', { name: 'Connect' }).click(); await shot(mac, 'mac-setup-2-working', 900)
    // Step 3: Claude
    await expect(mac.getByText('Step 3 of 4')).toBeVisible({ timeout: 200_000 }); const folder = join(w.home, 'test-company-A-KB'); expect(existsSync(join(folder, 'AGENTS.md'))).toBe(true)
    await shot(mac, 'mac-setup-3'); await mac.getByLabel("Your Company's Claude API Key").fill('this-key-is-the-wrong-one'); await mac.getByRole('button', { name: 'Check and store it' }).click()
    await expect(mac.getByText('was not accepted')).toBeVisible()
    await mac.getByLabel("Your Company's Claude API Key").fill('an-organization-stand-in-key'); await mac.getByRole('button', { name: 'Check and store it' }).click()
    await expect(mac.getByText('It covers your whole organization')).toBeVisible(); await shot(mac, 'mac-setup-3-workspace'); await mac.getByLabel('Workspace ID').fill('wrkspc_01AbCdEfGh'); await mac.getByRole('button', { name: 'Check and store it' }).click()
    // Step 4: a few sentences become workspaces
    await expect(mac.getByRole('heading', { name: 'What can we take off your plate?' })).toBeVisible(); await mac.getByLabel('Your company and your work').fill('We are four people who sell handmade rugs online. I run operations and finance. I write the investor update, prepare proposals, and watch our runway in QuickBooks. Orders come through Shopify.'); await expect(mac.getByRole('button', { name: 'Dictate' })).toBeVisible(); await shot(mac, 'mac-setup-4'); await mac.getByRole('button', { name: 'Continue' }).click()
    await expect(mac.getByText('Here is where we would start')).toBeVisible({ timeout: 20_000 }); await mac.getByRole('button', { name: /^People & Culture/ }).click(); await shot(mac, 'mac-setup-4-pick'); await mac.getByRole('button', { name: 'Create these 3' }).click()
    // Done. Tools and the iPhone are there for whoever wants them now.
    await expect(mac.getByText('You are all set, Casey')).toBeVisible(); await shot(mac, 'mac-setup-ready', 1200); await mac.getByRole('button', { name: 'Connect your tools' }).click(); await mac.getByRole('button', { name: /^Mercury/ }).click(); await expect(mac.getByLabel('Read-only API token')).toBeVisible(); await shot(mac, 'mac-setup-tools'); await mac.getByRole('button', { name: 'Cancel' }).click()
    await mac.getByRole('button', { name: 'Add your iPhone' }).click(); await mac.getByRole('button', { name: 'Connect an iPhone' }).click(); await expect(mac.getByAltText(/Code to scan/)).toBeVisible(); await shot(mac, 'mac-setup-phone')
    await mac.getByRole('button', { name: 'Open Knowledge Base' }).click()

    // The first-time tour, every step
    const tour = mac.getByRole('dialog', { name: 'Tour' })
    await expect(tour).toBeVisible()
    for (let i = 1; i <= 6; i++) {
      await expect(tour.getByText(`${i} of 6`)).toBeVisible(); await mac.waitForTimeout(450)
      const box = (await mac.locator('.tour-card').boundingBox())!, view = await mac.evaluate(() => [innerWidth, innerHeight] as const)
      expect(box.x >= 0 && box.y >= 0 && box.x + box.width <= view[0] && box.y + box.height <= view[1], `tour step ${i} fits the window`).toBe(true)
      await shot(mac, `mac-tour-${i}`, 100)
      if (i < 6) await tour.getByRole('button', { name: 'Next' }).click()
    }
    await tour.getByRole('button', { name: 'Finish' }).click(); await expect(tour).toBeHidden()
    await expect(mac.getByText(/, Casey/)).toBeVisible(); await shot(mac, 'mac-home')
    await mac.getByRole('button', { name: 'Help', exact: true }).click(); await shot(mac, 'mac-help'); await mac.getByRole('button', { name: 'Take the tour' }).click(); await expect(tour).toBeVisible(); await mac.keyboard.press('Escape'); await expect(tour).toBeHidden(); await mac.getByRole('button', { name: 'Help', exact: true }).click(); await mac.getByRole('button', { name: 'Take the tour' }).click(); await tour.getByRole('button', { name: 'Skip' }).click(); await expect(tour).toBeHidden()
    expect(errors).toEqual([])
  } catch (e) {
    console.log('Last inputs in the Mac window:', await app.windows()[0]?.evaluate(() => (window as unknown as { inputs: string[] }).inputs.slice(-12)).catch(() => 'none'))
    throw e
  } finally { await browser.close(); await app.close(); claude.close(); github.close(); w.done() }
})

test('a working day, on the Mac and the iPhone', async () => {
  const w = makeWorld({ shared: false }), claude = await fakeClaude(script), github = await fakeGitHub()
  const app = await _electron.launch({ args: ['.', '--use-mock-keychain'], env: { ...process.env, TCA_TEST_DATA: w.data, TCA_TEST_CLAUDE: claude.url, TCA_TEST_GITHUB: github.url, TCA_TEST_PORT: String(Number(process.env.TCA_TEST_PORT ?? 47898) + 1), TCA_SLOW: '1' } as Record<string, string> })
  const browser = await chromium.launch({ channel: 'chrome' })
  const errors: string[] = []
  let n = 0
  const watch = (p: Page) => { p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.text()} ${m.location().url}`) }) }
  try {
    const mac = await app.firstWindow(); watch(mac)
    // Remembers every key and click, so a stray one from the person at this Mac can be told apart from a fault
    await mac.evaluate(() => { const seen: string[] = []; Object.assign(window, { inputs: seen }); for (const t of ['keydown', 'click']) addEventListener(t, (e) => seen.push(`${Math.round(performance.now())} ${t} ${(e as KeyboardEvent).metaKey ? 'cmd+' : ''}${(e as KeyboardEvent).key ?? (e.target as Element).closest('button')?.textContent ?? ''}`), true) })
    const shot = async (page: Page, name: string, wait = 700) => { await page.waitForTimeout(wait); await page.screenshot({ path: join(SHOTS, `b${String(++n).padStart(2, '0')}-${name}.png`) }) }
    // Setup has its own test. This one starts from a Mac where it is done.
    await mac.evaluate(async () => { const call = async (m: string, p?: unknown) => { const r = await (window as any).bridge.call(m, p); if (r?.error) throw new Error(`${m}: ${r.error}`); return r.value }
      await call('connect', { repo: 'acme/test-company-A-KB' }); await call('setKey', { key: 'an-organization-stand-in-key', space: 'wrkspc_01AbCdEfGh' }); await call('update', { name: 'Casey Lane', initials: 'cl', title: 'Operations lead', team: 'Acme', about: { company: '', work: 'We sell rugs. Orders come through Shopify.' } })
      const { drafts } = await call('suggest', { company: '', work: 'We sell rugs. I write the investor update. Orders come through Shopify and money through QuickBooks.' }); await call('addMine', { workspaces: drafts.slice(0, 3) }); await call('github'); await call('update', { setupDone: true, introSeen: true, tourSeen: true }) })
    await mac.reload(); await expect(mac.getByText(/, Casey/)).toBeVisible(); await shot(mac, 'mac-home')
    await mac.getByRole('button', { name: 'Investor Relations workspace' }).click(); await expect(mac.getByText('Outline this month')).toBeVisible(); await expect(mac.getByText('ready to review before it is due')).toBeVisible(); await expect(mac.getByText('Tools you use: Shopify')).toBeVisible(); await shot(mac, 'mac-workspace')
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
    await shot(phone, 'phone-opening-a', 1700); await expect(phone.getByRole('button', { name: 'Continue' })).toBeVisible({ timeout: 20_000 }); await shot(phone, 'phone-opening-c', 5000); await centered(phone); await phone.getByRole('button', { name: 'Continue' }).tap(); await expect(phone.getByRole('heading', { name: 'So we gave it all one home' })).toBeVisible({ timeout: 20_000 }); await shot(phone, 'phone-story', 3200); await phone.getByRole('button', { name: 'Skip' }).tap(); await shot(phone, 'phone-meet', 2200); await expect(phone.getByRole('button', { name: 'Continue' })).toBeInViewport({ ratio: 1 })
    expect(phone.url()).toContain('#d=')
    await phone.getByRole('button', { name: 'Continue' }).tap(); const small = phone.getByRole('dialog', { name: 'Tour' }); await expect(small).toBeVisible()
    for (let i = 1; i <= 5; i++) { await expect(small.getByText(`${i} of 5`)).toBeVisible(); await phone.waitForTimeout(450); const box = (await phone.locator('.tour-card').boundingBox())!; expect(box.x >= 0 && box.y >= 0 && box.x + box.width <= 390 && box.y + box.height <= 844, `phone tour step ${i} fits`).toBe(true); if ([2, 4].includes(i)) await shot(phone, `phone-tour-${i}`, 100); if (i < 5) await small.getByRole('button', { name: 'Next' }).tap() }
    await small.getByRole('button', { name: 'Finish' }).tap(); await expect(phone.getByText(/, Casey/)).toBeVisible(); await shot(phone, 'phone-home')
    await phone.getByRole('button', { name: 'Choose where to work' }).tap(); await shot(phone, 'phone-switcher'); await phone.getByRole('dialog').getByText('Finance & Accounting').tap()
    await phone.getByRole('button', { name: /Waiting for you/ }).tap(); await phone.getByRole('button', { name: /Keep the November shipping report/ }).tap(); await shot(phone, 'phone-review')
    await phone.getByRole('button', { name: 'Approve and save' }).tap(); expect(git(w.origin, 'rev-parse', 'main')).toBe(before)
    await phone.getByRole('button', { name: 'Yes, save it' }).tap()
    await expect.poll(() => git(w.origin, 'rev-parse', 'main'), { timeout: 40_000 }).not.toBe(before)
    expect(git(w.origin, 'show', 'main:operations/november-shipping-costs.md')).toContain('express')
    await expect(phone.getByText('Saved. Everyone has it.')).toBeVisible({ timeout: 40_000 }); await shot(phone, 'phone-saved')
    await phone.reload(); await expect(phone.getByRole('button', { name: 'Choose where to work' })).toBeVisible({ timeout: 10_000 })
    await phone.getByRole('button', { name: 'Past chats' }).tap(); await phone.getByRole('button', { name: /Why did shipping/ }).tap(); await shot(phone, 'phone-chat')

    // Work shows in its workspace, a session can be filed, and a file can come along
    await mac.getByRole('button', { name: 'File this session' }).click(); await expect(mac.getByRole('dialog', { name: 'File this session' })).toBeVisible(); await shot(mac, 'mac-file-session'); await mac.getByRole('button', { name: 'Close' }).click(); await expect(mac.locator('.sheet')).toHaveCount(0)
    await mac.getByRole('button', { name: 'New chat' }).click(); await expect(mac.getByRole('heading', { name: 'Recent work' })).toBeVisible(); await shot(mac, 'mac-workspace-recent')
    await mac.locator('input[type=file]').setInputFiles({ name: 'Returns policy.txt', mimeType: 'text/plain', buffer: Buffer.from('Returns are accepted for 45 days.') }); await expect(mac.locator('.attached')).toContainText('Returns policy.txt'); await shot(mac, 'mac-attached'); await mac.getByRole('button', { name: 'Remove Returns policy.txt' }).click()
    // The menu folds and opens again
    const grip = mac.getByRole('separator', { name: 'Menu height' }), box = async () => (await mac.locator('.rail').boundingBox())!.height, tall = await box(); await grip.dblclick(); await mac.waitForTimeout(600); expect(await box()).toBeLessThan(110); await shot(mac, 'mac-menu-folded', 200); await grip.focus(); for (let i = 0; i < 5; i++) await mac.keyboard.press('ArrowDown'); await mac.waitForTimeout(600); const half = await box(); expect(half).toBeGreaterThan(200); expect(half).toBeLessThan(tall - 100); await shot(mac, 'mac-menu-half', 200); await mac.keyboard.press('End'); await mac.waitForTimeout(600); expect(Math.abs((await box()) - tall)).toBeLessThan(2)
    // Team chat, with a teammate
    await mac.getByRole('button', { name: 'Team chat' }).click(); await mac.getByRole('button', { name: 'Set up team chat' }).click({ timeout: 15_000 }); await expect(mac.getByRole('button', { name: '# general' })).toBeVisible({ timeout: 15_000 })
    github.say('sam', github.channel('people'), sign(`kb-key ${'A'.repeat(43)}`, { name: 'Sam Reed', title: 'Design' })); github.say('sam', github.channel('general'), sign('Morning! The new boxes arrived and they look great.', { name: 'Sam Reed', title: 'Design' }))
    await expect(mac.getByText('The new boxes arrived')).toBeVisible({ timeout: 15_000 }); await mac.getByLabel('Message your team').fill('Lovely. I will book the photos.'); await mac.keyboard.press('Enter'); await expect(mac.locator('.msg.own')).toContainText('book the photos', { timeout: 15_000 })
    await mac.locator('.msg').first().locator('.says-them').hover(); await mac.getByRole('button', { name: 'hooray' }).first().click(); await expect(mac.locator('.cheers')).toBeVisible({ timeout: 15_000 }); await shot(mac, 'mac-team')
    await mac.getByRole('button', { name: 'People', exact: true }).click(); await expect(mac.locator('.team')).toContainText('Sam Reed'); await expect(mac.locator('.team')).toContainText('Casey Lane (you)'); await shot(mac, 'mac-team-people'); await mac.getByRole('button', { name: 'Close team chat' }).click(); await expect(mac.locator('.team')).toHaveCount(0)

    // The rest of the Mac
    await mac.getByRole('button', { name: 'Show names' }).click(); await mac.getByRole('button', { name: 'Settings', exact: true }).click(); await shot(mac, 'mac-settings'); await mac.locator('#connections').scrollIntoViewIfNeeded(); await shot(mac, 'mac-connections')
    await mac.getByText('Daily rhythm').scrollIntoViewIfNeeded(); await expect(mac.getByLabel('Keep everything in sync all the time')).toBeChecked(); await shot(mac, 'mac-rhythm'); await mac.getByText('Behind the scenes').scrollIntoViewIfNeeded(); await expect(mac.locator('.agent .light', { hasText: 'Ready' })).toHaveCount(6); await shot(mac, 'mac-agents'); await mac.getByText('Daily rhythm').scrollIntoViewIfNeeded(); await mac.getByRole('button', { name: 'Write one now' }).click(); await expect(mac.getByRole('heading', { name: 'Ideas for today' })).toBeVisible({ timeout: 20_000 }); await shot(mac, 'mac-brief')
    await mac.getByRole('button', { name: 'Chief of Staff', exact: true }).click(); await expect(mac.getByText('Your daily brief is ready')).toBeVisible(); await shot(mac, 'mac-home-brief'); await mac.getByRole('button', { name: 'Settings', exact: true }).click()
    await mac.getByRole('button', { name: /^Investor Relations Write/ }).click(); await expect(mac.getByRole('tab', { name: 'Guiding principles' })).toBeVisible(); await shot(mac, 'mac-workspace-editor'); await mac.getByRole('button', { name: 'Write it again' }).click(); await expect(mac.getByLabel('Description')).toHaveValue(/before the board meets/); await mac.getByRole('tab', { name: 'What it takes care of' }).click(); await expect(mac.getByLabel(/Finished documents/)).toHaveValue(/investor update/i); await shot(mac, 'mac-workspace-work')
    await mac.getByRole('tab', { name: 'Recurring tasks' }).click(); await shot(mac, 'mac-recurring')
    await mac.keyboard.press('Escape'); await mac.keyboard.press('Meta+k'); await mac.getByLabel('Find a page').fill('carrier'); await expect(mac.locator('.list .row').first()).toBeVisible(); await mac.locator('.list .row').first().click(); await shot(mac, 'mac-page')
    await mac.getByRole('button', { name: 'Switch to light' }).click(); await mac.keyboard.press('Escape'); await mac.getByRole('button', { name: 'Hide names' }).click(); await shot(mac, 'mac-light'); await mac.getByRole('button', { name: 'Team chat' }).click(); await shot(mac, 'mac-light-team')
    expect(errors).toEqual([])
  } catch (e) {
    console.log('Last inputs in the Mac window:', await app.windows()[0]?.evaluate(() => (window as unknown as { inputs: string[] }).inputs.slice(-12)).catch(() => 'none'))
    throw e
  } finally { await browser.close(); await app.close(); claude.close(); github.close(); w.done() }
})
