// Opens the finished app the way a new person does: an empty profile, and nothing on the computer that it could borrow.
// node scripts/opens.mjs <the program> <where pictures go>
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

const [program, pictures] = process.argv.slice(2), WIN = process.platform === 'win32', base = mkdtempSync(join(tmpdir(), 'Jos\u00e9 N\u00fa\u00f1ez ')), home = join(base, 'home'), data = join(base, 'data'), port = 9377
for (const d of [home, data, pictures]) mkdirSync(d, { recursive: true })
const env = WIN ? { ...process.env, PATH: join(process.env.SystemRoot, 'System32') } : { HOME: home, PATH: '/usr/bin:/bin', TMPDIR: process.env.TMPDIR, LANG: 'en_US.UTF-8' }
const p = spawn(program, [`--user-data-dir=${data}`, '--use-mock-keychain', `--remote-debugging-port=${port}`], { env, stdio: ['ignore', 'pipe', 'pipe'] }); let said = ''; for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { said += d })
const stop = setTimeout(() => { console.error('It took too long', said.slice(-600)); p.kill(); process.exit(1) }, 100_000)
const must = (ok, what) => { console.log(`${ok ? 'yes' : 'NO '}  ${what}`); if (!ok) process.exitCode = 1 }
try {
  let b; for (let i = 0; i < 60 && !b; i++) { await new Promise((r) => setTimeout(r, 500)); b = await chromium.connectOverCDP(`http://127.0.0.1:${port}`).catch(() => null) }
  must(!!b, 'It opens'); const page = b.contexts()[0].pages()[0]; await page.waitForLoadState(); const call = (m, x) => page.evaluate(([m, x]) => window.bridge.call(m, x), [m, x]), first = page.getByText('Do you have an Organization ID?')
  await page.waitForTimeout(2500); await page.screenshot({ path: join(pictures, 'opened-1.png') })
  for (let i = 0; i < 60 && !await first.isVisible().catch(() => false); i++) { const go = page.getByRole('button', { name: /start|begin|continue|skip|open|meet/i }).first(); if (await go.isVisible().catch(() => false)) await go.click().catch(() => {}); await page.waitForTimeout(700) }
  must(await first.isVisible(), 'The first question shows'); await page.screenshot({ path: join(pictures, 'opened-2.png') })
  const tools = await call('tools').catch(() => null); if (tools) console.log('tools', JSON.stringify(tools).slice(0, 300))
  await page.getByRole('button', { name: /don.t have one/ }).click(); await page.waitForTimeout(900); await page.screenshot({ path: join(pictures, 'opened-3.png') })
  const words = await page.locator('body').innerText(); must(WIN ? !/\bMac\b|Keychain/.test(words) : true, 'The words fit this computer'); if (!WIN) must(!existsSync(join(home, 'kb')) && !readdirSync(home).some((f) => f.startsWith('.git')), 'Nothing was written to the home folder')
  await b.close()
} catch (e) { console.error('It failed:', e.message.slice(0, 500), said.slice(-500)); process.exitCode = 1 } finally { clearTimeout(stop); p.kill() }
