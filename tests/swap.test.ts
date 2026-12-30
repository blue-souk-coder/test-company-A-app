/** One administrator in place of another. */
import { describe, expect, it } from 'vitest'
import type { Swap } from '../src/shared/shared'
import { PHONE_METHODS, type Proposal } from '../src/shared/types'
import { chat, closet, FILE, KEY, NEW_KEY, joins, launched, orders, share, type Computer } from './seats'
import * as at from './seats'

const now = (c: Computer) => c.call<Swap | null>('orgSwap'), gh = () => at.g.orgs.fernhill!.people as Record<string, string>, kb = () => at.g.repo('fernhill/fernhill-kb')!
const yes = async (c: Computer, p: Proposal | null) => { if (!p) return; await c.call('approve', { id: p.id, hash: p.hash, rulesConfirmed: true }); for (let i = 0; i < 60; i++) { await c.call('sync'); if ((await c.org())?.people.find((x) => x.login === 'theo-lind')) break } }
const swap = { from: 'nadia-osei', to: 'theo-lind' }
/** Nadia lets Theo in, gives Theo the keys and makes Theo an owner. What is left is Theo's to do. */
async function halfway(nadia: Computer, theo: Computer) {
  await yes(nadia, await nadia.call<Proposal>('orgSwapStart', swap)); await theo.call('sync'); await theo.tick(); const s = (await now(nadia))!; if (s.computers.length) await nadia.call('orgSwapGive', { computers: s.computers.map((c) => c.pub) }); gh()['theo-lind'] = 'admin'; await theo.tick()
}

describe('swapping administrators', () => {
  it('changes who runs it, and nobody loses a shared connection', async () => {
    const { nadia, id } = await launched(), theo = await joins(id, 'theo-lind'), jonah = await joins(id, 'jonah-vale'), c = await orders(nadia); await share(nadia, c.id, ['jonah-vale']); await jonah.tick(); expect(await jonah.list()).toHaveLength(1)
    await yes(nadia, await nadia.call<Proposal>('orgSwapStart', swap)); expect(await now(nadia)).toMatchObject({ you: 'from', admin: true, named: true, toOwns: false, fromOwns: true, off: false, done: false, keys: [{ name: 'Shop orders', ready: false }] })
    await theo.call('sync'); await theo.tick(); expect((await theo.view()).swap).toEqual({ from: { login: 'nadia-osei', name: 'Nadia Osei' }, to: { login: 'theo-lind', name: 'Theo Lind' } }); await jonah.tick(); expect((await jonah.view()).swap).toBeNull()
    // Too early for the last steps, and not Nadia\u2019s to press
    await expect(theo.call('orgSwapTake', { leave: [c.id] })).rejects.toThrow('make you an owner'); await expect(theo.call('orgSwapFinish')).rejects.toThrow('not done yet'); await expect(nadia.call('orgSwapTake', { leave: [] })).rejects.toThrow('Only Theo Lind')
    await nadia.call('orgSwapGive', { computers: [theo.me()] }); gh()['theo-lind'] = 'admin'; await theo.tick(); expect(await now(theo)).toMatchObject({ you: 'to', toOwns: true, keys: [{ ready: true }] })
    const p = await theo.call<Proposal>('orgSwapTake', { leave: [] }); expect((await theo.org())!.people.find((x) => x.login === 'nadia-osei')!.admin).toBe(true) /* nothing changes in the file without a yes */; await yes(theo, p); expect((await theo.org())!.people.find((x) => x.login === 'nadia-osei')!.admin).toBe(false)
    await expect(theo.call('orgSwapFinish')).rejects.toThrow('still owns the organization'); expect(kb().people['nadia-osei']).toBe('admin'); gh()['nadia-osei'] = 'member'; await theo.call('orgSwapFinish')
    expect(kb().people).toMatchObject({ 'nadia-osei': 'push', 'theo-lind': 'admin' }); expect(chat().people['nadia-osei']).toBe('triage'); expect(await now(theo)).toBeNull()
    // Jonah never notices. Theo runs it now, and Nadia does not
    await jonah.call('sync'); await jonah.tick(true); expect(await jonah.list()).toMatchObject([{ name: 'Shop orders', by: 'Theo Lind' }]); expect(jonah.store.get(`connection-${c.id}`)).toBe(KEY); expect((await jonah.view()).doubt).toEqual([])
    at.accepts.add(NEW_KEY); await theo.call('shareReplace', { id: c.id, key: NEW_KEY }); await jonah.tick(); expect(jonah.store.get(`connection-${c.id}`)).toBe(NEW_KEY)
    await nadia.call('sync'); await nadia.tick(true); await expect(nadia.call('orgInvite', { login: 'mara-quinn' })).rejects.toThrow('Only an administrator'); await expect(nadia.call('shareStop', { id: c.id })).rejects.toThrow('Only an administrator'); await expect(nadia.call('orgSwapStart', swap)).rejects.toThrow('Only an administrator')
    // Nadia made that key, so once Nadia is left out of it, it is one to replace
    await theo.call('shareStop', { login: 'nadia-osei' }); expect((await theo.view()).items).toMatchObject([{ mine: true, had: ['nadia-osei'], to: ['jonah-vale', 'theo-lind'].filter((x) => x !== 'theo-lind') }])
  }, 180_000)
  it('brings the file from Google along', async () => {
    const { nadia, id } = await launched({ google: 'done' }, (c) => c.call('googleClient', { file: FILE })), theo = await joins(id, 'theo-lind'); await halfway(nadia, theo); expect((await now(theo))!.keys).toMatchObject([{ name: 'Google sign-in', ready: true }])
    await yes(theo, await theo.call<Proposal>('orgSwapTake', { leave: [] })); expect((await theo.view()).items).toMatchObject([{ kind: 'google-file', all: true, mine: true, by: { login: 'theo-lind' } }]); await nadia.tick(); expect((await nadia.call<{ googleReady: boolean }>('state')).googleReady).toBe(true)
  }, 150_000)
  it('says what cannot come along, and leaves nothing behind unasked', async () => {
    const { nadia, id } = await launched(), theo = await joins(id, 'theo-lind'), c = await orders(nadia); await share(nadia, c.id, ['priya-raman']); await yes(nadia, await nadia.call<Proposal>('orgSwapStart', swap)); await theo.call('sync'); gh()['theo-lind'] = 'admin'; await theo.tick()
    await expect(theo.call('orgSwapTake', { leave: [] })).rejects.toThrow('Look again'); expect(await theo.call('orgSwapTake', { leave: [c.id] })).not.toBeNull(); expect(await theo.list()).toEqual([])
  }, 150_000)
  it('can be called off, and takes nothing from anyone', async () => {
    const { nadia, id } = await launched(), theo = await joins(id, 'theo-lind'); await halfway(nadia, theo); await nadia.call('orgSwapStop'); expect(await now(nadia)).toBeNull(); await theo.tick(); expect((await theo.view()).swap).toBeNull(); await expect(theo.call('orgSwapFinish')).rejects.toThrow('any more'); expect(kb().people['nadia-osei']).toBe('admin')
  }, 150_000)
  it('carries on after a post to GitHub is lost halfway, with the keys as they were', async () => {
    const { nadia, id } = await launched(), theo = await joins(id, 'theo-lind'), jonah = await joins(id, 'jonah-vale'), c = await orders(nadia); await share(nadia, c.id, ['jonah-vale']); await halfway(nadia, theo)
    const team = (theo.b as unknown as { team: { leave: (b: string[]) => Promise<void> } }).team, real = team.leave; team.leave = () => Promise.reject(new Error('GitHub did not take it')); await expect(theo.call('orgSwapTake', { leave: [] })).rejects.toThrow('did not take it'); expect(await theo.list()).toMatchObject([{ by: 'Nadia Osei' }])
    team.leave = real; await theo.call('orgSwapTake', { leave: [] }); await jonah.call('sync'); await jonah.tick(true); expect(await jonah.list()).toMatchObject([{ by: 'Theo Lind' }])
  }, 150_000)
})

describe('who cannot', () => {
  it('an employee cannot start one, finish one, or write themselves into one', async () => {
    const { nadia, id } = await launched(), theo = await joins(id, 'theo-lind'), jonah = await joins(id, 'jonah-vale'); await orders(nadia)
    for (const [m, p] of [['orgSwap', undefined], ['orgSwapStart', { from: 'nadia-osei', to: 'jonah-vale' }], ['orgSwapTake', { leave: [] }], ['orgSwapFinish', undefined], ['orgSwapStop', undefined], ['orgSwapGive', { computers: [jonah.me()] }]] as const) await expect(jonah.call(m, p), m).rejects.toThrow('Only an administrator')
    await halfway(nadia, theo); const good = closet(), note = at.g.comments.filter((x) => x.body.startsWith('kb-swap-1 ')).at(-1)!; const forged = `kb-swap-1 ${Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(note.body.split(' ')[1]!, 'base64url').toString()), v: Date.now() + 9e6, to: 'jonah-vale' })).toString('base64url')}`
    at.g.comments.push({ ...note, id: 99_999, n: good.number, body: forged, user: { login: 'jonah-vale' } }); await nadia.tick(true); expect((await nadia.view()).swap!.to.login).toBe('theo-lind')
  }, 150_000)
  it('nobody takes the place of somebody who never joined, or of themselves, and never from the phone', async () => {
    const { nadia, id } = await launched(); await expect(nadia.call('orgSwapStart', swap)).rejects.toThrow('join first'); await expect(nadia.call('orgSwapStart', { from: 'nadia-osei', to: 'nadia-osei' })).rejects.toThrow('two different'); await joins(id, 'jonah-vale'); await expect(nadia.call('orgSwapStart', { from: 'jonah-vale', to: 'nadia-osei' })).rejects.toThrow('stepping down is not')
    expect(PHONE_METHODS.filter((m) => /swap/i.test(m))).toEqual([])
  }, 120_000)
  it('keeps the old administrator while GitHub does not answer', async () => {
    const { nadia, id } = await launched(), theo = await joins(id, 'theo-lind'); await halfway(nadia, theo); await yes(theo, await theo.call<Proposal>('orgSwapTake', { leave: [] })); at.g.offline(true); await expect(theo.call('orgSwapFinish')).rejects.toThrow('No connection'); at.g.offline(false); expect(kb().people['nadia-osei']).toBe('admin')
  }, 150_000)
})
