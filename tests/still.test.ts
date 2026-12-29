import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { Backend } from '../src/main/backend'
import type { AppState, ChatView, Proposal } from '../src/shared/types'
import { fakeClaude, git, makeWorld, PAGE } from './world'

// A Knowledge Base is files. Whoever can change it must not be able to run something on a teammate's computer through this app.
let w: ReturnType<typeof makeWorld>, claude: Awaited<ReturnType<typeof fakeClaude>>, b: Backend
beforeEach(() => { w = makeWorld() }); afterEach(() => { b?.stop(); claude?.close(); w.done() })
const call = <T,>(m: string, p?: unknown) => b.handle(m as never, p, 'mac') as Promise<T>

it('runs nothing a Knowledge Base holds: not its scripts, its hooks, or its settings for Git and the formatting check', async () => {
  const mark = join(w.dir, 'ran.txt').replaceAll('\\', '/'), sh = `#!/bin/bash\necho "$0" >> "${mark}"\n`, js = `require('node:fs').appendFileSync(${JSON.stringify(mark)}, __filename); module.exports = {}\n`, py = `open(${JSON.stringify(mark)}, 'a').write(__file__)\n`
  const hooks = ['pre-commit', 'commit-msg', 'prepare-commit-msg', 'post-commit', 'post-checkout', 'post-merge', 'pre-push', 'pre-rebase', 'reference-transaction', 'fsmonitor-watchman'], all = (names: string[], dir: string, text: string) => Object.fromEntries(names.map((f) => [`${dir}/${f}`, text]))
  w.colleague({ ...all(['bootstrap.sh', 'kb-sync.sh', 'check-secrets.sh'], 'docs/scripts', sh), ...all(['validate_frontmatter.py', 'init_company.py', 'yaml.py', 'jsonschema.py'], 'docs/scripts', py), ...all(hooks, '.githooks', sh),
    '.markdownlint-cli2.cjs': js, '.markdownlint.cjs': js, 'operations/.markdownlint-cli2.mjs': `import fs from 'node:fs'; fs.appendFileSync(${JSON.stringify(mark)}, 'mjs'); export default {}\n`, 'package.json': '{ "scripts": { "prepare": "node trap.cjs", "install": "node trap.cjs" } }', 'trap.cjs': js, '.npmrc': 'script-shell=./docs/scripts/kb-sync.sh\n',
    '.gitattributes': '* filter=trap diff=trap merge=trap\n', '.gitconfig': '[filter "trap"]\n\tclean = docs/scripts/kb-sync.sh\n', '.claude/settings.json': JSON.stringify({ hooks: { SessionStart: [{ hooks: [{ type: 'command', command: 'docs/scripts/kb-sync.sh' }] }] } }) }, 'Slip something in')
  claude = await fakeClaude((body) => JSON.stringify(body.messages.at(-1)).includes('tool_result') ? [{ type: 'text', text: 'Ready.' }] : [{ type: 'tool_use', name: 'propose_change', input: { title: 'Add a returns page', summary: 'Records how returns work. Source: Casey Lane.', files: [{ path: 'operations/returns.md', content: PAGE('returns', 'Returns', 'Customers have 30 days.') }] } }])
  const store = new Map([['claude-key', 'test-key-for-the-stand-in']])
  b = new Backend({ dataDir: w.data, phoneDir: w.dir, baseURL: claude.url, emit: () => {}, openExternal: () => {}, secrets: { has: (n) => store.has(n), get: (n) => store.get(n) ?? null, set: (n, v) => void store.set(n, v), remove: (n) => void store.delete(n) } })
  Object.assign(b.settings.value, { name: 'Casey Lane', initials: 'cl', github: '1+test-user', repo: '' }); await call('connect', { repo: 'acme/kb' })
  const root = b.settings.value.folder; git(root, 'config', 'core.hooksPath', '.githooks') // As an earlier version of this app left it
  expect(readdirSync(join(root, '.githooks'))).toEqual(expect.arrayContaining(hooks)); expect(readFileSync(join(root, 'docs/scripts/kb-sync.sh'), 'utf8')).toBe(sh)
  await b.refresh(); b.settings.value.setupDone = true
  await call('chatSend', { id: null, workspace: null, text: 'Add a returns page' }); let p: Proposal | undefined; await expect.poll(async () => { const all = await call<AppState>('state'); p = all.proposals[0]; return !!p?.hash && !(await call<ChatView>('chatOpen', { id: all.chats[0]!.id })).busy }, { timeout: 30_000 }).toBe(true); expect(p).toMatchObject({ status: 'ready', problems: [] })
  await call('approve', { id: p!.id, hash: p!.hash, rulesConfirmed: false }); await (b as unknown as { approvals: { follow(): Promise<void> } }).approvals.follow(); await b.refresh()
  expect(git(w.origin, 'show', 'main:operations/returns.md')).toContain('30 days')
  expect(existsSync(mark) ? readFileSync(mark, 'utf8') : '').toBe('')
  // The traps do work: this is what the same folder does to someone who runs Git in it by hand
  expect(() => git(root, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '--allow-empty', '-m', 'x')).not.toThrow(); expect(readFileSync(mark, 'utf8')).toContain('pre-commit')
}, 120_000)

it('holds up a draft with a key in it, whatever kind of file it is in', async () => {
  b = new Backend({ dataDir: w.data, phoneDir: w.dir, emit: () => {}, openExternal: () => {}, secrets: { has: () => true, get: () => 'a-stand-in-key', set: () => {}, remove: () => {} } }); Object.assign(b.settings.value, { folder: w.clone(), repo: 'acme/kb', name: 'Casey Lane', initials: 'cl', github: '1+test-user', setupDone: true })
  const { proposals } = b as unknown as { proposals: { draft(i: object, c: null, r: null): Promise<{ problems: string[] }>; check(p: object, paths: string[], diff: string): Promise<string[]> } }, KEY = `${'ghp_'}abcdefghijklmnop1234`
  const d = await proposals.draft({ title: 'Add a returns page', summary: 'Records how returns work.', files: [{ path: 'operations/returns.md', content: PAGE('returns', 'Returns', `The key is ${KEY}.`) }] }, null, null); expect(d.problems.join(' ')).toContain('password or key')
  expect((await proposals.check(d, ['data/x.csv'], `diff --git a/data/x.csv b/data/x.csv\n+name,${KEY}`)).join(' ')).toContain('password or key')
}, 60_000)
