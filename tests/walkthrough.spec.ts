import { _electron, chromium, expect, test, type Page } from '@playwright/test'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { sign } from '../src/main/team'
import { openMenu, pastCrew } from './crew'
import { CHIEF } from '../src/shared/chief'
import { fakeClaude, fakeGitHub, git, makeWorld, PAGE, type Script, ON_WINDOWS, patient, drafts } from './world'

const SHOTS = resolve(process.env.SHOTS ?? 'test-results/shots')
mkdirSync(SHOTS, { recursive: true })
test.describe.configure({ mode: 'parallel' })
const REPORT = '# Why shipping cost more in November\n\nShipping rose because more orders went by **express**, not because Carrier B raised its price.\n\n| Service | October | November |\n| --- | --- | --- |\n| Standard | 412 | 398 |\n| Express | 61 | 140 |\n\n## What to do\n\n- Offer express only when a customer asks.\n- Check again at the end of January.\n'
const space = (name: string, purpose: string, symbol: string, folders: string[], deliverables: string[], requests: string[], about: string, tools: string[] = []) => ({ name, about, tools, why: `You run operations, and ${name.toLowerCase()} lands on your desk.`, purpose, symbol, folders, deliverables, requests, watches: ['Figures that changed', 'Dates that are close'], always: ['Start with the numbers that changed.', 'Link each figure to its page.', 'Keep it to one page.'], never: ['Guess at a missing figure.', 'Share customer names.'] })
const DRAFTS = JSON.stringify({ workspaces: [
  space('Investor Relations', 'Write a clear monthly update that shows progress, problems and what is needed.', 'chart', ['finance', 'strategy', 'meetings'], ['Monthly investor update', 'Key figures table', 'Questions to expect'], ['Outline this month\'s update', 'What figures are missing?', 'Why did shipping cost more last month?'], 'Your monthly investor update, ready to review before it is due. It brings together sales from Shopify, spending and progress since the last one, and flags any figure that changed.', ['Shopify']),
  space('Client Proposals', 'Prepare customer proposals that are accurate, short and ready to send.', 'book', ['product', 'business', 'market'], ['Customer proposal', 'Pricing summary', 'Follow-up note'], ['Start a new proposal'], 'Proposals for the homeowners and designers you sell to, accurate and ready to send. It keeps track of what you promised and when to follow up.'),
  space('Finance and Accounting', 'Track what is spent and how long the money lasts.', 'compass', ['finance', 'operations'], ['Monthly spending review', 'Runway forecast', 'Cost saving ideas'], ['Review last month'], 'A clear view of what you spend and how long the money lasts. It prepares your monthly review and runway forecast from what you export out of QuickBooks, and watches for costs that climb.', ['QuickBooks', 'Shopify', 'Salesforce']),
  space('People & Culture', 'Write job descriptions and keep track of candidates.', 'people', ['people'], ['Job description'], ['Draft a job description'], 'Job descriptions and notes on candidates, for when you are ready to grow the team of four.')
] })
// Two of these rest on nothing the owner wrote. They stay, because the owner answers for them all the same.
const WHOLE = JSON.stringify({ workspaces: ([['Business Handover', 'folder', 'operations', []], ['Service Calls', 'people', 'market', ['I know repairs']], ['Crew Schedule', 'calendar', 'operations', []], ['Money & Invoices', 'chart', 'finance', ['payroll']], ['Payroll', 'bank', 'people', ['payroll']], ['Taxes & Permits', 'scales', 'legal', ['taxes']]] as const).map(([name, symbol, folder, from]) => ({ ...space(name, `Keep ${name.toLowerCase()} in order.`, symbol, [folder], ['Weekly list'], ['Help me start'], `Everything about ${name.toLowerCase()}, in one place, with what is still missing.`), why: 'Part of running the business, and new to you.', from })) })
/** The opening, scene by scene: the headline and the line under it. */
const SCENES = [
  ['Small, asynchronous teams lose days to the chaos around the work.', 'Meeting just to catch up.'], ['Taking over a business takes more hours than there are in a week.', 'Some on paper, some only in someone else\u2019s head.'],
  ['The Knowledge Base organizes the chaos into an efficient, operational business.', 'begins to find its place.'], ['The Knowledge Base organizes the chaos into an efficient, operational business.', 'Checked, connected and kept up to date for you.'],
  ['Every morning, a daily brief is waiting for you.', 'Your schedule, your priority emails'], ['Do your work on-the-fly, keeping your efforts synchronized in near real-time.', ''], ['Everything is organized into one home: the Knowledge Base.', 'Organized, up to date, and yours.'],
  ['Every piece finds its place, everything connects, and your time comes back to you.', 'Looked after every day'], ['And your new personal assistant is looking after it all for you.', 'win back your Sundays.']
] as const
/** Every word of the eighth headline, and the line under it. */
const WRITTEN = SCENES[7][0].split(' ').length + 1
const BRIEF = `## Today\n- 9:00 AM, supplier call with Dana Reed.\n- 1:00 PM, client visit at Lark Hotels.\n\n## Emails that need you\n- **Dana Reed** needs an answer on the revised quote.\n\n## Urgent\n- **Confirm Carrier B pickup times.** Jordan has this, due January 5.\n\n## New in the Knowledge Base\n- Carrier B takes over West Coast orders from January 11. See [the carrier review](meetings/2026/12/2026-12-10-carrier-review.md).\n- Shipping reached 14 percent of sales this quarter.\n\n## Your open items\n- Send Lark Hotels the samples, due January 6.\n\n## On the horizon\n- Express orders are growing faster than sales. That changes what each order earns.\n\n## What you may be missing\n- No page says who approves a carrier change.\n\n## Ideas for today\n- **Offer express only on request.** First step: ask for a one-page proposal.\n- **Write a carrier scorecard.** First step: list the three numbers that matter.`
const script: Script = (body) => {
  // Asked where the connected services belong, the guide puts everything in the first workspace and suggests one more
  if (body.output_config?.format?.schema?.properties?.places) { const a = JSON.parse(String(body.messages[0]!.content).replace(/\\u003c/g, '<')) as { workspaces: { id: string }[]; connected_services: { id: string }[] }; return [{ type: 'text', text: JSON.stringify({ places: a.connected_services.map((c) => ({ connection: c.id, workspace: a.workspaces[0]!.id, why: 'Brings in what changed since your last update.' })), pulls: [{ workspace: a.workspaces[0]!.id, look: 'What moved since the last update, and what is waiting on someone.' }], fresh: [{ name: 'Product Work', purpose: 'Follow projects and what is blocking them.', why: 'You connected GitHub, and no workspace follows your projects yet.', about: 'You see where each project stands.', symbol: 'rocket', folders: ['product'], connections: a.connected_services.map((c) => c.id), look: 'Projects that moved.' }], missing: [{ workspace: a.workspaces[0]!.id, service: 'QuickBooks', why: 'You watch your runway there.' }] }) }] }
  if (JSON.stringify(body.system).includes('together run this whole business')) return [{ type: 'text', text: WHOLE }]
  if (body.output_config?.format) return [{ type: 'text', text: DRAFTS }]
  if (JSON.stringify(body.messages.at(-1)).includes('Write the description')) return [{ type: 'text', text: 'Your investor update, drafted before the board meets.' }]
  if (JSON.stringify(body.messages.at(-1)).includes('Write my daily brief')) return [{ type: 'text', text: BRIEF }]
  if (JSON.stringify(body.messages.at(-1)).includes('Build commits from my recent work') && !JSON.stringify(body.messages.at(-1)).includes('new boxes')) {
    const about = /Write up (\w+)/.exec(JSON.stringify(body.messages.at(-1)))?.[1]
    return [{ type: 'tool_use', name: 'propose_change', input: about ? { title: `${about} notes`, summary: `Records what we do about ${about.toLowerCase()}. Source: this chat.`, files: [{ path: `operations/${about.toLowerCase()}-notes.md`, content: PAGE(`${about.toLowerCase()}-notes`, `${about} notes`, `What we agreed about ${about.toLowerCase()}.`) }] } : { title: 'Keep the November shipping report', summary: 'Records why shipping cost more in November. Source: the carrier page and this chat.', files: [{ path: 'operations/november-shipping-costs.md', content: PAGE('november-shipping-costs', 'Why shipping cost more in November', REPORT.replace(/^# .+\n\n/, '').trim()) }] } }]
  }
  if (JSON.stringify(body.messages.at(-1)).includes('Build commits from my recent work')) return [{ type: 'tool_use', name: 'search', input: { text: 'shipping' } }, { type: 'tool_use', name: 'propose_change', input: { title: 'Samples and photo day', summary: 'Adds what the team agreed today. Source: team chat.', files: [{ path: 'operations/photo-day.md', content: PAGE('photo-day', 'Photo day', 'The new boxes arrived. Casey books the photos.') }] } }]
  const last = JSON.stringify(body.messages.at(-1)), all = JSON.stringify(body.messages)
  if (last.includes('tool_result')) {
    if (last.includes('proposal_id')) return [{ type: 'text', text: 'The page is drafted. Look it over, and approve it if it reads right.' }]
    if (last.includes('Shown to the person')) return [{ type: 'text', text: 'Here is the short version. The rise came from express orders, which more than doubled. The full report is below.' }]
    return [{ type: 'finish', name: 'finish_deliverable' } as never].map(() => ({ type: 'tool_use' as const, name: 'finish_deliverable', input: { title: 'Why shipping cost more in November', body: REPORT } }))
  }
  const topic = /Write up (\w+)/.exec(all)?.[1]
  if (topic && last.includes('Write up')) return [{ type: 'tool_use', name: 'finish_deliverable', input: { title: `${topic} notes`, body: `# ${topic} notes\n\nWhat we agreed.` } }]
  if (last.includes('Please keep') && all.includes('November')) return [{ type: 'tool_use', name: 'propose_change', input: { title: 'Keep the November shipping report', summary: 'Records why shipping cost more in November. Source: the carrier page and this chat.', files: [{ path: 'operations/november-shipping-costs.md', content: PAGE('november-shipping-costs', 'Why shipping cost more in November', REPORT.replace(/^# .+\n\n/, '').trim()) }] } }]
  if (last.includes('shipping')) return [{ type: 'text', text: 'Let me look at what we have.' }, { type: 'tool_use', name: 'search', input: { text: 'shipping carriers' } }, { type: 'tool_use', name: 'read_file', input: { path: 'operations/shipping-carriers.md' } }]
  return [{ type: 'text', text: 'Happy to. Where shall we start?' }]
}

/** The house, the title and the button share one center line, once the view has settled. */
async function centered(page: Page) {
  const at = await page.evaluate(() => {
    const el = document.querySelectorAll<HTMLCanvasElement>('.intro canvas')[2]!, d = el.getContext('2d')!.getImageData(0, 0, el.width, el.height).data, box = (r: DOMRect) => r.left + r.width / 2
    // Every solid grain counts, bright or not: the house is lit from the left. A few loose ones at each edge are left out
    const across: number[] = []; for (let i = 0; i < d.length; i += 4) if (d[i + 3]! > 200) across.push((i / 4) % el.width)
    across.sort((a, b) => a - b); const left = across[Math.floor(across.length * 0.01)]!, right = across[Math.floor(across.length * 0.99)]!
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

type Stage = { mac: Page; app: Awaited<ReturnType<typeof _electron.launch>>; w: ReturnType<typeof makeWorld>; claude: Awaited<ReturnType<typeof fakeClaude>>; shot: (page: Page, name: string, wait?: number) => Promise<void> }
/** A Mac that has never opened the app. The opening and the setup each get their own, so they can run side by side. */
async function firstOpen(letter: string, run: (stage: Stage) => Promise<void>, small = false) {
  const w = makeWorld({ shared: false }), past = pastCrew(2200), claude = await fakeClaude((b) => past(b) ?? script(b)), github = await fakeGitHub()
  const app = await _electron.launch({ args: ['.', '--use-mock-keychain'], env: { ...process.env, TCA_TEST_DATA: w.data, TCA_TEST_CLAUDE: claude.url, TCA_TEST_GITHUB: github.url, TCA_TEST_PORT: process.env.TCA_TEST_PORT ?? '47898', TCA_SLOW: '1' } as Record<string, string> })
  const errors: string[] = []
  let n = 0
  const watch = (p: Page) => { p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.text()} ${m.location().url}`) }) }
  try {
    const mac = await app.firstWindow(); watch(mac)
    // Remembers every key and click, so a stray one from the person at this Mac can be told apart from a fault
    await mac.evaluate(() => { const seen: string[] = []; Object.assign(window, { inputs: seen }); for (const t of ['keydown', 'click']) addEventListener(t, (e) => seen.push(`${Math.round(performance.now())} ${t} ${(e as KeyboardEvent).metaKey ? 'cmd+' : ''}${(e as KeyboardEvent).key ?? (e.target as Element).closest('button')?.textContent ?? ''}`), true) })
    const shot = async (page: Page, name: string, wait = 700) => { await page.waitForTimeout(wait); await page.screenshot({ path: join(SHOTS, `${letter}${String(++n).padStart(2, '0')}-${name}.png`) }) }
    if (small) await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(860, 620))
    // Nothing moves until the person opens it
    await expect(mac.locator('.intro:not(.unseen)')).toBeAttached({ timeout: patient(20_000) }); await mac.waitForTimeout(600); await mac.screenshot({ path: join(SHOTS, `${letter}00-mac-cover.png`) }); await expect(mac.locator('.intro-words h1')).toHaveCount(0); await mac.getByRole('button', { name: 'Open', exact: true }).click()
    await run({ mac, app, w, claude, shot })
    expect(errors).toEqual([])
  } catch (e) {
    console.log('Last inputs in the Mac window:', await app.windows()[0]?.evaluate(() => (window as unknown as { inputs: string[] }).inputs.slice(-12)).catch(() => 'none'))
    throw e
  } finally { await app.close(); claude.close(); github.close(); w.done() }
}

test('first open: the opening, watched to the end', () => firstOpen('a', async ({ mac, shot }) => {
  // The opening scene, as it plays
  await shot(mac, 'mac-opening-a', 1300); await shot(mac, 'mac-opening-b', 2300)
  await expect(mac.getByText('Welcome to the Knowledge Base.')).toBeVisible({ timeout: 12_000 }); await shot(mac, 'mac-opening-welcome', 2000)
  await mac.waitForTimeout(2500); await shot(mac, 'mac-opening-settled'); await centered(mac); expect(await mac.evaluate(() => { const h = document.querySelector('.intro-words h1')!; return h.clientHeight / parseFloat(getComputedStyle(h).lineHeight) }), 'the title stays on one line').toBeLessThan(1.5); await mac.getByRole('button', { name: 'Continue' }).click()
  // The second scene: the problem, then the answer, each on its own beat, then on by itself
  for (const [i, [words, under]] of SCENES.entries()) {
    await expect(mac.getByRole('heading', { name: words })).toBeVisible({ timeout: 11000 }); if (under && i !== 7) await expect(mac.locator('.story-words p', { hasText: under })).toHaveCSS('opacity', '1', { timeout: 11000 })
    if (i === 3) expect(await mac.evaluate(() => { const h = document.querySelector('.story-words h1')!, was = window as unknown as { held: Element; heldAt: number }; return h === was.held && Math.abs(h.getBoundingClientRect().top - was.heldAt) < 0.5 }), 'the headline does not leave or move').toBe(true)
    await shot(mac, `mac-story-${i + 1}`, [4300, 4300, 2200, 2500, 5400, 11_400, 2500, 6900, 2600][i]); if (i === 7) await expect(mac.locator('.written .on')).toHaveCount(WRITTEN)
    // The third and fourth pictures share a headline. Once it has settled it stays exactly where it is, while the line under it changes
    if (i === 2) await mac.evaluate(() => { const h = document.querySelector('.story-words h1')!; Object.assign(window, { held: h, heldAt: h.getBoundingClientRect().top }) })
  }
  await expect(mac.getByRole('heading', { name: `Meet your new ${CHIEF.title}, ${CHIEF.name}.` })).toBeVisible(); await expect(mac.getByRole('button', { name: 'Get started' })).toBeInViewport({ ratio: 1 })
  await shot(mac, 'mac-meet', 2200)
  await mac.getByRole('button', { name: 'Get started' }).click(); await expect(mac.getByText('Now, let\u2019s win back your time.')).toBeVisible(); await shot(mac, 'mac-lead-in', 1300)
  await expect(mac.getByText('Step 1')).toBeVisible()
  // How a new setup looks until the person chooses otherwise: black, with white bubbles
  for (const [k, v] of [['theme', 'dark'], ['ground', 'black'], ['tint', 'white'], ['finish', 'solid']] as const) await expect(mac.locator('html')).toHaveAttribute(`data-${k}`, v)
}))

test('first open: setup, the launch and the tour', () => firstOpen('s', async ({ mac, w, claude, shot }) => {
  // Scene by scene with Next, and one step back with the arrow key
  // The first sequence simply plays. The first thing anyone can press is Continue.
  await expect(mac.getByRole('button', { name: /Next|Skip/ })).toHaveCount(0); await mac.getByRole('button', { name: 'Continue' }).click({ timeout: patient(20_000) })
  await expect(mac.getByRole('heading', { name: SCENES[0][0] })).toBeVisible(); await mac.getByRole('button', { name: 'Next' }).click()
  await expect(mac.getByRole('heading', { name: SCENES[1][0] })).toBeVisible(); await mac.getByRole('button', { name: 'Back' }).click(); await expect(mac.getByRole('heading', { name: SCENES[0][0] })).toBeVisible(); await expect(mac.getByRole('button', { name: 'Back' })).toHaveCount(0); await mac.getByRole('button', { name: 'Next' }).click(); await expect(mac.getByRole('heading', { name: SCENES[1][0] })).toBeVisible(); await shot(mac, 'mac-story-back', 1300); await mac.keyboard.press('ArrowLeft')
  for (const [words, under] of SCENES.slice(0, 8)) { await expect(mac.getByRole('heading', { name: words })).toBeVisible(); if (under) await expect(mac.locator('.story-words p', { hasText: under })).toBeVisible(); await mac.getByRole('button', { name: 'Next' }).click() }
  await mac.getByRole('button', { name: 'Get started' }).click()

  // Step 1: what brings them here. Nothing is chosen for them, and going back keeps what they chose.
  await expect(mac.getByText('Step 1')).toBeVisible(); await expect(mac.getByRole('button', { name: 'Back' })).toHaveCount(0); await expect(mac.getByRole('button', { name: 'Continue' })).toBeDisabled(); await shot(mac, 'mac-setup-id', 900)
  // A slip in the ID is caught before anything is asked of GitHub
  await mac.getByRole('button', { name: /^I\u2019m a member of an organization/ }).click(); await shot(mac, 'mac-setup-member'); await mac.getByRole('button', { name: 'Continue' }).click(); await mac.getByRole('button', { name: 'I don\u2019t have it yet' }).click(); await expect(mac.getByText('could you send me the Organization ID')).toBeVisible(); await shot(mac, 'mac-setup-id-none')
  await mac.getByLabel('Organization ID').fill('FERN-14SC-0PJ7'); await mac.getByRole('button', { name: 'Continue' }).click(); await expect(mac.getByText('That ID is not quite right')).toBeVisible(); await shot(mac, 'mac-setup-id-wrong')
  await mac.getByRole('button', { name: 'Back' }).click(); await expect(mac.getByRole('heading', { name: 'How will you use it?' })).toBeVisible(); await expect(mac.getByRole('button', { name: 'Continue' })).toBeDisabled(); await shot(mac, 'mac-setup-who', 900); await mac.getByRole('button', { name: /^I own a business/ }).click(); await expect(mac.getByRole('button', { name: 'Continue' })).toBeDisabled(); await mac.getByRole('button', { name: 'I am the assistant' }).click(); await shot(mac, 'mac-setup-who-team'); await mac.getByRole('button', { name: 'Continue' }).click(); await mac.getByRole('button', { name: /^The owner already runs it/ }).click()
  // Step 2: you. The company's name is already there, from the one organization this GitHub account belongs to.
  await expect(mac.getByText('Step 2 of 7')).toBeVisible(); await expect(mac.getByLabel('Your company')).toHaveValue('Acmegoods', { timeout: 20_000 }); await mac.getByLabel('Your name').fill('Casey Lane'); await mac.getByLabel('Your title').fill('Operations lead'); await mac.getByLabel('Your company').fill('acme goods'); await shot(mac, 'mac-setup-1', 900)
  await mac.getByRole('button', { name: 'What the owner sees' }).click(); await expect(mac.getByLabel('Your company')).toHaveValue('Acme Goods'); await expect(mac.locator('.as-seen')).toContainText('Operations lead, Acme Goods'); await mac.locator('.card-look').getByRole('button', { name: 'Company' }).click(); await expect(mac.locator('.as-seen')).not.toContainText('Acme'); await shot(mac, 'mac-setup-1-card'); await mac.getByRole('button', { name: 'Continue' }).click()
  // Step 3: how the Chief of Staff looks. Back returns to what was already written.
  await expect(mac.getByText('Step 3 of 7')).toBeVisible(); await mac.getByRole('button', { name: 'Back' }).click(); await expect(mac.getByLabel('Your name')).toHaveValue('Casey Lane'); await mac.getByRole('button', { name: 'Back' }).click(); await expect(mac.getByRole('button', { name: /^The owner already runs it/ })).toHaveAttribute('aria-pressed', 'true'); await mac.getByRole('button', { name: /^The owner already runs it/ }).click(); await expect(mac.getByLabel('Your title')).toHaveValue('Operations lead'); await mac.getByRole('button', { name: 'Continue' }).click(); await expect(mac.getByText('Step 3 of 7')).toBeVisible(); await mac.getByRole('button', { name: 'Bob, copper hair, sand skin, glasses, turtleneck' }).click(); await mac.getByRole('tab', { name: 'Accessories' }).click(); await mac.getByRole('button', { name: 'Beret' }).click(); await mac.getByRole('button', { name: 'Details' }).click(); await mac.getByRole('button', { name: 'Tattoos' }).click(); await shot(mac, 'mac-setup-1-look', 900); await mac.getByRole('button', { name: 'Continue' }).click()
  // Step 4: the Knowledge Base. The Mac checks itself, and the link is looked up as it is pasted.
  const link = mac.getByLabel("Your company's GitHub link")
  await expect(mac.getByText('Signed in to GitHub as test-user')).toBeVisible({ timeout: 20_000 }); await link.fill('github.com/acme/missing')
  await expect(mac.getByText('GitHub cannot find it')).toBeVisible(); await expect(mac.getByRole('button', { name: 'Continue' })).toBeDisabled(); await mac.getByRole('button', { name: 'We do not have one yet' }).click(); await expect(mac.getByLabel('Company name')).toHaveValue('Acme Goods'); await shot(mac, 'mac-setup-2-new'); await mac.getByRole('button', { name: 'We already have one' }).click()
  await link.fill('https://github.com/acme/test-company-A-KB'); await expect(mac.getByText('Found it')).toBeVisible(); await expect(mac.getByLabel('Company name, spelled this way')).toHaveValue('Acme'); await mac.getByLabel('Company name, spelled this way').fill('Acme Goods'); await shot(mac, 'mac-setup-2'); await mac.getByRole('button', { name: 'Continue' }).click()
  // Step 5: Claude
  await expect(mac.getByText('Step 5 of 7')).toBeVisible(); const folder = join(w.home, 'test-company-A-KB'); expect(existsSync(folder), 'nothing is copied before the launch').toBe(false)
  await shot(mac, 'mac-setup-3'); await mac.getByLabel('Your Company\u2019s Claude API Key').fill('this-key-is-the-wrong-one'); await mac.getByRole('button', { name: 'Check and store it' }).click()
  await expect(mac.getByText('was not accepted')).toBeVisible()
  await mac.getByLabel('Your Company\u2019s Claude API Key').fill('an-organization-stand-in-key'); await mac.getByRole('button', { name: 'Check and store it' }).click()
  await expect(mac.getByText('It covers your whole organization')).toBeVisible(); await shot(mac, 'mac-setup-3-workspace'); await mac.getByLabel('Workspace ID').fill('wrkspc_01AbCdEfGh'); await mac.getByRole('button', { name: 'Check and store it' }).click()
  // Step 6: tools. One is connected, one is asked for.
  await expect(mac.getByText('Step 6 of 7')).toBeVisible(); await shot(mac, 'mac-setup-tools', 900); await mac.getByRole('button', { name: /^Mercury/ }).click(); await expect(mac.getByRole('button', { name: 'Sign in to Mercury' })).toBeEnabled(); await shot(mac, 'mac-setup-tools-add'); await mac.getByText('Use a token instead').click(); await expect(mac.getByLabel('Read-only API token')).toBeVisible(); await mac.getByRole('button', { name: 'Cancel' }).click()
  await mac.getByRole('button', { name: /^Request another/ }).click(); await mac.getByLabel('Which service, and what would you use it for?').fill('Birch Ledger'); await expect(mac.getByRole('button', { name: 'Open the email' })).toBeEnabled(); await shot(mac, 'mac-setup-tools-request'); await mac.getByRole('button', { name: 'Close feedback' }).click()
  // Step 7: with nothing connected there is no past to bring, so it goes straight to the launch. With something connected, the person says how far back.
  await mac.getByRole('button', { name: 'Continue without tools' }).click(); await expect(mac.getByRole('heading', { name: 'Ready when you are' })).toBeVisible()
  await mac.getByRole('button', { name: 'Back' }).click(); await mac.getByRole('button', { name: /^GitHub/ }).click(); await mac.getByRole('button', { name: 'Check and connect' }).click(); await expect(mac.locator('.light').getByText('Connected', { exact: true }).or(mac.locator('.light', { hasText: /^Connected$/ })).first()).toBeVisible({ timeout: 20_000 }); await mac.getByRole('button', { name: 'Continue', exact: true }).click()
  await shot(mac, 'mac-setup-past', 900); await mac.getByRole('button', { name: /^Bring the history/ }).click(); await mac.getByRole('button', { name: '12 months' }).click(); const tick = mac.getByRole('checkbox'); if (await tick.count()) { await expect(mac.getByRole('button', { name: 'Continue', exact: true })).toBeDisabled(); await tick.check() } await shot(mac, 'mac-setup-past-how-far', 700); await mac.getByRole('button', { name: 'Continue', exact: true }).click()
  // The launch. The figure only fills as the real work is done.
  await expect(mac.getByText('then read 12 months of history from GitHub')).toBeVisible(); await shot(mac, 'mac-setup-ready', 1200)
  // Every step is written down as it appears. One can come and go while the step before it is being photographed
  await mac.evaluate(() => { const seen: string[] = [], look = () => document.querySelectorAll('.launch h1, .launch h2').forEach((h) => { const words = h.textContent ?? ''; if (words && !seen.includes(words)) seen.push(words) }); Object.assign(window, { steps: seen }); new MutationObserver(look).observe(document.body, { childList: true, subtree: true, characterData: true }) })
  const steps = () => mac.evaluate(() => (window as unknown as { steps: string[] }).steps); await mac.getByRole('button', { name: 'Launch' }).click()
  const STEPS = [[`Six specialists set out for ${CHIEF.name}.`, 1900], ['Opening your repository', 1500], ['Making your copy', 2700], ['Connecting your tools', 2700], ['Your Knowledge Base is ready', 3400]] as const
  for (const [words, wait] of STEPS) { await expect.poll(async () => (await steps()).some((s) => s.startsWith(words)), { message: words, timeout: 200_000 }).toBe(true); if (await mac.getByRole('heading', { name: words }).isVisible()) await shot(mac, `mac-launch-${words.split(' ')[0]!.toLowerCase()}`, wait) }
  expect((await steps()).map((s) => STEPS.findIndex(([words]) => s.startsWith(words))), 'every step was shown, in order').toEqual([0, 1, 2, 3, 4]); await expect(mac.getByRole('heading', { name: 'Your Knowledge Base is ready' })).toBeVisible()
  expect(existsSync(join(folder, 'AGENTS.md'))).toBe(true)
  await expect(mac.getByText('You approve what is kept')).toBeVisible(); await expect.poll(() => claude.seen.some((b) => JSON.stringify(b.messages).includes('Read GitHub, from'))).toBe(true)
  // Their company and their role, in their own words, become workspaces
  await mac.getByRole('button', { name: 'Set up my experience' }).click(); await shot(mac, 'mac-launch-leaving', 450); await expect(mac.getByRole('heading', { name: 'Now, make it yours' })).toBeVisible()
  // As if setup had been run before: these two must make way for the new ones
  await mac.evaluate(() => (window as any).bridge.call('addMine', { workspaces: ['Old One', 'Old Two'].map((name) => ({ name, purpose: 'From before', symbol: 'box', stone: 'moss', members: ['Casey Lane'], reads: ['finance/'], always: [], never: [], notes: '', save_prompts: 'never', recurring: [] })) }).then((r: { error?: string }) => { if (r?.error) throw new Error(r.error) }))
  await mac.getByLabel('Your company').last().fill('We are four people who sell handmade rugs online. Orders come through Shopify.'); await mac.getByLabel('Your role').last().fill('I run operations and finance. I write the investor update, prepare proposals, and watch our runway in QuickBooks.'); if (ON_WINDOWS) await expect(mac.getByRole('button', { name: 'Dictate' })).toHaveCount(0); else await expect(mac.getByRole('button', { name: 'Dictate' }).first()).toBeVisible(); await shot(mac, 'mac-setup-role', 700); await mac.getByRole('button', { name: 'Continue' }).click()
  await expect(mac.getByText('Made for how you work')).toBeVisible({ timeout: 20_000 }); await expect(mac.getByText('These replace the 2 workspaces you have now')).toBeVisible(); await mac.getByRole('button', { name: /^People & Culture/ }).click(); await shot(mac, 'mac-setup-role-pick', 700)
  expect(JSON.stringify(claude.seen.find((b) => b.output_config?.format && !JSON.stringify(b.messages).includes('Plan the first files') && !b.output_config.format.schema?.properties?.files && !b.output_config.format.schema?.properties?.issues)!.messages)).toMatch(/assistant to the owner of an established business.*Operations lead.*GitHub.*handmade rugs.*investor update/)
  // Back to the words, and on again without drafting twice. Then back from the tools, and the choice is still there.
  const drafts = claude.seen.length; await mac.getByRole('button', { name: 'Back' }).click(); await expect(mac.getByLabel('Your role').last()).toHaveValue(/investor update/); await expect(mac.getByRole('button', { name: 'Back' })).toHaveCount(0); await mac.getByRole('button', { name: 'Continue' }).click(); await expect(mac.getByRole('button', { name: /^People & Culture/ })).toHaveAttribute('aria-pressed', 'false'); expect(claude.seen.slice(drafts).some((b) => JSON.stringify(b.messages).includes('handmade rugs') && b.output_config?.format)).toBe(false)
  await mac.getByRole('button', { name: 'Create these 3' }).click(); await expect(mac.getByRole('heading', { name: 'Every tool in its place' })).toBeVisible({ timeout: 20_000 }); await mac.getByRole('button', { name: 'Back' }).click(); await expect(mac.getByText('Made for how you work')).toBeVisible(); await mac.getByRole('button', { name: 'Create these 3' }).click()
  // The connected tool finds its workspace, and a morning update comes with it
  await expect(mac.getByRole('heading', { name: 'Every tool in its place' })).toBeVisible({ timeout: 20_000 }); await expect(mac.getByRole('region', { name: 'GitHub' }).locator('.offer')).toHaveAttribute('aria-pressed', 'true'); await expect(mac.getByText('QuickBooks', { exact: true })).toBeVisible(); await shot(mac, 'mac-setup-places', 900)
  await mac.getByRole('region', { name: 'A new workspace' }).locator('.offer').click(); const open = mac.getByRole('checkbox', { name: /could be public|becomes public/ }); if (await open.count()) { await expect(mac.getByRole('button', { name: 'Use this' })).toBeDisabled(); await open.check() } await mac.locator('.places .actions').scrollIntoViewIfNeeded(); await shot(mac, 'mac-setup-places-end', 500); await mac.getByRole('button', { name: 'Use this' }).click()
  // What the past held, to look over before the app opens
  await expect(mac.getByRole('heading', { name: 'Here is what we found' })).toBeVisible({ timeout: 90_000 }); await expect(mac.getByText('7 files, each with its sources')).toBeVisible(); await shot(mac, 'mac-gather-found', 900); await mac.getByRole('button', { name: /^Where things stand/ }).click(); await expect(mac.getByText('Acme Goods is four people')).toBeVisible(); await shot(mac, 'mac-gather-file'); await mac.getByRole('button', { name: 'All files' }).click()
  await mac.getByRole('checkbox', { name: 'Keep What shipping costs' }).click(); const known = mac.getByRole('checkbox', { name: /could be public|becomes public/ }); if (await known.count()) await known.check(); await mac.getByRole('button', { name: 'Keep 6' }).scrollIntoViewIfNeeded(); await shot(mac, 'mac-gather-end'); await mac.getByRole('button', { name: 'Keep 6' }).click(); await expect(mac.getByText(/^6 files/).first()).toBeVisible({ timeout: 60_000 }); await shot(mac, 'mac-gather-kept', 1500); await mac.getByRole('button', { name: 'Open your Knowledge Base' }).click()
  // And into the app, with everyone already in place
  await expect(mac.getByRole('heading', { name: 'Shaped around you' })).toBeVisible(); await shot(mac, 'mac-arrive-1', 1500); await expect(mac.getByRole('heading', { name: 'Welcome to Acme Goods\u2019 Knowledge Base' })).toBeVisible(); await mac.waitForTimeout(1900); const flown = await mac.evaluate(() => [...document.querySelectorAll('.flying')].map((e) => { const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2] })); await shot(mac, 'mac-arrive-2', 0)
  await expect(mac.locator('.shell')).toBeVisible(); await shot(mac, 'mac-arrive-3', 250); await shot(mac, 'mac-arrive-4', 300); const seats = await mac.evaluate(() => [...document.querySelectorAll('.rail .seal-button:not(.add) .seal')].map((e) => { const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2] })); expect(flown.length).toBe(seats.length); flown.forEach(([x, y], i) => { expect(Math.abs(x! - seats[i]![0]!) + Math.abs(y! - seats[i]![1]!), `seat ${i} lands where the menu has it`).toBeLessThan(8) })

  // The first-time tour, every step
  const tour = mac.getByRole('dialog', { name: 'Tour' })
  await expect(tour.getByRole('heading', { name: 'Shall I show you around?' })).toBeVisible(); await shot(mac, 'mac-tour-offer', 1000); await tour.getByRole('button', { name: 'Show me around' }).click()
  const last = ON_WINDOWS ? 7 : 8; for (let i = 1; i <= last; i++) {
    await expect(tour.getByText(`${i} of ${last}`)).toBeVisible(); await mac.waitForTimeout(450)
    const box = (await mac.locator('.tour-card').boundingBox())!, view = await mac.evaluate(() => [innerWidth, innerHeight] as const)
    expect(box.x >= 0 && box.y >= 0 && box.x + box.width <= view[0] && box.y + box.height <= view[1], `tour step ${i} fits the window`).toBe(true)
    await shot(mac, `mac-tour-${i}`, 100)
    if (i < last) await tour.getByRole('button', { name: 'Next' }).click()
  }
  await tour.getByRole('button', { name: 'Finish' }).click(); await expect(tour).toBeHidden()
  await expect(mac.getByText(/, Casey/)).toBeVisible(); await expect(mac.getByRole('region', { name: 'Start here' })).toBeVisible({ timeout: 60_000 }); await expect(mac.getByRole('button', { name: 'What is Lark Hotels waiting for?' })).toBeVisible(); expect(existsSync(join(folder, 'market/customers-that-matter.md'))).toBe(true); expect(existsSync(join(folder, 'finance/what-shipping-costs.md'))).toBe(false); await shot(mac, 'mac-home')
  // In a short window the menu starts folded, so it is opened first
  const help = async () => { const h = mac.getByRole('button', { name: 'Help', exact: true }); if (!await h.isVisible()) await mac.getByRole('button', { name: 'Menu' }).click(); await h.click() }
  await help(); await shot(mac, 'mac-help'); await mac.getByRole('button', { name: 'Take the tour' }).click(); await expect(tour).toBeVisible(); await mac.keyboard.press('Escape'); await expect(tour).toBeHidden(); await help(); await mac.getByRole('button', { name: 'Take the tour' }).click(); await tour.getByRole('button', { name: 'Skip' }).click(); await expect(tour).toBeHidden()
}))

test('first open: a new company in a small window, with a launch that has to be tried twice', () => firstOpen('n', async ({ mac, w, shot }) => {
  await mac.getByRole('button', { name: 'Continue' }).click({ timeout: patient(20_000) }); await mac.getByRole('button', { name: 'Skip' }).click(); await mac.getByRole('button', { name: 'Get started' }).click()
  await mac.getByRole('button', { name: /^I own a business/ }).click(); await mac.getByRole('button', { name: 'Me and a small team' }).click(); await shot(mac, 'small-who'); await mac.getByRole('button', { name: 'Continue' }).click(); await mac.getByRole('button', { name: /^I already run it/ }).click()
  await mac.getByLabel('Your name').fill('Casey Lane'); await mac.getByLabel('Your company').fill('acme goods'); await mac.getByRole('button', { name: 'Continue' }).click()
  await expect(mac.getByText('Step 3 of 7')).toBeVisible(); await shot(mac, 'small-look'); await mac.getByRole('button', { name: 'Continue' }).click()
  await expect(mac.getByRole('button', { name: 'I already have one' })).toBeVisible({ timeout: 20_000 }); await mac.getByRole('button', { name: 'Continue' }).click(); await mac.getByRole('button', { name: 'Do this later' }).click(); await mac.getByRole('button', { name: 'Continue without tools' }).click()
  await expect(mac.getByText('private Knowledge Base on GitHub, copy it to this ' + (ON_WINDOWS ? 'computer' : 'Mac'))).toBeVisible(); await expect(mac.getByRole('button', { name: 'Launch' })).toBeInViewport({ ratio: 0.9 }); await shot(mac, 'small-ready')
  const folder = join(w.home, 'acme-goods-knowledge-base'); mkdirSync(folder, { recursive: true }); await mac.getByRole('button', { name: 'Launch' }).click()
  await expect(mac.getByRole('heading', { name: 'That did not finish' })).toBeVisible({ timeout: 20_000 }); await expect(mac.getByText('There is already a folder')).toHaveCount(1); await expect(mac.locator('.toast')).toHaveCount(0); await shot(mac, 'small-failed'); rmSync(folder, { recursive: true }); await mac.getByRole('button', { name: 'Try again' }).click()
  await expect(mac.getByRole('heading', { name: 'Making your copy' })).toBeVisible({ timeout: 60_000 }); await shot(mac, 'small-making', 900)
  await expect(mac.getByRole('heading', { name: 'Your Knowledge Base is ready' })).toBeVisible({ timeout: 90_000 }); await shot(mac, 'small-done', 3500); expect(existsSync(join(folder, 'AGENTS.md'))).toBe(true)
  await expect(mac.getByRole('button', { name: 'Set up my experience' })).toBeInViewport({ ratio: 1 }); await mac.getByRole('button', { name: 'Set up my experience' }).click(); await shot(mac, 'small-role', 1800); await mac.getByRole('button', { name: 'Do this later' }).click()
  await expect(mac.getByRole('heading', { name: 'Welcome to Acme Goods' })).toBeVisible({ timeout: 10_000 }); await mac.getByRole('button', { name: 'Start working' }).click({ timeout: 15_000 }); await expect(mac.getByRole('dialog', { name: 'Tour' })).toBeHidden(); await expect(mac.getByText(/, Casey/)).toBeVisible(); await shot(mac, 'small-home')
}, true))

test('first open: someone taking over a business, by themselves', () => firstOpen('o', async ({ mac, app, w, claude, shot }) => {
  await mac.getByRole('button', { name: 'Continue' }).click({ timeout: patient(20_000) }); await mac.getByRole('button', { name: 'Skip' }).click(); await mac.getByRole('button', { name: 'Get started' }).click()
  // Each answer changes the second question. The assistant to an owner joins, and an owner starts a new one.
  await mac.getByRole('button', { name: /^I\u2019m the administrator for an organization/ }).click(); await expect(mac.getByText('What do you look after?')).toBeVisible(); await mac.getByRole('button', { name: /^I own a business/ }).click(); await expect(mac.getByText('What do you look after?')).toHaveCount(0); await mac.getByRole('button', { name: 'I am the assistant' }).click(); await shot(mac, 'owner-who'); await mac.getByRole('button', { name: 'Continue' }).click(); await expect(mac.locator('.paths [aria-pressed=true]'), 'nobody is assumed to be new to it').toHaveCount(0); await shot(mac, 'owner-new'); await mac.getByRole('button', { name: /^The owner is taking it over/ }).click()
  await expect(mac.getByLabel('Your title')).toHaveValue('Assistant'); await expect(mac.getByRole('button', { name: 'What the owner sees' })).toBeVisible(); await mac.getByRole('button', { name: 'Back' }).click(); await mac.getByRole('button', { name: 'Back' }).click(); await mac.getByRole('button', { name: 'Just me' }).click(); await mac.getByRole('button', { name: 'Continue' }).click(); await expect(mac.getByRole('button', { name: /^I\u2019m taking it over/ })).toHaveAttribute('aria-pressed', 'true'); await mac.getByRole('button', { name: /^I\u2019m taking it over/ }).click()
  await expect(mac.getByLabel('Your title')).toHaveValue('Owner'); await expect(mac.getByRole('button', { name: /sees?$/ })).toHaveCount(0); await mac.getByLabel('Your name').fill('Mina Cole'); await mac.getByLabel('Your company').fill('Birch heating'); await shot(mac, 'owner-you'); await mac.getByRole('button', { name: 'Continue' }).click(); await mac.getByRole('button', { name: 'Continue' }).click()
  // A new Knowledge Base is the usual case here, and there is no co-founder to name
  await expect(mac.getByLabel('Company name')).toHaveValue('Birch Heating', { timeout: 20_000 }); await expect(mac.getByLabel("Co-founder's name")).toHaveCount(0); await expect(mac.getByRole('button', { name: 'I already have one' })).toBeVisible(); await shot(mac, 'owner-home'); await mac.getByRole('button', { name: 'Continue' }).click()
  await mac.getByLabel('Your Company\u2019s Claude API Key').fill('an-ordinary-stand-in-key'); await mac.getByRole('button', { name: 'Check and store it' }).click()
  await expect(mac.getByRole('heading', { name: 'What takes up your week?' })).toBeVisible({ timeout: 20_000 }); await shot(mac, 'owner-records', 900); await mac.getByRole('button', { name: 'Continue without tools' }).click(); await mac.getByRole('button', { name: 'Launch' }).click()
  await expect(mac.getByRole('heading', { name: 'Your Knowledge Base is ready' })).toBeVisible({ timeout: 200_000 }); await mac.waitForTimeout(3400); const folder = join(w.home, 'birch-heating-knowledge-base')
  // It opens with a checklist for the handover, in the business's own name, and speaks of an owner
  const list = readFileSync(join(folder, 'operations/handover-checklist.md'), 'utf8'); expect(list).toContain('owner: Mina Cole'); expect(list).not.toMatch(/tca-|Avery/); expect(readFileSync(join(folder, 'AGENTS.md'), 'utf8')).toContain('The owner, Mina Cole, signs off')
  await mac.getByRole('button', { name: 'Set up my experience' }).click(); await expect(mac.getByRole('heading', { name: 'Now, the whole business' })).toBeVisible(); await shot(mac, 'owner-role', 900)
  await mac.getByLabel('Your company').last().fill('Heating and cooling, with service contracts across the county.'); await mac.getByLabel('Your role').last().fill('I know repairs. I do not know payroll or taxes.'); await mac.getByRole('button', { name: 'Continue' }).click()
  // Every part of the business gets a place, also the ones nobody mentioned
  await expect(mac.getByRole('heading', { name: 'The whole business, in order' })).toBeVisible({ timeout: 20_000 }); await expect(mac.locator('.offer')).toHaveCount(6); await shot(mac, 'owner-pick', 1200); const asked = claude.seen.find((b) => JSON.stringify(b.messages).includes('service contracts across the county') && b.output_config?.format)!; expect(JSON.stringify(asked.messages)).toContain('run all of it by themselves'); expect(JSON.stringify(asked.system)).toContain('together run this whole business')
  await expect(mac.getByRole('button', { name: 'Create these 6' })).toBeInViewport({ ratio: 1 }); // At the usual size, and in a short window once the list is scrolled to its end
  const clear = () => mac.evaluate(() => { const last = [...document.querySelectorAll('.offer')].at(-1)!; for (let e: Element | null = last; e; e = e.parentElement) e.scrollTop = e.scrollHeight; return document.querySelector('.offers+.actions .primary')!.getBoundingClientRect().top - last.getBoundingClientRect().bottom })
  expect(await clear(), 'the button covers no workspace').toBeGreaterThanOrEqual(0); const usual = await mac.evaluate(() => [innerWidth, innerHeight]), size = (a: number[]) => app.evaluate(({ BrowserWindow }, [x, y]) => BrowserWindow.getAllWindows()[0]!.setContentSize(x!, y!), a)
  await size([1024, 660]); await mac.waitForTimeout(500); expect(await clear(), 'nor in a short window').toBeGreaterThanOrEqual(0); await shot(mac, 'owner-pick-short', 300); await size(usual); await mac.getByRole('button', { name: 'Create these 6' }).click(); await expect(mac.getByText('Six workspaces, made for the way you work.')).toBeVisible({ timeout: 20_000 }); await shot(mac, 'owner-arrive', 1300)
  await expect(mac.locator('.shell')).toBeVisible({ timeout: 20_000 }); const tour = mac.getByRole('dialog', { name: 'Tour' }); await expect(tour.getByText(ON_WINDOWS ? 'Six quick stops' : 'Seven quick stops')).toBeVisible({ timeout: 15_000 }); await tour.getByRole('button', { name: 'Start working' }).click(); await expect(mac.getByRole('button', { name: 'What should I ask the previous owner?' })).toBeVisible(); await expect(mac.locator('.spaces-list .seal-button:not(.add)')).toHaveCount(6); await shot(mac, 'owner-home-screen', 1200)
  // The first chat knows the situation
  await mac.getByRole('button', { name: 'What should I ask the previous owner?' }).click(); await expect(mac.getByText('Where shall we start?')).toBeVisible({ timeout: 20_000 }); expect(JSON.stringify(claude.seen.at(-1)!.system)).toContain('is a starting point, not proof')
  // And it can be changed later
  await openMenu(mac); await mac.getByRole('button', { name: 'Settings', exact: true }).click()
  await expect(mac.getByLabel('My situation')).toHaveValue('owner'); await expect(mac.getByRole('button', { name: 'Being taken over' })).toHaveAttribute('aria-pressed', 'true'); await mac.getByLabel('Who uses it').selectOption('assistant'); await shot(mac, 'owner-settings'); await mac.evaluate(() => (window as any).bridge.call('update', { theme: 'light' })); await shot(mac, 'owner-settings-light'); await expect.poll(() => mac.evaluate(async () => (await (window as any).bridge.call('state')).value.settings.path)).toEqual({ kind: 'owner', crew: 'assistant', seat: 'lead' })
}))

test('first open: someone who works alone, the shortest way in', () => firstOpen('a', async ({ mac, w, claude, shot }) => {
  await mac.getByRole('button', { name: 'Continue' }).click({ timeout: patient(20_000) }); await mac.getByRole('button', { name: 'Skip' }).click(); await mac.getByRole('button', { name: 'Get started' }).click()
  await mac.getByRole('button', { name: /^I work for myself/ }).click(); await expect(mac.getByText('What do you look after?')).toHaveCount(0); await shot(mac, 'alone-who'); await mac.getByRole('button', { name: 'Continue' }).click()
  // Five steps, and nothing about a team in any of them
  await expect(mac.getByText('Step 2 of 5')).toBeVisible(); await expect(mac.getByLabel('Your title')).toHaveCount(0); await expect(mac.getByRole('button', { name: /sees?$/ })).toHaveCount(0); await mac.getByLabel('Your name').fill('Mina Cole'); await mac.getByLabel('Your company').fill('Birch kitchens'); await shot(mac, 'alone-you'); await mac.getByRole('button', { name: 'Continue' }).click(); await mac.getByRole('button', { name: 'Continue' }).click()
  await expect(mac.getByLabel('Company name')).toHaveValue('Birch Kitchens', { timeout: 20_000 }); await expect(mac.getByLabel("Co-founder's name")).toHaveCount(0); await shot(mac, 'alone-home'); await mac.getByRole('button', { name: 'Continue' }).click()
  await expect(mac.getByText('Step 5 of 5')).toBeVisible(); await mac.getByLabel(/Claude API Key/).fill('an-ordinary-stand-in-key'); await mac.getByRole('button', { name: 'Check and store it' }).click()
  await expect(mac.getByRole('heading', { name: 'Ready when you are' })).toBeVisible({ timeout: 20_000 }); await shot(mac, 'alone-ready', 900); await mac.getByRole('button', { name: 'Launch' }).click()
  await expect(mac.getByRole('heading', { name: 'Your Knowledge Base is ready' })).toBeVisible({ timeout: 200_000 }); await mac.waitForTimeout(3400); expect(existsSync(join(w.home, 'birch-kitchens-knowledge-base', 'operations/handover-checklist.md'))).toBe(false)
  await mac.getByRole('button', { name: 'Set up my experience' }).click(); await expect(mac.getByRole('heading', { name: 'Now, your work' })).toBeVisible(); await shot(mac, 'alone-role', 900)
  await mac.getByLabel('Your company').last().fill('I design kitchens for homeowners.'); await mac.getByLabel('Your role').last().fill('Quotes go out late, and I chase invoices.'); await mac.getByRole('button', { name: 'Continue' }).click(); await expect(mac.getByRole('heading', { name: 'Your work, in order' })).toBeVisible({ timeout: 20_000 }); await shot(mac, 'alone-pick', 1200)
  const asked = claude.seen.find((b) => JSON.stringify(b.messages).includes('kitchens for homeowners') && b.output_config?.format)!; expect(JSON.stringify(asked.system)).toContain('works for themselves and does all of it alone'); expect(JSON.stringify(asked)).not.toMatch(/previous owner/)
  await mac.getByRole('button', { name: /^Create these/ }).click(); await expect(mac.locator('.shell')).toBeVisible({ timeout: 30_000 }); const tour = mac.getByRole('dialog', { name: 'Tour' }); await expect(tour).toBeVisible({ timeout: 15_000 }); await shot(mac, 'alone-tour'); await tour.getByRole('button', { name: 'Start working' }).click()
  // No team chat anywhere, and no ID to hand out
  await expect(mac.locator('[data-tour=team]')).toHaveCount(0); await expect(mac.locator('.bubbles')).toHaveCount(0); await shot(mac, 'alone-home-screen', 1200)
  await openMenu(mac); await mac.getByRole('button', { name: 'Settings', exact: true }).click(); await expect(mac.getByLabel('My situation')).toHaveValue('solo'); await expect(mac.getByText('Teammates see')).toHaveCount(0); await shot(mac, 'alone-settings')
  await mac.getByRole('tab', { name: 'Knowledge Base' }).click(); await expect(mac.getByText('Organization ID')).toHaveCount(0)
}))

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
      await call('connect', { repo: 'acme/test-company-A-KB' }); await call('visibility', { isPublic: true, sure: true }); await call('setKey', { key: 'an-organization-stand-in-key', space: 'wrkspc_01AbCdEfGh' }); await call('update', { name: 'Casey Lane', initials: 'cl', title: 'Operations lead', team: 'Acme', about: { company: '', work: 'We sell rugs. Orders come through Shopify.' } })
      const { drafts } = await call('suggest', { company: '', work: 'We sell rugs. I write the investor update. Orders come through Shopify and money through QuickBooks.' }); await call('addMine', { workspaces: drafts.slice(0, 3) }); await call('github'); await call('update', { setupDone: true, introSeen: true, tourSeen: true }) })
    await mac.reload(); await expect(mac.getByText(/, Casey/)).toBeVisible(); await shot(mac, 'mac-home')
    await mac.getByRole('button', { name: 'Investor Relations workspace' }).click(); await expect(mac.getByText('Outline this month')).toBeVisible(); await expect(mac.getByText('ready to review before it is due')).toBeVisible(); await shot(mac, 'mac-workspace')
    await mac.getByRole('textbox', { name: 'Message' }).fill('Why did shipping cost more last month?'); await mac.keyboard.press('Enter')
    await expect(mac.getByRole('button', { name: 'Commit this session' })).toBeVisible({ timeout: 10_000 }); await shot(mac, 'mac-card-early', 300); await expect(mac.getByText('The full report is below')).toBeVisible({ timeout: 30_000 }); await expect(mac.getByText('Shall we commit your work to the Knowledge Base now?')).toBeVisible({ timeout: 10_000 }); await shot(mac, 'mac-answer', 1500)
    await mac.getByRole('button', { name: 'Yes, draft it' }).click(); for (const [i, wait] of [420, 420, 420].entries()) await shot(mac, `mac-pulse-${i + 1}`, wait)
    // It is drafted out of the way: the chat is free, and Commit says when it is ready
    await expect(mac.getByRole('button', { name: 'Commit: 1 draft ready to approve' })).toBeVisible({ timeout: 40_000 }); await expect(mac.locator('.pulse-air')).toHaveCount(0, { timeout: 5000 }); await shot(mac, 'mac-commit-ready'); await expect(mac.locator('.in-commit')).toContainText('Ready in Commit'); await expect(mac.locator('.to-sand')).toHaveCount(0); await mac.locator('.in-commit').click()
    await expect(mac.getByText(/once you approve/)).toBeVisible({ timeout: 20_000 }); await shot(mac, 'mac-review')
    await mac.keyboard.press('Escape')
    const before = git(w.origin, 'rev-parse', 'main')

    // The iPhone goes with a Mac for now. On Windows it is not offered, and cannot be switched on
    if (ON_WINDOWS) {
      expect(await mac.evaluate(() => (window as any).bridge.call('phone', { action: 'pair', useAddress: true }))).toMatchObject({ error: expect.stringContaining('goes with a Mac') })
      await mac.keyboard.press('Control+,'); await expect(mac.getByRole('tab', { name: 'Knowledge Base' })).toBeVisible(); await expect(mac.getByRole('tab', { name: 'iPhone' })).toHaveCount(0); await mac.keyboard.press('Escape')
      await mac.getByRole('button', { name: /^Commit/ }).first().click(); await mac.getByRole('button', { name: /Keep the November shipping report/ }).first().click(); await mac.getByRole('button', { name: 'Approve and commit' }).click(); await expect.poll(() => git(w.origin, 'rev-parse', 'main'), { timeout: 40_000 }).not.toBe(before).catch(async (e) => { console.log(await drafts(mac)); await shot(mac, 'mac-not-saved'); throw e }); await shot(mac, 'mac-saved'); expect(errors).toEqual([]); return
    }
    // The iPhone picks up the same work
    const { value } = await mac.evaluate(() => (window as any).bridge.call('phone', { action: 'pair', useAddress: true }))
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' })
    const phone = await ctx.newPage(); watch(phone)
    await phone.goto(String(value.url).replace(/\/\/[^:]+:/, '//127.0.0.1:'))
    await shot(phone, 'phone-opening-a', 1700); await expect(phone.getByRole('button', { name: 'Continue' })).toBeVisible({ timeout: 20_000 }); await shot(phone, 'phone-opening-c', 5000); await centered(phone); await phone.getByRole('button', { name: 'Continue' }).tap(); await expect(phone.getByRole('heading', { name: SCENES[6][0] })).toBeVisible({ timeout: 46_000 }); await shot(phone, 'phone-story', 3200); expect(await phone.evaluate(() => [...document.querySelectorAll('.story-foot button')].map((b) => b.getBoundingClientRect()).filter((r) => r.left < 8 || r.right > innerWidth - 8).length), 'the dots and buttons under a scene keep clear of the edges').toBe(0); await phone.getByRole('button', { name: 'Skip' }).tap(); await shot(phone, 'phone-meet', 2200); await expect(phone.getByRole('button', { name: 'Continue' })).toBeInViewport({ ratio: 1 })
    expect(phone.url()).toContain('#d=')
    await phone.getByRole('button', { name: 'Continue' }).tap(); const small = phone.getByRole('dialog', { name: 'Tour' }); await expect(small.getByRole('button', { name: 'Start working' })).toBeVisible(); await shot(phone, 'phone-tour-offer', 1000); await small.getByRole('button', { name: 'Show me around' }).tap()
    for (let i = 1; i <= 5; i++) { await expect(small.getByText(`${i} of 5`)).toBeVisible(); await phone.waitForTimeout(450); const box = (await phone.locator('.tour-card').boundingBox())!; expect(box.x >= 0 && box.y >= 0 && box.x + box.width <= 390 && box.y + box.height <= 844, `phone tour step ${i} fits`).toBe(true); if ([2, 4].includes(i)) await shot(phone, `phone-tour-${i}`, 100); if (i < 5) await small.getByRole('button', { name: 'Next' }).tap() }
    await small.getByRole('button', { name: 'Finish' }).tap(); await expect(phone.getByText(/, Casey/)).toBeVisible(); await shot(phone, 'phone-home')
    await phone.getByRole('button', { name: 'Choose where to work' }).tap(); await shot(phone, 'phone-switcher'); await phone.getByRole('dialog').getByText('Finance & Accounting').tap()
    await phone.getByRole('button', { name: /Waiting for you/ }).tap(); await phone.getByRole('button', { name: /Keep the November shipping report/ }).tap(); await shot(phone, 'phone-review')
    await phone.getByRole('button', { name: 'Approve and commit' }).tap(); expect(git(w.origin, 'rev-parse', 'main')).toBe(before)
    await phone.getByRole('button', { name: 'Yes, commit it' }).tap()
    await expect.poll(() => git(w.origin, 'rev-parse', 'main'), { timeout: 40_000 }).not.toBe(before)
    expect(git(w.origin, 'show', 'main:operations/november-shipping-costs.md')).toContain('express')
    await expect(phone.getByRole('heading', { name: 'Committed', exact: true })).toBeVisible({ timeout: 40_000 }); await shot(phone, 'phone-saved'); await expect(phone.locator('.sheet')).toHaveCount(0, { timeout: 8000 })
    await phone.reload(); await expect(phone.getByRole('button', { name: 'Choose where to work' })).toBeVisible({ timeout: 10_000 })
    await phone.getByRole('button', { name: 'Past chats' }).tap(); await phone.getByRole('button', { name: /Why did shipping/ }).tap(); await shot(phone, 'phone-chat')

    // Work shows in its workspace, and a file can come along
    await expect(mac.getByRole('button', { name: 'File this session' })).toHaveCount(0); await expect(mac.locator('.in-commit', { hasText: 'Committed to the Knowledge Base' })).toBeVisible({ timeout: 40_000 })
    // Each space reopens on the conversation left there
    await mac.getByRole('button', { name: CHIEF.name, exact: true }).click(); await expect(mac.getByText(/, Casey/)).toBeVisible(); await mac.getByRole('button', { name: 'Investor Relations workspace' }).click(); await expect(mac.locator('.mine')).toContainText('Why did shipping cost more')
    await mac.getByRole('button', { name: 'New chat' }).click(); await mac.getByText('Recent work', { exact: true }).click(); await shot(mac, 'mac-workspace-recent')
    await mac.locator('input[type=file]').setInputFiles({ name: 'Returns policy.txt', mimeType: 'text/plain', buffer: Buffer.from('Returns are accepted for 45 days.') }); await expect(mac.locator('.attached')).toContainText('Returns policy.txt'); await shot(mac, 'mac-attached'); await mac.getByRole('button', { name: 'Remove Returns policy.txt' }).click()
    // The menu folds and opens again
    const grip = mac.getByRole('separator', { name: 'Menu height' }), box = async () => (await mac.locator('.rail').boundingBox())!.height, tall = await box(); await grip.dblclick(); await mac.waitForTimeout(600); expect(await box()).toBeLessThan(150); await shot(mac, 'mac-menu-folded', 200); const menu = mac.getByRole('button', { name: /^Menu/ }), gear = mac.getByRole('button', { name: 'Settings', exact: true }); await expect(gear).toHaveCount(0); await menu.click(); await expect(gear).toBeVisible(); await mac.waitForTimeout(600); expect(Math.abs((await box()) - tall)).toBeLessThan(2); await menu.click(); await expect(gear).toHaveCount(0); await mac.waitForTimeout(600); expect(await box()).toBeLessThan(150); await grip.focus(); for (let i = 0; i < 5; i++) await mac.keyboard.press('ArrowDown'); await mac.waitForTimeout(600); const half = await box(); expect(half).toBeGreaterThan(200); expect(half).toBeLessThan(tall - 100); await shot(mac, 'mac-menu-half', 200); await mac.keyboard.press('End'); await mac.waitForTimeout(600); expect(Math.abs((await box()) - tall)).toBeLessThan(2)
    // Team chat, with a teammate
    await mac.getByRole('button', { name: 'Team chat' }).click(); await mac.getByRole('button', { name: 'Set up team chat' }).click({ timeout: 15_000 }); await expect(mac.getByRole('button', { name: '# general' })).toBeVisible({ timeout: 15_000 })
    github.say('sam', github.channel('people'), sign(`kb-key ${'A'.repeat(43)}`, { name: 'Sam Reed', title: 'Design' })); github.say('sam', github.channel('general'), sign('Morning! The new boxes arrived and they look great.', { name: 'Sam Reed', title: 'Design' }))
    await expect(mac.getByText('The new boxes arrived')).toBeVisible({ timeout: 15_000 }); await mac.getByLabel('Message your team').fill('Lovely. I will book the photos.'); await mac.keyboard.press('Enter'); await expect(mac.locator('.msg.own')).toContainText('book the photos', { timeout: 15_000 })
    await expect(async () => { await mac.locator('.msg').first().locator('.says-them').hover(); await mac.getByRole('button', { name: 'hooray' }).first().click({ timeout: 2000 }) }).toPass({ timeout: 20_000 }); await expect(mac.locator('.cheers')).toBeVisible({ timeout: 15_000 }); await shot(mac, 'mac-team')
    await mac.getByRole('button', { name: 'People', exact: true }).click(); await expect(mac.locator('.team')).toContainText('Sam Reed'); await expect(mac.locator('.team')).toContainText('Casey Lane (you)'); await shot(mac, 'mac-team-people'); await mac.getByRole('button', { name: 'Close team chat' }).click(); await expect(mac.locator('.team')).toHaveCount(0)
    await expect(mac.locator('.bubbles')).toHaveCount(0); /* They rest until somebody wants them, in Settings */ await mac.evaluate(async () => { const b = (window as any).bridge, s = (await b.call('state')).value.settings; await b.call('update', { bubbles: { ...s.bubbles, float: true } }) }); await expect(mac.locator('.bubbles .orb', { hasText: 'SR' }).first()).toBeAttached({ timeout: 15_000 })
    const sam = () => mac.evaluate(() => getComputedStyle([...document.querySelectorAll<HTMLElement>('.bubbles .orb')].find((o) => o.textContent === 'SR')!).backgroundImage), early = await sam()
    // The latest chats rest in the corner. They step back while someone works, and all of them open out from one bubble.
    const chats = mac.getByRole('navigation', { name: 'Chats' }), hub = chats.getByRole('button', { name: 'Open all chats' }); github.say('sam', github.channel('general'), sign('Samples are on the table.', { name: 'Sam Reed', title: 'Design' })); for (const [i, name] of ['Avery Stone', 'Lee Park', 'Morgan Ellis', 'Noor Haddad', 'Kai Moreno', 'Jules Winter', 'Robin Shah', 'Dana Cole', 'Emery Fox', 'Quinn Adler', 'Rowan Pike'].entries()) github.say(`mate${i}`, github.channel('people'), sign(`kb-key ${'B'.repeat(43)}`, { name, title: 'Team' }))
    await expect(chats.getByRole('button', { name: 'Chat: general, 1 new' })).toBeVisible({ timeout: 40_000 })
    await mac.mouse.move(1240, 220); await expect(chats).not.toHaveClass(/away/); await shot(mac, 'mac-bubbles', 900); await mac.mouse.move(600, 400); await mac.getByRole('textbox').first().fill('Draft'); await mac.keyboard.type('ing'); await expect(chats).toHaveClass(/away/); await shot(mac, 'mac-bubbles-away', 900); await mac.getByRole('textbox').first().fill('')
    // A chat's icon is the same one everywhere: beside the window, at its top, in its tabs, by each message and among the people
    const skin = (at: string, letters: string) => mac.evaluate(([at, letters]) => [...document.querySelectorAll<HTMLElement>(`${at} .orb`)].filter((o) => o.textContent === letters).map((o) => `${getComputedStyle(o).backgroundImage} ${o.className.replace(' mini', '')} ${o.style.borderRadius}`), [at, letters] as const)
    await mac.mouse.move(1258, 408); await expect(chats).not.toHaveClass(/away/); await hub.click(); await expect(chats.getByRole('button', { name: 'Chat: Sam Reed' })).toBeVisible(); await expect(chats.getByRole('button', { name: /^Chat: / })).toHaveCount(13); await shot(mac, 'mac-bubbles-all', 1300); const out = { '#': await skin('.bubbles', '#'), SR: await skin('.bubbles', 'SR') }; expect([out['#'].length, out.SR.length]).toEqual([1, 1]); expect(await sam(), 'a color stays with its person when others join').toBe(early); expect(new Set((await mac.evaluate(() => [...document.querySelectorAll('.bubbles .orb.person')].slice(0, 6).map((o) => getComputedStyle(o).backgroundImage)))).size).toBeGreaterThan(4); await mac.keyboard.press('Escape'); await expect(hub).toBeVisible()
    await chats.getByRole('button', { name: 'Chat: general, 1 new' }).click(); await expect(mac.locator('.team')).toContainText('Samples are on the table');
    const alike = async (at: string, letters: '#' | 'SR') => { const inside = await skin(at, letters); expect(inside.length, `${letters} in ${at}`).toBeGreaterThan(0); expect(new Set(inside)).toEqual(new Set(out[letters])) }
    await alike('.team>header', '#'); await alike('.rooms', '#'); await alike('.messages', 'SR'); await mac.waitForTimeout(500); await shot(mac, 'mac-team-icons'); await mac.getByRole('button', { name: 'People', exact: true }).click(); await alike('.people', 'SR'); await shot(mac, 'mac-team-icons-people')
    // A new chat takes a symbol from its name. It can be changed, and the chat can be deleted.
    await mac.getByRole('button', { name: 'New team chat' }).click(); await mac.locator('.team').getByLabel('Name').fill('Finance'); await expect(mac.getByRole('button', { name: 'Dollar sign' })).toHaveAttribute('aria-pressed', 'true'); await shot(mac, 'mac-chat-new'); await mac.getByRole('button', { name: 'Create chat' }).click()
    await expect(mac.locator('.team>header [data-sign=money]')).toBeVisible({ timeout: 10_000 }); await expect(chats).toHaveCount(0); await shot(mac, 'mac-chat-made'); await mac.getByRole('button', { name: 'Chat options' }).click(); await mac.getByRole('button', { name: 'Bank', exact: true }).click(); await expect(mac.locator('.rooms [data-sign=bank]')).toBeVisible({ timeout: 10_000 }); await shot(mac, 'mac-chat-options')
    await mac.getByRole('button', { name: 'Delete this chat' }).click(); await shot(mac, 'mac-chat-delete'); await mac.getByRole('button', { name: 'Keep it' }).click(); await mac.getByRole('button', { name: 'Close team chat' }).click(); await mac.mouse.move(1240, 220); await expect(chats.locator('[data-sign=bank]')).toBeVisible({ timeout: 10_000 }); await shot(mac, 'mac-chat-floating', 900); await chats.getByRole('button', { name: 'Chat: finance' }).click()
    await mac.getByRole('button', { name: 'Chat options' }).click(); await mac.getByRole('button', { name: 'Delete this chat' }).click(); await mac.getByRole('button', { name: 'Delete chat', exact: true }).click(); await expect(mac.getByRole('button', { name: '# finance' })).toHaveCount(0, { timeout: 10_000 }); await expect(mac.locator('.team h2')).toHaveText('general')
    await mac.getByRole('button', { name: 'Close team chat' }).click(); await expect(chats.getByRole('button', { name: 'Chat: general', exact: true })).toBeVisible({ timeout: 10_000 })

    // The rest of the Mac
    await openMenu(mac); await mac.getByRole('button', { name: 'Show names' }).click(); await openMenu(mac); await mac.getByRole('button', { name: 'Settings', exact: true }).click(); const part = (name: string) => mac.getByRole('tab', { name, exact: true }).click(); await expect(mac.getByLabel('Your name')).toHaveValue('Casey Lane'); await shot(mac, 'mac-settings'); await part('Appearance'); await shot(mac, 'mac-looks'); await part('Workspaces'); await shot(mac, 'mac-spaces'); await part('Connections'); await shot(mac, 'mac-connections')
    // A firewall that holds the iPhone back is said out loud, and the code takes over the moment it lets go
    await part('iPhone'); writeFileSync(join(w.data, 'firewall'), ''); await mac.getByRole('button', { name: 'Connect an iPhone' }).click(); await expect(mac.getByText('Your Mac is holding your iPhone back')).toBeVisible(); await expect(mac.getByAltText('Code to scan')).toHaveCount(0); await shot(mac, 'mac-phone-blocked'); rmSync(join(w.data, 'firewall')); await expect(mac.getByAltText('Code to scan with your iPhone camera')).toBeVisible({ timeout: 10_000 }); await shot(mac, 'mac-phone-code')
    const two = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), other = await two.newPage(); await other.goto(`http://127.0.0.1:${Number(process.env.TCA_TEST_PORT ?? 47898) + 1}/#p=${'A'.repeat(43)}`); await expect(other.getByRole('heading', { name: 'That code has run out' })).toBeVisible({ timeout: 10_000 }); await two.close(); await part('Claude'); await expect(mac.locator('.light.agent', { hasText: 'Ready' })).toHaveCount(6); await shot(mac, 'mac-agents'); await part('Knowledge Base'); await shot(mac, 'mac-kb'); await part('Daily rhythm')
    await expect(mac.getByLabel('Keep everything in sync all the time')).toBeChecked(); await shot(mac, 'mac-rhythm'); await mac.getByRole('button', { name: 'Write one now' }).click(); await expect(mac.getByRole('heading', { name: 'Ideas for today' })).toBeVisible({ timeout: 20_000 }); await shot(mac, 'mac-brief')
    await mac.getByRole('button', { name: 'Investor Relations workspace' }).click(); await expect(mac.getByRole('heading', { name: 'Ideas for today' })).toHaveCount(0); await mac.getByRole('button', { name: CHIEF.name, exact: true }).click(); await expect(mac.getByRole('heading', { name: 'Ideas for today' })).toBeVisible()
    await mac.getByRole('button', { name: 'New chat' }).click(); await expect(mac.getByText(`${CHIEF.name} has your morning brief`)).toBeVisible(); await shot(mac, 'mac-home-brief'); 
    // Commit: a colleague's page comes down, this person's work goes up, and only an approval saves it
    const there = git(w.origin, 'rev-parse', 'main'); w.colleague('meetings/2026/12/2026-12-21-photo-plan.md', PAGE('2026-12-21-photo-plan', 'Photo plan', 'Photos are on Monday.'), 'Add the photo plan')
    await mac.getByRole('button', { name: /^Commit/ }).click(); const sheet = mac.getByRole('dialog', { name: 'Commit' }); await expect(sheet.getByText('Add the photo plan')).toBeVisible({ timeout: 30_000 }); await shot(mac, 'mac-commit-calm'); /* Nothing is chosen yet, so the choice is already open */ await expect(sheet.getByRole('checkbox', { name: 'Team chat' })).not.toBeChecked(); await expect(sheet.getByRole('checkbox', { name: 'Private chats' })).toHaveCount(0); await sheet.getByRole('checkbox', { name: 'Team chat' }).check(); await expect(sheet.getByRole('button', { name: 'Draft my work' })).toBeDisabled(); await sheet.getByText('Use team messages anyway').click(); await shot(mac, 'mac-commit')
    await sheet.getByRole('button', { name: 'Draft my work' }).click(); await expect(sheet.getByText('Writing your draft').or(sheet.getByRole('button', { name: /Samples and photo day/ })).first() /* On a quick computer the first is gone in a blink */).toBeVisible({ timeout: 15_000 }); await expect(sheet.getByRole('button', { name: /Samples and photo day/ })).toBeVisible({ timeout: 40_000 }); await expect(sheet.getByText('1 ready to commit')).toBeVisible({ timeout: 20_000 }); await expect(sheet.getByText('There is newer work')).toHaveCount(0); await shot(mac, 'mac-commit-built')
    const shared = git(w.origin, 'rev-parse', 'main'); expect(shared).not.toBe(there); await sheet.getByRole('button', { name: /Samples and photo day/ }).click(); await expect(mac.getByText(/once you approve/)).toBeVisible({ timeout: 20_000 }); await shot(mac, 'mac-commit-review'); expect(git(w.origin, 'rev-parse', 'main')).toBe(shared)
    await mac.getByRole('button', { name: 'Approve and commit' }).click(); await shot(mac, 'mac-committing', 900); await expect(mac.getByRole('heading', { name: 'Committed', exact: true })).toBeVisible({ timeout: 40_000 }); await shot(mac, 'mac-committed', 1100); await expect.poll(() => git(w.origin, 'ls-tree', '-r', '--name-only', 'main'), { timeout: 40_000 }).toContain('operations/photo-day.md'); expect(git(w.origin, 'show', 'main:operations/photo-day.md')).toContain('Casey books the photos'); await expect(sheet).toBeVisible({ timeout: 20_000 }); await shot(mac, 'mac-commit-saved'); await mac.keyboard.press('Escape')
    await mac.getByRole('button', { name: 'Settings', exact: true }).click(); await mac.getByRole('tab', { name: 'Workspaces', exact: true }).click()
    await mac.getByRole('button', { name: /^Investor Relations Write/ }).click(); await expect(mac.getByRole('tab', { name: 'Guiding principles' })).toBeVisible(); await shot(mac, 'mac-workspace-editor'); await mac.getByRole('button', { name: 'Write it again' }).click(); await expect(mac.getByLabel('Description')).toHaveValue(/before the board meets/); await mac.getByRole('tab', { name: 'What it takes care of' }).click(); await expect(mac.getByLabel(/Finished documents/)).toHaveValue(/investor update/i); await shot(mac, 'mac-workspace-work')
    await mac.getByRole('tab', { name: 'Recurring tasks' }).click(); await shot(mac, 'mac-recurring')
    await mac.keyboard.press('Escape'); await mac.keyboard.press('ControlOrMeta+k'); await mac.getByLabel('Find a file').fill('carrier'); await expect(mac.locator('.list .row').first()).toBeVisible(); await mac.locator('.list .row').first().click(); await shot(mac, 'mac-page')
    await mac.getByRole('button', { name: 'Switch to Light Mode' }).click(); await mac.keyboard.press('Escape'); await mac.getByRole('button', { name: 'Hide names' }).click(); await shot(mac, 'mac-light'); await mac.getByRole('button', { name: 'Team chat' }).click(); await shot(mac, 'mac-light-team')
    expect(errors).toEqual([])
  } catch (e) {
    console.log('Last inputs in the Mac window:', await app.windows()[0]?.evaluate(() => (window as unknown as { inputs: string[] }).inputs.slice(-12)).catch(() => 'none'))
    throw e
  } finally { await browser.close(); await app.close(); claude.close(); github.close(); w.done() }
})

/** Stands in for the listening helper: a voice, some words, and a last correction once it is told to stop. */
const VOICE = `#!/usr/bin/env node
const say = (x) => console.log(JSON.stringify(x)), words = 'We ship on Tuesdays and'.split(' '); let i = 0
setTimeout(() => { say({ state: 'on' }); setInterval(() => say({ level: 0.35 + 0.6 * Math.abs(Math.sin(Date.now() / 130)) }), 50); setInterval(() => { if (i < words.length) say({ text: words.slice(0, ++i).join(' ') }) }, 160) }, 500)
process.stdin.resume().on('end', () => { say({ text: 'We ship on Tuesdays and Fridays.' }); say({ state: 'off' }); process.exit(0) })`
test('dictating, and a menu with many workspaces', async () => {
  const w = makeWorld({ shared: false }), claude = await fakeClaude(script)
  writeFileSync(join(w.data, 'listen'), process.env.REAL_LISTEN ?? VOICE, { mode: 0o755 })
  const app = await _electron.launch({ args: ['.', '--use-mock-keychain'], env: { ...process.env, TCA_TEST_DATA: w.data, TCA_TEST_CLAUDE: claude.url, TCA_TEST_PORT: String(Number(process.env.TCA_TEST_PORT ?? 47898) + 4) } as Record<string, string> })
  try {
    const mac = await app.firstWindow(), errors: string[] = []; mac.on('pageerror', (e) => errors.push(e.message))
    const shot = async (name: string, wait = 600) => { await mac.waitForTimeout(wait); await mac.screenshot({ path: join(SHOTS, `d-${name}.png`) }) }
    await mac.evaluate(async () => { const call = async (m: string, p?: unknown) => { const r = await (window as any).bridge.call(m, p); if (r?.error) throw new Error(`${m}: ${r.error}`); return r.value }
      await call('connect', { repo: 'acme/test-company-A-KB' }); await call('setKey', { key: 'an-ordinary-stand-in-key' }); await call('update', { name: 'Casey Lane', initials: 'cl' })
      const make = (names: string[]) => names.map((name, i) => ({ name, purpose: 'One part of the week', symbol: ['chart', 'book', 'compass', 'box', 'people'][i], stone: ['tide', 'moss', 'heather', 'clay', 'slate'][i], members: ['Casey Lane'], reads: ['finance/'], always: [], never: [], notes: '', save_prompts: 'never', recurring: [] }))
      await call('addMine', { workspaces: make(['Investor Relations', 'Client Proposals', 'Finance', 'Suppliers', 'People']) }); await call('addMine', { workspaces: make(['Strategy', 'Marketing', 'Product', 'Shipping', 'Press']) })
      await call('update', { setupDone: true, introSeen: true, tourSeen: true }) })
    await mac.reload(); await expect(mac.getByText(/, Casey/)).toBeVisible()
    // Every tool is in reach, however many workspaces there are, and the last workspace can still be scrolled to
    const tools = ['Show names', 'Past chats', 'Search', 'Waiting for you', 'Switch to Light Mode', 'Help', 'Settings'].map((name) => mac.getByRole('button', { name, exact: true }))
    // With this many, the workspaces have the room until Menu is chosen. Then the icons rise over them, and go back down.
    const menu = mac.getByRole('button', { name: 'Menu' }), last_ = tools.at(-1)!; await expect(last_).toHaveCount(0); await shot('menu-down'); await menu.click(); for (const t of tools) await expect(t).toBeInViewport({ ratio: 1 }); await shot('menu'); await menu.click(); await expect(last_).toHaveCount(0); await menu.click(); await mac.keyboard.press('Escape'); await expect(last_).toHaveCount(0)
    const last = mac.getByRole('button', { name: 'Press workspace' }); await last.scrollIntoViewIfNeeded(); await expect(last).toBeInViewport({ ratio: 1 }); await shot('menu-end')
    // Words go in where the cursor is, as they are heard, and are corrected at the end
    if (ON_WINDOWS) { await expect(mac.getByText('Windows + H to speak').first()).toBeVisible(); await mac.getByRole('button', { name: 'Add a workspace' }).click(); await expect(mac.getByLabel('Your role').last()).toBeVisible(); await expect(mac.getByRole('button', { name: 'Dictate' })).toHaveCount(0) } else {
    const box = mac.getByRole('textbox', { name: 'Message' }); await box.fill('Note:'); await mac.getByRole('button', { name: 'Dictate' }).click(); await shot('dictate-start', 250)
    const stop = mac.getByRole('button', { name: 'Stop dictating' }); await expect(stop).toContainText('Listening')
    if (process.env.REAL_LISTEN) { await expect(box).toHaveValue(/sell rugs/, { timeout: 15_000 }); await shot('dictate-real', 0); await expect(box).toHaveValue(/investor update\.$/, { timeout: 15_000 }); return }
    await expect(box).toHaveValue('Note: We ship on Tuesdays and'); await shot('dictate', 300)
    await mac.keyboard.press('Escape'); await expect(box).toHaveValue('Note: We ship on Tuesdays and Fridays.'); await expect(mac.getByRole('button', { name: 'Dictate' })).toBeVisible()
    // Typing takes over: nothing that is heard afterwards overwrites it
    await mac.getByRole('button', { name: 'Dictate' }).click(); await expect(box).toHaveValue(/Fridays\. We ship/); await box.fill('My own words'); await expect(mac.getByRole('button', { name: 'Dictate' })).toBeVisible(); await mac.waitForTimeout(700); await expect(box).toHaveValue('My own words')
    // The small microphone, in a description box
    await box.fill(''); await mac.getByRole('button', { name: 'Add a workspace' }).click(); await mac.getByLabel('Your role').last().click(); await mac.getByRole('button', { name: 'Dictate' }).nth(2).click(); await expect(mac.getByLabel('Your role').last()).toHaveValue(/Tuesdays/); await shot('dictate-small', 300); await stop.click(); await expect(stop).toHaveCount(0)
    }
    await mac.keyboard.press('Escape'); await expect(mac.locator('.sheet')).toHaveCount(0); await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(860, 620)); await menu.click(); for (const t of tools) await expect(t).toBeInViewport({ ratio: 1 }); await shot('menu-small'); await mac.getByRole('button', { name: 'Switch to Light Mode' }).click(); await expect(mac.locator('html')).toHaveAttribute('data-theme', 'light'); await expect(last_).toHaveCount(0); if (!ON_WINDOWS) await mac.getByRole('button', { name: 'Dictate' }).click(); await shot('small-light', 1500); await mac.keyboard.press('Escape')
    // The opening once more. It can be left at any moment, and it ends by handing the app back.
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1320, 860)); const replay = async () => { await menu.click(); await mac.getByRole('button', { name: 'Settings', exact: true }).click(); await mac.getByRole('tab', { name: 'Knowledge Base' }).click(); await shot('see-again', 300); await mac.getByRole('button', { name: 'Replay' }).click() }, leave = mac.getByRole('button', { name: 'Exit', exact: true })
    await replay(); await expect(leave).toBeVisible({ timeout: 15_000 }); await expect(mac.getByRole('button', { name: 'Continue' })).toHaveCount(0); await shot('replay-start', 1500); await leave.click(); await expect(mac.locator('.shell')).toBeVisible()
    await replay(); await expect(mac.getByRole('heading', { name: SCENES[0][0] })).toBeVisible({ timeout: 25_000 }); await expect(leave).toBeVisible(); await expect(mac.getByRole('button', { name: 'Skip' })).toHaveCount(0); for (let i = 0; i < 7; i++) { await mac.getByRole('button', { name: 'Next' }).click(); await mac.waitForTimeout(250) }
    for (let i = 1; i <= 9; i++) await shot(`flow-${i}`, i === 1 ? 300 : 640); await expect(mac.getByRole('heading', { name: 'The End', exact: true })).toBeVisible({ timeout: 15_000 }); await expect(mac.getByText(`Meet your new ${CHIEF.title}`)).toHaveCount(0); await shot('replay-end', 1900); await mac.getByRole('button', { name: 'Return to the Knowledge Base' }).click(); await expect(mac.locator('.shell')).toBeVisible()
    // Setup run again: called off, then done. The old one waits in the archive.
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1320, 860)); await menu.click(); await mac.getByRole('button', { name: 'Switch to Dark Mode' }).click(); await menu.click(); await mac.getByRole('button', { name: 'Settings', exact: true }).click(); await mac.getByRole('tab', { name: 'Appearance' }).click(); await mac.getByRole('button', { name: 'Violet', exact: true }).click(); await expect(mac.locator('html')).toHaveAttribute('data-tint', 'violet'); await shot('chat-look'); await mac.getByRole('button', { name: 'Pebble icons' }).scrollIntoViewIfNeeded(); await shot('orb-look'); await mac.getByRole('button', { name: 'Sand', exact: true }).click(); await shot('orb-sand', 2000); await mac.getByRole('button', { name: 'Glass', exact: true }).click(); await mac.getByRole('button', { name: 'Round icons' }).click(); await shot('orb-glass'); await mac.getByRole('button', { name: 'Glass and sand' }).click(); await shot('orb-both-round', 2000); await mac.getByRole('button', { name: 'Ocean', exact: true }).click()
    await mac.getByRole('tab', { name: 'Knowledge Base' }).click(); await mac.getByRole('button', { name: 'Run setup again' }).click(); await expect(mac.getByRole('heading', { name: 'Bring your work history?' })).toBeVisible(); await shot('setup-again', 900); await mac.getByRole('button', { name: 'Never mind, keep the setup I have' }).click(); await expect(mac.getByRole('button', { name: 'Press workspace' })).toBeAttached()
    await mac.evaluate(async () => { const call = async (m: string, p?: unknown) => { const r = await (window as any).bridge.call(m, p); if (r?.error) throw new Error(`${m}: ${r.error}`) }; await call('update', { setupDone: false }); await call('setAside', { bring: false }); await call('update', { setupDone: true }) })
    await expect(mac.getByRole('button', { name: 'Press workspace' })).toHaveCount(0); await openMenu(mac); await mac.getByRole('button', { name: 'Settings', exact: true }).click(); await mac.getByRole('tab', { name: 'Workspaces', exact: true }).click(); await mac.locator('.set', { hasText: '10 workspaces' }).getByRole('button', { name: 'Open' }).click(); await shot('earlier'); await mac.getByRole('button', { name: 'Bring back Finance' }).click(); await expect(mac.getByRole('button', { name: 'Finance workspace' })).toBeVisible()
    expect(errors).toEqual([])
  } finally { await app.close(); claude.close(); w.done() }
})

test('several drafts, committed together', async () => {
  const w = makeWorld({ shared: false }), claude = await fakeClaude(script), app = await _electron.launch({ args: ['.', '--use-mock-keychain'], env: { ...process.env, TCA_TEST_DATA: w.data, TCA_TEST_CLAUDE: claude.url, TCA_TEST_PORT: String(Number(process.env.TCA_TEST_PORT ?? 47898) + 6) } as Record<string, string> })
  try {
    const mac = await app.firstWindow(), errors: string[] = []; mac.on('pageerror', (e) => errors.push(e.message))
    const shot = async (name: string, wait = 600) => { await mac.waitForTimeout(wait); await mac.screenshot({ path: join(SHOTS, `e-${name}.png`) }) }
    await mac.evaluate(async () => { const call = async (m: string, p?: unknown) => { const r = await (window as any).bridge.call(m, p); if (r?.error) throw new Error(`${m}: ${r.error}`); return r.value }
      await call('connect', { repo: 'acme/test-company-A-KB' }); await call('setKey', { key: 'an-ordinary-stand-in-key' }); await call('update', { name: 'Casey Lane', initials: 'cl' }); await call('update', { setupDone: true, introSeen: true, tourSeen: true }) })
    const topics = ['Returns', 'Packing', 'Refunds'], before = git(w.origin, 'rev-parse', 'main')
    for (const [i, topic] of topics.entries()) {
      if (i) await mac.getByRole('button', { name: 'New chat' }).click()
      await mac.getByRole('textbox', { name: 'Message' }).fill(`Write up ${topic}`); await mac.keyboard.press('Enter'); await mac.getByRole('button', { name: 'Yes, draft it' }).click({ timeout: 20_000 }); if (!i) for (const n of [1, 2, 3, 4, 5]) await shot(`sand-${n}`, 200)
      await expect(mac.locator('.commit')).toHaveText(`Ready${i + 1}`, { timeout: 30_000 })
    }
    await shot('three-ready', 1800); await mac.locator('.commit').click(); await shot('three-listed'); expect(git(w.origin, 'rev-parse', 'main')).toBe(before)
    await mac.getByRole('button', { name: 'Commit all 3' }).click(); await shot('committing-1', 500); /* Closing it changes nothing: the rest goes on, and the button keeps count */ await mac.keyboard.press('Escape'); await expect(mac.locator('.sheet')).toHaveCount(0); await shot('committing-closed', 200)
    await expect.poll(() => git(w.origin, 'ls-tree', '-r', '--name-only', 'main'), { timeout: 30_000 }).toMatch(/packing-notes[\s\S]*refunds-notes[\s\S]*returns-notes/); await expect(mac.locator('.commit')).toHaveText('Commit', { timeout: 10_000 })
    expect(errors).toEqual([])
  } finally { await app.close(); claude.close(); w.done() }
})

test('a long answer: following it, reading back, and the card that stays', async () => {
  const long = Array.from({ length: 80 }, (_, i) => `- [Page number ${i + 1}, with a rather long name for a link](operations/shipping-carriers.md): what it says, and why it matters to the people who read it.`).join('\n')
  process.env.TCA_SLOW = '1' // Words arrive as they would from Claude
  const w = makeWorld({ shared: false }), claude = await fakeClaude((body) => JSON.stringify(body.messages.at(-1)).includes('Build commits') ? [{ type: 'text', text: 'Nothing worth keeping yet.' }] : [{ type: 'text', text: long }]), app = await _electron.launch({ args: ['.', '--use-mock-keychain'], env: { ...process.env, TCA_TEST_DATA: w.data, TCA_TEST_CLAUDE: claude.url, TCA_TEST_PORT: String(Number(process.env.TCA_TEST_PORT ?? 47898) + 8) } as Record<string, string> })
  try {
    const mac = await app.firstWindow(), errors: string[] = []; mac.on('pageerror', (e) => errors.push(e.message))
    const shot = async (name: string, wait = 600) => { await mac.waitForTimeout(wait); await mac.screenshot({ path: join(SHOTS, `f-${name}.png`) }) }
    await mac.evaluate(async () => { const call = async (m: string, p?: unknown) => { const r = await (window as any).bridge.call(m, p); if (r?.error) throw new Error(`${m}: ${r.error}`); return r.value }
      await call('connect', { repo: 'acme/test-company-A-KB' }); await call('setKey', { key: 'an-ordinary-stand-in-key' }); await call('update', { name: 'Casey Lane', initials: 'cl', setupDone: true, introSeen: true, tourSeen: true }) })
    await mac.reload(); const box = mac.getByRole('textbox', { name: 'Message' }); await box.fill('What is in our Knowledge Base?'); await mac.keyboard.press('Enter')
    const gap = () => mac.evaluate(() => { const b = document.querySelector('.scroll')!; return b.scrollHeight - b.scrollTop - b.clientHeight }), tall = () => mac.evaluate(() => document.querySelector('.scroll')!.scrollHeight), end = mac.getByRole('button', { name: 'Go to the latest' }), small = mac.getByRole('button', { name: 'Commit this session' })
    await expect(mac.getByText('Page number 1,')).toBeVisible({ timeout: 20_000 }); await shot('begun', 200)
    // It keeps up with the words
    await expect.poll(tall, { timeout: 20_000 }).toBeGreaterThan(1500); for (let i = 0; i < 6; i++) { await mac.waitForTimeout(200); expect(await gap(), 'the end stays in view').toBeLessThan(60) }
    await expect(small).toBeInViewport({ ratio: 1 }); await expect(mac.getByText('Shall we commit your work to the Knowledge Base now?')).toHaveCount(0); await shot('following', 100)
    // The icon says what it does when pointed at, and neither it nor the question ever sits over the words or the message box
    await expect(async () => { await mac.mouse.move(700, 400); await small.hover(); await expect(small.getByText('Commit your session now?')).toHaveCSS('opacity', '1', { timeout: 1500 }) }, 'somebody at this computer may move the real mouse across the window').toPass({ timeout: 15_000 }); await shot('icon-says', 300)
    const clear = () => mac.evaluate(() => { const [w, d, m] = ['.scroll', '.dock', '.composer'].map((x) => document.querySelector(x)!.getBoundingClientRect()), card = document.querySelector('.dock .ask'), a = (card ?? document.querySelector('.composer .nub button')!).getBoundingClientRect(), home = card ? d! : m!; return w!.bottom <= d!.top + 1 && d!.bottom <= m!.top + 1 && d!.height >= 46 && a.top >= home.top && a.bottom <= home.bottom && a.left >= m!.left - 1 })
    expect(await clear()).toBe(true)
    // Scrolling up holds the page still while more is written
    await mac.mouse.move(700, 400); await mac.mouse.wheel(0, -500); await mac.waitForTimeout(500); const held = await mac.evaluate(() => document.querySelector('.scroll')!.scrollTop), before = await tall(); await expect.poll(tall, { timeout: 15_000 }).toBeGreaterThan(before + 100); expect(Math.abs((await mac.evaluate(() => document.querySelector('.scroll')!.scrollTop)) - held)).toBeLessThan(3)
    await expect(end).toBeVisible(); await shot('reading-back', 200); await end.click(); await expect.poll(gap).toBeLessThan(60); await expect(end).toHaveCount(0)
    await expect(mac.getByText('Page number 80,')).toBeVisible({ timeout: 40_000 }); await expect(mac.getByRole('button', { name: 'Send' })).toBeVisible({ timeout: 20_000 }); await expect(mac.getByText('Shall we commit your work to the Knowledge Base now?')).toBeInViewport({ ratio: 1 }); await shot('finished', 1200); expect(await gap(), 'the last words stay in view as the question rises').toBeLessThan(30); expect(await clear()).toBe(true)
    // Words after a link carry on along the same line
    expect(await mac.evaluate(() => getComputedStyle(document.querySelector('.text li .source')!).display + document.querySelector('.text li .source')!.tagName)).toBe('inlineSPAN')
    await mac.evaluate(() => document.querySelector('.scroll')!.scrollTo(0, 0)); await expect(mac.getByText('Shall we commit your work to the Knowledge Base now?')).toBeInViewport({ ratio: 1 }); await shot('card'); await mac.getByRole('button', { name: 'Not now' }).click(); await expect(small).toBeVisible(); await shot('folded')
    await small.click(); await shot('small-to-sand', 350); await expect(mac.getByText('Nothing here needed a file of its own')).toBeAttached({ timeout: 20_000 }); await expect(small).toHaveCount(0); await shot('nothing-new')
    await box.fill('And what changed?'); await mac.keyboard.press('Enter'); await expect(small).toBeVisible({ timeout: 10_000 }); await expect(mac.getByRole('button', { name: 'Stop' })).toHaveCount(0, { timeout: 60_000 }); await expect(mac.getByText('Shall we commit your work to the Knowledge Base now?'), 'Not now is an answer for this chat').toHaveCount(0); await expect(small).toBeVisible()
    expect(errors).toEqual([])
  } finally { delete process.env.TCA_SLOW; await app.close(); claude.close(); w.done() }
})
