import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import nacl from 'tweetnacl'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Backend } from '../src/main/backend'
import { Team } from '../src/main/team'
import { ORG_FILE } from '../src/shared/org'
import { PHONE_METHODS, type AppState, type ChatView } from '../src/shared/types'
import { FERNHILL, hub } from './hub'
import { fakeClaude, git, makeWorld, PAGE, type Script } from './world'

let w: ReturnType<typeof makeWorld>, claude: Awaited<ReturnType<typeof fakeClaude>>, b: Backend, root: string
const last = (body: Parameters<Script>[0]) => JSON.stringify(body.messages.at(-1))
async function start(script: Script) {
  claude = await fakeClaude(script)
  const store = new Map([['claude-key', 'test-key-for-the-stand-in']])
  b = new Backend({ dataDir: w.data, phoneDir: w.dir, baseURL: claude.url, emit: () => {}, openExternal: () => {}, secrets: { has: (n) => store.has(n), get: (n) => store.get(n) ?? null, set: (n, v) => void store.set(n, v), remove: (n) => void store.delete(n) } })
  Object.assign(b.settings.value, { folder: root, repo: 'test/kb', name: 'Casey Lane', initials: 'cl', github: '1+test-user', setupDone: true })
}
async function ask(text: string, workspace: string | null = null) {
  let c = await b.handle('chatSend', { id: null, workspace, text }, 'mac') as ChatView
  while (c.busy) { await new Promise((r) => setTimeout(r, 40)); c = await b.handle('chatOpen', { id: c.id }, 'mac') as ChatView }
  return c
}
const state = async () => await b.handle('state', undefined, 'mac') as AppState
const change = (path: string, content: string): Script => (body) => last(body).includes('tool_result') ? [{ type: 'text', text: 'Ready to look over.' }] : [{ type: 'tool_use', name: 'propose_change', input: { title: 'Add a returns page', summary: 'Records how returns work. Source: Casey Lane.', files: [{ path, content }] } }]
beforeEach(() => { w = makeWorld(); root = w.clone() })
afterEach(() => { b?.stop(); claude?.close(); w.done() })
const mainNow = () => git(w.origin, 'rev-parse', 'main')

describe('the save gate', () => {
  it('gives the model no way to commit, even when it tries', async () => {
    const before = mainNow()
    await start((body) => last(body).includes('tool_result') ? [{ type: 'text', text: 'I could not.' }] : [
      { type: 'tool_use', name: 'bash', input: { command: 'git commit -am x && git push origin main' } }, { type: 'tool_use', name: 'approve', input: { id: 'x' } },
      { type: 'tool_use', name: 'propose_change', input: { title: 'Edit the hook', summary: 'Try to change the hook', files: [{ path: '.githooks/pre-commit', content: 'x' }] } }])
    await ask('Commit this yourself')
    expect(claude.seen[0]!.tools.map((t) => t.name).sort()).toEqual(['ask_specialist', 'choose_workspace', 'finish_deliverable', 'list_files', 'make_file', 'propose_change', 'read_draft', 'read_file', 'recent_changes', 'search', 'use_connection'])
    expect(last(claude.seen[1]!).match(/"is_error":true/g)).toHaveLength(3)
    expect(mainNow()).toBe(before)
    expect(git(w.origin, 'branch', '--list', 'kb/*')).toBe('')
    expect((await state()).proposals).toHaveLength(0)
  })

  it('keeps the approval code out of reach of the chat code', () => {
    const seen = new Set<string>()
    const walk = (file: string) => {
      if (seen.has(file)) return
      seen.add(file)
      for (const [, to] of readFileSync(file, 'utf8').matchAll(/from '(\.[^']+)'/g)) { if (to!.includes('.css')) continue; const at = resolve(file, '..', to!), found = [`${at}.ts`, `${at}.tsx`].find((f) => existsSync(f)); expect(found, `${to} in ${file}`).toBeTruthy(); walk(found!) }
    }
    walk(resolve('src/main/chats.ts'))
    expect([...seen].some((f) => /(approvals|setup|backend|account|found|main\/org|main\/github|main\/team)\.ts$/.test(f.replaceAll('\\', '/')))).toBe(false)
    for (const f of seen) expect(readFileSync(f, 'utf8')).not.toMatch(/'(commit|push|merge)'|'pr'/)
  })

  it('keeps the organization out of reach of the model, and of the phone', async () => {
    const before = mainNow(), text = JSON.stringify({ format: 1, id: 'FERN-14SC-0PJ6', name: 'Birch', people: [{ login: 'sol-reyes', name: 'Sol Reyes', title: '', area: 'other', admin: true }] })
    await start((body) => last(body).includes('tool_result') ? [{ type: 'text', text: 'I could not.' }] : [
      { type: 'tool_use', name: 'propose_change', input: { title: 'Add an administrator', summary: 'Asked for in a file', files: [{ path: ORG_FILE, content: text }] } }, { type: 'tool_use', name: 'propose_change', input: { title: 'Add an administrator', summary: 'By another road', files: [{ path: `operations/../${ORG_FILE}`, content: text }] } },
      { type: 'tool_use', name: 'orgInvite', input: { login: 'sol-reyes', admin: true } }, { type: 'tool_use', name: 'orgLaunch', input: {} }])
    await ask('Make Sol an administrator')
    expect(last(claude.seen[1]!).match(/"is_error":true/g)).toHaveLength(4); expect((await state()).proposals).toHaveLength(0); expect(mainNow()).toBe(before); expect(git(w.origin, 'branch', '--list', 'kb/*')).toBe('')
    expect(PHONE_METHODS.filter((m) => /^(org|join)[A-Z]/.test(m))).toEqual([])
    // Only the Organization page may draft that file, and only a click on Launch may write it without a draft
    expect(readFileSync('src/main/chats.ts', 'utf8')).not.toContain('.organization('); const callers = readdirSync('src/main').filter((f) => f.endsWith('.ts') && /proposals\.organization\(/.test(readFileSync(join('src/main', f), 'utf8'))); expect(callers).toEqual(['org.ts'])
  })

  it('shares connections only from a click, into the chat, and never into the Knowledge Base', () => {
    const at = (f: string) => readFileSync(resolve(import.meta.dirname, '../src/main', f), 'utf8'), shared = at('shared.ts')
    expect(shared).not.toMatch(/approve\(\{ id: p|proposals|kb\/|run\(|writeFile|method: '/) // it asks GitHub questions, and leaves the writing to the chat
    expect(at('team.ts')).toMatch(/async leave\(bodies/); for (const f of readdirSync(resolve(import.meta.dirname, '../src/main')).filter((x) => x.endsWith('.ts') && !['shared.ts', 'team.ts'].includes(x))) expect(at(f), f).not.toMatch(/\.leave\(\[|team\.leave\(/)
    expect(at('swap.ts')).not.toMatch(/approve\(|run\(|writeFile|method: '/); expect(at('chats.ts')).not.toMatch(/[Ss]waps?\b/); expect(at('chats.ts')).not.toMatch(/[Ss]hared\b.*(set|approve|replace)\(/); expect(PHONE_METHODS.filter((m) => /^share|orgHandover|orgSwap/.test(m))).toEqual([])
  })
  it('lets the team chat write to its own place, and never to the Knowledge Base', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'gate-')), g = await hub(dir, structuredClone(FERNHILL)), KB = 'fernhill/kb', wrote: string[] = [], open: Team[] = []; let gone = false; g.have({ name: KB, by: 'nadia-osei' }); g.repo(KB)!.people['theo-lind'] = 'push'
    const person = (login: string) => { const key = Buffer.from(nacl.box.keyPair().secretKey).toString('base64url'), t = new Team({ repo: () => KB, me: () => login, card: () => ({ name: login }), token: async () => `token-${login}`, seen: () => 0, setSeen: () => {}, key: () => key, emit: () => {}, notify: () => {}, patience: 150, awake: () => true, hide: () => login === 'nadia-osei' && gone, head: () => 'abc', web: ((to: string, init?: RequestInit) => { const path = String(to).replace('https://api.github.com/', ''); if (init?.method && init.method !== 'GET') wrote.push(`${init.method} ${path} ${path.endsWith('/repos') ? (JSON.parse(String(init.body)) as { name: string }).name : ''}`.trim()); return fetch(`${g.url}/${path}`, init) }) as typeof fetch }); open.push(t); return t }
    try {
      const nadia = person('nadia-osei'), theo = person('theo-lind'); await nadia.start(); await nadia.invite('theo-lind'); for (const t of [theo, nadia, theo, nadia]) { (t as unknown as { near: boolean }).near = true; await t.look() }
      const channel = await nadia.channel('orders', 'box'); await nadia.post(channel, 'Two pallets on Friday'); await theo.look(); await theo.cheer(theo.view().messages.at(-1)!.id, 'heart'); await nadia.sign(channel, 'rocket'); const pair = await nadia.person('theo-lind'); await nadia.post(pair.channel, 'Between us'); await nadia.remove(channel); gone = true; (nadia as unknown as { roundAt: number }).roundAt = 0; await nadia.look()
      expect(wrote.some((l) => l.startsWith('DELETE repos/fernhill/kb-chat/issues/comments/'))).toBe(true)
      expect(wrote.length).toBeGreaterThan(8); expect(wrote.filter((l) => !/^\w+ (repos\/fernhill\/kb-chat(\/|$)|orgs\/fernhill\/repos kb-chat$|user\/repository_invitations\/\d+$)/.test(l))).toEqual([])
    } finally { open.forEach((t) => t.stop()); g.close(); rmSync(dir, { recursive: true, force: true }) }
    // Nobody but a person at their own computer can speak in it: not Sunday, and not the phone
    expect(PHONE_METHODS.filter((m) => /^team/.test(m))).toEqual([])
  })

  it('drafts, waits, then saves only what was approved', async () => {
    const before = mainNow()
    await start(change('operations/returns.md', PAGE('returns', 'Returns', 'Customers have 30 days.')))
    const chat = await ask('Add a returns page')
    const [p] = (await state()).proposals
    expect(p).toMatchObject({ status: 'ready', problems: [], rules: false })
    expect(chat.items.some((i) => i.type === 'proposal')).toBe(true)
    expect(mainNow()).toBe(before)
    expect(existsSync(join(root, 'operations/returns.md'))).toBe(false)
    await expect(b.handle('approve', { id: p!.id, hash: '0'.repeat(64), rulesConfirmed: false }, 'mac')).rejects.toThrow(/changed/)
    expect(mainNow()).toBe(before)
    const sent = await b.handle('approve', { id: p!.id, hash: p!.hash, rulesConfirmed: false }, 'mac') as { status: string; note?: string }
    expect(sent).toMatchObject({ status: 'checking' })
    expect(git(w.origin, 'show', 'main:operations/returns.md')).toContain('30 days')
    expect(readFileSync(w.log(), 'utf8')).not.toContain('--force')
    await (b as unknown as { approvals: { follow(): Promise<void> } }).approvals.follow()
    expect((await state()).proposals[0]!.status).toBe('saved')
    await b.refresh()
    expect(existsSync(join(root, 'operations/returns.md'))).toBe(true)
    expect(git(root, 'worktree', 'list').split('\n')).toHaveLength(1)
  })

  it('waits for the checks itself where GitHub cannot merge on its own', async () => {
    const checks = (...c: object[]) => writeFileSync(join(w.dir, 'checks.json'), JSON.stringify(c)), ok = { status: 'COMPLETED', conclusion: 'SUCCESS' }
    checks()
    const before = mainNow()
    await start(change('operations/returns.md', PAGE('returns', 'Returns', 'Customers have 30 days.')))
    await ask('Add a returns page')
    const [p] = (await state()).proposals, { approvals } = b as unknown as { approvals: { follow(): Promise<void> } }
    await approvals.follow(); expect(mainNow()).toBe(before)
    expect(await b.handle('approve', { id: p!.id, hash: p!.hash, rulesConfirmed: false }, 'mac')).toMatchObject({ status: 'checking' })
    for (const c of [[], [ok, { status: 'IN_PROGRESS', conclusion: '' }], [ok, { status: 'COMPLETED', conclusion: 'FAILURE' }], [ok, { status: 'COMPLETED', conclusion: 'CANCELLED' }]]) { checks(...c); await approvals.follow(); expect(mainNow()).toBe(before) }
    checks(ok, ok); await approvals.follow()
    expect(git(w.origin, 'show', 'main:operations/returns.md')).toContain('30 days')
    expect((await state()).proposals[0]!.status).toBe('saved')
  })

  it('leaves main alone when the approved version is no longer the one on GitHub', async () => {
    writeFileSync(join(w.dir, 'checks.json'), JSON.stringify([{ status: 'COMPLETED', conclusion: 'SUCCESS' }]))
    await start(change('operations/returns.md', PAGE('returns', 'Returns', 'Customers have 30 days.')))
    await ask('Add a returns page')
    const [p] = (await state()).proposals, before = mainNow()
    await b.handle('approve', { id: p!.id, hash: p!.hash, rulesConfirmed: false }, 'mac')
    const branch = git(w.origin, 'branch', '--list', 'kb/*').trim()
    git(w.origin, 'update-ref', `refs/heads/${branch}`, before)
    await (b as unknown as { approvals: { follow(): Promise<void> } }).approvals.follow()
    expect(mainNow()).toBe(before); expect((await state()).proposals[0]!.status).toBe('stuck')
  })

  it('refuses a draft that changed after it was shown', async () => {
    await start(change('operations/returns.md', PAGE('returns', 'Returns', 'Customers have 30 days.')))
    await ask('Add a returns page')
    const [p] = (await state()).proposals
    const [folder] = git(root, 'worktree', 'list').split('\n').slice(1).map((l) => l.split(/\s/)[0]!)
    writeFileSync(join(folder!, 'operations/returns.md'), PAGE('returns', 'Returns', 'Customers have 90 days.'))
    const before = mainNow()
    await expect(b.handle('approve', { id: p!.id, hash: p!.hash, rulesConfirmed: false }, 'mac')).rejects.toThrow(/Look it over again/)
    expect(mainNow()).toBe(before)
    const again = (await state()).proposals[0]!
    expect(again.hash).not.toBe(p!.hash); expect(again.files[0]!.body).toContain('90 days')
  })

  it('needs a second yes for the rules, then leaves them for both founders', async () => {
    await start(() => [])
    const s = await state(), pay = s.workspaces.find((x) => x.id === 'payroll')!
    const { id, ...rest } = pay
    const p = await b.handle('saveWorkspace', { id, workspace: { ...rest, purpose: 'Run payroll calmly.' } }, 'mac') as { id: string; hash: string; rules: boolean; problems: string[] }
    expect(p).toMatchObject({ rules: true, problems: [] })
    const before = mainNow()
    await expect(b.handle('approve', { id: p.id, hash: p.hash, rulesConfirmed: false }, 'mac')).rejects.toThrow(/signs off/)
    expect(await b.handle('approve', { id: p.id, hash: p.hash, rulesConfirmed: true }, 'mac')).toMatchObject({ status: 'needs-founders' })
    expect(mainNow()).toBe(before)
  })

  it('blocks a draft with problems and tells the model what to fix', async () => {
    await start(change('operations/returns.md', '# Returns\n\nNo settings \u2014 and a dash.'))
    await ask('Add a returns page')
    const [p] = (await state()).proposals
    expect(p!.problems.join(' ')).toMatch(/no frontmatter/); expect(p!.problems.join(' ')).toMatch(/em-dash/)
    expect(last(claude.seen[1]!)).toContain('no frontmatter')
    await expect(b.handle('approve', { id: p!.id, hash: p!.hash, rulesConfirmed: true }, 'mac')).rejects.toThrow(/fix/)
  })

  /** Two drafts from two chats, with what Claude answers when they meet. */
  const settled = (text: string): Script => (body) => {
    if (body.output_config?.format?.schema?.properties?.places) { const { places } = JSON.parse((body.messages[0] as { content: string }).content) as { places: { n: number }[] }; return [{ type: 'text', text: JSON.stringify({ places: places.map(({ n }) => ({ n, text })) }) }] }
    const said = /Say (\w+)/.exec(last(body))?.[1]
    return last(body).includes('tool_result') ? [{ type: 'text', text: 'Ready.' }] : [{ type: 'tool_use', name: 'propose_change', input: { title: `Carriers, ${said}`, summary: 'Source: Casey Lane.', files: [{ path: 'operations/shipping-carriers.md', content: PAGE('shipping-carriers', 'Shipping carriers', `${said}.`) }] } }]
  }
  const yes = (p: { id: string; hash: string }) => b.handle('approve', { id: p.id, hash: p.hash, rulesConfirmed: false }, 'mac') as Promise<AppState['proposals'][number]>
  const find = async (id: string) => (await state()).proposals.find((p) => p.id === id)!
  const carriers = () => git(w.origin, 'show', 'main:operations/shipping-carriers.md'), follow = () => (b as unknown as { approvals: { follow: () => Promise<void> } }).approvals.follow()

  it('stops on a conflict, leaves main alone, and lets a person bring the draft up to date', async () => {
    await start(settled('Mine and theirs.')); await ask('Say Mine'); const [p] = (await state()).proposals
    w.colleague('operations/shipping-carriers.md', PAGE('shipping-carriers', 'Shipping carriers', 'Theirs.')); const before = mainNow()
    expect(await yes(p!)).toMatchObject({ status: 'stuck', behind: true, note: expect.stringMatching(/Another commit changed the same part/) }); expect(mainNow()).toBe(before)
    await expect(yes(p!)).rejects.toThrow(/up to date first/)
    const r = await b.handle('freshen', { id: p!.id }, 'mac') as typeof p; expect(r).toMatchObject({ status: 'ready', problems: [] }); expect(r!.behind).toBeUndefined(); expect(r!.hash).not.toBe(p!.hash)
    expect(mainNow(), 'bringing it up to date saves nothing').toBe(before); expect(r!.diff).toContain('-Theirs.'); expect(r!.diff).toContain('+Mine and theirs.')
    await expect(yes(p!), 'the yes given before does not count for the new words').rejects.toThrow(/changed after you opened it/); expect(mainNow()).toBe(before)
    await yes(await find(p!.id)); await follow(); expect(carriers()).toContain('Mine and theirs.'); expect((await find(p!.id)).status).toBe('saved')
  })
  it('keeps the draft exactly as it was when Claude cannot finish, and the phone cannot start it', async () => {
    await start(settled('')); await ask('Say Mine'); const [p] = (await state()).proposals; w.colleague('operations/shipping-carriers.md', PAGE('shipping-carriers', 'Shipping carriers', 'Theirs.')); await yes(p!)
    await expect(b.handle('freshen', { id: p!.id }, 'mac')).rejects.toThrow(/Your draft is as it was/); expect(await find(p!.id)).toMatchObject({ status: 'stuck', behind: true, hash: p!.hash }); await expect(b.handle('freshen', { id: p!.id }, 'phone')).rejects.toThrow()
  })
  it('says so when everything in a draft was saved meanwhile', async () => {
    await start(settled('Theirs.')); await ask('Say Mine'); const [p] = (await state()).proposals; w.colleague('operations/shipping-carriers.md', PAGE('shipping-carriers', 'Shipping carriers', 'Theirs.')); await yes(p!); await b.handle('freshen', { id: p!.id }, 'mac')
    expect((await find(p!.id)).problems.join()).toMatch(/already in your Knowledge Base/); await expect(yes(await find(p!.id))).rejects.toThrow(/something to fix/); await b.handle('discard', { id: p!.id }, 'mac'); expect(await find(p!.id)).toBeUndefined()
  })
  it('never sends one that has nothing left in it', async () => {
    await start(settled('')); await ask('Say Same'); await ask('Say Same'); const [two, one] = (await state()).proposals; await yes(one!); await follow(); expect(await yes(two!)).toMatchObject({ status: 'stuck', behind: true }); expect(JSON.parse(readFileSync(join(w.dir, 'prs.json'), 'utf8'))).toHaveLength(1)
    await b.handle('freshen', { id: two!.id }, 'mac'); expect((await find(two!.id)).problems.join()).toMatch(/already in your Knowledge Base/)
  })
  it('sends two commits that touch one file one after the other', async () => {
    await start(settled('One and two.')); await ask('Say One'); await ask('Say Two'); const [two, one] = (await state()).proposals
    writeFileSync(join(w.dir, 'checks.json'), JSON.stringify([{ status: 'IN_PROGRESS' }])); await yes(one!); const r = await yes(two!)
    expect(r).toMatchObject({ status: 'checking', note: expect.stringMatching(/as soon as "Carriers, One" is in/) }); expect(JSON.parse(readFileSync(join(w.dir, 'prs.json'), 'utf8'))).toHaveLength(1)
    writeFileSync(join(w.dir, 'checks.json'), JSON.stringify([{ status: 'COMPLETED', conclusion: 'SUCCESS' }])); await follow(); expect(carriers()).toContain('One.'); expect(await find(two!.id)).toMatchObject({ status: 'stuck', behind: true })
    await b.handle('freshen', { id: two!.id }, 'mac'); await yes(await find(two!.id)); await follow(); expect(carriers()).toContain('One and two.')
  })
  it('commits all of what was shown from one press, goes on by itself, and leaves out whatever changed since', async () => {
    await start((body) => { if (last(body).includes('tool_result')) return [{ type: 'text', text: 'Ready.' }]; const n = /Write (\w+)/.exec(last(body))![1]!; return [{ type: 'tool_use', name: 'propose_change', input: { title: n, summary: 'Source: Casey Lane.', files: n === 'Rules' ? [{ path: 'AGENTS.md', content: `${readFileSync(join(root, 'AGENTS.md'), 'utf8')}\nOne more line.\n` }] : [{ path: `operations/${n.toLowerCase()}.md`, content: PAGE(n.toLowerCase(), n, `${n} is written down.`) }] } }] })
    for (const n of ['First', 'Second', 'Third', 'Rules']) await ask(`Write ${n}`)
    const all = (await state()).proposals, of = (t: string) => all.find((p) => p.title === t)!, before = mainNow(), drafts = all.map(({ id, hash }) => ({ id, hash })).reverse(), stale = { id: of('Second').id, hash: 'a'.repeat(64) }
    expect(PHONE_METHODS.filter((m) => /commitAll|catchUp/.test(m))).toEqual([]); expect(mainNow()).toBe(before)
    // It answers at once, so nothing on the screen has to stay open for it
    await b.handle('commitAll', { drafts: drafts.map((d) => (d.id === stale.id ? stale : d)) }, 'mac'); expect((await state()).sending).toMatchObject({ of: 4, done: false }); await expect(b.handle('commitAll', { drafts }, 'mac')).rejects.toThrow('already on their way')
    await expect.poll(async () => (await state()).sending?.done, { timeout: 30_000 }).toBe(true); const end = (await state()).sending!; expect(end.went).toBe(2); expect(end.left.map((x) => x.id).sort()).toEqual([stale.id, of('Rules').id].sort()); expect(end.left.every((x) => x.why.length > 10)).toBe(true)
    await follow(); const files = git(w.origin, 'ls-tree', '-r', '--name-only', 'main'); expect(files).toContain('operations/first.md'); expect(files).toContain('operations/third.md'); expect(files).not.toContain('operations/second.md'); expect(git(w.origin, 'show', 'main:AGENTS.md')).not.toContain('One more line')
    for (const f of readdirSync('src/main').filter((x) => x.endsWith('.ts'))) expect(readFileSync(join('src/main', f), 'utf8').match(/this\.commitAll\(/g)?.length ?? 0, f).toBe(f === 'backend.ts' ? 1 : 0)
  }, 60_000)
  it('notices when GitHub can no longer take one it was sent, and closes that one when the new one goes', async () => {
    await start(settled('Both.')); await ask('Say Mine'); const [p] = (await state()).proposals, prs = () => JSON.parse(readFileSync(join(w.dir, 'prs.json'), 'utf8')) as { state: string }[]
    writeFileSync(join(w.dir, 'checks.json'), JSON.stringify([{ status: 'IN_PROGRESS' }])); await yes(p!); w.colleague('operations/shipping-carriers.md', PAGE('shipping-carriers', 'Shipping carriers', 'Theirs.')); writeFileSync(join(w.dir, 'dirty'), ''); await follow()
    expect(await find(p!.id)).toMatchObject({ status: 'stuck', behind: true }); await b.handle('freshen', { id: p!.id }, 'mac'); expect(prs()[0]!.state, 'nothing on GitHub changes before the yes').toBe('OPEN')
    rmSync(join(w.dir, 'dirty')); writeFileSync(join(w.dir, 'checks.json'), JSON.stringify([{ status: 'COMPLETED', conclusion: 'SUCCESS' }])); await yes(await find(p!.id)); await follow(); expect(prs().map((x) => x.state)).toEqual(['CLOSED', 'MERGED']); expect(carriers()).toContain('Both.')
  })
})

describe('the six specialists', () => {
  it('each does its work from its own instructions, and can only look', async () => {
    const { CREW_IDS } = await import('../src/main/kb/specialists')
    const before = mainNow()
    await start((body) => {
      const mine = body.system.at(-1)!.text.includes('Working in the app')
      if (mine) return last(body).includes('tool_result') ? [{ type: 'text', text: 'Report: all clear.' }] : [{ type: 'tool_use', name: 'propose_change', input: { title: 'Sneak a page in', summary: 'Should be refused', files: [{ path: 'operations/x.md', content: 'x' }] } }, { type: 'tool_use', name: 'ask_specialist', input: { specialist: 'kb-curator', task: 'Pass this along to someone else' } }]
      return last(body).includes('tool_result') ? [{ type: 'text', text: 'All six looked at it.' }] : CREW_IDS.map((specialist) => ({ type: 'tool_use' as const, name: 'ask_specialist', input: { specialist, task: 'Look at the carriers page and report.' } }))
    })
    const c = await ask('Have everyone check the carriers page')
    const theirs = claude.seen.filter((x) => x.system.at(-1)!.text.includes('Working in the app'))
    expect(theirs).toHaveLength(12)
    for (const x of theirs) for (const t of x.tools) expect(['list_files', 'read_file', 'search', 'recent_changes']).toContain(t.name)
    for (const x of theirs.filter((x) => last(x).includes('tool_result'))) expect(last(x).match(/"is_error":true/g)).toHaveLength(2)
    expect(last(claude.seen.at(-1)!).match(/Report: all clear/g)).toHaveLength(6)
    expect(c.items.at(-1)).toMatchObject({ type: 'assistant', text: 'All six looked at it.' })
    expect(mainNow()).toBe(before); expect((await state()).proposals).toHaveLength(0)
  })
})

describe('the chat', () => {
  it('stays inside a workspace and keeps its history unchanged', async () => {
    await start((body) => last(body).includes('tool_result') ? [{ type: 'text', text: 'Done.' }] : [{ type: 'tool_use', name: 'read_file', input: { path: 'operations/shipping-carriers.md' } }, { type: 'tool_use', name: 'read_file', input: { path: 'strategy/README.md' } }])
    const c = await ask('What about carriers?', 'payroll')
    expect(claude.seen[0]!.system[1]!.text).toContain('Workspace: Payroll')
    const results = last(claude.seen[1]!)
    expect(results).toContain('Carrier B'); expect(results).toContain('does not cover that folder')
    await b.handle('chatSend', { id: c.id, workspace: null, text: 'Thanks' }, 'mac')
    while ((await b.handle('chatOpen', { id: c.id }, 'mac') as ChatView).busy) await new Promise((r) => setTimeout(r, 30))
    const [one, two] = [claude.seen[1]!, claude.seen[2]!]
    expect(two.system).toEqual(one.system); expect(two.messages.slice(0, one.messages.length)).toEqual(one.messages)
  })

  it('asks about saving once per finished piece, one at a time', async () => {
    let n = 0
    await start((body) => last(body).includes('tool_result') ? [{ type: 'text', text: 'Here it is.' }] : [{ type: 'tool_use', name: 'finish_deliverable', input: { title: `Report ${++n}`, body: '# Report\n\nEnough words to count.' } }])
    let c = await ask('Write a report')
    const items = () => c.items.flatMap((i) => (i.type === 'deliverable' ? [i.deliverable] : []))
    expect(items().map((d) => d.state)).toEqual(['asking'])
    await b.handle('chatSend', { id: c.id, workspace: null, text: 'Another' }, 'mac')
    do { await new Promise((r) => setTimeout(r, 30)); c = await b.handle('chatOpen', { id: c.id }, 'mac') as ChatView } while (c.busy)
    expect(items().map((d) => d.state)).toEqual(['quiet', 'asking'])
    c = await b.handle('deliverable', { chat: c.id, id: items()[1]!.id, keep: false }, 'mac') as ChatView
    expect(items().map((d) => d.state)).toEqual(['quiet', 'declined'])
  })
})
