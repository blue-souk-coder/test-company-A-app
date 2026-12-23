import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { _electron, expect, test } from '@playwright/test'
import { fakeClaude, makeWorld } from './world'

const SHOTS = process.env.SHOTS ?? 'test-results/shots'
test('who can read it: warned, made private, and made public only on purpose', async () => {
  mkdirSync(SHOTS, { recursive: true })
  const w = makeWorld({ shared: false }), claude = await fakeClaude(() => [{ type: 'text', text: 'Hello.' }]); writeFileSync(join(w.dir, 'public'), '')
  const app = await _electron.launch({ args: ['.', '--use-mock-keychain'], env: { ...process.env, TCA_TEST_DATA: w.data, TCA_TEST_CLAUDE: claude.url, TCA_TEST_PORT: String(Number(process.env.TCA_TEST_PORT ?? 47898) + 61) } as Record<string, string> })
  try {
    const mac = await app.firstWindow(), shot = async (n: string) => { await mac.waitForTimeout(600); await mac.screenshot({ path: join(SHOTS, `r-${n}.png`) }) }
    const call = (m: string, p?: unknown) => mac.evaluate(async ([m, p]) => { const r = await (window as any).bridge.call(m, p); if (r?.error) throw new Error(`${m}: ${r.error}`); return r.value }, [m, p] as const)
    await call('connect', { repo: 'acme/test-company-A-KB' }); await call('setKey', { key: 'an-ordinary-stand-in-key' }); await call('update', { name: 'Casey Lane', initials: 'cl', setupDone: true, introSeen: true, tourSeen: true }); await mac.reload()
    await expect(mac.getByText('Nothing is saved until you choose who can.')).toBeVisible({ timeout: 20_000 }); await shot('warned')
    await mac.getByRole('button', { name: 'Choose', exact: true }).click(); const group = mac.getByRole('group', { name: 'Who can read it' }), is = (n: string) => group.getByRole('button', { name: n })
    await expect(is('Public')).toHaveAttribute('aria-pressed', 'false'); await expect(is('Private')).toHaveAttribute('aria-pressed', 'false'); await is('Private').scrollIntoViewIfNeeded(); await shot('undecided')
    await is('Private').click(); await expect(is('Private')).toHaveAttribute('aria-pressed', 'true', { timeout: 20_000 }); await expect(mac.getByText('Nothing is saved until you choose who can.')).toHaveCount(0); await shot('private')
    await is('Public').click(); const go = mac.getByRole('button', { name: 'Make it public' }); await expect(go).toBeDisabled(); await go.scrollIntoViewIfNeeded(); await shot('sure')
    await mac.getByRole('checkbox', { name: /anyone on the internet/ }).check(); await go.click(); await expect(is('Public')).toHaveAttribute('aria-pressed', 'true', { timeout: 20_000 }); await shot('public')
    await call('update', { theme: 'light' }); await shot('public-light'); await is('Private').click(); await expect(is('Private')).toHaveAttribute('aria-pressed', 'true', { timeout: 20_000 })
  } finally { await app.close(); claude.close(); w.done() }
})
