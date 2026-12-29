import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { Backend } from '../src/main/backend'
import { briefRequest } from '../src/main/rhythm'
import { Setup } from '../src/main/setup'
import { designer, plain, SYSTEM, toDrafts } from '../src/main/suggest'
import { CREWS, firstAsks, manner, others, SEATS, situation, UNASKED, type Path } from '../src/shared/path'
import type { AppState, EarlierSetup, Settings, StepLine, Workspace } from '../src/shared/types'
import { fakeClaude, git, makeWorld, PYTHON } from './world'

let w: ReturnType<typeof makeWorld>, claude: Awaited<ReturnType<typeof fakeClaude>> | undefined, b: Backend | undefined
beforeEach(() => { w = makeWorld() }); afterEach(() => { b?.stop(); claude?.close(); claude = b = undefined; w.done() })
const owner = (crew: Path['crew']): Path => ({ ...UNASKED, kind: 'owner', crew }), team = (seat: Path['seat']): Path => ({ ...UNASKED, kind: 'team', seat }), solo: Path = { ...UNASKED, kind: 'solo' }, runs = (crew: Path['crew']): Path => ({ ...owner(crew), runs: true }), ALL = [solo, ...CREWS.map(owner), ...CREWS.map(runs), ...SEATS.map(team)]
const call = <T,>(m: string, p?: unknown) => b!.handle(m as never, p, 'mac') as Promise<T>, state = () => call<AppState>('state')
const start = async (reply = 'Hello.') => { claude = await fakeClaude(() => [{ type: 'text', text: reply }]); b = new Backend({ dataDir: w.data, phoneDir: w.dir, baseURL: claude.url, emit: () => {}, openExternal: () => {}, secrets: { has: () => true, get: () => 'a-stand-in-key', set: () => {}, remove: () => {} } }); Object.assign(b.settings.value, { folder: w.clone(), repo: 'acme/kb', company: 'Acme', team: 'Acme', name: 'Casey Lane', initials: 'cl', github: '1+casey', setupDone: true }); b.settings.save() }
const system = () => JSON.stringify(claude!.seen.at(-1)!.system)
const say = async (text: string, id: string | null = null) => { let c = await call<{ id: string; busy: boolean }>('chatSend', { id, workspace: null, text }); await expect.poll(async () => { c = await call('chatOpen', { id: c.id }); return c.busy }, { timeout: 15_000 }).toBe(false); return c }
const reply = (from: Record<string, string[]>) => JSON.stringify({ workspaces: Object.entries(from).map(([name, from]) => ({ from, name, purpose: 'Keep it in order.', why: 'It is yours now.', about: 'All of it, in one place.', tools: [], symbol: 'box', folders: ['operations'], deliverables: ['List'], watches: ['Dates'], always: ['Say what is missing.'], never: ['Guess.'], requests: ['Start'] })) })

it('changes nothing for someone who was never asked', async () => {
  await start(); expect((await state()).settings.path).toEqual(UNASKED)
  expect(designer(UNASKED)).toBe(SYSTEM); expect(designer()).toBe(SYSTEM); expect(manner(UNASKED)).toBe(''); expect(situation(UNASKED)).toBe(''); expect(plain(UNASKED)).toEqual(plain()); expect(firstAsks(UNASKED)[0]).toBe('What is in our Knowledge Base?')
  await say('Hello'); expect(system()).not.toContain('How to work with this person')
  await call('suggest', { company: 'Rugs', work: 'I run operations.' }); expect(JSON.stringify(claude!.seen.at(-1))).not.toContain('situation')
})
it('has starting points for every situation, and each can really be created', async () => {
  await start(); const seen = new Set<string>()
  for (const p of ALL) {
    const all = plain(p), names = all.map((d) => d.name); expect(new Set(names).size, names.join()).toBe(names.length); expect(all.length).toBe(p.kind === 'owner' && p.crew !== 'helper' ? 5 : 3)
    await call('addMine', { workspaces: all, replace: true }); expect((await state()).workspaces.filter((x) => x.mine).map((x) => x.name)).toEqual(names)
    expect(situation(p).length).toBeGreaterThan(40); expect(firstAsks(p)).toHaveLength(3); expect(`${designer(p)}${manner(p)}${JSON.stringify(all)}`).not.toContain('\u2014'); seen.add(manner(p) + designer(p))
  }
  expect(seen.size, 'every answer changes something').toBe(ALL.length)
  expect(others(owner('alone'))).toBe(''); expect(others(solo)).toBe(''); expect(others(owner('helper'))).toBe('the owner'); expect(others(UNASKED)).toBe('your team')
})
it('gives an owner the whole business, and everyone else their own part', () => {
  const from = { Handover: [], Calls: ['the repairs'], Schedule: [], Invoices: ['payroll'], Payroll: [], Permits: [], Extra: [] }, role = 'I know the repairs, not payroll.', names = (p: Path, adding = false) => toDrafts(reply(from), role, role, p, adding).map((d) => d.name)
  expect(names(owner('alone'))).toEqual(['Handover', 'Calls', 'Schedule', 'Invoices', 'Payroll', 'Permits']); expect(names(owner('helper'))).toEqual(['Calls', 'Invoices']); expect(names(team('money'))).toEqual(['Calls', 'Invoices'])
  // One person alone gets all of it too, and nobody who already runs a business is told they are taking it over
  expect(names(solo)).toEqual(names(owner('alone'))); expect(designer(solo)).toContain('works for themselves and does all of it alone')
  for (const p of [solo, ...CREWS.map(runs)]) expect(`${designer(p)}${manner(p)}${situation(p)}${JSON.stringify(plain(p))}${firstAsks(p).join()}`).not.toMatch(/previous owner|taking (it )?over|handover/i)
  expect(designer(owner('alone'))).toContain('taking it over from its previous owner'); expect(manner(solo)).not.toMatch(/teammate|their assistant/)
  // The overview comes first for whoever leads the team, though they never asked for one in words
  expect(names(team('lead'))).toEqual(['Handover', 'Calls', 'Invoices'])
  // Adding one later is about what was asked for, not the whole business again
  expect(names(owner('alone'), true)).toEqual(['Calls', 'Invoices']); expect(designer(owner('alone'), true)).not.toContain('together run this whole business'); expect(designer(owner('few'))).toContain('together run this whole business'); expect(designer(owner('helper'))).not.toContain('together run this whole business')
  expect(designer(team('lead'))).toContain('overview across every area'); expect(designer(team('sales'))).not.toContain('overview across every area')
})
it('tells new chats, and leaves a chat that has begun as it was', async () => {
  await start(); const old = await say('Hello'), before = system(); await call('update', { path: owner('assistant') })
  await say('And now?', old.id); expect(system()).toBe(before); await say('A new one'); expect(system()).toContain('is a starting point, not proof'); expect(system()).toContain('which steps their assistant could take')
  await call('update', { path: team('lead') }); await say('Another'); expect(system()).toContain('a teammate who is asleep now'); expect(system()).toContain('Look across every area')
  await expect(call('update', { path: { kind: 'both', crew: 'alone', seat: 'lead' } })).rejects.toThrow(); expect((await state()).settings.path).toEqual(team('lead'))
})
it('writes a brief under the same headings, with what matters most to each', () => {
  const facts = { now: new Date('2026-12-21T07:00:00'), changes: '', chats: [], waiting: [], workspaces: [], syncOk: true, open: [], rules: '' } as unknown as Parameters<typeof briefRequest>[0], heads = (t: string) => t.match(/## [A-Z][^\n"]*/g)
  const base = briefRequest(facts); expect(briefRequest({ ...facts, path: UNASKED })).toBe(base)
  for (const p of ALL) { const t = briefRequest({ ...facts, path: p }); expect(t).not.toBe(base); expect(heads(t)).toEqual(heads(base)) }
  expect(briefRequest({ ...facts, path: owner('alone') })).toContain('payday'); expect(briefRequest({ ...facts, path: team('marketing') })).toContain('time zones')
})
it('keeps the answer with the setup it belongs to', async () => {
  await start(); await call('update', { path: owner('few') }); await call('addMine', { workspaces: plain(owner('few')) })
  await call('update', { setupDone: false }); await call('setAside', { bring: false }); await call('update', { path: team('technology') }); await call('addMine', { workspaces: plain(team('technology')), replace: true }); await call('update', { setupDone: true })
  await call('setupReturn', { id: (await call<EarlierSetup[]>('setups'))[0]!.id }); expect((await state()).settings.path).toEqual(owner('few')); expect((await state()).workspaces.filter((x: Workspace) => x.mine)).toHaveLength(5)
  await call('setupReturn', { id: (await call<EarlierSetup[]>('setups'))[0]!.id }); expect((await state()).settings.path).toEqual(team('technology'))
})
it.each([['owner', 'operations/handover-checklist.md', owner('alone')], ['team', 'operations/working-across-time-zones.md', team('lead')]] as const)('starts a new company with a first file that passes every check: %s', async (kind, file, path) => {
  const lines = new Map<string, StepLine>(), settings = { github: '', path } as Settings, s = new Setup((e) => { if (e.type === 'step') lines.set(e.line.id, e.line) }, () => settings, (p) => void Object.assign(settings, p))
  await s.create({ company: 'Birch Heating', repoName: 'birch-kb', founder: 'Mina Cole', isPublic: false }); expect([...lines.values()].every((l) => l.state === 'done')).toBe(true)
  const root = join(w.home, 'birch-kb'), text = readFileSync(join(root, file), 'utf8'), rules = readFileSync(join(root, 'AGENTS.md'), 'utf8')
  // The checker that runs on GitHub agrees with ours, and it is really in the shared copy
  if (PYTHON) execFileSync(PYTHON, ['docs/scripts/validate_frontmatter.py'], { cwd: root, stdio: 'pipe' })
  expect(git(root, 'ls-files', file)).toBe(file); expect(git(root, 'log', '--format=%h', 'origin/main', '--', file)).not.toBe('')
  expect(text).toContain('owner: Mina Cole'); expect(text).not.toMatch(/tca-|Avery|Jordan|\u2014/); expect(text).toContain(kind === 'owner' ? 'Not found yet' : 'Not filled in yet')
  if (kind === 'owner') { expect(rules).toContain('The owner, Mina Cole, signs off'); expect(rules).not.toMatch(/founder/i); expect(text).toContain('Never write a password'); expect(text).toContain('An accountant and a lawyer') } else expect(rules).toContain('The founder, Mina Cole, signs off')
}, 120_000)
it.each([['someone working alone', solo], ['an owner who already runs it', runs('few')]] as const)('starts %s without a handover checklist, in the words of an owner', async (_, path) => {
  const settings = { github: '', path } as Settings, s = new Setup(() => {}, () => settings, (p) => void Object.assign(settings, p)); await s.create({ company: 'Birch Heating', repoName: 'birch-kb', founder: 'Mina Cole', isPublic: false })
  const root = join(w.home, 'birch-kb'), rules = readFileSync(join(root, 'AGENTS.md'), 'utf8'); if (PYTHON) execFileSync(PYTHON, ['docs/scripts/validate_frontmatter.py'], { cwd: root, stdio: 'pipe' })
  expect(rules).toContain('The owner, Mina Cole, signs off'); expect(rules).not.toMatch(/founder/i); expect(git(root, 'ls-files')).not.toMatch(/handover-checklist|working-across-time-zones/)
}, 120_000)
it('keeps a situation saved before this version, and takes the new ones', async () => {
  await start(); for (const p of [owner('few'), team('money'), solo, runs('assistant')]) { await call('update', { path: p }); expect((await state()).settings.path).toEqual(p) }
  // Someone on their own has nobody to give an ID to
  await call('update', { path: solo }); expect((await state()).orgId).toBe(''); await call('update', { path: team('lead') }); await expect.poll(async () => (await state()).orgId, { timeout: 10_000 }).toBe('ACME-14SC-0PJ6')
})
