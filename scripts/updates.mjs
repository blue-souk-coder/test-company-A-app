// Proves that a signed app replaces itself with a newer one, and that a wrongly signed one is thrown away.
// node scripts/updates.mjs <the program> <folder with the newer version> <replace|refuse> <the version it should have afterwards>
import { execFileSync, spawn } from 'node:child_process'
import { createReadStream, existsSync, mkdtempSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { chromium } from 'playwright-core'

const [program, folder, want, after] = process.argv.slice(2), WIN = process.platform === 'win32', port = 9378, wait = (ms) => new Promise((r) => setTimeout(r, ms))
const must = (ok, what) => { console.log(`${ok ? 'yes' : 'NO '}  ${what}`); if (!ok) process.exitCode = 1 }
const version = () => { try { return WIN ? execFileSync('powershell', ['-NoProfile', '-Command', "(Get-ItemProperty 'HKCU:/Software/Microsoft/Windows/CurrentVersion/Uninstall/*' | Where-Object { $_.DisplayName -like 'Knowledge Base*' } | Select-Object -First 1).DisplayVersion"]).toString().trim() : execFileSync('/usr/libexec/PlistBuddy', ['-c', 'Print :CFBundleShortVersionString', resolve(dirname(program), '../Info.plist')]).toString().trim() } catch { return '' } }
const server = createServer((q, r) => { const f = join(folder, basename(decodeURIComponent(new URL(q.url, 'http://x').pathname))); console.log(`     asked for ${basename(f)}`); if (!existsSync(f)) return r.writeHead(404).end(); const { size } = statSync(f), m = /bytes=(\d+)-(\d*)/.exec(q.headers.range ?? ''), from = m ? Number(m[1]) : 0, to = m?.[2] ? Number(m[2]) : size - 1; r.writeHead(m ? 206 : 200, { 'content-length': to - from + 1, ...(m ? { 'content-range': `bytes ${from}-${to}/${size}` } : {}) }); createReadStream(f, { start: from, end: to }).pipe(r) }).listen(8765, '127.0.0.1')
const before = version(), p = spawn(program, [`--user-data-dir=${mkdtempSync(join(tmpdir(), 'proof-'))}`, '--use-mock-keychain', `--remote-debugging-port=${port}`], { stdio: ['ignore', 'pipe', 'pipe'] }); let said = ''; for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { said += d })
const stop = setTimeout(() => { console.error('It took too long', said.slice(-900)); p.kill(); process.exit(1) }, 400_000)
try {
  console.log(`     It starts as ${before}`); let b; for (let i = 0; i < 90 && !b; i++) { await wait(500); b = await chromium.connectOverCDP(`http://127.0.0.1:${port}`).catch(() => null) }
  let page; for (let i = 0; i < 120 && !(page = b.contexts()[0].pages()[0]); i++) await wait(500) /* The app answers a moment before its window is there */; await page.waitForLoadState(); const call = async (m, x) => page.evaluate(([m, x]) => window.bridge.call(m, x), [m, x]), update = async () => (await call('state')).value.care.update
  must((await update()).on, 'This copy knows it is signed, so it can look for updates'); let u; for (let i = 0; i < 240; i++) { if (i === 3) console.log('    ', JSON.stringify(await call('updateLook'))); await wait(1000); u = await update(); if (u.state === 'ready' || u.wrong) break }
  console.log('    ', JSON.stringify(u))
  if (want === 'refuse') { let r = null; if (u.state === 'ready') { r = await call('updateRestart').catch((e) => ({ error: e.message })); await wait(20_000); console.log('     Afterwards:', JSON.stringify(await update().catch((e) => e.message))) } must(u.state !== 'ready' || !!r, 'It did not install by itself'); must(!!u.wrong || version() === before, 'The wrong signature was turned away'); must(version() === before, `It is still ${before}`) }
  else {
    must(u.state === 'ready', 'The new version is downloaded and waits'); await wait(5000); must(version() === before, 'It does not restart by itself')
    await call('updateRestart').catch(() => {}); for (let i = 0; i < 120 && version() !== after; i++) await wait(1000)
    must(version() === after, `After one click it is ${version()}`)
  }
} catch (e) { console.error('It failed:', String(e.message).slice(0, 700), said.slice(-900)); process.exitCode = 1 } finally { clearTimeout(stop); p.kill(); server.close(); setTimeout(() => process.exit(), 1000) }
