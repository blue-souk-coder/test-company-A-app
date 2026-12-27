import { auth, type OAuthClientProvider, type OAuthDiscoveryState } from '@modelcontextprotocol/sdk/client/auth.js'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import type { OAuthClientInformationMixed, OAuthTokens } from '@modelcontextprotocol/sdk/shared/auth.js'
import type { Secrets } from './secrets'
import { byBrowser } from './signin'

class Refused extends Error {}
async function visit<T>(url: string, key: string | null, web: typeof fetch, job: (c: Client) => Promise<T>): Promise<T> {
  const client = new Client({ name: 'knowledge-base-app', version: '1.0.0' })
  try {
    await client.connect(new StreamableHTTPClientTransport(new URL(url), { fetch: web, requestInit: { redirect: 'error', ...(key ? { headers: { authorization: `Bearer ${key}` } } : {}) } }), { timeout: 30_000 })
  } catch (e) { await client.close().catch(() => {}); throw (e as { code?: number }).code === 401 ? new Refused('That service did not accept the sign-in') : new Error('That service did not answer, or did not accept the key') }
  try { return await job(client) } finally { await client.close().catch(() => {}) }
}
/** Only tools the server itself marks as read-only are ever offered or called. */
const readers = async (c: Client) => (await c.listTools()).tools.filter((t) => t.annotations?.readOnlyHint === true)
const list = async (c: Client) => {
  const all = await readers(c)
  return all.length ? all.map((t) => `${t.name}: ${t.description ?? ''}\nArguments: ${JSON.stringify(t.inputSchema)}`).join('\n\n') : ''
}
const call = (name: string, args: Record<string, unknown>) => async (c: Client) => {
  if (!(await readers(c)).some((t) => t.name === name)) throw new Error('That tool is not marked as read-only, so it cannot be used here')
  const r = await c.callTool({ name, arguments: args }), text = (r.content as { type: string; text?: string }[] ?? []).flatMap((b) => (b.type === 'text' && b.text ? [b.text] : [])).join('\n')
  if (r.isError) throw new Error(text.slice(0, 500) || 'That tool reported a problem')
  return text || JSON.stringify(r.structuredContent ?? {})
}
/** What a visit is for: the list of tools, or one of them. */
export type McpAsk = { tool?: string; arguments?: Record<string, unknown> }
const job = (a: McpAsk) => (a.tool ? call(a.tool, a.arguments ?? {}) : list)
export const askMcp = (url: string, key: string | null, a: McpAsk, web: typeof fetch = fetch) => visit(url, key, web, job(a))

type Kept = { client?: OAuthClientInformationMixed; tokens?: OAuthTokens; found?: OAuthDiscoveryState; until?: number; back: string; scope?: string; /** This service gives every app a password of its own. It is kept in the Keychain with the rest. */ secret?: true }
/** Signs in to a service on its own page, and keeps that sign-in fresh. Nobody registers an app or pastes a key. */
export class McpSignIn {
  private turning = new Map<string, Promise<string>>()
  constructor(private vault: Pick<Secrets, 'get' | 'set'>, private open: (url: string) => void, private web: typeof fetch = fetch) {}
  /** Every address in the exchange has to be secure, whatever the service's own description of itself says. */
  private safe = ((to: string | URL, init?: RequestInit) => { if (new URL(String(to)).protocol !== 'https:') throw new Error('That address is not secure'); return this.web(to, { ...init, redirect: 'error', signal: AbortSignal.timeout(30_000) }) }) as typeof fetch

  private provider(name: string, k: Kept, state?: string, go?: (u: URL) => void): OAuthClientProvider {
    const save = (p: Partial<Kept>) => { Object.assign(k, p); this.vault.set(name, JSON.stringify(k)) }; let verifier = ''
    return {
      redirectUrl: k.back,
      clientMetadata: { client_name: 'Knowledge Base', redirect_uris: [k.back], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: k.secret ? 'client_secret_post' : 'none', ...(k.scope ? { scope: k.scope } : {}) },
      ...(state ? { state: () => state } : {}),
      clientInformation: () => k.client, saveClientInformation: (client) => save({ client }),
      tokens: () => k.tokens, saveTokens: (tokens) => save({ tokens, until: tokens.expires_in ? Date.now() + (tokens.expires_in - 60) * 1000 : undefined }),
      discoveryState: () => k.found, saveDiscoveryState: (found) => save({ found }),
      saveCodeVerifier: (v) => { verifier = v }, codeVerifier: () => verifier,
      redirectToAuthorization: (u) => { if (!go) throw new Refused('Sign in again'); go(u) }
    }
  }
  async signIn(name: string, label: string, serverUrl: string, scope?: string, secret?: true) {
    await byBrowser(label, this.open, async ({ back, state, visit }) => {
      const k: Kept = { back, scope, ...(secret ? { secret } : {}) }; let page: URL | null = null; const p = this.provider(name, k, state, (u) => { page = u })
      try { await auth(p, { serverUrl, scope, fetchFn: this.safe }) } catch (e) { throw new Error(/register|registration/i.test((e as Error).message) ? `${label} does not let other apps sign in by themselves` : `${label} could not be reached, or does not offer a sign-in page`) }
      if (!page) throw new Error(`${label} did not offer a sign-in page`)
      const authorizationCode = await visit(page)
      try { await auth(p, { serverUrl, scope, authorizationCode, fetchFn: this.safe }) } catch { throw new Error(`${label} turned the sign-in down. Try again.`) }
    })
  }
  /** One renewal at a time: many services accept each renewal once, so two at once would end the sign-in. */
  private token(name: string, serverUrl: string, stale?: string): Promise<string> {
    const k = JSON.parse(this.vault.get(name) ?? 'null') as Kept | null
    if (!k?.tokens) throw new Error('This needs to be connected again')
    const now = k.tokens.access_token
    if (now !== stale && !(k.until && k.until < Date.now())) return Promise.resolve(now)
    let t = this.turning.get(name)
    if (!t) { t = auth(this.provider(name, k), { serverUrl, scope: k.scope, fetchFn: this.safe }).then(() => k.tokens!.access_token, () => { throw new Error('This sign-in has run out. Connect it again.') }).finally(() => this.turning.delete(name)); this.turning.set(name, t) }
    return t
  }
  async ask(name: string, url: string, a: McpAsk): Promise<string> {
    const key = await this.token(name, url)
    try { return await visit(url, key, this.web, job(a)) } catch (e) { if (!(e instanceof Refused)) throw e; return visit(url, await this.token(name, url, key), this.web, job(a)) }
  }
}
