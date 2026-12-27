import { _electron, expect, test } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { openMenu } from './crew'
import { fakeClaude, makeWorld } from './world'

// The books in an Excel file, from the paperclip to an answer: what the file is, what it could become, and sums the app adds up itself.
const SHOTS = resolve(process.env.SHOTS ?? 'test-results/shots'), FILE = 'tests/fixtures/files/birch-books.xlsx'
mkdirSync(SHOTS, { recursive: true })
test('a spreadsheet says what it is, offers projects, and is added up by the app', async () => {
  const w = makeWorld({ shared: false }), claude = await fakeClaude((body) => {
    const last = body.messages.at(-1)!, said = JSON.stringify(last)
    if (said.includes('tool_result')) return [{ type: 'text', text: `The year came to ${said.match(/7685\.16/)?.[0] ?? 'nothing'}.` }]
    return said.includes('birch-books.xlsx') && body.tools?.some((t: { name: string }) => t.name === 'read_table') ? [{ type: 'tool_use', name: 'read_table', input: { file: 'birch-books.xlsx', sheet: 'Checking 2025', sum: ['Amount'] } }] : [{ type: 'text', text: 'Hello.' }]
  })
  const app = await _electron.launch({ args: ['.', '--use-mock-keychain'], env: { ...process.env, TCA_TEST_DATA: w.data, TCA_TEST_CLAUDE: claude.url, TCA_TEST_PORT: String(Number(process.env.TCA_TEST_PORT ?? 47898) + 61) } as Record<string, string> })
  try {
    const mac = await app.firstWindow(), shot = async (name: string, wait = 700) => { await mac.waitForTimeout(wait); await mac.screenshot({ path: join(SHOTS, `b-${name}.png`) }) }
    const call = (m: string, p?: unknown) => mac.evaluate(async ([m, p]) => { const r = await (window as any).bridge.call(m, p); if (r?.error) throw new Error(`${m}: ${r.error}`); return r.value }, [m, p] as const)
    await call('connect', { repo: 'acme/test-company-A-KB' }); await call('setKey', { key: 'an-ordinary-stand-in-key' }); await call('update', { name: 'Casey Lane', initials: 'cl', setupDone: true, introSeen: true, tourSeen: true }); await mac.reload()
    // By the paperclip: the app says what it is, and one press starts the project
    await mac.locator('input[type=file][multiple]').setInputFiles(FILE); await expect(mac.locator('.could')).toContainText('This looks like money in and out', { timeout: 15_000 }); await shot('paperclip')
    await mac.locator('.could').getByRole('button', { name: 'A monthly profit and loss' }).click(); await expect(mac.getByText('The year came to 7685.16.')).toBeVisible({ timeout: 30_000 }); await expect(mac.locator('.could')).toHaveCount(0); await shot('answer')
    // Card and account numbers never leave the Mac whole
    expect(JSON.stringify(claude.seen)).not.toMatch(/\b(?:\d[ -]?){13,16}\b/)
    // From Settings, a project starts from the file itself
    await openMenu(mac); await mac.getByRole('button', { name: 'Settings', exact: true }).click(); await mac.getByRole('tab', { name: 'Connections' }).click(); await mac.locator('input[aria-label="Choose a file to bring"]').first().setInputFiles(FILE)
    await mac.locator('.book').getByRole('button', { name: /^One tidy customer list/ }).click(); await expect(mac.getByText('The year came to 7685.16.').last()).toBeVisible({ timeout: 30_000 }); expect((await call('state')).books).toEqual([])
  } finally { await app.close(); claude.close(); w.done() }
})
