import { _electron, expect, test, type Page } from '@playwright/test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { CHIEF } from '../src/shared/chief'
import { faults } from './faults'
import { fakeClaude, git, makeWorld, PAGE } from './world'

// Somebody comes back after a few days: the brief has written itself, the missed days are offered once, and each screen says one thing
const SHOTS = resolve(process.env.SHOTS ?? 'test-results/shots'); mkdirSync(SHOTS, { recursive: true })
const asks = (mac: Page) => (m: string, p?: unknown) => mac.evaluate(async ([m, p]) => { const r = await (window as any).bridge.call(m, p); if (r?.error) throw new Error(`${m}: ${r.error}`); return r.value }, [m, p] as const)
const day = (back: number) => { const d = new Date(); d.setDate(d.getDate() - back); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const NEWS = '**$48,210 in the bank**, down $1,900 since yesterday.\n\n- **Lark Hotels paid** its November invoice, $6,400.\n- **Two bills are due Friday**, $2,150 together.\n- **One payment came back**: Harbor Freight, $310. It needs a new card.'
const LONG = `## What is new\n\n${NEWS.split('\n\n')[1]}\n\n## What changed\n\n- **Rent** went out on time.\n- **Payroll** is ready for the fifteenth.\n\n## What to watch\n\n${'The balance has been falling slowly since October. '.repeat(20)}`

test('the brief writes itself, missed days are offered once, and a workspace opens with its news', async () => {
  const asked: string[] = [], w = makeWorld({ shared: false }), claude = await fakeClaude((body) => {
    const last = JSON.stringify(body.messages.at(-1)); if (last.includes('Write my daily brief')) { asked.push('brief'); return [{ type: 'text', text: '## What needs you today\n\n- **Lark Hotels** is waiting for samples.' }] }
    if (last.includes('I was away for')) { asked.push('away'); return [{ type: 'text', text: 'Three quiet days. **Harbor Freight** raised its rate on Tuesday.' }] }
    if (last.includes('Short news')) return [{ type: 'text', text: NEWS }]; if (last.includes('Long news')) return [{ type: 'text', text: LONG }]
    if (last.includes('tool_result') || !last.includes('Change the carrier')) return [{ type: 'text', text: 'Ready to look over.' }]
    return [{ type: 'tool_use', name: 'propose_change', input: { title: 'Lark carries every order now', summary: 'Lark replaces Harbor from Monday. Source: Casey Lane. The old rate ends this month. Nobody else has been told yet.', files: [{ path: 'operations/shipping-carriers.md', content: PAGE('shipping-carriers', 'Shipping carriers', 'Lark carries every order.\n\nPickups are on Tuesdays.') }] } }]
  })
  const open = async () => { const app = await _electron.launch({ args: ['.', '--use-mock-keychain'], env: { ...process.env, TCA_TEST_DATA: w.data, TCA_TEST_CLAUDE: claude.url, TCA_TEST_PORT: String(Number(process.env.TCA_TEST_PORT ?? 47898) + 141) } as Record<string, string> }); return { app, mac: await app.firstWindow() } }
  let { app, mac } = await open(); const shot = async (name: string) => { await mac.waitForTimeout(800); await mac.screenshot({ path: join(SHOTS, `calm-${name}.png`) }); expect(await faults(mac, [], true), name).toEqual([]) }
  try {
    let call = asks(mac); await call('connect', { repo: 'acme/test-company-A-KB' }); await call('setKey', { key: 'an-ordinary-stand-in-key' })
    const space = (name: string, symbol: string) => ({ name, purpose: 'What came in, what went out, and what is due.', symbol, stone: 'tide', members: ['Casey Lane'], reads: ['finance/'], always: [], never: [], notes: '', save_prompts: 'when-finished', recurring: [] })
    await call('addMine', { workspaces: [space('Cash', 'bank'), space('Books', 'book')] }); await call('update', { name: 'Casey Lane', initials: 'cl', setupDone: true, introSeen: true, tourSeen: true }); expect(asked, 'nothing is connected, so there is no first brief about an empty day').toEqual([])
    const say = async (text: string, workspace: string | null) => { const c = await call('chatSend', { id: null, workspace, text }); await expect.poll(async () => (await call('chatOpen', { id: c.id })).busy, { timeout: 20_000 }).toBe(false); return c.id as string }
    const short = await say('Short news', 'my-cash'), long = await say('Long news', 'my-books'); await app.close()
    // Three days pass
    const at = join(w.data, 'settings.json'), kept = JSON.parse(readFileSync(at, 'utf8')), news = (chat: string) => ({ on: true, days: 'day', look: '', day: day(0), since: new Date().toISOString(), chat })
    writeFileSync(at, JSON.stringify({ ...kept, brief: { on: true, at: '00:00' }, lastBrief: day(4), pulls: { 'my-cash': news(short), 'my-books': news(long) } }))
    ;({ app, mac } = await open()); call = asks(mac); const pop = mac.getByRole('dialog', { name: 'Daily brief' })
    await expect(pop.getByText('Your brief is ready')).toBeVisible({ timeout: 40_000 }); await expect(pop.getByText('You also missed 3 days.')).toBeVisible(); expect(asked, 'today only, and nobody asked for it').toEqual(['brief']); await shot('brief-ready')
    // It finds the person wherever they are
    await mac.getByRole('button', { name: 'Cash workspace' }).click(); await expect(pop).toBeVisible(); await pop.getByRole('button', { name: 'Open it' }).click(); await expect(mac.getByText('is waiting for samples')).toBeVisible(); await expect(pop.getByText('You missed 3 days')).toBeVisible(); await shot('brief-open')
    await pop.getByRole('button', { name: 'Sum up 3 days' }).click(); await expect(mac.getByText('Three quiet days.')).toBeVisible({ timeout: 20_000 }); await expect(pop).toHaveCount(0); expect(asked).toEqual(['brief', 'away']); await shot('away')
    await mac.getByRole('button', { name: 'Cash workspace' }).click(); const box = mac.getByRole('region', { name: 'What is new' }); await expect(box).toContainText('$48,210 in the bank'); await shot('cash')
    await mac.getByRole('button', { name: 'Books workspace' }).click(); await expect(box).toContainText('Lark Hotels paid'); await expect(box, 'an essay is cut to its first points').not.toContainText('falling slowly'); await shot('books'); await box.getByRole('button', { name: 'Read all of it' }).click(); await expect(mac.getByText('falling slowly').first()).toBeVisible()
    await mac.getByRole('button', { name: CHIEF.name, exact: true }).first().click(); await mac.getByRole('button', { name: 'New chat' }).click(); await expect(mac.getByText(`${CHIEF.name} has your morning brief`)).toBeVisible(); await shot('home')
    // A changed file says what it says now. The old wording is one press away
    await say('Change the carrier', null); await mac.locator('[data-tour=commit]').click(); await mac.locator('.ready-list button').first().click(); const sheet = mac.getByRole('dialog', { name: 'Look it over' }); await expect(sheet.getByText('Lark replaces Harbor')).toBeVisible(); await expect(sheet.getByText('Nobody else has been told')).toHaveCount(0); await shot('review')
    await sheet.getByText('Shipping carriers', { exact: true }).click(); await expect(sheet.locator('.now').getByText('Lark carries every order.')).toBeVisible(); await expect(sheet.locator('.was')).toHaveCount(0); await shot('review-open'); await sheet.getByRole('button', { name: /^See the old wording/ }).click(); await expect(sheet.locator('.was p').first()).toBeVisible(); await expect(sheet.locator('.was')).not.toContainText('pii'); await expect(sheet.locator('.was')).toContainText('Personal details: false'); await shot('review-old'); await sheet.getByRole('button', { name: 'More', exact: true }).click(); await expect(sheet.getByText('Nobody else has been told')).toBeVisible()
    // Closing the whole list right after the press changes nothing
    await mac.keyboard.press('Escape'); await mac.locator('[data-tour=commit]').click(); await mac.getByRole('button', { name: 'Commit it' }).click(); await mac.keyboard.press('Escape'); await expect.poll(() => git(w.origin, 'show', 'main:operations/shipping-carriers.md'), { timeout: 40_000 }).toContain('Lark carries every order.')
    await mac.reload(); await expect(mac.locator('.composer')).toBeVisible(); await expect(pop, 'it does not come back').toHaveCount(0)
  } finally { await app.close().catch(() => {}); claude.close(); w.done() }
})
