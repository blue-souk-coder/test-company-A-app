import { randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'

const DONE = '<!doctype html><meta charset="utf-8"><title>Knowledge Base</title><body style="margin:0;height:100vh;display:grid;place-items:center;background:#0B1220;color:#DBE5F3;font:20px -apple-system,sans-serif;text-align:center"><div><p style="font:30px Georgia,serif;margin:0 0 10px">You are connected.</p><p style="margin:0;opacity:.75">Close this page and go back to Knowledge Base.</p></div>'
const NOT = DONE.replace('You are connected.', 'Nothing was connected.')

/** Opens a service's own sign-in page in the person's browser and waits for the answer to come back to this Mac. The password is typed there and never seen here. */
export async function byBrowser<T>(name: string, open: (url: string) => void, job: (o: { back: string; state: string; visit: (page: string | URL) => Promise<string> }) => Promise<T>, patience = 5 * 60_000, /** What an answer means, for the ones worth explaining. */ means: Record<string, string> = {}): Promise<T> {
  const state = randomBytes(24).toString('base64url'), server = createServer()
  await new Promise<void>((ok, no) => { server.once('error', no); server.listen(0, '127.0.0.1', ok) })
  const back = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`; let timer: NodeJS.Timeout | undefined
  const visit = (page: string | URL) => new Promise<string>((ok, no) => {
    if (new URL(page).protocol !== 'https:') return no(new Error(`${name} gave an address that is not secure, so it was not opened`))
    timer = setTimeout(() => no(new Error(`Signing in to ${name} was not finished in time. Try again.`)), patience)
    server.on('request', (req, res) => {
      const q = new URL(req.url ?? '/', back).searchParams
      if (q.get('state') !== state) return void res.writeHead(404).end()
      const code = q.get('code'); res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end(code ? DONE : NOT, () => (code ? ok(code) : no(new Error((Object.hasOwn(means, q.get('error') ?? '') && means[q.get('error')!]) || `Signing in to ${name} was cancelled. Nothing was connected.`))))
    })
    open(String(page))
  })
  try { return await job({ back, state, visit }) } finally { clearTimeout(timer); server.close(); server.closeAllConnections() }
}
