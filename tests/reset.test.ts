import { unzipSync } from 'fflate'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { bringAlong } from '../src/main/moved'
import { agree, backup, finish, look, OURS, unsent } from '../src/main/reset'
import { PHONE_METHODS } from '../src/shared/types'
import { git, makeWorld } from './world'

// Starting again on one computer. The app may remove what it wrote in its own folder, and nothing else in the world.
let top: string, dir: string, home: string
const put = (at: string, body = 'x') => { mkdirSync(join(at, '..'), { recursive: true }); writeFileSync(at, body) }
const WIN = process.platform === 'win32'
beforeEach(() => {
  top = realpathSync(mkdtempSync(join(tmpdir(), 'reset-'))); dir = join(top, 'data'); home = join(top, 'home', 'kb')
  for (const f of OURS) if (f.endsWith('.json')) put(join(dir, f), '{}'); else put(join(dir, f, 'inside', 'a.txt'))
  for (const f of ['claude-key.enc', 'chat-key.enc', 'connection-1a2b.enc', 'settings.json.tmp', 'team.json.unreadable', 'sign-in-Ab12/hosts.yml', 'Local Storage/leveldb/1.log', 'Cookies', 'Preferences']) put(join(dir, f))
  put(join(dir, 'Local State'), 'lock'); mkdirSync(home, { recursive: true })
  put(join(dir, 'settings.json'), JSON.stringify({ name: 'Casey Lane', folder: join(home, 'fernhill'), path: { kind: 'member' } })); put(join(dir, 'proposals.json'), JSON.stringify([{ id: 'a', title: 'Returns: 30 days', status: 'ready', dir: join(dir, 'drafts', 'a'), files: [{ path: 'operations/returns.md' }, { path: '../../../../outside.txt' }] }, { id: 'b', title: 'Old', status: 'saved', dir: '', files: [] }]))
  put(join(dir, 'drafts', 'a', 'operations', 'returns.md'), '# Returns'); put(join(dir, 'team.json'), JSON.stringify({ waiting: [{ id: '1', text: 'See you at nine' }], read: {} })); put(join(dir, 'workspaces.json'), JSON.stringify({ list: [{}, {}] })); put(join(dir, 'connections.json'), JSON.stringify([{ id: 'c', name: 'Birch Bank', kind: 'custom', base: 'https://x.example/?key=hush-hush', by: 'Nadia Osei' }]))
  put(join(dir, 'chats', 'one.json'), JSON.stringify({ id: 'one', title: 'What do we owe?', updatedAt: '2026-12-01T10:00:00Z', items: [{ type: 'user', text: 'What do we owe?' }, { type: 'assistant', text: 'Nothing today.' }] }))
})
afterEach(() => rmSync(top, { recursive: true, force: true }))

/** Files that look tempting, in every place a careless reset might reach. */
const decoys = () => {
  const all = [join(dir, 'my notes.txt'), join(dir, 'chats of mine', 'a.json'), join(dir, 'settings.json.backup'), join(top, 'settings.json'), join(top, 'home', 'Documents', 'chats', 'a.json'), join(top, 'home', 'team.json'), join(top, 'data 2', 'settings.json'), join(top, 'home', 'Test Company A', 'settings.json'), join(top, 'linked', 'keep.txt'), join(home, 'fernhill', 'README.md')]
  for (const f of all) put(f, `keep ${f}`)
  return () => { for (const f of all) expect(readFileSync(f, 'utf8'), f).toBe(`keep ${f}`) }
}

describe('starting again', () => {
  it('knows every file the app writes', () => {
    const known = new Set<string>([...OURS, 'reset.json']), code = [...readdirSync('src/main'), ...readdirSync('src/main/kb').map((f) => `kb/${f}`)].filter((f) => f.endsWith('.ts')).map((f) => readFileSync(`src/main/${f}`, 'utf8')).join('\n')
    // Only used in tests, or made outside this folder
    const apart = new Set(['firewall', 'listen', 'mail.txt', 'page.html', 'restarted', 'update.json', 'git', 'gh', '.markdownlint-cli2.jsonc', 'sign-in-'])
    const seen = [...code.matchAll(/join\((?:o\.|this\.o\.|d\.|this\.d\.|this\.)?(?:dataDir|dir), '([^'/]+)'/g)].map((m) => m[1]!); expect(seen.length).toBeGreaterThan(20)
    expect([...new Set(seen)].filter((f) => !known.has(f) && !apart.has(f))).toEqual([])
  })

  it('removes what the app wrote and leaves every other file alone', () => {
    const safe = decoys(); rmSync(join(dir, 'made'), { recursive: true }); symlinkSync(join(top, 'linked'), join(dir, 'made'), 'junction')
    expect(finish(dir)).toBe('none'); expect(existsSync(join(dir, 'settings.json'))).toBe(true)
    expect(() => agree(dir, 'reset')).toThrow('Type RESET first'); expect(finish(dir)).toBe('none')
    agree(dir, 'RESET'); expect(existsSync(join(dir, 'settings.json'))).toBe(true); expect(finish(dir)).toBe('done')
    safe(); expect(readdirSync(dir).sort()).toEqual(['Local State', 'chats of mine', 'my notes.txt', 'settings.json.backup', 'started-again'])
    // The next start is an ordinary one, and nothing from an older version of the app comes back
    put(join(dir, 'settings.json'), 'new'); expect(finish(dir)).toBe('none'); expect(readFileSync(join(dir, 'settings.json'), 'utf8')).toBe('new'); rmSync(join(dir, 'settings.json')); expect(bringAlong(join(top, 'home', 'Test Company A'), dir)).toBe(false); expect(existsSync(join(dir, 'settings.json'))).toBe(false)
  })

  it.skipIf(WIN || process.getuid?.() === 0)('tries again next time when something would not go', async () => {
    const { chmodSync } = await import('node:fs'); agree(dir, 'RESET'); chmodSync(join(dir, 'tables', 'inside'), 0o500)
    try { expect(finish(dir)).toBe('stuck'); expect(existsSync(join(dir, 'reset.json'))).toBe(true) } finally { chmodSync(join(dir, 'tables', 'inside'), 0o700) }
    expect(finish(dir)).toBe('done'); expect(existsSync(join(dir, 'tables'))).toBe(false)
  })

  it('says exactly what goes, without changing anything', async () => {
    const was = readdirSync(dir), v = await look(dir, home, null); expect(readdirSync(dir)).toEqual(was)
    for (const g of ['1 chat', '1 draft nobody approved yet: Returns: 30 days', '1 team message not sent yet', '2 workspaces of your own', '1 connection, with its key']) expect(v.goes).toContain(g)
    expect(v.lost[0]).toContain('Private messages'); expect(v.shares).toBe(true); expect(v.busy).toBe(''); expect(v.copy).toBeNull()
    expect((await look(dir, home, 'A commit is on its way.')).busy).toBe('A commit is on its way.')
    const empty = join(top, 'empty'); mkdirSync(empty); expect((await look(empty, home, null)).goes).toEqual(['Your settings and how everything looks'])
  })

  it('makes a copy a person can read, with no keys in it', async () => {
    put(join(top, 'outside.txt'), 'not yours'); const z = unzipSync(await backup(dir, [{ where: 'Message to Sunday, not sent', text: 'Half a thought' }])), names = Object.keys(z), text = (n: string) => Buffer.from(z[n]!).toString()
    expect(text('Chats/2026-12-01 What do we owe.md')).toContain('Nothing today.'); expect(text('Drafts/Returns 30 days/operations/returns.md')).toBe('# Returns'); expect(text('Words not sent.txt')).toContain('Half a thought'); expect(text('Words not sent.txt')).toContain('See you at nine'); expect(names).toContain('Settings/settings.json'); expect(text('Settings/Connections.txt')).toBe('Birch Bank')
    expect(names.filter((n) => /\.enc|phones|chat-key|outside|\.\./.test(n))).toEqual([]); expect(names.map(text).join()).not.toMatch(/hush-hush|not yours/)
  })

  it('never offers to remove a Knowledge Base with work that is only here', async () => {
    const w = makeWorld(), root = w.clone(), drafts = join(w.dir, 'drafts'), why = () => unsent(root, drafts)
    try {
      expect(await why()).toBe(''); writeFileSync(join(root, '.DS_Store'), 'x'); expect(await why()).toBe('')
      writeFileSync(join(root, 'new.md'), 'x'); expect(await why()).toContain('A file in it is only on this'); rmSync(join(root, 'new.md'))
      writeFileSync(join(root, '.git', 'info', 'exclude'), 'private/\n'); put(join(root, 'private', 'a.txt')); expect(await why()).toContain('only on this'); rmSync(join(root, 'private'), { recursive: true })
      const me = ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid'] as const, was = readFileSync(join(root, 'README.md'), 'utf8')
      writeFileSync(join(root, 'README.md'), 'mine'); git(root, ...me, 'stash'); expect(await why()).toContain('set aside'); git(root, 'stash', 'drop'); expect(readFileSync(join(root, 'README.md'), 'utf8')).toBe(was)
      git(root, 'switch', '-qc', 'idea'); git(root, ...me, 'commit', '--no-verify', '--allow-empty', '-qm', 'mine'); git(root, 'switch', '-q', 'main'); expect(await why()).toContain('never sent'); git(root, 'branch', '-D', 'idea'); expect(await why()).toBe('')
      git(root, 'worktree', 'add', '-q', '--detach', join(drafts, 'a'), 'main'); expect(await why(), 'a draft of the app\u2019s own is not somebody else').toBe('')
      git(root, 'worktree', 'add', '-q', '--detach', join(w.dir, 'elsewhere'), 'main'); expect(await why()).toContain('Another folder')
      expect(await unsent(join(w.dir, 'nothing here'), drafts)).toContain('could not make sure'); mkdirSync(join(w.dir, 'plain')); expect(await unsent(join(w.dir, 'plain'), drafts)).toContain('not a folder this app made')
      // A folder somebody chose themselves is never offered, only one in the place where the app makes them
      put(join(dir, 'settings.json'), JSON.stringify({ folder: root })); expect((await look(dir, home, null)).copy).toBeNull(); expect((await look(dir, join(root, '..'), null)).copy?.why).toContain('Another folder')
    } finally { w.done() }
  })

  it('cannot be asked for by the model or the phone, and never talks to GitHub', () => {
    expect(PHONE_METHODS.filter((m) => /^reset/.test(m))).toEqual([]); expect(readFileSync('src/main/chats.ts', 'utf8')).not.toMatch(/\.\/reset'/)
    const code = readFileSync('src/main/reset.ts', 'utf8'); expect(code).not.toMatch(/fetch\(|run\('gh'|'(push|commit|merge|reset|clean|checkout|branch)'/); expect([...code.matchAll(/git\('([\w-]+)'/g)].map((m) => m[1]).sort()).toEqual(['log', 'remote', 'stash', 'status', 'worktree'])
    expect(statSync('src/main/reset.ts').isFile()).toBe(true)
  })
})
