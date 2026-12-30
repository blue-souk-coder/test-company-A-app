import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Backend } from '../src/main/backend'
import type { AppState, ChatView, Method } from '../src/shared/types'
import { fakeClaude, git, makeWorld } from './world'

/** What a real computer brings: an older version's files, years of chats, poor internet, and sleep. */
let w: ReturnType<typeof makeWorld>, claude: Awaited<ReturnType<typeof fakeClaude>>, b: Backend, root: string, store: Map<string, string>, asked: string[]
beforeEach(async () => { w = makeWorld(); root = w.clone(); asked = []; claude = await fakeClaude(() => [{ type: 'text', text: 'Birch Coffee owes nothing.' }]); store = new Map([['claude-key', 'test-key-for-the-stand-in'], ['connection-840fcc5d', 'an-old-stand-in-key']]) })
afterEach(() => { b?.stop(); claude.close(); delete process.env.TCA_SLOW; w.done() })
const open = (baseURL = claude.url) => { b = new Backend({ dataDir: w.data, phoneDir: w.dir, baseURL, web: (async (u: string | URL) => { asked.push(String(u)); return new Response('{}', { status: 404 }) }) as typeof fetch, emit: () => {}, openExternal: () => {}, secrets: { has: (n) => store.has(n), get: (n) => store.get(n) ?? null, set: (n, v) => void store.set(n, v), remove: (n) => void store.delete(n) } }); return b }
const call = <T,>(m: Method, p?: unknown) => b.handle(m, p, 'mac') as Promise<T>, state = () => call<AppState>('state')
const say = async (text: string, id: string | null = null) => { let c = await call<ChatView>('chatSend', { id, workspace: null, text }); while (c.busy) { await new Promise((r) => setTimeout(r, 30)); c = await call<ChatView>('chatOpen', { id: c.id }) } return c }

/** tests/fixtures/0.99.7 was written by that version itself, for a made-up company, with only its folder names taken out. */
function from0997() {
  const put = (dir: string, to: string) => { mkdirSync(to, { recursive: true }); for (const f of readdirSync(dir, { withFileTypes: true })) if (f.isDirectory()) put(join(dir, f.name), join(to, f.name)); else { const esc = (p: string) => JSON.stringify(p).slice(1, -1); writeFileSync(join(to, f.name), readFileSync(join(dir, f.name), 'utf8').replaceAll('@ROOT@', esc(root)).replaceAll('@DATA@', esc(w.data)).replaceAll('@DIR@', esc(w.dir))) } }
  put(join(import.meta.dirname, 'fixtures/0.99.7'), w.data)
  const file = join(w.data, 'proposals.json'), [p] = JSON.parse(readFileSync(file, 'utf8')) as { dir: string; branch: string; base: string; diff: string }[]
  p!.base = git(root, 'rev-parse', 'HEAD'); mkdirSync(join(w.data, 'drafts'), { recursive: true }); git(root, 'worktree', 'add', '--quiet', '-b', p!.branch, p!.dir, p!.base)
  mkdirSync(join(p!.dir, 'operations'), { recursive: true }); writeFileSync(join(p!.dir, 'operations/returns.md'), p!.diff.split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++')).map((l) => l.slice(1)).join('\n') + '\n'); git(p!.dir, 'add', '-A'); writeFileSync(file, JSON.stringify([p]))
}

describe('somebody already on 0.99.7', () => {
  it('finds everything as it was', async () => {
    from0997(); open(); const s = await state()
    expect(s.settings).toMatchObject({ setupDone: true, introSeen: true, tourSeen: true, theme: 'light', name: 'Casey Lane', company: 'Birch Coffee', monthlyLimit: 40, backdrop: 'peaks', ground: 'black', sand: 'gold', looks: { chief: { stone: 'moss', symbol: 'compass' } } }) // The eagle was replaced by the mountains
    expect(s.workspaces.map((x) => x.name)).toEqual(expect.arrayContaining(['Call Prep', 'Payroll'])); expect(s.connections).toMatchObject([{ kind: 'mercury', name: 'Birch Bank', ok: true }]); expect(s.chats.map((c) => c.title).sort()).toEqual(['What does Birch owe?', 'Write down returns'])
    expect(store.get('claude-key')).toBe('test-key-for-the-stand-in'); expect(store.get('connection-840fcc5d')).toBe('an-old-stand-in-key'); expect(s.org.org).toBeNull() // Nobody is made part of an organization by updating
    const c = s.chats.find((x) => x.title === 'What does Birch owe?')!; const now = await say('And today?', c.id); expect(now.items.filter((i) => i.type === 'user')).toHaveLength(2); expect(JSON.stringify(now.items.at(-1))).toContain('owes nothing')
  }, 60_000)
  it('can still approve the draft that was waiting', async () => {
    from0997(); open(); const p = (await state()).proposals[0]!; expect(p).toMatchObject({ title: 'Add a returns page', status: 'ready' })
    await call('approve', { id: p.id, hash: p.hash, rulesConfirmed: false }); await (b as unknown as { approvals: { follow: () => Promise<void> } }).approvals.follow()
    expect(git(w.origin, 'show', 'main:operations/returns.md')).toContain('Customers have 30 days.')
  }, 60_000)
})

describe('years of chats', () => {
  it('lists every one of them, and stays quick', async () => {
    const at = join(w.data, 'chats'), COUNT = 1500; mkdirSync(at, { recursive: true }); const long = 'The order left on Monday, and the invoice followed. '.repeat(40)
    for (let i = 0; i < COUNT; i++) writeFileSync(join(at, `${i.toString(16).padStart(12, '0')}.json`), JSON.stringify({ id: i.toString(16).padStart(12, '0'), workspace: null, title: `Chat number ${i}`, updatedAt: new Date(Date.UTC(2024, 0, 1) + i * 3_600_000).toISOString(), cost: 0, busy: false, tools: [], system: [], messages: [], items: Array.from({ length: 20 }, (_, n) => ({ type: n % 2 ? 'assistant' : 'user', text: `${n} ${long}` })) }))
    open(); Object.assign(b.settings.value, { folder: root, repo: 'test/kb', name: 'Casey Lane', initials: 'cl', github: '1+test-user', setupDone: true })
    let from = Date.now(); const s = await state(), first = Date.now() - from; expect(s.chats).toHaveLength(COUNT); expect(s.chats[0]!.title).toBe(`Chat number ${COUNT - 1}`); expect(s.chats.at(-1)!.title).toBe('Chat number 0')
    from = Date.now(); for (let i = 0; i < 10; i++) await state(); const each = (Date.now() - from) / 10
    process.stdout.write(`\n${COUNT} chats: ${first} ms to open, then ${each} ms each time\n`); expect(first).toBeLessThan(15_000); expect(each).toBeLessThan(500)
    expect((await call<ChatView>('chatOpen', { id: '000000000000' })).items).toHaveLength(20)
  }, 60_000)
  it('never leaves half a chat behind', async () => {
    open(); Object.assign(b.settings.value, { folder: root, repo: 'test/kb', name: 'Casey Lane', setupDone: true }); await say('What do we owe?'); const files = readdirSync(join(w.data, 'chats')); expect(files).toHaveLength(1); expect(files[0]).toMatch(/^[a-f0-9]{12}\.json$/)
    writeFileSync(join(w.data, 'chats', 'aaaaaaaaaaaa.json'), '{"id":"aaaa'); b.stop(); open(); expect((await state()).chats).toHaveLength(1) // One that cannot be read never hides the others
  }, 60_000)
})

describe('poor internet, and sleep', () => {
  const ready = (url?: string) => { open(url); Object.assign(b.settings.value, { folder: root, repo: 'test/kb', name: 'Casey Lane', initials: 'cl', github: '1+test-user', setupDone: true }) }
  it('waits for a slow answer, and says so plainly when there is no internet', async () => {
    process.env.TCA_SLOW = '1'; ready(); expect(JSON.stringify((await say('What do we owe?')).items.at(-1))).toContain('owes nothing'); b.stop()
    ready('http://127.0.0.1:9'); const c = await say('And now?'); expect(JSON.stringify(c.items)).toContain('No connection to Claude. Check the internet and try again.'); expect(c.items[0]).toMatchObject({ type: 'user', text: 'And now?' })
  }, 90_000)
  it('works on without GitHub, and catches up the moment the computer wakes', async () => {
    ready(); await b.refresh(); expect((await state()).sync.ok).toBe(true); const away = `${w.origin}-away`; cpSync(w.origin, away, { recursive: true }); rmSync(w.origin, { recursive: true, force: true, maxRetries: 30, retryDelay: 100 }); await b.refresh()
    const off = await state(); expect(off.sync.ok).toBe(false); expect(off.workspaces.length).toBeGreaterThan(0); expect(JSON.stringify((await say('What do we owe?')).items.at(-1))).toContain('owes nothing')
    cpSync(away, w.origin, { recursive: true }); w.colleague('operations/while-away.md', '---\ntitle: "While away"\n---\n\n# While away\n\nWritten while Casey slept.\n'); b.woke()
    await expect.poll(async () => { try { return readFileSync(join(root, 'operations/while-away.md'), 'utf8') } catch { return '' } }, { timeout: 30_000, interval: 100 }).toContain('while Casey slept'); await expect.poll(async () => (await state()).sync.ok, { timeout: 10_000 }).toBe(true)
  }, 90_000)
})
