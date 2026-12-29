import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { Backend } from '../src/main/backend'
import { run, say, CommandError } from '../src/main/exec'
import { PHONE_METHODS, type AppState, type ChatView } from '../src/shared/types'
import { fakeClaude, git, makeWorld, PAGE } from './world'

let w: ReturnType<typeof makeWorld>, claude: Awaited<ReturnType<typeof fakeClaude>>, b: Backend
const call = <T>(m: string, p?: unknown) => b.handle(m as never, p, 'mac') as Promise<T>, state = () => call<AppState>('state')
const open = () => writeFileSync(join(w.dir, 'public'), ''), isOpen = () => existsSync(join(w.dir, 'public')), sent = () => git(w.origin, 'branch', '--list', 'kb/*')
beforeEach(async () => {
  w = makeWorld(); claude = await fakeClaude((body) => JSON.stringify(body.messages.at(-1)).includes('tool_result') ? [{ type: 'text', text: 'Ready.' }] : [{ type: 'tool_use', name: 'propose_change', input: { title: 'Add a returns page', summary: 'How returns work. Source: Casey Lane.', files: [{ path: 'operations/returns.md', content: PAGE('returns', 'Returns', 'Customers have 30 days.') }] } }])
  b = new Backend({ dataDir: w.data, phoneDir: w.dir, baseURL: claude.url, emit: () => {}, openExternal: () => {}, secrets: { has: () => true, get: () => 'stand-in', set: () => {}, remove: () => {} } })
  Object.assign(b.settings.value, { folder: w.clone(), repo: 'test/kb', name: 'Casey Lane', initials: 'cl', github: '1+test-user', setupDone: true })
})
afterEach(() => { b.stop(); claude.close(); w.done() })
async function draft() { let c = await call<ChatView>('chatSend', { id: null, workspace: null, text: 'Write down returns' }); while (c.busy) { await new Promise((r) => setTimeout(r, 40)); c = await call<ChatView>('chatOpen', { id: c.id }) } return (await state()).proposals[0]! }
const approve = async () => { const p = (await state()).proposals[0]!; return call<{ status: string; note?: string }>('approve', { id: p.id, hash: p.hash, rulesConfirmed: false }) }

it('sends nothing to a public repository nobody chose, then sends once a person decides', async () => {
  await draft(); open()
  const r = await approve(); expect(r.status).toBe('stuck'); expect(r.note).toContain('Anyone on the internet can read'); expect(sent()).toBe('')
  await call('visibility', { isPublic: false, sure: false }); expect(isOpen()).toBe(false); expect((await state()).isPublic).toBe(false)
  expect((await approve()).status).toBe('checking'); expect(sent()).toContain('kb/')
})
it('saves just the same to a public one a person chose', async () => {
  await draft(); await expect(call('visibility', { isPublic: true, sure: false })).rejects.toThrow('Confirm'); expect(isOpen()).toBe(false)
  await call('visibility', { isPublic: true, sure: true }); expect(isOpen()).toBe(true); expect(b.settings.value.publicFor).toBe('test/kb')
  expect((await approve()).status).toBe('checking')
  await expect(call('visibility', { isPublic: false, sure: false }), 'not in the middle of a commit').rejects.toThrow('on its way')
})
it('keeps a choice to the repository it was made for', async () => {
  await draft(); open(); b.settings.value.publicFor = 'test/another'; expect((await approve()).status).toBe('stuck'); expect(sent()).toBe('')
})
it('puts back the protection GitHub drops from a private one', async () => {
  open(); await call('visibility', { isPublic: false, sure: false }); expect(b.settings.value.guardFor).toBe('test/kb')
  await call('visibility', { isPublic: true, sure: true }); expect(b.settings.value.guardFor).toBe(''); expect(readFileSync(w.log(), 'utf8')).toContain('"PUT","repos/test/kb/branches/main/protection"')
})
it('says who can change it, changes nothing without them, and stays off the iPhone and out of the model\'s reach', async () => {
  open(); writeFileSync(join(w.dir, 'not-admin'), ''); await expect(call('visibility', { isPublic: false, sure: false })).rejects.toThrow('Only an owner or admin'); expect(isOpen()).toBe(true)
  rmSync(join(w.dir, 'not-admin')); await draft(); expect(PHONE_METHODS).not.toContain('visibility'); expect(claude.seen[0]!.tools.some((t) => /visib|public|private/.test(t.name))).toBe(false)
})
it('hands Git the GitHub sign-in for one command at a time, and leaves none of it in the folder', async () => {
  open(); const f = b.settings.value.folder, before = readFileSync(join(f, '.git/config'), 'utf8')
  const held = await run('git', ['config', '--get-all', 'http.https://github.com/.extraheader'], { cwd: f }); expect(held).toMatch(/^Authorization: Basic \S+\n$/)
  await b.refresh(); expect(readFileSync(join(f, '.git/config'), 'utf8')).toBe(before); expect(before).not.toContain('Authorization')
  expect(await run('git', ['config', '--get-all', 'http.https://github.com/.extraheader'], { cwd: f, plain: true }).catch(() => 'none')).toBe('none')
})
it('does not call a refusal a lost connection', () => {
  expect(say(new CommandError('git fetch', "fatal: unable to access 'https://github.com/a/b.git/': The requested URL returned error: 403", 128))).toContain('cannot open this')
  expect(say(new CommandError('git fetch', "fatal: unable to access 'https://github.com/a/b.git/': Could not resolve host: github.com", 128))).toContain('internet dropped out')
})
