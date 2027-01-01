import { _electron, expect, test } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { FOUNDATION } from '../src/shared/foundation'
import { openMenu } from './crew'
import { fakeClaude, fakeGitHub, git, makeWorld } from './world'

const SHOTS = resolve(process.env.SHOTS ?? 'test-results/shots'); mkdirSync(SHOTS, { recursive: true })
const SCHEMA = JSON.stringify({ required: ['title', 'legal_entity'], properties: { title: { type: 'string' }, legal_entity: { enum: ['birch-llc', 'n/a'] } } })
const CHECK = `import pathlib, sys
root = pathlib.Path(sys.argv[1]).resolve(); bad = 0
for p in sorted((root / "notes").rglob("*.md")):
    if "legal_entity" not in p.read_text(): print(f"FAIL {p.relative_to(root)}: 'legal_entity' is a required property"); bad += 1
print(f"{bad} error(s)"); sys.exit(1 if bad else 0)
`

test('someone with a repository of their own: copied, read, completed and put right', async () => {
  const w = makeWorld({ shared: false }), github = await fakeGitHub(), claude = await fakeClaude((b) => JSON.stringify(b.messages.at(-1)).includes('Draft the keys file') ? [{ type: 'tool_use', name: 'propose_change', input: { title: 'Where the keys are', summary: 'Records where the van keys hang.', files: [{ path: 'notes/keys.md', content: '---\ntitle: Keys\n---\n\n# Keys\n\nOn the hook by the door.\n' }] } }] : [{ type: 'text', text: b.output_config?.format ? JSON.stringify({ files: [{ n: 1, legal_entity: 'birch-llc' }] }) : 'Yes.' }])
  w.instead({ 'README.md': '# Birch Heating\n\nOur notes.\n', 'notes/vans.md': '---\ntitle: Vans\nlegal_entity: birch-llc\n---\n\n# Vans\n\nWe have two vans.\n', 'notes/prices.csv': 'Item,Price\nPump,120\n', 'docs/schema/frontmatter.schema.json': SCHEMA, 'docs/scripts/validate_frontmatter.py': CHECK })
  writeFileSync(join(w.data, 'settings.json'), JSON.stringify({ introSeen: true }))
  const app = await _electron.launch({ args: ['.', '--use-mock-keychain'], env: { ...process.env, TCA_TEST_DATA: w.data, TCA_TEST_CLAUDE: claude.url, TCA_TEST_GITHUB: github.url, TCA_TEST_PORT: String(Number(process.env.TCA_TEST_PORT ?? 47898) + 40) } as Record<string, string> })
  try {
    const mac = await app.firstWindow(), shot = async (name: string, wait = 800) => { await mac.waitForTimeout(wait); await mac.screenshot({ path: join(SHOTS, `x-${name}.png`) }) }, go = (name: string | RegExp) => mac.getByRole('button', { name }).first().click(), call = (m: string, p?: unknown) => mac.evaluate(async ([m, p]) => { const r = await (window as any).bridge.call(m, p); if (r?.error) throw new Error(r.error); return r.value }, [m, p] as const)
    await expect(mac.getByText('Step 1')).toBeVisible({ timeout: 30_000 }); await go(/^I own a business/); await go('Me and a small team'); await go('Continue'); await go(/^I already run it/); await mac.getByLabel('Your name').fill('Casey Lane'); await mac.getByLabel('Your company').fill('Birch Heating'); await go('Continue'); await expect(mac.getByText('Step 3 of 7')).toBeVisible(); await go('Continue')
    // The link says what is there, and what is not
    await mac.getByRole('button', { name: 'I already have one' }).click({ timeout: 30_000 }); await mac.getByText('Signed in to GitHub as').waitFor(); await mac.getByLabel("Your company's GitHub link").fill('github.com/birch/notes'); await expect(mac.getByText('9 files every Knowledge Base needs are missing')).toBeVisible({ timeout: 20_000 }); await shot('link'); await go('Continue')
    await mac.getByLabel(/Claude API Key/).fill('a-good-stand-in-key-for-tests'); await go('Check and store it'); await expect(mac.getByText('Step 6 of 7')).toBeVisible({ timeout: 20_000 }); await go('Continue without tools'); await expect(mac.getByText('draft the 9 files it still needs')).toBeVisible(); await shot('ready')
    await go('Launch'); await expect(mac.getByRole('heading', { name: 'Your Knowledge Base is ready' })).toBeVisible({ timeout: 120_000 }); await expect(mac.getByText('9 files every Knowledge Base needs were missing')).toBeVisible(); await shot('launched', 3000)
    expect(git(join(w.home, 'notes'), 'rev-parse', 'HEAD')).toBe(git(w.origin, 'rev-parse', 'main')); await call('update', { setupDone: true, introSeen: true, tourSeen: true }); await mac.reload()
    // The missing files wait for a yes
    await go(/^Commit/); await expect(mac.getByText('Something needs you first')).toBeVisible({ timeout: 20_000 }); await shot('commit'); await mac.getByRole('button', { name: new RegExp(FOUNDATION) }).click(); await expect(mac.getByText(/once you approve/)).toBeVisible(); await shot('review'); await expect(mac.getByRole('button', { name: 'Approve and commit' })).toBeDisabled(); await mac.getByRole('checkbox').check(); await go('Approve and commit')
    await expect.poll(() => git(w.origin, 'ls-tree', '-r', '--name-only', 'main'), { timeout: 30_000 }).toContain('ONBOARDING.md'); await expect.poll(async () => (await call('state')).lacks, { timeout: 40_000 }).toBe(0)
    // A draft that breaks a rule of this repository says which one, and is put right with one press
    await call('chatSend', { id: null, workspace: null, text: 'Draft the keys file' }); await expect.poll(async () => (await call('state')).proposals.some((p: { title: string; problems: string[] }) => p.title === 'Where the keys are' && p.problems.length), { timeout: 40_000 }).toBe(true)
    await expect(mac.getByText('Something needs you first')).toBeVisible({ timeout: 20_000 }); await mac.getByRole('button', { name: /Where the keys are/ }).last().click(); await expect(mac.getByText('Not ready yet')).toBeVisible(); await expect(mac.getByText('needs a setting this Knowledge Base asks for: legal entity')).toBeVisible(); await expect(mac.getByRole('button', { name: 'Approve and commit' })).toBeDisabled(); await shot('held')
    await go('Put it right'); await expect(mac.getByText(/once you approve/)).toBeVisible({ timeout: 40_000 }); await expect(mac.getByRole('button', { name: 'Approve and commit' })).toBeEnabled(); await shot('mended')
    await mac.keyboard.press('Escape'); await openMenu(mac); await go(/^Settings/); await mac.getByRole('tab', { name: 'Knowledge Base' }).click(); await expect(mac.getByText('What it can read')).toBeVisible(); await shot('settings')
  } finally { await app.close(); claude.close(); github.close(); w.done() }
})
