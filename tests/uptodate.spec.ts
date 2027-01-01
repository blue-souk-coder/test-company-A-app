import { _electron, expect, test, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { openMenu } from './crew'
import { faults } from './faults'
import { fakeClaude, git, makeWorld, PAGE } from './world'

// What a tester met on the first Beta: two drafts for one file, a window that would not close, and a button that never woke up
const SHOTS = resolve(process.env.SHOTS ?? 'test-results/shots'); mkdirSync(SHOTS, { recursive: true })
const asks = (mac: Page) => (m: string, p?: unknown) => mac.evaluate(async ([m, p]) => { const r = await (window as any).bridge.call(m, p); if (r?.error) throw new Error(`${m}: ${r.error}`); return r.value }, [m, p] as const)

test('two drafts for one file both get in, the papers can be read, and starting again wakes up when an answer is done', async () => {
  let let_go = () => {}; const held = new Promise<void>((ok) => { let_go = ok })
  const w = makeWorld({ shared: false }), claude = await fakeClaude(async (body) => {
    if (body.output_config?.format?.schema?.properties?.places) { const { places } = JSON.parse((body.messages[0] as { content: string }).content) as { places: { n: number }[] }; await new Promise((r) => setTimeout(r, 900)); return [{ type: 'text', text: JSON.stringify({ places: places.map(({ n }) => ({ n, text: 'Harbor carries the west, and Lark carries the east.' })) }) }] }
    const last = JSON.stringify(body.messages.at(-1)); if (last.includes('Take your time')) { await held; return [{ type: 'text', text: 'Done at last.' }] }
    if (last.includes('tool_result')) return [{ type: 'text', text: 'Ready to look over.' }]
    const who = /(\w+) is our carrier/.exec(last)![1]; return [{ type: 'tool_use', name: 'propose_change', input: { title: `${who} is a carrier now`, summary: 'Source: Casey Lane.', files: [{ path: 'operations/shipping-carriers.md', content: PAGE('shipping-carriers', 'Shipping carriers', `${who} carries every order.`) }] } }]
  })
  const app = await _electron.launch({ args: ['.', '--use-mock-keychain'], env: { ...process.env, TCA_TEST_DATA: w.data, TCA_TEST_CLAUDE: claude.url, TCA_TEST_PORT: String(Number(process.env.TCA_TEST_PORT ?? 47898) + 97) } as Record<string, string> }), mac = await app.firstWindow()
  const shot = async (name: string) => { await mac.waitForTimeout(700); await mac.screenshot({ path: join(SHOTS, `uptodate-${name}.png`) }); expect(await faults(mac, [], true), name).toEqual([]) }
  try {
    await mac.evaluate(async () => { await (window as any).bridge.call('update', { introSeen: true }) }); await mac.reload(); const line = mac.locator('.agree'); await expect(line).toBeVisible({ timeout: 20_000 }); await shot('agree'); await line.getByRole('button', { name: 'Beta agreement' }).click(); await expect(mac.getByRole('dialog', { name: 'Beta agreement' })).toBeVisible(); await mac.keyboard.press('Escape'); await expect(line).toBeVisible()
    const call = asks(mac); await call('connect', { repo: 'acme/test-company-A-KB' }); await call('setKey', { key: 'an-ordinary-stand-in-key' }); await call('update', { name: 'Casey Lane', initials: 'cl', setupDone: true, introSeen: true, tourSeen: true }); await mac.reload(); await expect(mac.locator('.composer')).toBeVisible()
    for (const who of ['Harbor', 'Lark']) { const c = await call('chatSend', { id: null, workspace: null, text: `${who} is our carrier` }); await expect.poll(async () => (await call('chatOpen', { id: c.id })).busy, { timeout: 20_000 }).toBe(false) }
    await mac.locator('[data-tour=commit]').click(); await mac.getByRole('button', { name: 'Commit all 2' }).click(); await mac.getByRole('button', { name: 'Yes, commit all 2' }).click()
    // The first goes in. The second waits for it, and then says what it needs instead of stopping for good
    await expect.poll(async () => { await app.evaluate(({ powerMonitor }) => { powerMonitor.emit('resume') }); return (await call('state')).proposals.map((p: any) => `${p.status}${p.behind ? ' behind' : ''}`).sort().join() }, { timeout: 60_000 }).toBe('saved,stuck behind')
    const row = mac.locator('.ready-list button').first(); await expect(row).toBeVisible({ timeout: 20_000 }); await shot('list'); await row.click()
    await expect(mac.getByText('Something newer is saved')).toBeVisible(); await expect(mac.getByRole('button', { name: 'Approve and commit' })).toHaveCount(0); await shot('behind')
    await mac.getByRole('button', { name: 'Bring it up to date' }).click(); await expect(mac.getByText('Bringing it up to date')).toBeVisible(); await expect(mac.getByText('Brought up to date with what was saved meanwhile.')).toBeVisible({ timeout: 20_000 }); await shot('joined')
    expect(git(w.origin, 'show', 'main:operations/shipping-carriers.md')).not.toContain('Lark carries the east')
    await mac.getByRole('button', { name: 'Approve and commit' }).click(); await expect.poll(() => { void app.evaluate(({ powerMonitor }) => { powerMonitor.emit('resume') }); return git(w.origin, 'show', 'main:operations/shipping-carriers.md') }, { timeout: 40_000 }).toContain('Harbor carries the west, and Lark carries the east.')
    await expect(mac.locator('.commit-sent, .sounding')).toHaveCount(0, { timeout: 10_000 }); await mac.keyboard.press('Escape')
    // The two papers, from Settings
    await openMenu(mac); await mac.getByRole('button', { name: 'Settings', exact: true }).click(); await mac.getByRole('tab', { name: 'This app' }).click()
    for (const name of ['Privacy policy', 'Beta agreement']) { await mac.getByRole('button', { name: `Read the ${name}` }).click(); const paper = mac.getByRole('dialog', { name }); await expect(paper.getByRole('heading', { name, level: 1 })).toBeVisible(); expect((await paper.boundingBox())!.height, 'tall enough to read').toBeGreaterThan(450); expect(await paper.innerText()).not.toMatch(/[{}]|\u2014/); await shot(name.toLowerCase().replace(' ', '-')); await paper.evaluate((e) => e.scrollTo(0, 9999)); await expect(paper.getByRole('button', { name: 'Close' })).toBeInViewport(); await paper.getByRole('button', { name: 'Close' }).click(); await expect(paper).toHaveCount(0) }
    // Starting again, opened while an answer is still being written
    const c = await call('chatSend', { id: null, workspace: null, text: 'Take your time' }); await mac.getByRole('button', { name: 'See what goes' }).click(); const card = mac.getByRole('dialog', { name: 'Start again' }), go = card.locator('.actions .primary')
    await expect(card.getByText(/An answer is still being written/)).toBeVisible(); await card.getByLabel('Type RESET to go ahead').fill('reset'); await expect(go).toBeDisabled(); await expect(go).toHaveText('Waiting to finish'); await shot('waits')
    let_go(); await expect.poll(async () => (await call('chatOpen', { id: c.id })).busy, { timeout: 20_000 }).toBe(false); await expect(go).toBeEnabled({ timeout: 10_000 }); await expect(go).toHaveText('Start again'); await shot('wakes')
    /* Closing with the word typed has to close, and nothing more */ await card.getByRole('button', { name: 'Close' }).click(); await expect(card).toHaveCount(0); await mac.waitForTimeout(800); expect((await call('state')).settings.name).toBe('Casey Lane'); await mac.getByRole('button', { name: 'See what goes' }).click(); await expect(card).toBeVisible(); await mac.mouse.click(8, 300); await expect(card).toHaveCount(0); expect((await call('state')).settings.name).toBe('Casey Lane')
  } finally { let_go(); await app.close().catch(() => {}); claude.close(); w.done() }
})
