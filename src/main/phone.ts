import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { createServer, get, type Server } from 'node:http'
import { hostname, networkInterfaces } from 'node:os'
import { extname, join, normalize } from 'node:path'
import { toDataURL } from 'qrcode'
import { WebSocketServer, type WebSocket } from 'ws'
import { say } from './exec'
import { newKey, seal, toBytes, toText, unseal } from '../shared/seal'
import { PHONE_METHODS, type AppEvent, type Method, type PhoneInfo, type Reach } from '../shared/types'

export const PORT = Number(process.env.TCA_TEST_PORT) || 47810
type Device = { id: string; name: string; key: string; seen: string }
type Deps = { dir: string; load: () => Device[]; save: (d: Device[]) => void; handle: (m: Method, p: unknown) => Promise<unknown>; changed: () => void; reach?: () => Promise<Reach>; openExternal?: (url: string) => void }
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' }

/** The first half of an IPv6 address names the network. An iPhone on the same Wi-Fi shares it with this Mac. */
const network = (a: string) => { const [head = '', tail] = a.split('%')[0]!.split('::'), h = head.split(':').filter(Boolean), t = tail?.split(':').filter(Boolean) ?? []; return [...h, ...Array<string>(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t].slice(0, 4).map((x) => parseInt(x, 16)).join(':') }
export const beside = (a: string, mine = Object.values(networkInterfaces()).flat().flatMap((n) => (n && n.family === 'IPv6' && !n.internal ? [n.address] : []))) => mine.some((m) => network(m) === network(a))
/** Home and office networks, this Mac, and Tailscale. Anything else is turned away. */
export function isNear(address = ''): boolean {
  const a = address.replace(/^::ffff:/, '').toLowerCase()
  if (a.includes(':') && beside(a)) return true
  if (a === '::1' || a.startsWith('fe80:') || a.startsWith('fd') || a.startsWith('fc')) return true
  const [x = 0, y = 0] = a.split('.').map(Number)
  return a.split('.').length === 4 && (x === 127 || x === 10 || (x === 192 && y === 168) || (x === 172 && y >= 16 && y <= 31) || (x === 169 && y === 254) || (x === 100 && y >= 64 && y <= 127))
}
const address = () => Object.values(networkInterfaces()).flat().find((n) => n && n.family === 'IPv4' && !n.internal && isNear(n.address))?.address

export class Phone {
  private http: Server | null = null
  private live = new Map<WebSocket, { device: Device; send: (v: unknown) => void }>()
  private pairing: { key: Uint8Array; until: number } | null = null
  private error: string | undefined
  private found = false
  constructor(private d: Deps) {}

  async on(): Promise<void> {
    if (this.http) return
    this.error = undefined
    const http = createServer((req, res) => {
      if (!isNear(req.socket.remoteAddress)) { res.writeHead(403).end(); return }
      const path = normalize(decodeURIComponent((req.url ?? '/').split('?')[0]!)).replace(/^(\.\.[/\\])+/, '')
      const file = join(this.d.dir, /^[/\\]$/.test(path) ? 'phone.html' : path)
      if (req.method !== 'GET' || !file.startsWith(this.d.dir) || !TYPES[extname(file)] || !existsSync(file)) { res.writeHead(404).end(); return }
      if (this.pairing && !this.found && path === '/' && !this.own(req.socket.remoteAddress)) { this.found = true; this.d.changed() }
      res.writeHead(200, {
        'content-type': TYPES[extname(file)]!, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY',
        'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' ws:; base-uri 'none'; form-action 'none'"
      }).end(readFileSync(file))
    })
    const sockets = new WebSocketServer({ server: http, path: '/live', maxPayload: 512 * 1024 })
    sockets.on('connection', (ws, req) => { if (isNear(req.socket.remoteAddress)) this.greet(ws); else ws.close() })
    sockets.on('error', () => {})
    await new Promise<void>((ok, no) => { http.once('error', no); http.listen(PORT, () => ok()) }).catch((e: NodeJS.ErrnoException) => {
      this.error = e.code === 'EADDRINUSE' ? 'Another program is using the phone connection. Quit other copies of this app and try again.' : e.message
      throw new Error(this.error)
    })
    this.http = http
  }
  off() { for (const ws of this.live.keys()) ws.close(); this.live.clear(); this.http?.close(); this.http?.closeAllConnections(); this.http = null; this.pairing = null }

  private own(from = '') { const a = from.replace(/^::ffff:/, ''); return a === '::1' || a.startsWith('127.') || Object.values(networkInterfaces()).flat().some((n) => n?.address === a) }
  /** Asks for our own page the long way round, over the network address an iPhone uses. A firewall that is holding connections lets this open and then sends nothing. */
  async reach(): Promise<Reach> {
    if (this.d.reach) return this.d.reach()
    const host = address()
    if (!host) return 'offline'
    return new Promise((ok) => { const r = get({ host, port: PORT, path: '/', timeout: 2500, agent: false }, (res) => { res.resume(); ok(res.statusCode === 200 ? 'ok' : 'blocked') }); r.on('timeout', () => r.destroy(new Error('held'))); r.on('error', () => ok('blocked')) })
  }

  /** Each message carries this connection's number and a rising count, so a recorded one cannot be replayed. */
  private greet(ws: WebSocket) {
    const session = randomBytes(16).toString('hex')
    let device: Device | null = null, key: Uint8Array | null = null, last = 0
    const send = (v: unknown) => { if (key && ws.readyState === ws.OPEN) ws.send(seal({ session, ...(v as object) }, key)) }
    ws.send(JSON.stringify({ session }))
    const timer = setTimeout(() => { if (!device) ws.close() }, 10_000)
    ws.on('close', () => { clearTimeout(timer); this.live.delete(ws) })
    ws.on('error', () => ws.close())
    ws.on('message', async (raw, binary) => {
      const data = new Uint8Array(raw as Buffer)
      if (!device) {
        if (binary) return ws.close()
        let hello: { id?: string; box?: string }
        try { hello = JSON.parse(Buffer.from(data).toString()) } catch { return ws.close() }
        const box = typeof hello.box === 'string' ? toBytes(hello.box) : new Uint8Array()
        if (hello.id === 'new') {
          const pair = this.pairing
          const inside = pair && pair.until > Date.now() ? unseal<{ session: string; name?: string }>(box, pair.key) : null
          if (!pair || inside?.session !== session) return ws.close(4001)
          this.pairing = null
          const fresh: Device = { id: randomBytes(8).toString('hex'), name: String(inside.name ?? 'iPhone').slice(0, 40), key: toText(newKey()), seen: new Date().toISOString() }
          this.d.save([...this.d.load(), fresh])
          key = pair.key
          send({ welcome: { id: fresh.id, key: fresh.key } })
          device = fresh; key = toBytes(fresh.key)
        } else {
          const known = this.d.load().find((x) => x.id === hello.id)
          if (!known || unseal<{ session: string }>(box, toBytes(known.key))?.session !== session) return ws.close(4001)
          device = known; key = toBytes(known.key)
          this.d.save(this.d.load().map((x) => (x.id === known.id ? { ...x, seen: new Date().toISOString() } : x)))
        }
        this.live.set(ws, { device, send })
        send({ ready: true })
        return this.d.changed()
      }
      const m = binary && key ? unseal<{ session: string; n: number; method: Method; params: unknown }>(data, key) : null
      if (!m || m.session !== session || !(m.n > last)) return ws.close()
      last = m.n
      if (!PHONE_METHODS.includes(m.method)) return send({ re: m.n, error: 'Do this on the Mac' })
      try { send({ re: m.n, value: (await this.d.handle(m.method, m.params)) ?? null }) } catch (e) { send({ re: m.n, error: say(e) }) }
    })
  }
  broadcast(event: AppEvent) { if (event.type !== 'step' && event.type !== 'code') for (const { send } of this.live.values()) send({ event }) }

  async pair(useAddress = false): Promise<PhoneInfo> {
    await this.on()
    const reach = await this.reach()
    if (reach === 'offline') { this.pairing = null; return { ...this.status(), reach } }
    this.found = false
    this.pairing = { key: newKey(), until: Date.now() + 5 * 60_000 }
    const name = hostname()
    const host = !useAddress && name.endsWith('.local') ? name : address() ?? name
    const url = `http://${host}:${PORT}/#p=${toText(this.pairing.key)}`
    return { ...this.status(), reach, url, expiresAt: this.pairing.until, qr: await toDataURL(url, { margin: 1, width: 480, color: { dark: '#0B1220', light: '#F1F5FB' } }) }
  }
  remove(id: string) {
    this.d.save(this.d.load().filter((x) => x.id !== id))
    for (const [ws, l] of this.live) if (l.device.id === id) ws.close(4001)
  }
  /** Opens the Mac's own firewall settings. Only the person can change them. */
  firewall() { this.d.openExternal?.('x-apple.systempreferences:com.apple.Network-Settings.extension?Firewall') }
  status(): PhoneInfo { return { found: this.found, disk: process.platform === 'darwin' && process.execPath.startsWith('/Volumes/'), on: !!this.http, error: this.error, devices: this.d.load().map(({ id, name, seen }) => ({ id, name, seen })) } }
}
export type { Device }
