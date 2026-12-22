import { afterEach, beforeEach, expect, it } from 'vitest'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import WebSocket from 'ws'
import { seal, toBytes, toText, unseal } from '../src/shared/seal'
process.env.TCA_TEST_PORT = '47899'
const { Phone, PORT } = await import('../src/main/phone')

let phone: InstanceType<typeof Phone>, devices: { id: string; name: string; key: string; seen: string }[], calls: string[]
beforeEach(() => {
  devices = []; calls = []
  const dir = mkdtempSync(join(tmpdir(), 'ph-')); writeFileSync(join(dir, 'phone.html'), 'hi')
  phone = new Phone({ dir, load: () => devices, save: (d) => { devices = d }, handle: async (m) => { calls.push(m); return { ok: m } }, changed: () => {} })
})
afterEach(() => phone.off())

function connect(id: string, start: Uint8Array) {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/live`), got: Record<string, any>[] = [], wire: Buffer[] = []
  let key = start, session = ''
  const closed = new Promise<number>((r) => ws.on('close', r))
  ws.on('message', (d: Buffer, bin) => {
    if (!bin) { session = JSON.parse(String(d)).session; ws.send(JSON.stringify({ id, box: toText(seal({ session, name: 'Test phone' }, key)) })); return }
    wire.push(d)
    const m = unseal<Record<string, any>>(new Uint8Array(d), key)!
    got.push(m)
    if (m.welcome) key = toBytes(m.welcome.key)
  })
  const until = async (f: (m: Record<string, any>) => boolean) => { for (let i = 0; i < 100; i++) { const m = got.find(f); if (m) return m; await new Promise((r) => setTimeout(r, 20)) } throw new Error('timed out') }
  return { ws, wire, closed, until, call: (n: number, method: string) => { const box = seal({ session, n, method, params: {} }, key); ws.send(box); return box } }
}
const code = async () => toBytes((await phone.pair()).url!.split('#p=')[1]!)

it('pairs once, then talks privately', async () => {
  const k = await code(), c = connect('new', k)
  const { welcome } = await c.until((m) => m.welcome); await c.until((m) => m.ready)
  c.call(1, 'state'); expect((await c.until((m) => m.re === 1)).value).toEqual({ ok: 'state' })
  expect(Buffer.concat(c.wire).toString()).not.toContain('state')
  expect(await connect('new', k).closed).toBe(4001)
  const back = connect(welcome.id, toBytes(welcome.key)); await back.until((m) => m.ready)
  phone.remove(welcome.id)
  expect(await back.closed).toBe(4001)
  expect(await connect(welcome.id, toBytes(welcome.key)).closed).toBe(4001)
})
it('keeps setup, keys and settings on the Mac', async () => {
  const c = connect('new', await code()); await c.until((m) => m.ready)
  for (const [i, m] of ['setKey', 'removeKey', 'phone', 'connect', 'update', 'saveWorkspace', 'createCompany', 'constructor'].entries()) { c.call(i + 1, m); expect((await c.until((x) => x.re === i + 1)).error).toMatch(/Mac/) }
  expect(calls).toEqual([])
})
it('drops a replayed message', async () => {
  const c = connect('new', await code()); await c.until((m) => m.ready)
  const box = c.call(1, 'approve'); await c.until((m) => m.re === 1)
  c.ws.send(box); await c.closed
  expect(calls).toEqual(['approve'])
})
it('serves only its own files', async () => {
  await phone.on()
  const status = (p: string) => fetch(`http://127.0.0.1:${PORT}${p}`).then((r) => r.status)
  expect(await Promise.all(['/', '/../../etc/passwd', '/%2e%2e/%2e%2e/etc/passwd', '/nope.js'].map(status))).toEqual([200, 404, 404, 404])
})

it('says when this Mac is holding iPhones back, and knows its own network', async () => {
  const { beside } = await import('../src/main/phone')
  const held = new Phone({ dir: tmpdir(), load: () => devices, save: () => {}, handle: async () => null, changed: () => {}, reach: async () => 'blocked' }); phone.off()
  expect(await held.pair()).toMatchObject({ reach: 'blocked', on: true }); held.off()
  const away = new Phone({ dir: tmpdir(), load: () => devices, save: () => {}, handle: async () => null, changed: () => {}, reach: async () => 'offline' }); const info = await away.pair(); expect(info.reach).toBe('offline'); expect(info.qr).toBeUndefined(); away.off()
  expect(beside('2001:db8:1:2::9', ['2001:db8:1:2:aaaa:bbbb:cccc:dddd'])).toBe(true); expect(beside('2001:db8:1:3::9', ['2001:db8:1:2:aaaa:bbbb:cccc:dddd'])).toBe(false)
})
