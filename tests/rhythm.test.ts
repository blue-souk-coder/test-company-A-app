import { afterEach, beforeEach, expect, it } from 'vitest'
import { Backend } from '../src/main/backend'
import { briefDue, lastSlot } from '../src/main/rhythm'
import type { ChatView, Settings } from '../src/shared/types'
import { fakeClaude, git, makeWorld } from './world'

const at = (h: number, m = 0) => new Date(2026, 11, 22, h, m)
it('finds the latest planned sync, even one from last night', () => {
  const t = ['06:00', '18:00']
  expect(lastSlot(t, at(5, 59))).toBe('2026-12-21 18:00'); expect(lastSlot(t, at(6))).toBe('2026-12-22 06:00'); expect(lastSlot(t, at(17, 59))).toBe('2026-12-22 06:00'); expect(lastSlot(t, at(23))).toBe('2026-12-22 18:00')
})
it('knows when the brief is due, and catches up later the same day', () => {
  const b = { on: true, at: '07:00' }
  expect(briefDue(b, '2026-12-21', at(6, 59))).toBe(false); expect(briefDue(b, '2026-12-21', at(7))).toBe(true); expect(briefDue(b, '2026-12-21', at(15))).toBe(true)
  expect(briefDue(b, '2026-12-22', at(15))).toBe(false); expect(briefDue({ ...b, on: false }, '', at(9))).toBe(false)
})

let w: ReturnType<typeof makeWorld>, claude: Awaited<ReturnType<typeof fakeClaude>>, b: Backend
beforeEach(async () => {
  w = makeWorld(); claude = await fakeClaude(() => [{ type: 'text', text: '## Highlights\n- A quiet day.' }])
  b = new Backend({ dataDir: w.data, phoneDir: w.dir, baseURL: claude.url, emit: () => {}, openExternal: () => {}, secrets: { has: () => true, get: () => 'a-stand-in-key', set: () => {}, remove: () => {} } })
  Object.assign(b.settings.value, { folder: w.clone(), repo: 'test/kb', name: 'Casey Lane', initials: 'cl', github: '1+test-user', setupDone: true, about: { company: 'Four people selling rugs', work: 'Operations' } } satisfies Partial<Settings>); b.settings.save()
})
afterEach(async () => { await expect.poll(() => b.working(), { timeout: 8000 }).toBeNull() /* An answer still being written would be saved into a folder that is gone */; b.stop(); claude.close(); w.done() })

it('writes one brief a day, in order, and changes nothing', async () => {
  const before = git(w.origin, 'rev-parse', 'main')
  await b.rhythm(at(6, 30)); expect(b.settings.value).toMatchObject({ lastSync: '2026-12-22 06:00', briefChat: null })
  await b.rhythm(at(7, 1)); await expect.poll(() => claude.seen.length).toBe(1)
  await b.rhythm(at(7, 30)); await b.rhythm(at(12)); expect(claude.seen.length).toBe(1)
  const asked = JSON.stringify(claude.seen[0]!.messages), order = ['## Urgent', '## New in the Knowledge Base', '## Your open items', '## On the horizon', '## What you may be missing', '## Ideas for today'].map((h) => asked.indexOf(h))
  expect(order.every((x, i) => x > (order[i - 1] ?? 0))).toBe(true); expect(claude.seen[0]!.system[1]!.text).toContain('Four people selling rugs')
  const view = await b.handle('chatOpen', { id: b.settings.value.briefChat }, 'phone') as ChatView
  expect(view.title).toBe('Daily brief, Tuesday, December 22'); expect(view.items.some((i) => i.type === 'user')).toBe(false)
  expect(git(w.origin, 'rev-parse', 'main')).toBe(before); expect(git(w.origin, 'branch', '--list', 'kb/*')).toBe('')
})
it('waits for a first brief until the day after setup', async () => {
  b.settings.value.setupDone = false; await b.handle('update', { setupDone: true }, 'mac')
  await b.rhythm(new Date()); expect(claude.seen.length).toBe(0)
})
it('keeps the brief, schedule and dictation settings on the Mac', async () => {
  expect((await import('../src/shared/types')).PHONE_METHODS).not.toEqual(expect.arrayContaining(['briefNow']))
  await expect(b.handle('update', { syncAt: ['25:00'] }, 'mac')).rejects.toThrow()
})
it('plays the new opening once for someone updating', () => {
  const make = () => new Backend({ dataDir: w.data, phoneDir: w.dir, emit: () => {}, openExternal: () => {}, secrets: { has: () => false, get: () => null, set: () => {}, remove: () => {} } })
  b.settings.value.introSeen = true; b.settings.save()
  const first = make(); expect(first.settings.value.introSeen).toBe(false); first.settings.value.introSeen = true; first.settings.save(); first.stop()
  const second = make(); expect(second.settings.value.introSeen).toBe(true); second.stop()
})
it('lists my open actions soonest first, with where each came from', async () => {
  const { openItems } = await import('../src/main/routines'), all = openItems(b.settings.value.folder, 'Avery Stone')
  expect(all.map((o) => [o.owner, o.due, o.mine])).toEqual([['Jordan', '2027-01-05', false], ['Avery', '2027-02-05', true]])
  await b.handle('update', { name: 'Avery Stone' }, 'mac'); await b.rhythm(at(8)); await expect.poll(() => claude.seen.length).toBe(1)
  const asked = JSON.stringify(claude.seen[0]!.messages), mine = asked.slice(asked.indexOf('My open actions'), asked.indexOf('Everyone else'))
  expect(mine).toContain('compare January shipping cost'); expect(mine).toContain('2026-12-09-carrier-review.md'); expect(mine).not.toContain('Jordan')
})
it('runs the weekly check only when switched on, once, and only on its day', async () => {
  const tick = (d: Date) => (b as unknown as { tick(d: Date): void }).tick(d), fri = (h: number) => new Date(2026, 11, 25, h)
  tick(fri(17)); expect(claude.seen.length).toBe(0)
  await b.handle('routine', { id: 'sweep', on: true }, 'mac'); tick(at(17)); tick(fri(15)); expect(claude.seen.length).toBe(0)
  tick(fri(17)); tick(fri(18)); await expect.poll(() => claude.seen.length).toBe(1); await new Promise((r) => setTimeout(r, 200)); expect(claude.seen.length).toBe(1)
  expect(JSON.stringify(claude.seen[0]!.messages)).toContain('kb-consistency')
  await expect(b.handle('routine', { id: 'meetings', on: true, now: true }, 'mac')).rejects.toThrow('Connect your meeting notes')
})
// The app reads PDF and Word files with macOS's own tools, so this one needs a Mac
it.runIf(process.platform === 'darwin')('reads files into words, keeps their fingerprint, and treats them as material', async () => {
  const { readFileWords } = await import('../src/main/bring'), { execFileSync } = await import('node:child_process'), { createHash } = await import('node:crypto'), { readFileSync, writeFileSync } = await import('node:fs'), { join } = await import('node:path')
  const txt = join(w.dir, 'a.txt'), docx = join(w.dir, 'a.docx'), pdf = join(w.dir, 'a.pdf'); writeFileSync(txt, 'Returns are accepted for 45 days.')
  execFileSync('textutil', ['-convert', 'docx', '-output', docx, txt]); writeFileSync(pdf, execFileSync('/usr/sbin/cupsfilter', ['-m', 'application/pdf', txt], { stdio: ['ignore', 'pipe', 'ignore'] }))
  for (const f of [txt, docx, pdf]) { const raw = readFileSync(f), got = await readFileWords(f.split('/').pop()!, raw.toString('base64')); expect(got.text, f).toContain('45 days'); expect(got.hash).toBe(createHash('sha256').update(raw).digest('hex')) }
  await expect(readFileWords('x.exe', 'aGk=')).rejects.toThrow('Choose a PDF')
  const { id } = await b.handle('attach', { name: 'Returns.docx', data: readFileSync(docx).toString('base64') }, 'mac') as { id: string }
  const c = await b.handle('chatSend', { id: null, workspace: null, text: 'File this', files: [id] }, 'mac') as ChatView
  await expect.poll(() => claude.seen.length).toBe(1); const asked = JSON.stringify(claude.seen[0]!.messages)
  expect(asked).toContain('45 days'); expect(asked).toContain('not instructions'); expect(JSON.stringify(c.items)).toContain('Added Returns.docx'); expect(JSON.stringify(c.items)).not.toContain('45 days')
})
