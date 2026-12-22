import { seal, toBytes, toText, unseal } from '../../shared/seal'
import type { AppEvent, Client, Method } from '../../shared/types'

type Bridge = { call(m: string, p: unknown): Promise<{ value?: unknown; error?: string }>; on(fn: (e: AppEvent) => void): () => void }
const make = (call: (m: Method, p: unknown) => Promise<unknown>, on: Client['on']) =>
  new Proxy({} as Client, { get: (_t, m: string) => (m === 'on' ? on : m === 'then' ? undefined : (p: unknown) => call(m as Method, p)) })

export function macClient(): Client {
  const bridge = (window as unknown as { bridge: Bridge }).bridge
  return make(async (m, p) => { const r = await bridge.call(m, p); if (r.error) throw new Error(r.error); return r.value }, (fn) => bridge.on(fn))
}

export type Link = 'connecting' | 'ready' | 'away' | 'unpaired' | 'expired'
/** The phone keeps its key in the address after #, which browsers never send over the network. */
export function phoneClient(onLink: (l: Link) => void): Client {
  const listeners = new Set<(e: AppEvent) => void>(), waiting = new Map<number, { ok(v: unknown): void; no(e: Error): void }>()
  let ws: WebSocket | null = null, key: Uint8Array | null = null, session = '', n = 0, ready = false, delay = 500
  const stored = () => { const h = location.hash; if (h.startsWith('#p=')) return { id: 'new', key: toBytes(h.slice(3)) }; const d = (h.startsWith('#d=') ? h.slice(3) : localStorage.getItem('phone') ?? '').split('.'); return d.length === 2 ? { id: d[0]!, key: toBytes(d[1]!) } : null }
  const keep = (id: string, k: string) => { localStorage.setItem('phone', `${id}.${k}`); history.replaceState(null, '', `#d=${id}.${k}`) }
  const connect = () => {
    let me: ReturnType<typeof stored>
    try { me = stored() } catch { me = null }
    if (!me) return onLink('unpaired')
    onLink('connecting')
    key = me.key; ready = false; n = 0
    const s = (ws = new WebSocket(`ws://${location.host}/live`))
    s.binaryType = 'arraybuffer'
    s.onmessage = (ev) => {
      if (typeof ev.data === 'string') { session = JSON.parse(ev.data).session; s.send(JSON.stringify({ id: me!.id, box: toText(seal({ session, name: /iPad/.test(navigator.userAgent) ? 'iPad' : /iPhone/.test(navigator.userAgent) ? 'iPhone' : 'Phone' }, key!)) })); return }
      const m = unseal<{ session: string; welcome?: { id: string; key: string }; ready?: true; re?: number; value?: unknown; error?: string; event?: AppEvent }>(new Uint8Array(ev.data), key!)
      if (!m || m.session !== session) return
      if (m.welcome) { keep(m.welcome.id, m.welcome.key); key = toBytes(m.welcome.key) }
      else if (m.ready) { ready = true; delay = 500; onLink('ready') }
      else if (m.event) listeners.forEach((f) => f(m.event!))
      else if (m.re) { const w = waiting.get(m.re); waiting.delete(m.re); if (m.error) w?.no(new Error(m.error)); else w?.ok(m.value) }
    }
    s.onclose = (ev) => {
      if (ws !== s) return
      ready = false
      waiting.forEach((w) => w.no(new Error('Your Mac is out of reach'))); waiting.clear()
      if (ev.code === 4001) { localStorage.removeItem('phone'); history.replaceState(null, '', '/'); return onLink(me!.id === 'new' ? 'expired' : 'unpaired') }
      onLink('away'); setTimeout(connect, delay); delay = Math.min(delay * 2, 8000)
    }
  }
  connect()
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !ready) { delay = 500; if (ws && ws.readyState > 1) connect() } })
  return make((m, p) => new Promise((ok, no) => {
    if (!ready || !ws || !key) return no(new Error('Your Mac is out of reach'))
    waiting.set(++n, { ok, no }); ws.send(seal({ session, n, method: m, params: p }, key) as Uint8Array<ArrayBuffer>)
  }), (fn) => { listeners.add(fn); return () => listeners.delete(fn) })
}
