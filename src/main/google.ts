import { createHash, randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { Secrets } from './secrets'

const SCOPES = ['gmail.readonly', 'drive.readonly', 'calendar.readonly'].map((s) => `https://www.googleapis.com/auth/${s}`).join(' ')
const TOKEN = 'https://oauth2.googleapis.com/token'
type Kept = { client: string; secret: string; refresh: string }

/** Signs in on Google's own page in the person's browser. This app never sees the password, and asks only to read. */
export class Google {
  private live = new Map<string, { token: string; until: number }>()
  constructor(private vault: Pick<Secrets, 'get'>, private open: (url: string) => void, private web: typeof fetch = fetch) {}

  async signIn(client: string, secret: string): Promise<string> {
    if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(client.trim())) throw new Error('Paste the client ID that ends in .apps.googleusercontent.com')
    const verifier = randomBytes(48).toString('base64url'), state = randomBytes(24).toString('base64url')
    const server = createServer()
    await new Promise<void>((ok, no) => { server.once('error', no); server.listen(0, '127.0.0.1', ok) })
    const back = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
    let timer: NodeJS.Timeout | undefined
    try {
      const code = await new Promise<string>((ok, no) => {
        timer = setTimeout(() => no(new Error('Google sign-in was not finished in time. Try again.')), 5 * 60_000)
        server.on('request', (req, res) => {
          const q = new URL(req.url ?? '/', back).searchParams
          if (q.get('state') !== state) return void res.writeHead(404).end()
          res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end('<title>Knowledge Base</title><p style="font:18px -apple-system;margin:20vh auto;text-align:center">You can close this page and go back to Knowledge Base.</p>')
          const c = q.get('code'); if (c) ok(c); else no(new Error('Google sign-in was cancelled'))
        })
        this.open(`https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ client_id: client.trim(), redirect_uri: back, response_type: 'code', scope: SCOPES, state, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', access_type: 'offline', prompt: 'consent' })}`)
      })
      const t = await this.ask({ client_id: client.trim(), client_secret: secret, code, code_verifier: verifier, grant_type: 'authorization_code', redirect_uri: back })
      if (!t.refresh_token) throw new Error('Google did not give lasting access. Try again.')
      return JSON.stringify({ client: client.trim(), secret, refresh: t.refresh_token } satisfies Kept)
    } finally { clearTimeout(timer); server.close(); server.closeAllConnections() }
  }
  async access(name: string): Promise<string> {
    const now = this.live.get(name)
    if (now && now.until > Date.now()) return now.token
    const kept = JSON.parse(this.vault.get(name) ?? 'null') as Kept | null
    if (!kept) throw new Error('Google needs to be connected again')
    const t = await this.ask({ client_id: kept.client, client_secret: kept.secret, refresh_token: kept.refresh, grant_type: 'refresh_token' })
    this.live.set(name, { token: t.access_token, until: Date.now() + (t.expires_in - 60) * 1000 })
    return t.access_token
  }
  private async ask(form: Record<string, string>) {
    const r = await this.web(TOKEN, { method: 'POST', body: new URLSearchParams(form), redirect: 'error', signal: AbortSignal.timeout(30_000) }).catch(() => { throw new Error('Google could not be reached') })
    if (!r.ok) throw new Error('Google sign-in has run out or was turned down. Connect Google again.')
    return await r.json() as { access_token: string; refresh_token?: string; expires_in: number }
  }
}
