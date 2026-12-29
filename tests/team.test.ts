import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import nacl from 'tweetnacl'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { sign, Team } from '../src/main/team'
import { FERNHILL, hub } from './hub'

const KB = 'fernhill/kb', CHAT = `${KB}-chat`, NAMES: Record<string, string> = { 'nadia-osei': 'Nadia', 'theo-lind': 'Theo', 'priya-raman': 'Priya', 'jonah-vale': 'Jonah', 'mara-quinn': 'Mara', 'sol-reyes': 'Sol' }
type Deps = ConstructorParameters<typeof Team>[0]
let dir: string, g: Awaited<ReturnType<typeof hub>>, open: Team[], heard: string[]
const fresh = () => Buffer.from(nacl.box.keyPair().secretKey).toString('base64url')
beforeEach(async () => { dir = mkdtempSync(join(tmpdir(), 'team-')); open = []; heard = []; g = await hub(dir, structuredClone(FERNHILL)); g.have({ name: KB, by: 'nadia-osei' }); for (const p of ['theo-lind', 'priya-raman', 'jonah-vale', 'mara-quinn']) g.repo(KB)!.people[p] = 'push' })
afterEach(() => { open.forEach((t) => t.stop()); g.close(); rmSync(dir, { recursive: true, force: true }) })
/** One computer. The same person may have several, each with its own key. */
function computer(login: string, more: Partial<Deps> = {}) {
  const key = fresh(), t = new Team({ repo: () => KB, me: () => login, card: () => ({ name: NAMES[login]! }), token: async () => `token-${login}`, seen: () => 0, setSeen: () => {}, key: () => key, emit: () => {}, notify: (who, text) => heard.push(`${login}: ${who}: ${text}`), web: ((to: string, init?: RequestInit) => fetch(String(to).replace('https://api.github.com', g.url), init)) as typeof fetch, patience: 150, ...more } as Deps)
  open.push(t); return t
}
const near = async (...all: Team[]) => { for (const t of all) { (t as unknown as { near: boolean }).near = true; await t.look() } for (const t of all) await t.look() }
const said = (t: Team) => t.view().messages.map((m) => m.text), channel = (t: Team, name: string) => t.view().channels.find((c) => c.name === name)!.id
const web = (login: string, path: string, method = 'GET', body?: unknown) => fetch(`${g.url}/${path}`, { method, headers: { authorization: `Bearer token-${login}` }, ...(body ? { body: JSON.stringify(body) } : {}) })
async function set(...logins: string[]) { const nadia = computer('nadia-osei'); await nadia.start(); for (const l of logins) g.repo(CHAT)!.people[l] = 'triage'; const all = [nadia, ...logins.map((l) => computer(l))]; await near(...all); return all }

describe('the four faults in 0.99.7', () => {
  it('1. finds a teammate and their key after more than a hundred introductions', async () => {
    const [nadia, theo] = await set('theo-lind'), hall = g.issues.find((i) => i.title === 'people')!.number
    for (let i = 0; i < 120; i++) await web('nadia-osei', `repos/${CHAT}/issues/${hall}/comments`, 'POST', { body: sign(`kb-key ${Buffer.from(nacl.randomBytes(32)).toString('base64url')}`, { name: `Nadia ${i}` }) })
    g.repo(CHAT)!.people['mara-quinn'] = 'triage'; const mara = computer('mara-quinn'); await near(mara); await near(nadia!)
    expect(nadia!.view().people.find((p) => p.login === 'mara-quinn')).toMatchObject({ canWrite: true }); expect(theo).toBeTruthy()
  }, 30_000)
  it('2. opens private messages on both of one person\u2019s computers', async () => {
    const [nadia, laptop] = await set('theo-lind'), desk = computer('theo-lind'); await near(desk); await near(nadia!, laptop!)
    const { channel: c } = await nadia!.person('theo-lind'); await nadia!.post(c, 'The raise is approved'); await near(laptop!, desk)
    expect(said(laptop!)).toContain('The raise is approved'); expect(said(desk)).toContain('The raise is approved')
    await desk.post(c, 'Thank you'); await near(nadia!, laptop!); expect(said(nadia!)).toContain('Thank you'); expect(said(laptop!), 'what I wrote on my other computer').toContain('Thank you')
    expect(JSON.stringify(g.comments)).not.toMatch(/raise|Thank you/)
  })
  it('3. carries on when setting it up stopped halfway, wherever it stopped', async () => {
    // GitHub made it, and its answer never came back
    await web('nadia-osei', 'orgs/fernhill/repos', 'POST', { name: 'kb-chat', private: true, description: 'Team chat for the Knowledge Base app' })
    let blind = 1; const nadia = computer('nadia-osei', { web: (async (to: string, init?: RequestInit) => { if (blind && String(to).endsWith(CHAT) && !init?.body) { blind--; return new Response('{}', { status: 404 }) } return fetch(String(to).replace('https://api.github.com', g.url), init) }) as typeof fetch })
    await nadia.start(); await nadia.start(); expect(g.titles()).toEqual(['people', 'general'])
    // Someone closed General on GitHub. It comes back instead of being made twice.
    await web('nadia-osei', `repos/${CHAT}/issues/2`, 'PATCH', { state: 'closed' }); await nadia.start(); expect(g.titles()).toEqual(['people', 'general']); expect(nadia.view().channels.map((c) => c.name)).toEqual(['general'])
  })
  it('4. asks for limited access only where GitHub can give it', async () => {
    g.have({ name: 'nadia-osei/own', by: 'nadia-osei' }); g.repo('nadia-osei/own')!.people['theo-lind'] = 'push'; const nadia = computer('nadia-osei', { repo: () => 'nadia-osei/own' }); await nadia.start()
    const asked: unknown[] = [], t = computer('nadia-osei', { repo: () => 'nadia-osei/own', web: (async (to: string, init?: RequestInit) => { if (init?.method === 'PUT') asked.push(JSON.parse(String(init.body ?? '{}'))); return fetch(String(to).replace('https://api.github.com', g.url), init) }) as typeof fetch })
    await t.invite('theo-lind'); expect(asked, 'a choice of access means nothing in a person\u2019s own account').toEqual([{}])
  })
})

describe('nothing is lost, and nothing goes twice', () => {
  it('keeps a message written offline, and sends it once when the connection returns', async () => {
    const [nadia, theo] = await set('theo-lind'), c = channel(theo!, 'general')
    g.offline(true, 'theo-lind'); await theo!.post(c, 'Written on the train').catch(() => {}); await theo!.post(c, 'And this').catch(() => {}); g.offline(false, 'theo-lind')
    await expect.poll(async () => { await theo!.look(); await nadia!.look(); return said(nadia!) }, { timeout: 4000 }).toEqual(['Written on the train', 'And this']); expect(g.comments.filter((x) => x.body.includes('train'))).toHaveLength(1)
  })
  it('does not send again when GitHub took it and only the answer was lost', async () => {
    const [nadia, theo] = await set('theo-lind'), c = channel(theo!, 'general'); g.slip('theo-lind', 'lost reply'); await theo!.post(c, 'Once only').catch(() => {})
    for (let i = 0; i < 6; i++) { await theo!.look(); await new Promise((ok) => setTimeout(ok, 60)) } await nadia!.look()
    expect(g.comments.filter((x) => x.body.includes('Once only'))).toHaveLength(1); expect(said(nadia!)).toEqual(['Once only']); expect(said(theo!)).toEqual(['Once only'])
  })
  it('still shows the chat while the connection is away', async () => {
    const [nadia] = await set('theo-lind'), c = channel(nadia!, 'general'); await nadia!.post(c, 'Good morning'); g.offline(true); await nadia!.look()
    expect(nadia!.view().status).toBe('ready'); expect(said(nadia!)).toEqual(['Good morning'])
  })
})

describe('between organizations', () => {
  it('never lets a late answer from one land in another, whichever answer is late', async () => {
    const [n] = await set('theo-lind'); await n!.post(channel(n!, 'general'), 'Only for Fernhill'); g.have({ name: 'nadia-osei/own', by: 'nadia-osei' })
    for (let late = 1; late <= 6; late++) {
      let at = KB, asked = 0; const t = computer('nadia-osei', { repo: () => at, web: (async (to: string, init?: RequestInit) => { const r = await fetch(String(to).replace('https://api.github.com', g.url), init); if (++asked === late) at = 'nadia-osei/own'; return r }) as typeof fetch })
      await t.look(); if (asked < late) break
      expect(JSON.stringify(t.view()), `after answer ${late}`).not.toMatch(/Fernhill|fernhill/); await t.look(); expect(t.view()).toMatchObject({ status: 'none', channels: [], people: [], messages: [] })
    }
  })
  it('shows a stranger nothing, and learns nothing from asking', async () => {
    const [n] = await set('theo-lind'); await n!.post(channel(n!, 'general'), 'Only for Fernhill'); const sol = computer('sol-reyes'); await near(sol)
    expect(sol.view()).toMatchObject({ status: 'none', channels: [], people: [], messages: [] }); await expect(sol.post(1, 'Hello?')).rejects.toThrow('no longer here'); expect(g.comments.filter((c) => c.user.login === 'sol-reyes')).toEqual([])
  })
})

describe('joining and leaving', () => {
  it('says yes to this chat\u2019s own invitation, and to no other', async () => {
    const [n] = await set(); g.have({ name: 'mara-quinn/kb-chat', by: 'mara-quinn' }); await web('mara-quinn', 'repos/mara-quinn/kb-chat/collaborators/theo-lind', 'PUT', {}); await n!.invite('theo-lind')
    const theo = computer('theo-lind'); await near(theo); expect(theo.view().status).toBe('ready'); expect(g.repo(CHAT)!.people['theo-lind']).toBe('triage'); expect(g.repo('mara-quinn/kb-chat')!.people['theo-lind']).toBeUndefined()
  })
  it('takes a removed person out, clears what they had read, and stops others writing to them', async () => {
    let kept: unknown = null; const [nadia, jonah] = [(await set())[0]!, computer('jonah-vale', { saved: { load: () => null, save: (s) => { kept = s } } })]; g.repo(CHAT)!.people['jonah-vale'] = 'triage'; await near(jonah, nadia)
    const { channel: c } = await nadia.person('jonah-vale'); await nadia.post(c, 'See you Monday'); await jonah.look(); jonah.stop(); expect(JSON.stringify(kept)).toContain('Nadia'); expect(JSON.stringify(kept), 'private messages stay locked on the disk').not.toContain('Monday')
    delete g.repo(KB)!.people['jonah-vale']; delete g.repo(CHAT)!.people['jonah-vale']; (nadia as unknown as { countedAt: number }).countedAt = 0; await nadia.look(); await jonah.look()
    expect(jonah.view()).toMatchObject({ status: 'none', channels: [], people: [], messages: [] }); expect(kept).toBeNull()
    expect(nadia.view().people.map((p) => p.login)).not.toContain('jonah-vale'); expect(nadia.view().channels.find((x) => x.id === c)).toMatchObject({ left: true }); expect(said(nadia)).toContain('See you Monday'); await expect(nadia.post(c, 'Still there?')).rejects.toThrow('no longer in this team'); await expect(nadia.person('jonah-vale')).rejects.toThrow()
  })
})

describe('keys', () => {
  it('does not use a key that somebody else put in a person\u2019s card', async () => {
    const [nadia] = await set('theo-lind'), card = g.comments.find((c) => c.user.login === 'theo-lind')!, evil = Buffer.from(nacl.randomBytes(32)).toString('base64url')
    await web('nadia-osei', `repos/${CHAT}/issues/comments/${card.id}`, 'PATCH', { body: sign(`kb-key ${evil}`, { name: 'Theo' }) }); await nadia!.look(); expect(nadia!.view().people.find((p) => p.login === 'theo-lind')).toMatchObject({ canWrite: false }); await expect(nadia!.person('theo-lind')).rejects.toThrow()
  })
  it('does not make a new key when this computer\u2019s own cannot be read', async () => {
    const [nadia] = await set(), theo = computer('theo-lind', { key: () => null }); g.repo(CHAT)!.people['theo-lind'] = 'triage'; await near(theo); expect(theo.view().status).toBe('ready'); await theo.post(channel(theo, 'general'), 'Channels still work'); await nadia!.look(); expect(said(nadia!)).toContain('Channels still work'); expect(g.comments.filter((c) => /kb-key/.test(c.body) && c.user.login === 'theo-lind')).toEqual([])
  })
  it('says which old private messages a new computer cannot open, and does not post its card over and over', async () => {
    const [nadia, old] = await set('theo-lind'), { channel: c } = await nadia!.person('theo-lind'); await nadia!.post(c, 'Before the new computer'); const desk = computer('theo-lind', { card: () => ({ name: 'Theo', title: 'At the desk' }) }); await near(desk, old!, desk, old!, nadia!)
    expect(desk.view().messages.find((m) => m.channel === c)).toMatchObject({ lost: true, text: 'This private message cannot be opened on this computer.' }); expect(g.comments.filter((x) => /kb-key/.test(x.body) && x.user.login === 'theo-lind')).toHaveLength(2)
    await nadia!.post(c, 'After it'); await near(desk, old!); expect(said(desk)).toContain('After it'); expect(said(old!)).toEqual(expect.arrayContaining(['Before the new computer', 'After it']))
  })
})

describe('a message that GitHub turns away', () => {
  it('keeps its words, says why, and goes once when tried again', async () => {
    const [nadia, theo] = await set('theo-lind'), c = channel(theo!, 'general'); let no = true; (theo as unknown as { d: Deps }).d.web = (async (to: string, init?: RequestInit) => (no && init?.method === 'POST' ? new Response('{}', { status: 422 }) : fetch(String(to).replace('https://api.github.com', g.url), init))) as typeof fetch
    await theo!.post(c, 'Hold this for me'); const [w] = theo!.view().waiting; expect(w).toMatchObject({ text: 'Hold this for me', why: 'GitHub did not take it.' }); await theo!.look(); expect(theo!.view().waiting).toHaveLength(1)
    no = false; await theo!.again(w!.id); await nadia!.look(); expect(said(nadia!)).toEqual(['Hold this for me']); expect(theo!.view().waiting).toEqual([])
  })
  it('survives closing the app, and a message that may have arrived is not sent twice', async () => {
    const outbox = { value: { waiting: [] as never[] }, save: () => {} }, [nadia] = await set(); g.repo(CHAT)!.people['theo-lind'] = 'triage'; const theo = computer('theo-lind', { outbox }); await near(theo); const c = channel(theo, 'general')
    g.slip('theo-lind', 'lost reply'); await theo.post(c, 'Sent, but nobody said so'); await theo.post(c, 'Not sent yet'); theo.stop(); expect(outbox.value.waiting).toHaveLength(2)
    const again = computer('theo-lind', { outbox }); await expect.poll(async () => { await again.look(); return outbox.value.waiting.length }, { timeout: 4000 }).toBe(0); await nadia!.look(); expect(said(nadia!)).toEqual(['Sent, but nobody said so', 'Not sent yet'])
  })
})

describe('GitHub\u2019s limits', () => {
  it('stays inside a person\u2019s hourly allowance with the chat open all day, even if GitHub counted every look', async () => {
    const all = await set('theo-lind', 'priya-raman', 'jonah-vale', 'mara-quinn'), before = structuredClone(g.tally), c = channel(all[0]!, 'general'), SECONDS = 12; for (const t of all) t.pace(true)
    // Busier than any real morning: somebody says something every second and a half
    for (let i = 0; i < SECONDS / 1.5; i++) { await all[i % 5]!.post(c, `Message ${i}`); await new Promise((ok) => setTimeout(ok, 1500)) } for (const t of all) t.stop()
    const hour = Object.fromEntries(Object.entries(g.tally).map(([k, v]) => [k, { all: Math.round((v.all - (before[k]?.all ?? 0)) * 3600 / SECONDS), counted: Math.round((v.counted - (before[k]?.counted ?? 0)) * 3600 / SECONDS) }])); console.log('requests in an hour, of the 5,000 GitHub allows each person:', JSON.stringify(hour))
    for (const v of Object.values(hour)) expect(v.all).toBeLessThan(5000); for (const t of all) { await t.look(); expect(said(t)).toHaveLength(SECONDS / 1.5) }
  }, 40_000)
  it('looks less often when little of the hour’s allowance is left, and goes back to normal after', async () => {
    let left = 4900, looks = 0; const reset = Math.floor(Date.now() / 1000) + 1800, web = (async (to: string, init?: RequestInit) => { looks++; const r = await fetch(String(to).replace('https://api.github.com', g.url), init), headers = new Headers(r.headers); headers.set('x-ratelimit-remaining', String(left)); headers.set('x-ratelimit-reset', String(reset)); return new Response(r.status === 304 ? null : await r.text(), { status: r.status, headers }) }) as typeof fetch
    await set(); const nadia = computer('nadia-osei', { web }), gap = () => (nadia as unknown as { gap: number }).gap
    await near(nadia); expect(gap(), 'plenty left').toBeLessThan(2000); left = 900; await nadia.look(); expect(gap(), 'half an hour on 400').toBeGreaterThan(8000); left = 510; await nadia.look(); expect(gap()).toBe(60_000)
    nadia.pace(true); await new Promise((ok) => setTimeout(ok, 300)); looks = 0; await new Promise((ok) => setTimeout(ok, 2600)); expect(looks, 'it waits').toBe(0)
    // Sending is not held back
    await nadia.post(channel(nadia, 'general'), 'Still goes at once'); expect(g.comments.some((x) => x.body.includes('Still goes at once'))).toBe(true); left = 4900; await nadia.look(); expect(gap()).toBeLessThan(2000)
  }, 20_000)
})
