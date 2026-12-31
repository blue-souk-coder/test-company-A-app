import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import nacl from 'tweetnacl'
import { Team } from '../src/main/team'
import { ago } from '../src/shared/ago'
import { FERNHILL, hub } from './hub'

const KB = 'fernhill/kb', CHAT = `${KB}-chat`
type Deps = ConstructorParameters<typeof Team>[0]
let dir: string, g: Awaited<ReturnType<typeof hub>>, open: Team[]
beforeEach(async () => { dir = mkdtempSync(join(tmpdir(), 'here-')); open = []; g = await hub(dir, structuredClone(FERNHILL)); g.have({ name: KB, by: 'nadia-osei' }); for (const p of ['theo-lind', 'priya-raman']) g.repo(KB)!.people[p] = 'push' })
afterEach(() => { vi.useRealTimers(); open.forEach((t) => t.stop()); g.close(); rmSync(dir, { recursive: true, force: true }) })
function computer(login: string, more: Partial<Deps> = {}) {
  const key = Buffer.from(nacl.box.keyPair().secretKey).toString('base64url'), t = new Team({ repo: () => KB, me: () => login, card: () => ({ name: login }), token: async () => `token-${login}`, seen: () => 0, setSeen: () => {}, key: () => key, emit: () => {}, notify: () => {}, awake: () => true, head: () => 'one', web: ((to: string, init?: RequestInit) => fetch(String(to).replace('https://api.github.com', g.url), init)) as typeof fetch, patience: 150, ...more } as Deps)
  ;(t as unknown as { near: boolean }).near = true; open.push(t); return t
}
const look = async (...all: Team[]) => { for (const t of all) await t.look() }, of = (t: Team, login: string) => t.view().people.find((p) => p.login === login)!
const marks = () => g.comments.filter((c) => c.body.startsWith('kb-here')), age = (login: string, minutes: number) => { for (const c of marks()) if (c.user.login === login) c.updated_at = new Date(Date.now() - minutes * 60_000).toISOString() }
async function pair(more: Partial<Deps> = {}) { const nadia = computer('nadia-osei'); await nadia.start(); g.repo(CHAT)!.people['theo-lind'] = 'triage'; const theo = computer('theo-lind', more); await look(nadia, theo, nadia, theo, nadia, theo); return [nadia, theo] as const }

describe('who is here', () => {
  it('says who is online, and when somebody last was', async () => {
    const [nadia, theo] = await pair(); expect(of(nadia, 'theo-lind').online).toBe(true); expect(of(theo, 'nadia-osei').online).toBe(true)
    age('theo-lind', 25); await look(nadia); const t = of(nadia, 'theo-lind'); expect(t.online).toBeUndefined(); expect(ago(t.seen!)).toBe('25 minutes ago')
  })
  it('keeps one mark for each person, with two computers too, and shows it nowhere in the chat', async () => {
    const [nadia, theo] = await pair(), second = computer('theo-lind'); await look(second, theo, second, nadia)
    expect(marks().filter((c) => c.user.login === 'theo-lind')).toHaveLength(1); expect(nadia.view().channels.map((c) => c.name)).toEqual(['general']); expect(nadia.view().messages).toEqual([])
  })
  it('says nothing for a computer that nobody is using', async () => {
    const [nadia] = await pair({ awake: () => false }); expect(of(nadia, 'theo-lind').online).toBeUndefined(); expect(of(nadia, 'theo-lind').seen).toBeUndefined(); expect(marks().map((c) => c.user.login)).toEqual(['nadia-osei'])
  })
  it('erases the mark of somebody who hides, and makes no other', async () => {
    let hide = false; const [nadia, theo] = await pair({ hide: () => hide }); expect(of(nadia, 'theo-lind').online).toBe(true)
    hide = true; await look(theo, nadia, theo); expect(marks().map((c) => c.user.login)).toEqual(['nadia-osei']); expect(of(nadia, 'theo-lind')).not.toHaveProperty('seen'); expect(of(nadia, 'theo-lind')).not.toHaveProperty('online')
    hide = false; await look(theo, nadia); expect(of(nadia, 'theo-lind').online).toBe(true)
  })
  it('goes by GitHub, whatever a mark claims and whoever it names', async () => {
    const [nadia] = await pair(); age('theo-lind', 90); const c = marks().find((x) => x.user.login === 'theo-lind')!; c.body = `kb-here ${new Date(Date.now() + 9e8).toISOString()} nadia-osei`
    await look(nadia); expect(of(nadia, 'theo-lind').online).toBeUndefined(); expect(ago(of(nadia, 'theo-lind').seen!)).toBe('1 hour ago')
  })
  it('is right on a computer whose own clock is wrong', async () => {
    const [nadia] = await pair(); vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 3 * 3_600_000 }); await look(nadia); expect(of(nadia, 'theo-lind').online).toBe(true)
  })
  it('says nobody else is online while the connection is away', async () => {
    let off = false; const nadia = computer('nadia-osei', { web: ((to: string, init?: RequestInit) => (off ? Promise.reject(Object.assign(new Error('no'), { cause: { code: 'ENOTFOUND' } })) : fetch(String(to).replace('https://api.github.com', g.url), init))) as typeof fetch }); await nadia.start(); g.repo(CHAT)!.people['theo-lind'] = 'triage'; const theo = computer('theo-lind'); await look(theo, nadia, theo, nadia); expect(of(nadia, 'theo-lind').online).toBe(true)
    off = true; await look(nadia); expect(nadia.view().people.some((p) => p.online)).toBe(false)
  })
  it('goes on working when GitHub refuses the mark', async () => {
    const [nadia, theo] = await pair(); g.issues.find((i) => i.title === 'private-here')!.locked = true; g.comments.splice(0, g.comments.length, ...g.comments.filter((c) => !c.body.startsWith('kb-here'))); (theo as unknown as { beatAt: number }).beatAt = 0
    await look(theo); await theo.post(theo.view().channels[0]!.id, 'Still here'); await look(nadia); expect(nadia.view().messages.at(-1)!.text).toBe('Still here')
  })
})
describe('when somebody last committed', () => {
  it('comes from the history on GitHub, for everyone, and is asked again only when there is something new', async () => {
    const today = Date.now(), day = (n: number) => new Date(today - n * 86_400_000).toISOString(); let head = 'one', asked = 0
    g.repo(KB)!.saves = [{ login: 'theo-lind', at: day(400) }, ...Array.from({ length: 120 }, () => ({ login: 'nadia-osei', at: day(3) }))]
    const nadia = computer('nadia-osei', { head: () => head, web: ((to: string, init?: RequestInit) => { if (String(to).includes('/commits?')) asked++; return fetch(String(to).replace('https://api.github.com', g.url), init) }) as typeof fetch }); await nadia.start(); await look(nadia, nadia)
    expect(of(nadia, 'nadia-osei').saved).toBe(g.repo(KB)!.saves![1]!.at); expect(of(nadia, 'theo-lind').saved, 'older than the latest hundred').toBe(g.repo(KB)!.saves![0]!.at); expect(of(nadia, 'priya-raman').saved, 'never').toBeNull()
    const was = asked; await look(nadia, nadia, nadia); expect(asked).toBe(was)
    const now = new Date().toISOString(); g.repo(KB)!.saves!.push({ login: 'priya-raman', at: now }); head = 'two'; await look(nadia); expect(of(nadia, 'priya-raman').saved).toBe(now); expect(asked).toBe(was + 1)
  })
  it('is said the way a person would', () => {
    const now = new Date(2026, 5, 17, 15, 0), at = (...d: [number, number, number, number?, number?]) => ago(new Date(...d).toISOString(), now)
    expect([at(2026, 5, 17, 14, 59), at(2026, 5, 17, 14, 59 - 58), at(2026, 5, 17, 14, 0), at(2026, 5, 17, 1), at(2026, 5, 16, 23), at(2026, 5, 15, 9), at(2026, 5, 1, 9), at(2025, 5, 1, 9)]).toEqual(['a moment ago', '59 minutes ago', '1 hour ago', '14 hours ago', 'yesterday', 'on Monday', 'on June 1', 'on June 1, 2025']); const midnight = new Date(2026, 5, 17, 0, 58); expect([ago(new Date(2026, 5, 16, 23, 50).toISOString(), midnight), ago(new Date(2026, 5, 16, 17).toISOString(), midnight)]).toEqual(['1 hour ago', 'yesterday']); expect(ago('nonsense')).toBe('some time ago')
  })
})
