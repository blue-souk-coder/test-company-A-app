import { createHash, randomBytes } from 'node:crypto'
import { GOOGLE, type GoogleKind } from '../shared/services'
import type { Secrets } from './secrets'
import { byBrowser } from './signin'

declare const __GOOGLE_CLIENT__: { id: string; secret: string } | null
/** How Google knows this app. Whoever publishes the app registers it once and builds it in, so people only ever sign in. Never part of the public code. */
const BUILT_IN = typeof __GOOGLE_CLIENT__ === 'undefined' ? null : __GOOGLE_CLIENT__
const AUTH = 'https://www.googleapis.com/auth/', TOKEN = 'https://oauth2.googleapis.com/token', OWN = 'google-client', CLIENT = /^[\w-]+\.apps\.googleusercontent\.com$/
type Client = { id: string; secret: string }
/** Google sends these back when somebody else has to say yes first. Most of the time it only shows its own page, which the screen explains. */
const MEANS = { admin_policy_enforced: 'Your company has to allow this app first. Ask whoever looks after your Google accounts, then try again.', org_internal: 'That was not your work account. Try again, and choose the account from your company.' }
type Kept = { client: string; secret: string; refresh: string }

/** Reads the file Google gives out when an app is registered. */
export function readClient(text: string): Client {
  let f: { installed?: { client_id?: string; client_secret?: string }; web?: unknown }
  try { f = JSON.parse(text) } catch { throw new Error('That is not the file from Google. Its name starts with client_secret and ends with .json') }
  if (f.web) throw new Error('Google made that file for a website. Make a new one there, and choose Desktop app as the type.')
  const id = f.installed?.client_id ?? '', secret = f.installed?.client_secret ?? ''
  if (!CLIENT.test(id) || !secret) throw new Error('That is not the file from Google. Its name starts with client_secret and ends with .json')
  return { id, secret }
}

/** Signs in on Google's own page in the person's browser. This app never sees the password, and asks only to read. */
export class Google {
  private live = new Map<string, { token: string; until: number }>()
  constructor(private vault: Pick<Secrets, 'get' | 'set' | 'remove'>, private open: (url: string) => void, private web: typeof fetch = fetch) {}

  private client(): Client | null { const own = this.vault.get(OWN), given = process.env.TCA_TEST_NO_GOOGLE ? null : BUILT_IN; try { const c = own ? JSON.parse(own) as Client : null; return c?.id ? c : given } catch { return given } }
  ready() { return !!this.client() }
  /** The file somebody added here, for an administrator to share with their people. It names the app to Google and opens nobody's mail. */
  file(): string | null { return this.vault.get(OWN) }
  /** Takes that file in from an administrator. One this person added themselves is never replaced. */
  accept(text: string): void { const c = JSON.parse(text) as Client; if (typeof c?.id !== 'string' || !CLIENT.test(c.id) || typeof c.secret !== 'string' || !c.secret || c.secret.length > 200) throw new Error('That is not the file from Google'); this.vault.set(OWN, JSON.stringify({ id: c.id, secret: c.secret })) }
  dismiss(): void { this.vault.remove(OWN) }
  introduce(file: string) { this.vault.set(OWN, JSON.stringify(readClient(file))) }

  /** One visit to Google can open several parts. People may leave some unticked there, so only what they really allowed comes back. */
  async signIn(want: GoogleKind[]): Promise<{ kept: string; got: GoogleKind[] }> {
    const client = this.client(); if (!client) throw new Error('This copy of the app has not been introduced to Google yet')
    return byBrowser('Google', this.open, async ({ back, state, visit }) => {
      const verifier = randomBytes(48).toString('base64url'), scopes = [...new Set(want.flatMap((k) => GOOGLE[k].scopes))]
      const code = await visit(`https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ client_id: client.id, redirect_uri: back, response_type: 'code', scope: scopes.map((s) => AUTH + s).join(' '), state, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', access_type: 'offline', prompt: 'consent select_account' })}`)
      const t = await this.ask({ client_id: client.id, client_secret: client.secret, code, code_verifier: verifier, grant_type: 'authorization_code', redirect_uri: back })
      const allowed = new Set((t.scope ?? '').split(' ')), got = want.filter((k) => GOOGLE[k].scopes.every((s) => allowed.has(AUTH + s)))
      if (!got.length) throw new Error('Nothing was ticked on Google\'s page, so nothing was connected. Try again, and tick the boxes there.')
      if (!t.refresh_token) throw new Error('Google did not give lasting access. Try again.')
      return { kept: JSON.stringify({ client: client.id, secret: client.secret, refresh: t.refresh_token } satisfies Kept), got }
    }, undefined, MEANS)
  }
  forget(name: string) { this.live.delete(name) }
  async access(name: string): Promise<string> {
    const now = this.live.get(name)
    if (now && now.until > Date.now()) return now.token
    const kept = JSON.parse(this.vault.get(name) ?? 'null') as Kept | null
    if (!kept) throw new Error('Google needs to be connected again')
    const t = await this.ask({ client_id: kept.client, client_secret: kept.secret, refresh_token: kept.refresh, grant_type: 'refresh_token' })
    this.live.set(name, { token: t.access_token, until: Date.now() + (t.expires_in - 60) * 1000 })
    return t.access_token
  }
  /** Hands the permission back to Google once nothing here uses it. */
  async release(kept: string) { await this.web('https://oauth2.googleapis.com/revoke', { method: 'POST', body: new URLSearchParams({ token: (JSON.parse(kept) as Kept).refresh }), redirect: 'error', signal: AbortSignal.timeout(15_000) }).catch(() => {}) }
  private async ask(form: Record<string, string>) {
    const r = await this.web(TOKEN, { method: 'POST', body: new URLSearchParams(form), redirect: 'error', signal: AbortSignal.timeout(30_000) }).catch(() => { throw new Error('Google could not be reached') })
    if (r.status === 429 || r.status >= 500) throw new Error('Google is busy just now. Try again in a minute.') // Nothing is wrong with the sign-in, so it stays
    if (!r.ok) {
      const { error } = (await r.json().catch(() => ({}))) as { error?: string }
      throw new Error(error === 'invalid_client' || error === 'deleted_client' ? 'Google no longer knows this app, so your sign-in has run out. Ask whoever set Google up for the new file.' : 'Your Google sign-in has run out. Sign in with Google again. Nothing you made with it is lost.')
    }
    return await r.json() as { access_token: string; refresh_token?: string; expires_in: number; scope?: string }
  }
}
