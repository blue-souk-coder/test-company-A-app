import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { SignIn } from '../src/main/account'
import { equip, run, signIn } from '../src/main/exec'

/**
 * The programs that travel inside the app, for real, on a computer GitHub lends for a few minutes. Never on a person's own computer:
 * it writes a pretend sign-in into the place where the computer keeps them, to prove that ours leaves it alone.
 */
const here = !!process.env.GITHUB_ACTIONS && process.platform !== 'linux', token = process.env.TCA_REAL_TOKEN ?? '', WIN = process.platform === 'win32'
describe.runIf(here)('the programs inside the app', () => {
  let dir: string, kept: string | undefined; const vault = new Map<string, string>()
  const sign = () => new SignIn({ vault: { has: (n) => vault.has(n), get: (n) => vault.get(n) ?? null, set: (n, v) => void vault.set(n, v) }, dir, earlier: () => false })
  beforeAll(() => {
    kept = process.env.TCA_TEST_PATH; delete process.env.TCA_TEST_PATH; dir = mkdtempSync(join(tmpdir(), 'real-'))
    expect(equip(join(import.meta.dirname, `../native/tools/${WIN ? 'win' : 'mac'}-${process.arch}`)), 'the programs are in place').toBe(true)
  })
  afterAll(() => { signIn(null); if (kept) process.env.TCA_TEST_PATH = kept; rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }) })

  it('are ours, and not the ones this computer has', async () => {
    expect(await run('git', ['--version'])).toContain('2.56.1'); expect(await run('git', ['lfs', 'version'])).toContain('git-lfs/'); expect(await run('gh', ['--version'])).toContain('2.108.0')
    expect((await run('git', ['--exec-path'])).replace(/\\/g, '/')).toContain('native/tools/')
  })
  it('save, share, copy and open a second folder', async () => {
    const at = join(dir, 'one'), hub = join(dir, 'hub.git'), two = join(dir, 'two'), side = join(dir, 'side'), who = ['-c', 'user.name=Mina', '-c', 'user.email=mina@example.invalid']
    await run('git', ['init', '--quiet', '--bare', '--initial-branch', 'main', hub]); await run('git', ['init', '--quiet', '--initial-branch', 'main', at]); mkdirSync(join(at, 'caf\u00e9 notes')); writeFileSync(join(at, 'caf\u00e9 notes', 'a file.md'), 'Hello\n')
    await run('git', ['add', '-A'], { cwd: at }); await run('git', [...who, 'commit', '--quiet', '-m', 'First'], { cwd: at }); await run('git', ['push', '--quiet', hub, 'main'], { cwd: at }); await run('git', ['clone', '--quiet', hub, two])
    expect(readFileSync(join(two, 'caf\u00e9 notes', 'a file.md'), 'utf8'), 'line endings stay as they were').toBe('Hello\n')
    await run('git', ['worktree', 'add', '--quiet', '-b', 'kb/draft', side], { cwd: two }); expect(readdirSync(side)).toContain('caf\u00e9 notes')
  }, 60_000)
  it('sign in without touching the sign-in that is already there', async () => {
    expect(token, 'GitHub lent a sign-in').not.toBe('')
    const theirs = WIN ? join(process.env.APPDATA!, 'GitHub CLI') : join(homedir(), '.config/gh'), NAME = 'gh:github.com', plant = (user: string, word: string) => WIN ? execFileSync('cmdkey', [`/generic:${NAME}:${user}`, `/user:${user || 'none'}`, `/pass:${word}`]) : execFileSync('/usr/bin/security', ['add-generic-password', '-U', '-s', NAME, '-a', user, '-w', word])
    mkdirSync(theirs, { recursive: true }); writeFileSync(join(theirs, 'hosts.yml'), 'github.com:\n    git_protocol: https\n    users:\n        someone-else:\n    user: someone-else\n')
    // As GitHub's command leaves it: once for the person, and once for whoever is signed in now
    plant('someone-else', 'a-pretend-sign-in'); plant('', 'a-pretend-sign-in')
    {
      const have = () => run('gh', ['auth', 'token', '--hostname', 'github.com'], { plain: true }), before = await have(); expect(before.trim().length).toBeGreaterThan(5)
      await sign().begin(() => {}, ['--with-token'], token)
      expect(vault.get('github-sign-in') === token, 'the app has its own').toBe(true); expect(await have() === before, 'theirs is as it was').toBe(true)
      expect(readdirSync(dir).filter((f) => f.startsWith('sign-in-')), 'nothing is left behind').toEqual([])
      expect(readFileSync(join(theirs, 'hosts.yml'), 'utf8')).toContain('user: someone-else')
      // And with it, both programs reach GitHub
      const repo = process.env.GITHUB_REPOSITORY!; expect(await run('git', ['ls-remote', '--heads', `https://github.com/${repo}`], { cwd: dir })).toContain('refs/heads/main'); expect(JSON.parse(await run('gh', ['api', `repos/${repo}`])).full_name).toBe(repo)
    }
  }, 90_000)
})
