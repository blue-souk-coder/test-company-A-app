/** GitHub's own answers, asked with the app's sign-in. It says what happened and never decides anything. */
export type Answer<T = unknown> = { status: number; data: T }
export class GitHub {
  constructor(private token: () => Promise<string>, private web: typeof fetch = fetch) {}
  async call<T = unknown>(path: string, init: { method?: string; body?: unknown } = {}): Promise<Answer<T>> {
    const token = await this.token().catch(() => ''); if (!token) return { status: 401, data: null as T }
    const ask = () => this.web(`https://api.github.com/${path}`, { method: init.method ?? 'GET', redirect: 'follow', signal: AbortSignal.timeout(20_000), body: init.body ? JSON.stringify(init.body) : undefined, headers: { accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'knowledge-base-app', authorization: `Bearer ${token}` } })
    // A line that dropped while nobody was using it is tried once more. Only for a question: something that changes GitHub is never sent twice.
    const r = await ask().catch((e: Error) => { if (init.method && init.method !== 'GET' || e.name === 'TimeoutError') throw e; return ask() }).catch(() => { throw new Error(NO_NET) })
    return { status: r.status, data: await r.json().catch(() => null) as T }
  }
  /** Every page of a list, up to a thousand entries. */
  async all<T>(path: string): Promise<Answer<T[]>> {
    const out: T[] = []
    for (let page = 1; page <= 10; page++) {
      const r = await this.call<T[]>(`${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`); if (r.status !== 200 || !Array.isArray(r.data)) return { status: r.status === 200 ? 502 : r.status, data: [] }
      out.push(...r.data); if (r.data.length < 100) break
    }
    return { status: 200, data: out }
  }
  /** A person's picture, small, as something the window may show. Only ever from GitHub's own picture server. */
  async picture(url: string): Promise<string> {
    try {
      const u = new URL(url); if (u.protocol !== 'https:' || u.hostname !== 'avatars.githubusercontent.com') return ''
      u.searchParams.set('s', '96'); const r = await this.web(u, { redirect: 'error', signal: AbortSignal.timeout(8000) }), kind = r.headers.get('content-type') ?? '', data = Buffer.from(await r.arrayBuffer())
      return r.ok && /^image\/(png|jpeg|gif|webp)$/.test(kind) && data.length < 300_000 ? `data:${kind};base64,${data.toString('base64')}` : ''
    } catch { return '' }
  }
}
export const NO_NET = 'No connection to GitHub. Check the internet on this computer, then try again.'
/** Why GitHub turned something down, in words an administrator can act on. */
export function why(a: Answer, owner = 'Your organization'): string {
  const said = String((a.data as { message?: string } | null)?.message ?? '')
  if (a.status === 401) return 'Sign in to GitHub first, then try again.'
  if (/OAuth App access restrictions/i.test(said)) return `${owner} on GitHub has to let this app in first. An owner can allow it on GitHub, under the organization\u2019s Settings, Third-party Access.`
  if (/rate limit|abuse|too many/i.test(said) || a.status === 429) return 'GitHub asks us to slow down. Wait a few minutes, then try again. Nothing was lost.'
  if (a.status === 403 || a.status === 404) return 'GitHub does not let this account do that. An owner of the organization can.'
  return a.status >= 500 ? 'GitHub is having trouble right now. Try again in a few minutes.' : 'GitHub did not accept that. Try again in a minute.'
}
