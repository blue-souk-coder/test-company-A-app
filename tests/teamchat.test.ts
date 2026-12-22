import { expect, it } from 'vitest'
import nacl from 'tweetnacl'
import { Team } from '../src/main/team'

/** GitHub as team chat uses it: everyone shares it, lists come a hundred at a time, and only those invited get in. */
function github() {
  const issues: any[] = [], comments: any[] = [], inside = new Set(['casey']); let made = false
  const as = (login: string) => (async (to: URL | string, init: RequestInit = {}) => {
    const u = new URL(String(to)), p = u.pathname, method = init.method ?? 'GET', body = init.body ? JSON.parse(String(init.body)) : {}, page = Number(u.searchParams.get('page') ?? 1), n = Number(/issues\/(\d+)\/comments$/.exec(p)?.[1])
    const out = (status: number, data: unknown = {}) => new Response(JSON.stringify(data), { status }), part = (all: any[]) => out(200, all.slice((page - 1) * 100, page * 100))
    if (method === 'POST' && p.endsWith('/repos')) { made = true; return out(201, { private: true }) }
    if (p.endsWith('/repos/acme/kb/collaborators')) return out(200, ['casey', 'sam', 'lee'].map((login) => ({ login })))
    if (!made || !inside.has(login)) return out(404)
    if (/collaborators\//.test(p) && method === 'PUT') { inside.add(p.split('/').pop()!); return out(201) }
    if (p.endsWith('/collaborators')) return out(200, [...inside].map((login) => ({ login })))
    if (method === 'POST' && n) { const c = { id: comments.length + 1, body: body.body, created_at: new Date().toISOString(), issue_url: `https://api.github.com/x/issues/${n}`, user: { login }, reactions: {} }; comments.push(c); return out(201, c) }
    if (method === 'POST') { const i = { number: issues.length + 1, title: body.title, body: body.body, state: 'open', user: { login } }; issues.push(i); return out(201, i) }
    if (n) return part(comments.filter((c) => c.issue_url.endsWith(`/${n}`)))
    if (p.endsWith('/issues/comments')) return part([...comments].reverse())
    return p.endsWith('/issues') ? part(issues) : out(200, { permissions: { push: login === 'casey' } })
  }) as typeof fetch
  return { as, comments }
}
it('carries a conversation between teammates as it happens, and keeps all of it', async () => {
  const hub = github(), keys = new Map<string, string>(), heard: string[] = [], open: Team[] = []
  const person = (login: string, name: string) => { if (!keys.has(login)) keys.set(login, Buffer.from(nacl.box.keyPair().secretKey).toString('base64url')); const t = new Team({ repo: () => 'acme/kb', me: () => login, card: () => ({ name }), token: async () => 't', seen: () => 0, setSeen: () => {}, key: () => keys.get(login)!, emit: () => {}, notify: (who, text) => heard.push(`${login} heard ${who}: ${text}`), web: hub.as(login) } as ConstructorParameters<typeof Team>[0]); open.push(t); return t }
  const said = (t: Team) => t.view().messages.map((m) => `${m.card.name}: ${m.text}`), has = (t: Team, line: string, within = 3500) => expect.poll(() => said(t), { timeout: within, interval: 50 }).toContain(line)
  try {
    const casey = person('casey', 'Casey'); await casey.start(); const general = casey.view().channels.find((c) => c.name === 'general')!.id; await casey.post(general, 'Welcome, everyone')
    // Before the invitation there is nothing to see. After it, the whole history is there.
    const sam = person('sam', 'Sam'); await sam.look(); expect(sam.view().status).toBe('none'); expect(await casey.missing()).toEqual(['sam', 'lee']); await casey.invite('sam')
    for (const t of [casey, sam]) t.pace(true); await has(sam, 'Casey: Welcome, everyone')
    // Back and forth, each hearing the other within seconds and without doing anything
    await sam.post(general, 'Hello Casey'); await has(casey, 'Sam: Hello Casey'); await casey.post(general, 'Shall we ship on Friday?'); await has(sam, 'Casey: Shall we ship on Friday?'); expect(heard).toEqual(expect.arrayContaining(['casey heard Sam: Hello Casey', 'sam heard Casey: Shall we ship on Friday?']))
    // Far more than one page, and then a teammate who joins late
    for (let i = 1; i <= 260; i++) await hub.as(i % 2 ? 'casey' : 'sam')(`https://api.github.com/repos/acme/kb-chat/issues/${general}/comments`, { method: 'POST', body: JSON.stringify({ body: `Message ${i}` }) })
    await casey.invite('lee'); const lee = person('lee', 'Lee'); lee.pace(true); await has(lee, 'Casey: Welcome, everyone'); expect(lee.view().messages.length).toBe(263)
    await has(casey, 'sam: Message 260'); expect(said(casey)[0], 'nothing older has gone').toBe('Casey: Welcome, everyone'); await lee.post(general, 'Glad to be here'); await has(casey, 'Lee: Glad to be here'); await has(sam, 'Lee: Glad to be here')
    // Closing the app and opening it again loses nothing
    sam.stop(); const again = person('sam', 'Sam'); await again.look(); expect(again.view().messages.length).toBe(264); expect(said(again)[0]).toBe('Casey: Welcome, everyone')
  } finally { open.forEach((t) => t.stop()) }
}, 40_000)
