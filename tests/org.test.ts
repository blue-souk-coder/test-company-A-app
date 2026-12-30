import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Backend } from '../src/main/backend'
import { turns } from '../src/shared/orgwords'
import { ORG_FILE, bindsAll, forArea, logoSize, readOrg, readPeople, welcome, writeOrg, type Joined, type JoinView, type Org, type OrgDraft, type PersonState } from '../src/shared/org'
import type { AppState, Method, Proposal } from '../src/shared/types'
import { fakeClaude, git, makeWorld } from './world'
import { FERNHILL, hub, KB_ID } from './hub'

const SPACE = { area: 'operations' as const, name: 'Daily Operations', purpose: 'Keep suppliers and deliveries running.', symbol: 'box' as const, stone: 'moss' as const, reads: ['operations/'], always: [], never: [], notes: '' }
const ORG: Org = { format: 1, id: 'FERN-14SC-0PJ6', name: 'Fernhill Supply', about: 'We sell garden tools.', works: 'Two shifts.', zones: ['Europe/Oslo'], claude: 'company', connections: [{ kind: 'gmail' }], people: [{ login: 'nadia-osei', name: 'Nadia Osei', title: 'Owner', area: 'lead', admin: true }], workspaces: [SPACE], by: { name: 'Nadia Osei', login: 'nadia-osei' }, key: null }

describe('the organization file', () => {
  it('comes back as it was written, and keeps what a newer app added', () => {
    expect(readOrg(writeOrg(ORG))).toEqual({ org: ORG }); const more = { ...ORG, holidays: ['2027-01-01'] } as Org
    expect(JSON.parse(writeOrg((readOrg(writeOrg(more)) as { org: Org }).org))).toMatchObject({ holidays: ['2027-01-01'] })
  })
  it('says what is wrong with a broken, tampered or newer one, and never throws', () => {
    for (const bad of ['', 'null', '[]', '{', '"x"', '{"format":1}', '{"format":"2"}', JSON.stringify({ ...ORG, claude: 'anything' }), JSON.stringify({ ...ORG, people: [{ login: '../x', name: 'A' }] }), JSON.stringify({ ...ORG, people: [ORG.people[0], ORG.people[0]] }), JSON.stringify({ ...ORG, connections: [{ kind: 'shell' }] }), JSON.stringify({ ...ORG, workspaces: [{ ...SPACE, reads: ['../../'] }] }), 'x'.repeat(700_000)]) expect(readOrg(bad), bad.slice(0, 60)).toEqual({ trouble: 'unreadable' })
    expect(readOrg('{"format":2,"anything":true}')).toEqual({ trouble: 'newer' })
  })
  it('carries a small logo, and leaves out one that is not sound without losing the rest', () => {
    const png = (w: number, h: number, more = 'AKIAABCDEFGHIJKLMNOP') => { const b = Buffer.alloc(33); Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex').copy(b); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return `data:image/png;base64,${b.toString('base64')}${more}` }, good = png(300, 100)
    expect(logoSize(good)).toEqual({ w: 300, h: 100 }); expect(readOrg(writeOrg({ ...ORG, logo: good })), 'letters in a picture are not a key').toEqual({ org: { ...ORG, logo: good } }); expect(writeOrg({ ...ORG, logo: '' })).toBe(writeOrg(ORG))
    for (const bad of ['https://example.invalid/a.png', 'data:image/svg+xml;base64,PHN2Zz4=', png(9000, 9000), png(10, 10, '"onerror="'), png(10, 10, 'A'.repeat(50_000)), 7]) expect(readOrg(JSON.stringify({ ...ORG, logo: bad }))).toEqual({ org: ORG })
    expect(turns(ORG, { ...ORG, logo: good })).toEqual([{ add: true, text: 'Its logo is shown to everyone in it' }]); expect(turns({ ...ORG, logo: good }, { ...ORG, logo: png(200, 100) })).toEqual([{ add: true, text: 'The logo is a new one' }]); expect(bindsAll(ORG, { ...ORG, logo: good })).toBe(false)
  })
  it('refuses anything that looks like a key', () => { for (const key of [`sk-ant-api03-${'a'.repeat(30)}`, `ghp_${'a'.repeat(36)}`, `GOCSPX-${'a'.repeat(20)}`]) expect(() => writeOrg({ ...ORG, about: `Our key is ${key}` })).toThrow('looks like a password or key') })
  it('asks twice for what binds everyone, and once for the rest', () => {
    const add = { ...ORG, people: [...ORG.people, { login: 'theo-lind', name: 'Theo Lind', title: '', area: 'sales' as const, admin: false }] }
    expect(bindsAll(null, ORG)).toBe(false); expect(bindsAll(ORG, add)).toBe(false); expect(bindsAll(ORG, { ...ORG, claude: 'own' })).toBe(true); expect(bindsAll(add, { ...add, people: add.people.map((p) => ({ ...p, admin: true })) })).toBe(true)
  })
  it('reads people from a list, a spreadsheet or bare names', () => {
    expect(readPeople('Name, Title, Area, GitHub\nTheo Lind, Operations manager, Operations, @theo-lind\n- Priya Raman, Marketing lead, https://github.com/priya-raman\n"Jonah Vale"\n\nMara Quinn\tBookkeeper\tmara@example.invalid\tadmin')).toEqual([
      { login: 'theo-lind', name: 'Theo Lind', title: 'Operations manager', area: 'operations', admin: false }, { login: 'priya-raman', name: 'Priya Raman', title: 'Marketing lead', area: 'marketing', admin: false },
      { login: '', name: 'Jonah Vale', title: '', area: 'other', admin: false }, { login: '', name: 'Mara Quinn', title: 'Bookkeeper', area: 'money', admin: true }])
  })
  it('gives each person the workspaces for their own area', () => { expect(forArea(ORG, 'operations').map((w) => w.name)).toEqual(['Daily Operations']); expect(forArea(ORG, 'sales')).toEqual([]); expect(welcome({ name: 'Fernhill Supply', id: ORG.id, claude: 'company' })).toContain('FERN-14SC-0PJ6') })
})

let w: ReturnType<typeof makeWorld>, g: Awaited<ReturnType<typeof hub>>, claude: Awaited<ReturnType<typeof fakeClaude>>, open: Backend[]
beforeEach(async () => { w = makeWorld({ shared: false }); w.instead({}); g = await hub(w.dir, structuredClone(FERNHILL)); claude = await fakeClaude(() => [{ type: 'text', text: 'ok' }]); open = [] })
afterEach(() => { open.forEach((b) => b.stop()); g.close(); claude.close(); delete process.env.TCA_WHO; process.env.TCA_TEST_HOME = w.home; w.done() })
/** One person's own computer: their own files, their own keys, their own GitHub account. */
function computer(login: string, again = false) {
  const data = join(w.dir, `data-${login}`), home = join(w.dir, `home-${login}`); if (!again) { mkdirSync(data); mkdirSync(home) }
  const store = new Map<string, string>(), here = () => { process.env.TCA_WHO = login; process.env.TCA_TEST_HOME = home }
  here(); const b = new Backend({ dataDir: data, phoneDir: w.dir, baseURL: claude.url, starter: join(import.meta.dirname, '../resources/starter.tar.gz'), emit: () => {}, openExternal: () => {}, web: ((to: string | URL, init?: RequestInit) => fetch(String(to).replace('https://api.github.com', g.url), init)) as typeof fetch, secrets: { has: (n) => store.has(n), get: (n) => store.get(n) ?? null, set: (n, v) => void store.set(n, v), remove: (n) => void store.delete(n) } })
  open.push(b); return { b, data, home, store, call: async <T = unknown>(m: Method, p?: unknown) => { here(); return await b.handle(m, p, 'mac') as T } }
}
const PEOPLE = [{ login: 'theo-lind', name: 'Theo Lind', title: 'Operations manager', area: 'operations', admin: false }, { login: 'priya-raman', name: 'Priya Raman', title: 'Marketing lead', area: 'marketing', admin: true }, { login: '', name: 'Jonah Vale', title: '', area: 'other', admin: false }] as OrgDraft['people']
const DRAFT: Partial<OrgDraft> = { name: 'Fernhill Supply', about: 'We sell garden tools.', works: 'Two shifts.', zones: ['Europe/Oslo'], home: { how: 'fresh', owner: 'fernhill', repoName: 'fernhill-kb', repo: '' }, you: { name: 'Nadia Osei', title: 'Owner', area: 'lead' }, claude: 'company', google: 'later', connections: ['gmail', 'notion'], people: PEOPLE, workspaces: [SPACE] }
const saved = () => readOrg(git(w.origin, 'show', `main:${ORG_FILE}`)) as { org: Org }
async function launched() { const nadia = computer('nadia-osei'); await nadia.call('orgSave', DRAFT); const r = await nadia.call<{ id: string; notes: string[] }>('orgLaunch'); await nadia.call('orgFinish'); await nadia.call('update', { setupDone: true }); return { nadia, id: r.id, notes: r.notes } }

describe('setting up an organization', () => {
  it('creates, saves and invites with one Launch, and nothing before it', async () => {
    const nadia = computer('nadia-osei'); expect(await nadia.call('orgHomes')).toEqual([{ login: 'fernhill', name: 'Fernhill Supply', owner: true, may: true, plan: 'free' }])
    await nadia.call('orgSave', DRAFT); expect(await nadia.call('orgPerson', { login: 'theo-lind' })).toMatchObject({ login: 'theo-lind', name: 'Theo Lind' }); expect(await nadia.call('orgPerson', { login: 'no-such-person' })).toBeNull(); expect(await nadia.call('orgPerson', { login: 'fernhill' })).toBeNull()
    expect(g.log.filter((l) => !/ GET /.test(l))).toEqual([]); expect(g.repo('fernhill/fernhill-kb')).toBeUndefined()
    // What was filled in is still there after the app is closed
    nadia.b.stop(); const again = computer('nadia-osei', true); expect((await again.call<AppState>('state')).org.draft).toMatchObject({ name: 'Fernhill Supply', people: PEOPLE })
    const { id, notes } = await again.call<{ id: string; notes: string[] }>('orgLaunch'); expect(notes).toEqual([]); expect(id).toBe('FERNHILL-14SC-0PJ6')
    const { org } = saved(); expect(org).toMatchObject({ id, name: 'Fernhill Supply', claude: 'company', connections: [{ kind: 'gmail' }, { kind: 'notion' }], by: { name: 'Nadia Osei', login: 'nadia-osei' } }); expect(org.people.map((p) => p.name)).toEqual(['Nadia Osei', 'Theo Lind', 'Priya Raman', 'Jonah Vale']); expect(org.key).toMatch(/^[\w-]{43}$/)
    const file = git(w.origin, 'show', `main:${ORG_FILE}`); for (const secret of again.store.values()) expect(file).not.toContain(secret)
    const kb = g.repo('fernhill/fernhill-kb')!, chat = g.repo('fernhill/fernhill-kb-chat')!; expect(kb.asked.map((i) => [i.to, i.level])).toEqual([['theo-lind', 'push'], ['priya-raman', 'admin']]); expect(chat.asked.map((i) => [i.to, i.level])).toEqual([['theo-lind', 'triage'], ['priya-raman', 'admin']]); expect(g.titles()).toEqual(['people', 'general'])
    expect((await again.call<AppState>('state')).org).toMatchObject({ admin: true, owned: true, trouble: null })
    await again.call('orgFinish'); expect((await again.call<AppState>('state')).org).toMatchObject({ draft: null, left: ['google', 'usernames'] })
  }, 60_000)
  it('carries on where it stopped, and does nothing twice', async () => {
    const nadia = computer('nadia-osei'); await nadia.call('orgSave', DRAFT); writeFileSync(join(w.dir, 'break'), '')
    await expect(nadia.call('orgLaunch')).rejects.toThrow(); expect(existsSync(join(w.dir, 'break'))).toBe(false); expect(git(w.origin, 'ls-tree', '-r', '--name-only', 'main')).not.toContain(ORG_FILE)
    nadia.b.stop(); const again = computer('nadia-osei', true); expect((await again.call<AppState>('state')).org.draft).toMatchObject({ began: 'fernhill/fernhill-kb', at: 'launch' })
    g.orgs.fernhill!.people['nadia-osei'] = 'admin'; expect((await again.call<{ id: string }>('orgLaunch')).id).toBe('FERNHILL-14SC-0PJ6'); expect(saved().org.name).toBe('Fernhill Supply')
    const made = JSON.parse(readFileSync(join(w.dir, 'created.json'), 'utf8')); expect(made).toHaveLength(1); expect(git(w.origin, 'log', '--format=%s', 'main').split('\n').filter((l) => l.includes('Set up the'))).toHaveLength(1)
    await again.call('orgLaunch'); expect(g.titles()).toEqual(['people', 'general']); expect(g.repo('fernhill/fernhill-kb')!.asked).toHaveLength(2)
  }, 60_000)
  it('will not take over something that is already there', async () => {
    g.have({ name: 'fernhill/fernhill-kb', by: 'nadia-osei' }); const nadia = computer('nadia-osei'); await nadia.call('orgSave', DRAFT); await expect(nadia.call('orgLaunch')).rejects.toThrow('already has something called fernhill-kb'); expect(existsSync(join(w.dir, 'created.json'))).toBe(false)
  })
  it('says who was not invited, and launches all the same', async () => {
    const nadia = computer('nadia-osei'); await nadia.call('orgSave', { ...DRAFT, people: [...PEOPLE, { login: 'not-a-person', name: 'Ada Moss', title: '', area: 'other', admin: false }] }); const { notes } = await nadia.call<{ notes: string[] }>('orgLaunch')
    expect(notes).toHaveLength(1); expect(notes[0]).toContain('2 of 3 invitations went out. Ada Moss: GitHub knows nobody by that username.')
  }, 60_000)
})

describe('joining with an Organization ID', () => {
  it('takes an invited person all the way in, with everything already filled in', async () => {
    const { id } = await launched(), theo = computer('theo-lind')
    expect(await theo.call<JoinView>('joinLook', { id })).toMatchObject({ state: 'invited', login: 'theo-lind', by: { name: 'Nadia Osei' }, chat: true, days: 7 })
    await theo.call('joinAccept', { id }); expect(await theo.call<JoinView>('joinLook', { id })).toMatchObject({ state: 'ready', repo: 'fernhill/fernhill-kb' })
    const j = await theo.call<Joined>('joinEnter', { id }); expect(j).toMatchObject({ state: 'set', chat: true, canSave: true, you: { name: 'Theo Lind', title: 'Operations manager', area: 'operations', admin: false }, org: { name: 'Fernhill Supply', by: { name: 'Nadia Osei' }, claude: 'company' } })
    await theo.call('joinDone', { name: 'Theo Lind', title: 'Operations manager', area: 'operations' }); await theo.call('joinDone', { name: 'Theo Lind', title: 'Operations manager', area: 'operations' }); await theo.call('update', { setupDone: true })
    const s = await theo.call<AppState>('state'); expect(s.settings).toMatchObject({ name: 'Theo Lind', initials: 'tl', team: 'Fernhill Supply', about: { company: 'We sell garden tools.' }, path: { kind: 'team', seat: 'operations' } }); expect(s.workspaces.filter((x) => x.mine).map((x) => x.name)).toEqual(['Daily Operations'])
    // Not an administrator, whatever is written on this computer
    await theo.call('orgCheck'); expect((await theo.call<AppState>('state')).org.admin).toBe(false); await expect(theo.call('orgChange', { edit: { claude: 'own' } })).rejects.toThrow('Only an administrator'); await expect(theo.call('orgInvite', { login: 'sol-reyes' })).rejects.toThrow('Only an administrator'); await expect(theo.call('orgShut', { login: 'priya-raman' })).rejects.toThrow('Only an administrator')
  }, 60_000)
  it('tells an uninvited person nothing, in the same words as for an ID that leads nowhere', async () => {
    const { id } = await launched(), sol = computer('sol-reyes'), real = await sol.call<JoinView>('joinLook', { id }), none = await sol.call<JoinView>('joinLook', { id: 'BIRCH-0000-01AG' })
    expect(real).toEqual({ state: 'none', login: 'sol-reyes' }); expect(none).toEqual(real); await sol.call('joinAccept', { id }); await expect(sol.call('joinEnter', { id })).rejects.toThrow('has not let this account in'); expect(JSON.stringify(await sol.call('state'))).not.toMatch(/fernhill/i); expect(existsSync(join(sol.home, 'fernhill-kb'))).toBe(false)
    expect(await sol.call<JoinView>('joinLook', { id: 'FERN-14SC-0PJ7' })).toEqual({ state: 'wrong' }); g.offline(true); expect(await sol.call<JoinView>('joinLook', { id })).toEqual({ state: 'offline' })
  }, 60_000)
  it('moves on by itself after a late invitation, and handles one that ran out', async () => {
    const { nadia, id } = await launched(), mara = computer('mara-quinn'), theo = computer('theo-lind'); expect((await mara.call<JoinView>('joinLook', { id })).state).toBe('none'); await nadia.call('orgInvite', { login: 'mara-quinn' }); expect((await mara.call<JoinView>('joinLook', { id })).state).toBe('invited')
    g.age('theo-lind'); expect(await theo.call<JoinView>('joinLook', { id })).toEqual({ state: 'expired', login: 'theo-lind', by: 'Nadia Osei' }); expect((await nadia.call<PersonState[]>('orgPeople')).find((p) => p.login === 'theo-lind')!.state).toBe('expired')
    await nadia.call('orgInvite', { login: 'theo-lind' }); expect((await theo.call<JoinView>('joinLook', { id })).state).toBe('invited')
  }, 60_000)
  it('asks GitHub again when the line drops once, says so when it stays down, and never sends a change twice', async () => {
    const { GitHub, NO_NET } = await import('../src/main/github'), sent: string[] = [], line = (drops: number) => new GitHub(async () => 't', (async (_: string, i: RequestInit) => { sent.push(i.method!); if (drops-- > 0) throw new TypeError('fetch failed'); return new Response('{"ok":1}') }) as unknown as typeof fetch)
    expect(await line(1).call('user')).toEqual({ status: 200, data: { ok: 1 } }); await expect(line(2).call('user')).rejects.toThrow(NO_NET); sent.length = 0; await expect(line(1).call('x', { method: 'PUT' })).rejects.toThrow(NO_NET); expect(sent).toEqual(['PUT'])
    const { id } = await launched(), theo = computer('theo-lind'); g.offline(true); await expect(theo.call('joinEnter', { id })).rejects.toThrow(NO_NET); g.offline(false); await expect(theo.call('joinEnter', { id })).rejects.toThrow('GitHub has not let this account in yet')
  }, 60_000)
  it('still works when setup was never finished, or the file is broken or too new', async () => {
    const { id } = await launched(), theo = computer('theo-lind'); await theo.call('joinAccept', { id }); expect((await theo.call<Joined>('joinEnter', { id })).state).toBe('set')
    for (const [text, state] of [['{ broken', 'unreadable'], ['{"format":9}', 'newer']] as const) { w.colleague(ORG_FILE, text); expect(await theo.call<Joined>('joinEnter', { id })).toMatchObject({ state, org: null, you: null }); expect((await theo.call<AppState>('state')).problem).toBeNull() }
    rmSync(join(w.dir, 'colleague'), { recursive: true, force: true }); git(w.dir, 'clone', '--quiet', w.origin, join(w.dir, 'colleague')); execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'rm', '--quiet', ORG_FILE], { cwd: join(w.dir, 'colleague') }); git(join(w.dir, 'colleague'), '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-qm', 'x'); git(join(w.dir, 'colleague'), 'push', '-q')
    expect(await theo.call<Joined>('joinEnter', { id })).toMatchObject({ state: 'unfinished', org: null })
  }, 60_000)
})

describe('looking after an organization', () => {
  const yes = (c: ReturnType<typeof computer>, p: Proposal, rulesConfirmed = false) => c.call<Proposal>('approve', { id: p.id, hash: p.hash, rulesConfirmed })
  it('saves a change only after an administrator approves it, and asks twice when it binds everyone', async () => {
    const { nadia } = await launched(), before = git(w.origin, 'rev-parse', 'main'), theo = { login: 'sol-reyes', name: 'Sol Reyes', title: 'Driver', area: 'operations', admin: false }
    let p = await nadia.call<Proposal>('orgChange', { edit: { people: [...saved().org.people, theo] } }); expect(p).toMatchObject({ status: 'ready', problems: [], rules: false, policy: false }); expect(p.files[0]!.turns).toEqual([{ add: true, text: 'Sol Reyes, Driver. Operations. On GitHub as sol-reyes.' }]); expect(git(w.origin, 'rev-parse', 'main')).toBe(before)
    // A second change before the first is approved goes into the same draft
    p = await nadia.call<Proposal>('orgChange', { edit: { claude: 'own' } }); expect(p.policy).toBe(true); expect((await nadia.call<AppState>('state')).proposals.filter((x) => x.status === 'ready')).toHaveLength(1)
    await expect(yes(nadia, p)).rejects.toThrow('Confirm it first'); expect(git(w.origin, 'rev-parse', 'main')).toBe(before); await yes(nadia, p, true); await expect.poll(async () => { await nadia.call('sync'); return saved().org.claude }, { timeout: 20_000 }).toBe('own'); expect(saved().org.people.at(-1)).toMatchObject({ name: 'Sol Reyes' })
  }, 60_000)
  it('stops a change when GitHub no longer calls the person an administrator', async () => {
    const { nadia } = await launched(), p = await nadia.call<Proposal>('orgChange', { edit: { works: 'Mornings only.' } }), kb = g.repo('fernhill/fernhill-kb')!; g.orgs.fernhill!.people['nadia-osei'] = 'member'; kb.people['nadia-osei'] = 'push'
    await yes(nadia, p); expect((await nadia.call<AppState>('state')).proposals.find((x) => x.id === p.id)).toMatchObject({ status: 'stuck', note: expect.stringContaining('Only an administrator') }); expect(saved().org.works).toBe('Two shifts.')
  }, 60_000)
  it('takes away access to both, says so when it could not, and never locks an administrator out', async () => {
    const { nadia, id } = await launched(), theo = computer('theo-lind'); await theo.call('joinAccept', { id }); expect((await nadia.call<PersonState[]>('orgPeople')).map((p) => [p.name, p.state, p.admin])).toEqual([['Nadia Osei', 'joined', true], ['Theo Lind', 'joined', false], ['Priya Raman', 'asked', true], ['Jonah Vale', 'username', false]])
    await nadia.call('orgShut', { login: 'theo-lind' }); expect(await theo.call<JoinView>('joinLook', { id })).toEqual({ state: 'none', login: 'theo-lind' }); expect(g.repo('fernhill/fernhill-kb-chat')!.people['theo-lind']).toBeUndefined(); await expect(nadia.call('orgShut', { login: 'nadia-osei' })).rejects.toThrow('cannot remove yourself')
    g.orgs.fernhill!.people['mara-quinn'] = 'admin'; await expect(nadia.call('orgShut', { login: 'mara-quinn' })).rejects.toThrow('They can still open it')
  }, 60_000)
  it('names nobody where anyone can read, without a yes of its own', async () => {
    const { nadia } = await launched(); await expect(nadia.call('visibility', { isPublic: true, sure: true })).rejects.toThrow('names of your people'); expect(existsSync(join(w.dir, 'public'))).toBe(false)
    writeFileSync(join(w.dir, 'public'), ''); await expect(nadia.call('orgChange', { edit: { works: 'x' } })).rejects.toThrow('Say yes to naming people')
  }, 60_000)
  it('turns a Knowledge Base one person already has into an organization, and keeps its ID', async () => {
    w.done(); w = makeWorld({ shared: false }); g.close(); g = await hub(w.dir, structuredClone(FERNHILL)); g.have({ id: KB_ID, name: 'nadia-osei/fernhill-kb', by: 'nadia-osei' })
    const nadia = computer('nadia-osei'); git(w.dir, 'clone', '--quiet', w.origin, join(nadia.home, 'fernhill-kb')); Object.assign(nadia.b.settings.value, { setupDone: true, repo: 'nadia-osei/fernhill-kb', folder: join(nadia.home, 'fernhill-kb'), company: 'Fernhill Supply', name: 'Nadia Osei', initials: 'no', github: '7+nadia-osei', title: 'Owner', path: { kind: 'solo', crew: 'alone', seat: 'lead' }, about: { company: 'We sell garden tools.', work: 'Everything' } })
    await nadia.call('orgSave', {}); expect((await nadia.call<AppState>('state')).org.draft).toMatchObject({ name: 'Fernhill Supply', about: 'We sell garden tools.', home: { how: 'move' }, you: { name: 'Nadia Osei', title: 'Owner' } })
    await nadia.call('orgSave', { home: { how: 'move', owner: 'fernhill', repoName: '', repo: '' }, people: PEOPLE, workspaces: [SPACE] }); const { id } = await nadia.call<{ id: string }>('orgLaunch'); expect(id).toBe('FERNHILL-14SC-0PJ6'); expect(g.repo('fernhill/fernhill-kb')).toBeTruthy(); expect(g.repo('fernhill/fernhill-kb-chat')).toBeTruthy(); expect(saved().org.people).toHaveLength(4)
    const s = await nadia.call<AppState>('state'); expect(s.settings).toMatchObject({ repo: 'fernhill/fernhill-kb', setupDone: true, path: { kind: 'team' }, about: { work: 'Everything' } })
  }, 60_000)
})
