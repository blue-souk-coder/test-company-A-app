// Starts a finished app again from the command, the way a person does, with a folder of files that must survive.
// node scripts/again.mjs <the program>
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { chromium } from 'playwright-core'
const [program] = process.argv.slice(2), base = mkdtempSync(join(tmpdir(), 'Jos\u00e9 again ')), data = join(base, 'data'), port = 9379, wait = (ms) => new Promise((r) => setTimeout(r, ms)), must = (ok, what) => { console.log(`${ok ? 'yes' : 'NO '}  ${what}`); if (!ok) process.exitCode = 1 }
const put = (f, t) => { mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, t) }, decoys = [join(data, 'my notes.txt'), join(data, 'chats of mine', 'a.json'), join(base, 'settings.json'), join(base, 'data 2', 'settings.json'), join(base, 'kb', 'fernhill', 'README.md')]; for (const f of decoys) put(f, 'keep')
put(join(data, 'settings.json'), JSON.stringify({ introSeen: true, name: 'Casey Lane', theme: 'light' })); put(join(data, 'chats', 'one.json'), JSON.stringify({ id: 'one', workspace: null, title: 'What do we owe?', updatedAt: '2026-12-01T10:00:00Z', cost: 0, busy: false, items: [{ type: 'user', text: 'What do we owe?' }] }))
const page = async () => { for (let i = 0; i < 160; i++) { await wait(500); const b = await chromium.connectOverCDP(`http://127.0.0.1:${port}`).catch(() => null), p = b?.contexts()[0]?.pages()[0]; if (p) { await p.waitForLoadState(); return { b, p } } } throw new Error('It did not open') }
spawn(program, ['--reset', `--user-data-dir=${data}`, '--use-mock-keychain', `--remote-debugging-port=${port}`], { stdio: 'ignore', detached: true }).unref()
const stop = setTimeout(() => { console.error('It took too long'); process.exit(1) }, 240_000)
try {
  const one = await page(), card = one.p.getByRole('dialog', { name: 'Start again' }); await card.getByText('1 chat', { exact: true }).waitFor({ timeout: 60_000 }); must(true, 'The command opens the app and shows what goes'); must(existsSync(join(data, 'chats', 'one.json')), 'Nothing has gone before the word')
  await card.getByLabel('Type RESET to go ahead').fill('RESET'); const gone = new Promise((ok) => one.b.once('disconnected', ok)); await card.getByRole('button', { name: 'Start again' }).click(); await gone
  const two = await page(), s = (await two.p.evaluate(() => window.bridge.call('state'))).value; must(!s.settings.name && !s.chats.length && !s.settings.introSeen, 'It opens by itself at its first screen'); must(!existsSync(join(data, 'chats', 'one.json')), 'The chat is gone'); must(!s.care.reset, 'It does not ask again')
  must(decoys.every((f) => readFileSync(f, 'utf8') === 'keep'), 'Every other file is as it was'); await (await two.b.newBrowserCDPSession()).send('Browser.close').catch(() => {})
} catch (e) { console.error('It failed:', String(e.message).slice(0, 700)); process.exitCode = 1 } finally { clearTimeout(stop); setTimeout(() => process.exit(), 1500) }
