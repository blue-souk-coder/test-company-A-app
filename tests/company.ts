import { _electron, expect, test, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { crc32, deflateSync } from 'node:zlib'
import type { OrgDraft } from '../src/shared/org'
import { FERNHILL, hub } from './hub'
import { fakeClaude, makeWorld, patient } from './world'

/** A made-up organization of five, each with their own computer, for the walkthroughs that need several people. */
export const SHOTS = resolve(process.env.SHOTS ?? 'test-results/shots'); mkdirSync(SHOTS, { recursive: true })
export const PORT = Number(process.env.TCA_TEST_PORT ?? 47898) + 60
export type World = { w: ReturnType<typeof makeWorld>; g: Awaited<ReturnType<typeof hub>>; claude: Awaited<ReturnType<typeof fakeClaude>> }
/** A plain square of one color, as a PNG written as text. */
export function square(n = 96): string {
  const part = (type: string, d: Buffer) => { const b = Buffer.concat([Buffer.from(type), d]), out = Buffer.alloc(b.length + 8); out.writeUInt32BE(d.length); b.copy(out, 4); out.writeUInt32BE(crc32(b), b.length + 4); return out }, head = Buffer.alloc(13); head.writeUInt32BE(n); head.writeUInt32BE(n, 4); head[8] = 8; head[9] = 2
  const rows = Buffer.concat(Array.from({ length: n }, () => Buffer.concat([Buffer.from([0]), Buffer.alloc(n * 3, Buffer.from([46, 110, 82]))])))
  return `data:image/png;base64,${Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), part('IHDR', head), part('IDAT', deflateSync(rows)), part('IEND', Buffer.alloc(0))]).toString('base64')}`
}
/** From the first question to the place for the ID. */
export async function member({ press }: { press: (name: string | RegExp) => Promise<void> }) { await press(/^I\u2019m a member of an organization/); await press('Continue') }
/** Windows stops drawing a window that others cover, and here several people share one screen. Each has to be drawn, as it would be on its own computer. */
const SEEN = process.platform === 'win32' ? ['--disable-backgrounding-occluded-windows', '--disable-features=CalculateNativeWinOcclusion'] : []
/** One person's own clean computer: their own files, their own app, their own GitHub account. */
export async function computer({ w, g, claude }: World, login: string, port: number, opened: boolean | 'seen' = false, tag = 'org') {
  const data = join(w.dir, `data-${login}`), home = join(w.dir, `home-${login}`); mkdirSync(data, { recursive: true }); mkdirSync(home, { recursive: true }); if (opened === 'seen') writeFileSync(join(data, 'settings.json'), JSON.stringify({ introSeen: true })) // the opening is walked through elsewhere
  const app = await _electron.launch({ args: ['.', '--use-mock-keychain', ...SEEN], env: { ...process.env, TCA_TEST_DATA: data, TCA_TEST_HOME: home, TCA_WHO: login, TCA_TEST_CLAUDE: claude.url, TCA_TEST_GITHUB: g.url, TCA_TEST_PORT: String(PORT + port) } as Record<string, string> }), page = await app.firstWindow(), errors: string[] = []; page.setDefaultTimeout(patient(10_000))
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.text()} ${m.location().url}`) })
  let n = 0; const shot = async (name: string, wait = 800) => { await page.waitForTimeout(wait); await page.screenshot({ path: join(SHOTS, `${tag}-${login.split('-')[0]}-${String(++n).padStart(2, '0')}-${name}.png`), timeout: patient(10_000) }) }
  if (!opened) {
    await expect(page.locator('.intro:not(.unseen)')).toBeAttached({ timeout: patient(20_000) }); await page.getByRole('button', { name: 'Open', exact: true }).click({ timeout: patient(25_000) }); await page.getByRole('button', { name: 'Continue' }).click({ timeout: patient(25_000) })
    const started = page.getByRole('button', { name: 'Get started' }); while (!await started.isVisible()) { await page.getByRole('button', { name: 'Next' }).click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(150) } await started.click()
  }
  return { app, page, errors, shot, press: (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' }).click() }
}
export const head = (page: Page, name: string | RegExp) => expect(page.getByRole('heading', { name })).toBeVisible({ timeout: patient(30_000) })
export const step = async (what: string, job: () => Promise<void>) => test.step(what, job)

export async function made(orgs: Parameters<typeof hub>[1]['orgs']): Promise<World & { done: () => void }> { const w = makeWorld({ shared: false }); w.instead({}); const g = await hub(w.dir, { accounts: structuredClone(FERNHILL.accounts), orgs }), claude = await fakeClaude(() => [{ type: 'text', text: 'Hello.' }]); return { w, g, claude, done: () => { claude.close(); g.close(); w.done() } } }
/** The same organization, set up without the screens, for a test that begins after that. */
export async function ready(at: World): Promise<string> {
  const c = await computer(at, 'nadia-osei', 7, true), call = <T,>(m: string, p?: unknown) => c.page.evaluate(([k, x]) => (window as unknown as { bridge: { call: (m: unknown, p: unknown) => Promise<{ value?: unknown; error?: string }> } }).bridge.call(k, x), [m, p]).then((r) => { if (r.error) throw new Error(r.error); return r.value as T })
  const person = (login: string, name: string, title: string, area: 'operations' | 'marketing' | 'sales' | 'money') => ({ login, name, title, area, admin: false }), [money, all] = await call<[never, never]>('orgSuggest', { areas: ['operations'] })
  await call('orgSave', { logo: square(), name: 'Fernhill Supply', about: 'We sell garden tools to small nurseries.', home: { how: 'fresh', owner: 'fernhill', repoName: 'fernhill-supply-knowledge-base', repo: '' }, you: { name: 'Nadia Osei', title: 'Owner', area: 'lead' }, claude: 'company', google: 'later', connections: ['gmail', 'calendar', 'drive', 'notion'], workspaces: [money, all], people: [person('theo-lind', 'Theo Lind', 'Operations manager', 'operations'), person('priya-raman', 'Priya Raman', 'Marketing lead', 'marketing'), person('jonah-vale', 'Jonah Vale', 'Sales', 'sales'), person('mara-quinn', 'Mara Quinn', 'Bookkeeper', 'money')] } satisfies Partial<OrgDraft>)
  const { id } = await call<{ id: string }>('orgLaunch'); await call('orgFinish'); await call('update', { setupDone: true, introSeen: true, tourSeen: true }); await c.app.close(); return id
}

export const asks = (c: Awaited<ReturnType<typeof computer>>) => <T,>(m: string, p?: unknown) => c.page.evaluate(([k, x]) => (window as unknown as { bridge: { call: (m: unknown, p: unknown) => Promise<{ value?: unknown; error?: string }> } }).bridge.call(k, x), [m, p]).then((r) => { if (r.error) throw new Error(`${m}: ${r.error}`); return r.value as T })
