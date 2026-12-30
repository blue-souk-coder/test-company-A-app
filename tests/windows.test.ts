import { parse } from '@babel/parser'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, sep } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { fits, held, passOver, refusal, unfit } from '../src/main/kb/names'
import { Setup } from '../src/main/setup'
import { exact, forward, syncNow } from '../src/main/kb/refresh'
import { writablePath } from '../src/main/kb/paths'
import { git, makeWorld } from './world'

/** What a Windows computer, or a Mac beside one, does differently with files. */
const WIN = process.platform === 'win32', FOLDS = process.platform !== 'linux'
let w: ReturnType<typeof makeWorld>; beforeEach(() => { w = makeWorld({ shared: false }) }); afterEach(() => w.done())
/** Puts files on GitHub that this computer may not be able to hold, without ever writing them here. */
function remote(files: Record<string, string>) {
  const at = join(w.dir, 'far'); rmSync(at, { recursive: true, force: true }); git(w.dir, 'clone', '--quiet', '--no-checkout', w.origin, at); git(at, 'config', 'core.protectNTFS', 'false'); git(at, 'config', 'core.ignorecase', 'false'); git(at, 'read-tree', 'HEAD')
  for (const [p, text] of Object.entries(files)) { writeFileSync(join(w.dir, 'blob'), text); git(at, 'update-index', '--add', '--cacheinfo', `100644,${git(at, 'hash-object', '-w', join(w.dir, 'blob')).trim()},${p}`) }
  git(at, '-c', 'user.name=Sam Reed', '-c', 'user.email=s@example.invalid', 'commit', '--quiet', '--no-verify', '-m', 'From another computer'); git(at, 'push', '--quiet', 'origin', 'HEAD:main')
}
const settings: Record<string, unknown> = {}, lines: { id: string; state: string; label: string; detail?: string }[] = []
const connect = async () => { lines.length = 0; const s = new Setup((e) => { if (e.type === 'step') lines.push(e.line) }, () => settings as never, (p) => Object.assign(settings, p)); await s.connect('acme/knowledge-base'); return settings.folder as string }

it('knows which names Windows cannot hold', () => {
  for (const p of ['notes/a:b.md', 'CON.md', 'finance/aux', 'com1.txt', 'what?.md', 'a|b.md', 'ends.', 'ends ', 'x/ends /y.md', 'back\\slash.md', '.git ', 'x/GIT~1/config', 'lpt9.a.b', `${'x'.repeat(256)}.md`]) expect(fits(p), p).toBe(false)
  for (const p of ['notes/ab.md', 'console.md', 'company.md', '.github/a.yml', 'Jos\u00e9 N\u00fa\u00f1ez.md', 'a b (1).md', 'com10.txt', '.gitignore', "it's #1 & more.md"]) expect(fits(p), p).toBe(true)
  expect(unfit(['Notes.md', 'a:b.md', 'notes.md', 'caf\u00e9.md', 'cafe\u0301.md'], true)).toEqual(['a:b.md', 'notes.md', 'cafe\u0301.md']); expect(unfit(['Notes.md', 'a:b.md', 'notes.md'], false)).toEqual(['notes.md'])
})
it('refuses a new file that would break a teammate, on every computer', () => {
  const root = w.clone(); writeFileSync(join(root, 'operations/Old tools.md'), 'x'); if (!WIN) writeFileSync(join(root, 'operations/why?.md'), 'x')
  for (const p of ['operations/what?.md', 'operations/con.md', 'operations/a. /b.md']) expect(() => writablePath(root, p), p).toThrow('not a name every computer can hold')
  expect(() => writablePath(root, 'operations/old tools.md')).toThrow('There is already "Old tools.md" here'); expect(() => writablePath(root, 'Operations/new.md')).toThrow('There is already "operations" here')
  expect(refusal(root, 'operations/Old tools.md')).toBe(''); expect(refusal(root, 'operations/new/deep/file.md')).toBe(''); if (!WIN) expect(refusal(root, 'operations/why?.md')).toBe('')
  expect(() => writablePath(root, `operations/${'long '.repeat(45)}name.md`)).toThrow('too long')
})
it('opens a Knowledge Base with names this computer cannot hold, and nothing looks changed', async () => {
  remote({ 'operations/Prices.md': 'one', 'operations/prices.md': 'two', 'operations/what: now?.md': 'three', 'finance/aux.md': 'four', 'operations/[a]*!.md': 'five', 'operations/plain.md': 'six' })
  const root = await connect(), left = WIN ? 4 : FOLDS ? 1 : 0; expect(git(root, 'status', '--porcelain')).toBe(''); expect(readFileSync(join(root, 'operations/plain.md'), 'utf8')).toBe('six')
  expect(lines.some((l) => l.id === 'names')).toBe(left > 0); if (FOLDS) { expect(readFileSync(join(root, 'operations/Prices.md'), 'utf8')).toBe('one'); expect(git(root, 'ls-files', '-v', 'operations').split('\n').filter((l) => l.startsWith('S')).length).toBe(WIN ? 3 : 1) }
  // More of them arrive later, among good ones
  remote({ 'operations/nul.md': 'seven', 'operations/PLAIN.md': 'eight', 'operations/later.md': 'nine' }); const s = await syncNow(root)
  expect(s.ok, s.message).toBe(true); expect(s.left?.length ?? 0).toBe(WIN ? 6 : FOLDS ? 2 : 0); expect(readFileSync(join(root, 'operations/later.md'), 'utf8')).toBe('nine'); expect(git(root, 'status', '--porcelain')).toBe('')
  // A draft is a folder of its own, and saving from it must not take away what was passed over
  const draft = join(w.dir, 'draft'); git(root, 'worktree', 'add', '--quiet', '-b', 'kb/try', draft, 'origin/main'); writeFileSync(join(draft, 'operations/new.md'), 'ten'); git(draft, 'add', '-A'); expect(git(draft, 'diff', '--cached', '--name-status', 'HEAD').trim()).toBe('A\toperations/new.md')
}, WIN ? 240_000 : 60_000)
it('comes back to a first copy that was cut off', async () => {
  const at = join(w.home, 'knowledge-base'); git(w.dir, 'clone', '--quiet', '--no-checkout', w.origin, at); const root = await connect()
  expect(existsSync(join(root, 'AGENTS.md'))).toBe(true); expect(git(root, 'status', '--porcelain')).toBe('')
})
it('finishes an update that was cut off halfway, and never touches work that is somebody\u2019s own', async () => {
  const root = w.clone(), before = git(root, 'rev-parse', 'HEAD'); w.colleague({ 'operations/one.md': 'one', 'operations/two.md': 'two', 'README.md': 'new readme' }, 'x', 'From a colleague'); git(root, 'fetch', '--quiet')
  // As it lies after the power went: two files already new, one not, and Git still at the old version
  writeFileSync(join(root, 'README.md'), 'new readme'); writeFileSync(join(root, 'operations/one.md'), 'one'); expect((await syncNow(root)).ok).toBe(true)
  expect(git(root, 'rev-parse', 'HEAD')).not.toBe(before); expect(readFileSync(join(root, 'operations/two.md'), 'utf8')).toBe('two'); expect(git(root, 'status', '--porcelain')).toBe(''); await exact(root)
  w.colleague({ 'operations/three.md': 'three', 'README.md': 'newer readme' }, 'x', 'From a colleague'); writeFileSync(join(root, 'README.md'), 'my own words'); const s = await syncNow(root)
  expect(s.ok).toBe(false); expect(readFileSync(join(root, 'README.md'), 'utf8')).toBe('my own words'); expect(git(root, 'diff', '--cached', '--name-only')).toBe('')
})
it('keeps the line endings a file came with', async () => {
  w.colleague({ 'operations/typed.md': 'first\r\nsecond\r\n' }, 'x', 'From a colleague'); const root = w.clone(); expect(readFileSync(join(root, 'operations/typed.md'), 'utf8')).toBe('first\r\nsecond\r\n'); expect(git(root, 'status', '--porcelain')).toBe('')
})
it('works from a folder with spaces and accents in its name', async () => {
  const home = join(w.dir, 'Jos\u00e9 N\u00fa\u00f1ez \u5f20'); mkdirSync(home); const was = process.env.TCA_TEST_HOME; process.env.TCA_TEST_HOME = home
  try { const root = await connect(); expect(root.startsWith(home)).toBe(true); w.colleague('operations/caf\u00e9 n\u00ba 1.md', 'hello'); expect((await syncNow(root)).ok).toBe(true); expect(readFileSync(join(root, 'operations/caf\u00e9 n\u00ba 1.md'), 'utf8')).toBe('hello'); expect(git(root, 'status', '--porcelain')).toBe('') } finally { process.env.TCA_TEST_HOME = was }
})
it('holds a file with a very long place', async () => {
  const long = `operations/${Array.from({ length: 6 }, (_, i) => `${'folder'.repeat(6)}${i}`).join('/')}/end.md`; remote({ [long]: 'deep' }); const root = await connect(); expect(readFileSync(join(root, long), 'utf8')).toBe('deep'); expect(git(root, '-c', 'core.longpaths=true', 'status', '--porcelain')).toBe('')
})
it.runIf(WIN)('says which file is open in another program, changes nothing, and carries on once it is closed', async () => {
  const root = w.clone(); w.colleague({ 'README.md': 'new readme', 'AGENTS.md': 'new rules', 'operations/fresh.md': 'x' }, 'x', 'From a colleague'); const at = join(root, 'README.md'), before = readFileSync(at, 'utf8'), head = git(root, 'rev-parse', 'HEAD')
  const other = spawn('powershell', ['-NoProfile', '-Command', `$f=[IO.File]::Open('${at}','Open','Read','Read'); 'held'; [Console]::In.ReadLine(); $f.Close(); 'let go'`]); await new Promise<void>((ok) => other.stdout.on('data', (d) => { if (String(d).includes('held')) ok() }))
  expect(held(root, ['README.md', 'AGENTS.md', 'gone.md'])).toEqual(['README.md']); const s = await syncNow(root); expect(s).toMatchObject({ ok: false, message: 'README.md is open in another program. Close it there, then try again.' })
  expect(readFileSync(at, 'utf8')).toBe(before); expect(git(root, 'rev-parse', 'HEAD')).toBe(head); expect(git(root, 'status', '--porcelain')).toBe('')
  other.stdin.write('\n'); await new Promise((ok) => other.on('close', ok)); expect((await syncNow(root)).ok).toBe(true); expect(readFileSync(at, 'utf8')).toBe('new readme')
}, WIN ? 240_000 : 60_000)
it('never says Mac or Keychain where a Windows computer would show it', () => {
  const src = join(import.meta.dirname, '../src'), wrong: string[] = []
  // The iPhone goes with a Mac for now, so what only a phone or its settings show may say so. The listening helper runs on a Mac alone
  const ONLY = ['shared/computer.ts', 'main/listen.ts', 'main/phone.ts', 'main/secrets.ts', 'renderer/src/PhoneShell.tsx', 'renderer/src/client.ts'], FOR_PHONES = /iPhone|on the Mac first|ready on your Mac|only be made on the Mac|^On your Mac$|Your Mac is holding|If your Mac is asking|once your Mac lets|Mac is not on a network|as this Mac\.|Checking your Mac|Your Mac needs to be awake with this app open\. Your Claude|in Settings on your Mac first|turned into words on this Mac|Otherwise your Mac forgets/
  for (const f of readdirSync(src, { recursive: true }).map((x) => String(x).split(sep).join('/')).filter((x) => /\.tsx?$/.test(x) && !ONLY.includes(x))) {
    const look = (n: unknown): void => { if (!n || typeof n !== 'object') return; if (Array.isArray(n)) return n.forEach(look); const x = n as { type?: string; value?: unknown }, t = x.type === 'StringLiteral' || x.type === 'JSXText' ? String(x.value) : x.type === 'TemplateElement' ? (x.value as { cooked: string }).cooked : ''; if (/\bMac\b|Keychain|\bFinder\b/.test(t) && !FOR_PHONES.test(t.trim())) wrong.push(`${f}: ${t.trim().slice(0, 90)}`); for (const [k, v] of Object.entries(n)) if (k !== 'loc') look(v) }
    look(parse(readFileSync(join(src, f), 'utf8'), { sourceType: 'module', plugins: f.endsWith('x') ? ['typescript', 'jsx'] : ['typescript'] }).program)
  }
  expect(wrong).toEqual([])
})
