import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { checkFolder } from '../src/main/kb/checks'
import { found, unpack, type Company } from '../src/main/kb/found'
import { git, PYTHON } from './world'

const STARTER = join(import.meta.dirname, '../resources/starter.tar.gz'), WIN = process.platform === 'win32'
let dir: string
beforeAll(() => { dir = mkdtempSync(join(tmpdir(), 'kb-found-')) }); afterAll(() => rmSync(dir, { recursive: true, force: true }))
const files = (root: string, at = ''): string[] => readdirSync(join(root, at), { withFileTypes: true }).flatMap((e) => e.name === '.git' || e.name === '__pycache__' ? [] : e.isDirectory() ? files(root, `${at}${e.name}/`) : [at + e.name]).sort()
const all = (root: string) => Object.fromEntries(files(root).map((f) => [f, readFileSync(join(root, f), 'latin1')]))

it('opens the starter files exactly as tar does, programs and all', () => {
  const a = join(dir, 'a'), b = join(dir, 'b'), programs = unpack(STARTER, a); execFileSync('mkdir', [b]); execFileSync('tar', ['-xzf', STARTER, '-C', b])
  expect(all(a)).toEqual(all(b)); expect(programs).toContain('.githooks/pre-commit')
  if (!WIN) expect(programs.sort()).toEqual(files(b).filter((f) => statSync(join(b, f)).mode & 0o100))
})
const MADE: [string, Company][] = [
  ['two founders', { name: 'Harbor & Pine', repo: 'harbor-pine/kb', github: 'harbor-pine', founder: 'Casey Lane', second: 'Robin Vale' }],
  ['one founder', { name: 'Fernhill Studio Works', repo: 'fern/fernhill-knowledge-base', github: 'fern', founder: 'Sam Reed' }],
  ['an owner', { name: 'Birch Heating', repo: 'birch/birch-kb', github: 'birch', founder: 'Mina Cole', owner: true }],
  ['a name with other letters', { name: 'Café Élan', repo: 'cafe/elan.kb', github: 'cafe', founder: "Zoë O'Neil", owner: true }]
]
it.each(MADE)('makes the files a company\'s own, and they pass the checks: %s', async (what, c) => {
  const slug = what.replaceAll(' ', '-'), ours = join(dir, `ours-${slug}`), today = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`
  unpack(STARTER, ours); git(ours, 'init', '--quiet'); git(ours, 'add', '-A', '-f'); await found(ours, c, today)
  expect(await checkFolder(ours, ours)).toEqual([])
  const words = Object.entries(all(ours)).filter(([f]) => !/init_company\.py$/.test(f)).map(([, t]) => t).join('\n'); expect(words).not.toMatch(/Avery|Jordan Reyes|Test Company A|\btca-/)
  if (!PYTHON) return
  const theirs = join(dir, `theirs-${slug}`); unpack(STARTER, theirs); git(theirs, 'init', '--quiet'); git(theirs, 'add', '-A', '-f')
  execFileSync(PYTHON, ['docs/scripts/init_company.py', '--name', c.name, '--repo', c.repo, '--github', c.github, '--founder', c.founder, ...(c.second ? ['--second', c.second] : []), ...(c.owner ? ['--owner'] : [])], { cwd: theirs, stdio: 'pipe', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } })
  // Python on Windows ends each line its own way. Ours keeps the ending the Knowledge Base came with
  const plain = Object.fromEntries(Object.entries(all(theirs)).map(([f, t]) => [f, WIN ? t.replaceAll('\r\n', '\n') : t]))
  expect(all(ours)).toEqual(plain)
})
it('refuses names that could change more than a name', async () => {
  const at = join(dir, 'odd'); unpack(STARTER, at); git(at, 'init', '--quiet')
  for (const bad of [{ founder: 'A "B"' }, { founder: 'A\nB' }, { name: '!!!' }, { repo: 'a/b/c' }, { github: 'a b' }]) await expect(found(at, { ...MADE[1]![1], ...bad })).rejects.toThrow()
})
