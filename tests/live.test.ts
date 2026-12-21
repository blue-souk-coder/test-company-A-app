import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { Backend } from '../src/main/backend'
import type { Settings } from '../src/shared/types'
import { git, makeWorld } from './world'

let w: ReturnType<typeof makeWorld>, b: Backend, mine: string, theirs: string, told: number
beforeEach(() => {
  w = makeWorld(); mine = w.clone(); theirs = join(w.dir, 'teammate'); git(w.dir, 'clone', '--quiet', w.origin, theirs); told = 0
  b = new Backend({ dataDir: w.data, phoneDir: w.dir, every: 150, emit: () => { told++ }, openExternal: () => {}, secrets: { has: () => false, get: () => null, set: () => {}, remove: () => {} } })
  Object.assign(b.settings.value, { folder: mine, repo: 'test/kb', name: 'Casey Lane', initials: 'cl', github: '1+test-user', setupDone: true } satisfies Partial<Settings>); b.settings.save()
})
afterEach(() => { b.stop(); w.done() })
const save = (name: string) => { writeFileSync(join(theirs, name), 'new'); git(theirs, 'add', name); git(theirs, '-c', 'user.name=Jordan', '-c', 'user.email=j@example.invalid', 'commit', '-qm', name); git(theirs, 'push', '-q', 'origin', 'HEAD:main') }

it('brings in what a teammate saves by itself, one change after another', async () => {
  await b.start()
  for (const f of ['one.txt', 'two.txt']) { save(f); await expect.poll(() => existsSync(join(mine, f)), { timeout: 15_000 }).toBe(true) }
  expect(told).toBeGreaterThan(0)
}, 40_000)
it('leaves the folder alone when nothing is new, and when turned off', async () => {
  await b.refresh(); const before = b.sync.message
  await b.check(); expect(b.sync.message).toBe(before)
  await b.handle('update', { live: false }, 'mac'); save('later.txt'); await b.check(); expect(existsSync(join(mine, 'later.txt'))).toBe(false)
  await b.handle('update', { live: true }, 'mac'); await b.check(); expect(existsSync(join(mine, 'later.txt'))).toBe(true)
}, 30_000)
it('shrugs off one missed check, says so after two, and recovers', async () => {
  await b.refresh(); const url = git(mine, 'remote', 'get-url', 'origin')
  git(mine, 'remote', 'set-url', 'origin', join(w.dir, 'gone.git'))
  await b.check(); expect(b.sync.ok).toBe(true); await b.check(); expect(b.sync.ok).toBe(false)
  save('meanwhile.txt'); git(mine, 'remote', 'set-url', 'origin', url)
  await b.check(); expect(b.sync.ok).toBe(true); expect(existsSync(join(mine, 'meanwhile.txt'))).toBe(true)
}, 30_000)
it('never sends or overwrites work in progress', async () => {
  await b.refresh(); writeFileSync(join(mine, 'README.md'), 'my own unfinished edit'); const main = git(w.origin, 'rev-parse', 'main')
  await b.check(); expect(git(w.origin, 'rev-parse', 'main')).toBe(main); expect(git(w.origin, 'branch', '--list', 'kb/*')).toBe('')
  save('extra.txt'); await b.check(); expect(git(mine, 'diff', '--name-only')).toBe('README.md'); expect(existsSync(join(mine, 'extra.txt'))).toBe(false)
}, 30_000)
