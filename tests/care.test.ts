import { createServer } from 'node:http'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { locked, run } from '../src/main/exec'
import { envelope, parts, plainly, Reports, type Report } from '../src/main/reports'
import { MASK, safeFrames, safeWords, withoutKeys } from '../src/main/scrub'
import { lines, Updates, type Engine } from '../src/main/updates'
import { PHONE_METHODS } from '../src/shared/types'
import { versionName } from '../src/shared/care'

const KEY = 'a'.repeat(32), HIDE = ['Casey Lane', 'Fernhill Supply', 'fernhill/kb', 'casey-lane', 'Money']
/** Made up, and planted in every place a crash could pick something up from. */
const PLANTED = ['caseylane', 'Fernhill', 'Casey', 'casey@fernhill.example', 'https://books.fernhill.example/invoices?key=9', 'sk-ant-api03-PLANTEDplantedPLANTEDplanted', 'ghp_PLANTEDplantedPLANTEDplanted1234', '/Users/caseylane/Documents/Fernhill/payroll.xlsx', 'C:\\Users\\caseylane\\AppData\\payroll.xlsx', 'The Birch account owes 48,200 dollars', 'hunter2', '4417 1234 5678 9113', 'Bramble & Søn']
let dir: string, open: Reports[] = [], mail: string[] = [], got: Buffer[] = [], answer = 200, server: ReturnType<typeof createServer>, address = ''
const make = (o: Partial<ConstructorParameters<typeof Reports>[0]> = {}) => { const r = new Reports({ dir, version: '1.0.0-beta.1', system: 'macOS 26.1, ARM', mail: (u) => mail.push(u), changed: () => {}, code: () => 'read(); Chats.send(); go()', ...o }); r.hide = () => HIDE; open.push(r); return r }
const onDisk = () => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => readFileSync(join(f.parentPath, f.name)).toString('latin1')).join('\n')
beforeEach(async () => { dir = mkdtempSync(join(tmpdir(), 'care-')); mail = []; got = []; answer = 200; server = createServer((req, res) => { const all: Buffer[] = []; req.on('data', (d) => all.push(d)); req.on('end', () => { if (answer === 200) got.push(Buffer.concat(all)); res.writeHead(answer).end('{}') }) }); await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok)); address = `http://${KEY}@127.0.0.1:${(server.address() as AddressInfo).port}/7` })
afterEach(() => { open.forEach((r) => r.end()); open = []; server.close(); rmSync(dir, { recursive: true, force: true }) })
const PNG = `data:image/png;base64,${Buffer.from('89504e470d0a1a0a00', 'hex').toString('base64')}`

describe('a crash report', () => {
  it('carries none of the secrets planted in it, sent or on the disk', async () => {
    const r = make({ address }); r.answer(true)
    for (const p of PLANTED) for (const message of [p, `Cannot open ${p}`, `ENOENT: no such file or directory, open '${p}'`, `Unexpected token '${p[0]}', "${p}"... is not valid JSON`, `Cannot read properties of undefined (reading '${p}')`, `${p}: failed\n${p}`, `request to ${p} failed, reason: "${p}`])
      r.fault({ name: p, message, stack: `Error: ${message}\n    at ${p.replace(/[^\w]/g, '')} (${p}/out/main/index.js:12:3)\n    at read [as ${p}] (/Users/caseylane/Fernhill Supply/Knowledge Base.app/Contents/Resources/app.asar/out/main/index.js:44:9)\n    at x (${p}:1:1)\n    at C:\\Users\\caseylane\\app.asar\\out\\renderer\\assets\\index-Ab12.js:9:1` }, 'app')
    const disk = onDisk(), list = JSON.stringify(r.list()); await r.flush()
    expect(got.length).toBeGreaterThan(0); const sent = Buffer.concat(got).toString('utf8')
    for (const where of [disk, list, sent]) for (const p of [...PLANTED, 'caseylane', 'Fernhill', 'payroll', 'PLANTED', 'Birch', '48,200', 'Users', 'Bramble', 'invoices']) expect(where.toLowerCase(), p).not.toContain(p.toLowerCase())
    expect(sent).toContain('out/main/index.js'); expect(sent).toContain('"lineno":44'); expect(sent).toContain('"function":"read"')
  })
  it('still says enough to be of use', () => {
    expect(safeWords("Cannot read properties of undefined (reading 'balance')")).toBe('Cannot read properties of undefined reading \u2026')
    expect(safeWords("ENOENT: no such file or directory, open '/Users/caseylane/x'")).toBe('ENOENT no \u2026 file or directory open \u2026')
    expect(safeWords('Object is closed', ['Object Supply'])).toBe('\u2026 is closed') // a company may be called by an allowed word
    expect(safeFrames('Error: x\n    at Chats.send (/a/b/app.asar/out/main/index.js:10:4)\n    at node:internal/process/task_queues:95:5\n    at own (/Users/caseylane/other.js:1:1)', [], () => 'class Chats { send() {} }')).toEqual([{ fn: 'Chats.send', file: 'out/main/index.js', line: 10, col: 4 }, { fn: '', file: 'node:internal/process/task_queues', line: 95, col: 5 }])
  })
  it('waits for a yes, and after a no keeps nothing', async () => {
    const r = make({ address }); expect(r.view()).toMatchObject({ crashes: 'unasked', crash: null })
    r.fault({ name: 'TypeError', message: 'x is not a function' }, 'app'); await r.flush()
    expect(got).toHaveLength(0); expect(r.view()).toMatchObject({ crash: { last: false, ask: true }, kept: 1 })
    r.answer(false); expect(r.view()).toMatchObject({ kept: 0, crash: { ask: false } }); r.fault({ name: 'TypeError', message: 'x is not a function' }, 'app'); await r.flush(); expect(got).toHaveLength(0); expect(r.view().kept).toBe(0)
    r.answer(true); r.fault({ name: 'TypeError', message: 'x is not a function' }, 'app'); await r.flush(); expect(got).toHaveLength(1); expect(r.view().kept).toBe(0)
  })
  it('stays on this computer while there is nowhere to send it', async () => {
    const r = make(); r.answer(true); r.gone('crashed'); r.gone('crashed'); await r.flush()
    expect(r.view()).toMatchObject({ way: 'mail', kept: 1 }); expect(r.list()[0]!.text).toContain('Times: 2'); expect(mail).toEqual([])
  })
  it('knows a proper goodbye from a crash, and opens gently after two in a row', () => {
    const a = make(); expect(a.view().crash).toBeNull(); a.end(); const b = make(); expect(b.view().crash).toBeNull()
    const c = make(); expect(c.view()).toMatchObject({ crash: { last: true }, careful: false }); c.told()
    const d = make(); expect(d.view()).toMatchObject({ crash: { last: true }, careful: true }); d.told(); d.end(); expect(make().view()).toMatchObject({ crash: null, careful: false })
  })
})

describe('feedback', () => {
  it('sends exactly what was shown, and nothing else', async () => {
    const r = make({ address }), p = { kind: 'think' as const, text: 'The gold sand is lovely', rating: 'I like it' as const, about: 'commit' as const, screen: 'Settings', name: 'Casey Lane', email: 'casey@fernhill.example', picture: PNG }
    const shown = await r.tell({ ...p, send: false }); expect(got).toHaveLength(0); expect(r.view().kept).toBe(0)
    const sent = await r.tell({ ...p, id: shown.id, at: shown.at, send: true }); expect(sent).toMatchObject({ done: 'sent', text: shown.text }); expect(r.view().kept).toBe(0)
    const [head, item, body, pic] = got[0]!.toString('latin1').split('\n'), event = JSON.parse(Buffer.from(body!, 'latin1').toString()); expect(JSON.parse(item!)).toEqual({ type: 'feedback', length: Buffer.byteLength(body!, 'latin1') }); expect(JSON.parse(pic!)).toMatchObject({ type: 'attachment', length: 9 }); expect(JSON.parse(head!).event_id).toBe(shown.id)
    // Every value in what was sent can be read in what was shown, apart from the envelope's own fixed words
    const fixed = new Set(['node', 'knowledge-base', 'beta', 'info', 'never', 'think', 'commit', `knowledge-base@1.0.0-beta.1`]), values: string[] = [], walk = (x: unknown): void => { if (typeof x === 'object' && x) Object.values(x).forEach(walk); else values.push(String(x)) }; walk(event)
    for (const v of values) if (!fixed.has(v)) expect(shown.text, v).toContain(v)
  })
  it('shows a crash report whole too', () => {
    const r: Report = { id: 'b'.repeat(32), at: '2026-12-30T10:00:00.000Z', version: '1.0.0', system: 'Windows 10.0.26100, Intel or AMD', tries: 0, crash: { type: 'TypeError', words: 'x is not a function', where: 'app', times: 3, frames: [{ fn: 'go', file: 'out/main/index.js', line: 4, col: 2 }] } }, shown = plainly(r)
    const event = JSON.parse(envelope(r).toString().split('\n')[2]!); expect(event.exception.values[0]).toMatchObject({ type: 'TypeError', value: 'x is not a function' }); for (const v of ['TypeError', 'x is not a function', 'app', '3', 'go', 'out/main/index.js', '4', '2', r.at, r.id, r.system, r.version]) expect(shown).toContain(v)
  })
  it('takes out a key pasted by mistake, before it is shown', async () => {
    const r = make({ address }), text = 'It failed with sk-ant-api03-PLANTEDplantedPLANTEDplanted and ghp_PLANTEDplantedPLANTED1234, password: hunter2 today'
    const shown = await r.tell({ kind: 'broken', text, screen: 'Chat', send: false }); expect(shown.text).not.toMatch(/PLANTED|hunter2/); expect(shown.text).toContain(MASK); await r.tell({ kind: 'broken', text, screen: 'Chat', send: true }); expect(Buffer.concat(got).toString()).not.toMatch(/PLANTED|hunter2/); expect(onDisk()).not.toMatch(/PLANTED|hunter2/)
    expect(withoutKeys('The token count looks wrong on the Commit screen, and the internationalization is off')).toBe('The token count looks wrong on the Commit screen, and the internationalization is off')
  })
  it('is kept while offline or refused, and goes later, once', async () => {
    const r = make({ address }); answer = 503; expect(await r.tell({ kind: 'idea', text: 'A calendar', screen: 'Chat', picture: PNG, send: true })).toMatchObject({ done: 'kept' }); r.end()
    const again = make({ address }); expect(again.view().kept).toBe(1); answer = 200; await Promise.all([again.flush(), again.flush()]); await again.flush(); expect(got).toHaveLength(1); expect(got[0]!.toString('latin1')).toContain('"type":"attachment"'); expect(again.view().kept).toBe(0); expect(readdirSync(join(dir, 'reports'))).toEqual([])
    again.end(); const off = make({ address, web: (async () => { throw new TypeError('fetch failed') }) as typeof fetch }); expect(await off.tell({ kind: 'idea', text: 'Another', screen: 'Chat', send: true })).toMatchObject({ done: 'kept' }); off.drop(off.list()[0]!.id); expect(off.view().kept).toBe(0)
  })
  it('puts what failed in the email after a crash, and only then', async () => {
    const r = make({ email: 'help@fernhill.example' }); r.fault(Object.assign(new TypeError('Cannot read properties of undefined (reading "acme-prices")'), {}), 'window')
    const p = { text: 'I had just opened Settings', screen: 'Settings', send: true }; await r.tell({ kind: 'idea', ...p }); await r.tell({ kind: 'crash', ...p }); const [idea, crash] = mail.map((m) => new URL(m).searchParams.get('body')!)
    expect(new URL(mail[1]!).pathname).toBe('help@fernhill.example'); expect(crash).toContain('Your words: I had just opened Settings'); expect(crash).toContain('What failed: TypeError'); expect(crash).not.toContain('acme-prices'); expect(idea).not.toContain('What failed')
    r.answer(false); expect((await r.tell({ kind: 'crash', ...p, send: false })).text).not.toContain('What failed')
  })
  it('opens a filled-in email while there is no private place for it', async () => {
    const saved: Buffer[] = [], copied: string[] = [], r = make({ savePicture: (b) => { saved.push(b); return 'picture.png' }, copy: (t) => copied.push(t) })
    expect(await r.tell({ kind: 'request', text: 'Birch Ledger & co?\nTo see invoices', screen: 'Settings', picture: PNG, send: true })).toMatchObject({ done: 'mail', picture: 'picture.png' }); expect(saved).toHaveLength(1)
    const u = new URL(mail[0]!); expect(u.protocol).toBe('mailto:'); expect(u.searchParams.get('subject')).toBe('Knowledge Base: Request a connection'); expect(u.searchParams.get('body')).toContain('Birch Ledger & co?\r\nTo see invoices'); expect(r.view().kept).toBe(0)
    expect(await r.tell({ kind: 'idea', text: 'long '.repeat(700), screen: 'Chat', send: true })).toMatchObject({ done: 'copied' }); expect(copied[0]).toContain('long long'); expect(mail[1]!.length).toBeLessThan(1900)
    await expect(r.tell({ kind: 'idea', text: '  ', screen: 'Chat', send: true })).rejects.toThrow('few words'); await expect(r.tell({ kind: 'idea', text: 'x', screen: 'Chat', picture: `data:image/png;base64,${Buffer.from('<svg>').toString('base64')}`, send: true })).rejects.toThrow('picture')
  })
  it('goes only to a private reporting address, and never to GitHub', () => {
    expect(parts(`https://${KEY}@o12.ingest.us.sentry.io/34`)).toEqual({ url: 'https://o12.ingest.us.sentry.io/api/34/envelope/', key: KEY }); expect(parts(`https://${KEY}@o12.ingest.de.sentry.io/34`)).toBeTruthy()
    for (const bad of [undefined, '', 'https://github.com/x/y/issues', `https://${KEY}@evil.example/3`, `http://${KEY}@o12.ingest.sentry.io/34`, `https://${KEY}@o12.ingest.sentry.io.evil.example/34`]) expect(parts(bad)).toBeNull()
    const read = (d: string): string => readdirSync(d, { withFileTypes: true }).map((f) => (f.isDirectory() ? read(join(d, f.name)) : /\.tsx?$/.test(f.name) ? readFileSync(join(d, f.name), 'utf8') : '')).join('\n'), all = read('src')
    expect(all).not.toContain('issues/new'); expect(all).not.toMatch(/crashReporter|minidump/i); expect(readFileSync('src/main/chats.ts', 'utf8')).not.toMatch(/from '.*(reports|care|updates)'/)
    expect(PHONE_METHODS.filter((m) => /^(tell|crash|kept|update[A-Z])/.test(m))).toEqual([])
  })
  it('asks about each new thing once, and stops when told', () => { const r = make(); r.ask({ seen: 'commit' }); r.ask({ seen: 'commit' }); r.ask({ on: false }); r.end(); expect(make().view()).toMatchObject({ asked: ['commit'], asks: false }) })
})

describe('updates', () => {
  const setup = (e: Partial<Engine> = {}) => { const did: string[] = [], at = { now: 1e12, auto: true, busy: null as string | null }, engine: Engine = { look: async () => { did.push('look'); return { version: '1.0.0-beta.2', notes: '## New\n- **Faster** start\n- <b>Fixes</b> &amp; care' } }, fetch: async () => { did.push('fetch') }, restart: () => { did.push('restart') }, ...e }, u = new Updates({ engine, auto: () => at.auto, working: () => at.busy, changed: () => {}, now: () => at.now, before: () => { did.push('kept') } }); return { u, did, at } }
  it('gets a new version quietly, and restarts only from a click', async () => {
    const { u, did, at } = setup(); await u.tick(); expect(u.view()).toMatchObject({ state: 'ready', version: '1.0.0-beta.2', notes: ['New', 'Faster start', 'Fixes & care'] }); at.now += 9 * 86_400_000; await u.tick(); expect(did).toEqual(['look', 'fetch'])
    at.busy = 'An answer is still being written.'; await expect(u.restart()).rejects.toThrow('still being written'); expect(did).not.toContain('restart'); at.busy = null; await u.restart(); expect(did.slice(-2)).toEqual(['kept', 'restart'])
  })
  it('looks once a day, and not at all when turned off', async () => { let n = 0; const { u, at } = setup({ look: async () => { n++; return null } }); await u.tick(); await u.tick(); at.now += 23 * 3_600_000; await u.tick(); expect(n).toBe(1); at.now += 3_600_000; await u.tick(); expect(n).toBe(2); at.auto = false; at.now += 9e8; await u.tick(); expect(n).toBe(2); await u.look(); expect(n).toBe(3); expect(u.view().looked).toBeTruthy() })
  it('throws away an update that is not signed by us, and says so', async () => {
    const { u, did } = setup({ fetch: async () => { throw new Error('New version 1.0.0-beta.2 is not signed by the application owner') } }); await u.tick(); expect(u.view()).toMatchObject({ state: 'idle', version: '' }); expect(u.view().wrong).toContain('thrown away'); await expect(u.restart()).rejects.toThrow('no update'); expect(did).not.toContain('restart')
    const off = setup({ look: async () => { throw new Error('net::ERR_INTERNET_DISCONNECTED') } }).u; await off.tick(); expect(off.view().wrong).toBe(''); await off.look(); expect(off.view().wrong).toContain('tomorrow')
  })
  it('says how much has arrived, only ever upward, and says so when it could not look', async () => {
    const seen: number[] = [], { u } = setup({ fetch: async (done) => { for (const p of [3.7, 3.9, 2, 50, 140]) { done(p); seen.push(u.view().done) } } }); await u.tick(); expect(seen).toEqual([3, 3, 3, 50, 100]); expect(u.view()).toMatchObject({ state: 'ready', missed: false })
    const off = setup({ look: async () => { throw new Error('offline') } }).u; await off.tick(); expect(off.view()).toMatchObject({ state: 'idle', missed: true, wrong: '' })
  })
  it('does nothing in a copy without a signature', async () => { const u = new Updates({ engine: null, auto: () => true, working: () => null, changed: () => {} }); u.start(1); await u.tick(); expect(u.view().on).toBe(false); expect(() => u.look()).toThrow('test copy'); const code = readFileSync('src/main/updater.ts', 'utf8'); expect(code).toContain('publisherName'); expect(code).toContain('autoInstallOnAppQuit: false') })
  it('writes notes and versions plainly', () => { expect(lines([{ note: 'One' }, { note: 'Two' }])).toEqual(['One', 'Two']); expect(lines(null)).toEqual([]); expect(['1.0.0-beta.1', '1.0.0-beta.2', '0.99.8', '1.0.0', '1.2.3'].map(versionName)).toEqual(['Version 1.00 Beta', 'Version 1.00 Beta 2', 'Version 0.99.8', 'Version 1.00', 'Version 1.2.3']) })
})

it('tells a file in use from a refusal', () => {
  for (const t of ["fatal: Unable to create 'C:/kb/.git/worktrees/x/index.lock': File exists.", "error: cannot lock ref 'refs/remotes/origin/main': Unable to create 'C:/kb/.git/refs/remotes/origin/main.lock': Permission denied", "error: could not write config file .git/config: Permission denied"]) expect(locked(t), t).toBe(true)
  for (const t of ['remote: Permission to acme/kb.git denied to casey.', 'fatal: unable to access: The requested URL returned error: 403', 'error: failed to push some refs']) expect(locked(t), t).toBe(false)
})
it('waits a moment for a file another program holds, and saves once', async () => {
  const g = (...a: string[]) => run('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...a]); await run('git', ['init', '--quiet', dir]); writeFileSync(join(dir, 'a.md'), 'x'); await g('add', 'a.md')
  const lock = join(dir, '.git', 'index.lock'); writeFileSync(lock, ''); setTimeout(() => rmSync(lock), 500); await g('commit', '--quiet', '-m', 'One'); expect((await g('rev-list', '--count', 'HEAD')).trim()).toBe('1')
  writeFileSync(lock, ''); await expect(g('commit', '--allow-empty', '--quiet', '-m', 'Two')).rejects.toThrow(); rmSync(lock); expect((await g('rev-list', '--count', 'HEAD')).trim()).toBe('1')
})
