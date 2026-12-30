import { writeSync } from 'node:fs'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { Backend } from '../src/main/backend'
import { type AppState, type ChatView } from '../src/shared/types'
import { fakeClaude, git, makeWorld, PAGE } from './world'

/** Windows looks at new files as they are written, and can hold one for a moment. A commit has to arrive every time, not most times. */
let w: ReturnType<typeof makeWorld>, claude: Awaited<ReturnType<typeof fakeClaude>>, b: Backend, n = 0
const call = <T>(m: string, p?: unknown) => b.handle(m as never, p, 'mac') as Promise<T>, state = () => call<AppState>('state')
beforeEach(async () => {
  w = makeWorld(); claude = await fakeClaude((body) => JSON.stringify(body.messages.at(-1)).includes('tool_result') ? [{ type: 'text', text: 'Ready.' }] : [{ type: 'tool_use', name: 'propose_change', input: { title: `Add returns part ${n}`, summary: 'How returns work. Source: Casey Lane.', files: [{ path: `operations/returns-${n}.md`, content: PAGE(`returns-${n}`, `Returns ${n}`, 'Customers have 30 days.') }] } }])
  b = new Backend({ dataDir: w.data, phoneDir: w.dir, baseURL: claude.url, emit: () => {}, openExternal: () => {}, secrets: { has: () => true, get: () => 'stand-in', set: () => {}, remove: () => {} } })
  Object.assign(b.settings.value, { folder: w.clone(), repo: 'test/kb', name: 'Casey Lane', initials: 'cl', github: '1+test-user', setupDone: true })
})
afterEach(() => { b.stop(); claude.close(); w.done() })

it('commits ten times in a row, with the app keeping itself up to date meanwhile', async () => {
  const told: string[] = [], inner = b as unknown as { approvals: { follow: () => Promise<void> }; refresh: () => Promise<unknown> }
  for (n = 1; n <= 10; n++) {
    let c = await call<ChatView>('chatSend', { id: null, workspace: null, text: 'Write down returns' }); while (c.busy) { await new Promise((r) => setTimeout(r, 40)); c = await call<ChatView>('chatOpen', { id: c.id }) }
    const p = (await state()).proposals.find((x) => x.status === 'ready')!, from = Date.now(), beside = inner.refresh()
    const r = await call<{ status: string; note?: string }>('approve', { id: p.id, hash: p.hash, rulesConfirmed: false }); await inner.approvals.follow(); await beside
    const now = (await state()).proposals.find((x) => x.id === p.id)!; told.push(`${n}: ${now.status} ${Date.now() - from} ms ${r.note ?? ''}`)
  }
  writeSync(1, `\nCommits, one after another\n${told.join('\n')}\n`); expect(told.filter((t) => !t.includes(': saved '))).toEqual([]); expect(git(w.origin, 'rev-list', '--count', 'main', '--', 'operations')).toMatch(/^\d+$/); for (let i = 1; i <= 10; i++) expect(git(w.origin, 'ls-tree', '--name-only', 'main', `operations/returns-${i}.md`)).not.toBe('')
}, 400_000)
