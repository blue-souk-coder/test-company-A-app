import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'

export type Account = { name: string; type?: 'Organization' }
type Invite = { id: number; to: string; by: string; level: string; at: string }
type Repo = { id: number; name: string; open: boolean; people: Record<string, string>; asked: Invite[]; /** Who saved to it, and when. */ saves?: { login: string; at: string }[]; about?: string; keys?: { id: number; title: string }[] }
export const KB_ID = 1234567890
/**
 * Stands in for GitHub with several accounts, organizations and invitations, the way the real one answers: nobody learns that something exists
 * until they may open it, nobody gets in before they say yes, and only an admin may invite. It shares its files with the stand-in for GitHub's command.
 */
export async function hub(dir: string, start: { accounts: Record<string, Account>; orgs: Record<string, { people: Record<string, 'admin' | 'member'>; plan?: string; may?: boolean; /** GitHub will not say who else was invited to it. */ quiet?: boolean; asked?: { login: string; role: string }[] }> }) {
  const { accounts, orgs } = start, repos: Repo[] = [], log: string[] = [], down = new Set<string>(), tally: Record<string, { all: number; counted: number }> = {}, slips: { who: string; how: 'lost reply' | 'never arrived' }[] = []; let next = 500
  const issues: { repo: number; number: number; title: string; body?: string; state: string; locked?: boolean; user: { login: string } }[] = [], comments: { id: number; repo: number; n: number; body: string; created_at: string; updated_at: string; issue_url: string; user: { login: string }; reactions: Record<string, number> }[] = []
  const lower = (s: string) => s.toLowerCase(), owner = (r: Repo) => r.name.split('/')[0]!
  const level = (r: Repo, who: string) => (lower(owner(r)) === lower(who) || orgs[owner(r)]?.people[who] === 'admin' ? 'admin' : r.people[who] && !orgs[owner(r)] ? 'push' : r.people[who])
  const save = () => writeFileSync(join(dir, 'hub.json'), JSON.stringify(Object.fromEntries(repos.map((r) => [lower(r.name), Object.fromEntries(Object.keys(accounts).flatMap((a) => (level(r, a) ? [[a, level(r, a)]] : [])))]))))
  /** What GitHub's command has made since. */
  const sync = () => { const at = join(dir, 'created.json'); if (!existsSync(at)) return; for (const m of JSON.parse(readFileSync(at, 'utf8')) as { name: string; by: string; open: boolean }[]) if (!repos.some((r) => r.id === KB_ID)) repos.push({ id: KB_ID, name: m.name, open: m.open, people: { [m.by]: 'admin' }, asked: [] }); save() }
  const old = (r: Repo, who: string) => ({ id: r.id, full_name: r.name, private: !(r.id === KB_ID ? existsSync(join(dir, 'public')) : r.open), description: r.about ?? null, owner: { login: owner(r), type: orgs[owner(r)] ? 'Organization' : 'User' }, permissions: { admin: level(r, who) === 'admin', push: ['admin', 'push'].includes(level(r, who) ?? ''), pull: true } })
  const invite = (i: Invite, r: Repo) => ({ id: i.id, created_at: i.at, expired: Date.now() - Date.parse(i.at) > 7 * 86_400_000, invitee: { login: i.to }, inviter: { login: i.by }, permissions: i.level, repository: { id: r.id, full_name: r.name } })
  const server = createServer((req, res) => {
    let raw = ''; req.on('data', (d) => { raw += d }); req.on('end', () => {
      sync(); const u = new URL(req.url!, 'http://x'), p = u.pathname.slice(1), method = req.method!, body = raw ? JSON.parse(raw) : {}, who = /token-([\w-]+)/.exec(String(req.headers.authorization))?.[1] ?? '', page = Number(u.searchParams.get('page') ?? 1)
      const count = (tally[who] ??= { all: 0, counted: 0 }); count.all++
      // Like GitHub, an answer that has not changed says only that, and is not taken from the hourly allowance
      const out = (status: number, data?: unknown) => {
        save(); const text = data === undefined ? '' : JSON.stringify(data), tag = `"${createHash('sha1').update(text).digest('hex')}"`
        if (method === 'GET' && status === 200 && req.headers['if-none-match'] === tag) return void res.writeHead(304, { etag: tag }).end()
        count.counted++; res.writeHead(status, { 'content-type': 'application/json', ...(method === 'GET' ? { etag: tag } : {}) }).end(text)
      }, no = () => out(404, { message: 'Not Found' }), part = (all: unknown[]) => out(200, all.slice((page - 1) * 100, page * 100))
      if (p.startsWith('example/')) return /made-up-[\w-]+$/.test(String(req.headers.authorization)) ? out(200, { orders: [] }) : out(401, {}) // a made-up service that opens with a made-up key
      log.push(`${who} ${method} ${p}`); if (down.has(who) || down.has('*')) return void res.destroy(); if (!accounts[who]) return out(401, { message: 'Bad credentials' })
      if (p === 'user') return out(200, { login: who, id: 7, name: accounts[who]!.name })
      if (p === 'user/memberships/orgs') return part(Object.entries(orgs).filter(([, o]) => o.people[who]).map(([login, o]) => ({ state: 'active', role: o.people[who], organization: { login } })))
      if (p === 'user/repository_invitations') return part(repos.flatMap((r) => r.asked.filter((i) => lower(i.to) === lower(who)).map((i) => invite(i, r))))
      const yes = /^user\/repository_invitations\/(\d+)$/.exec(p); if (yes && method === 'PATCH') { const r = repos.find((x) => x.asked.some((i) => i.id === Number(yes[1]) && lower(i.to) === lower(who))), i = r?.asked.find((x) => x.id === Number(yes[1])); if (!r || !i || invite(i, r).expired) return no(); r.people[who] = i.level; r.asked = r.asked.filter((x) => x !== i); return out(204) }
      const user = /^users\/([\w-]+)$/.exec(p); if (user) { const k = Object.keys({ ...accounts, ...orgs }).find((x) => lower(x) === lower(user[1]!)); return k ? out(200, { login: k, name: accounts[k]?.name ?? k, type: orgs[k] ? 'Organization' : 'User', avatar_url: '' }) : no() }
      const org = /^orgs\/([\w-]+)$/.exec(p); if (org) { const o = orgs[org[1]!]; return o ? out(200, { login: org[1], name: accounts[org[1]!]?.name ?? org[1], members_can_create_private_repositories: o.may !== false, ...(o.people[who] === 'admin' ? { plan: { name: o.plan ?? 'free' } } : {}) }) : no() }
      const crowd = /^orgs\/([\w-]+)\/(members|invitations)$/.exec(p); if (crowd) { const o = orgs[crowd[1]!]; if (!o?.people[who]) return no(); if (crowd[2] === 'invitations') return o.people[who] === 'admin' && !o.quiet ? part(o.asked ?? []) : out(403, {}); return part(Object.entries(o.people).filter(([, v]) => u.searchParams.get('role') !== 'admin' || v === 'admin').map(([login]) => ({ login }))) }
      const make = /^(?:orgs\/([\w-]+)|user)\/repos$/.exec(p); if (make && method === 'POST') { const name = `${make[1] ?? who}/${body.name}`; if (repos.some((r) => lower(r.name) === lower(name))) return out(422, { message: 'name already exists' }); const r: Repo = { id: next++, name, open: false, people: { [who]: 'admin' }, asked: [], about: body.description }; repos.push(r); return out(201, old(r, who)) }
      const byId = /^repositories\/(\d+)$/.exec(p); if (byId) { const r = repos.find((x) => x.id === Number(byId[1])); return r && level(r, who) ? out(200, old(r, who)) : no() }
      const m = /^repos\/([\w.-]+\/[\w.-]+)(?:\/(.*))?$/.exec(p), r = m && repos.find((x) => lower(x.name) === lower(m[1]!) || was.get(lower(m[1]!)) === x.id), mine = r && level(r, who), rest = m?.[2] ?? ''; if (!r || !mine) return no()
      if (!rest) return out(200, old(r, who)); const admin = mine === 'admin'
      if (rest === 'transfer') { if (!admin) return out(403, {}); if (!orgs[body.new_owner]?.people[who]) return out(422, {}); was.set(lower(r.name), r.id); r.name = `${body.new_owner}/${r.name.split('/')[1]}`; r.people[who] = 'admin'; return out(202, old(r, who)) }
      // GitHub lets those who can write see this list, and for an organization only its own members, not the people invited from outside
      if (rest === 'collaborators') return ['admin', 'push'].includes(mine) && (!orgs[owner(r)] || orgs[owner(r)]!.people[who]) ? part(Object.keys(accounts).filter((a) => !orgs[a] && level(r, a)).map((login) => { const l = level(r, login); return { login, role_name: l === 'push' ? 'write' : l, permissions: { admin: l === 'admin', push: l === 'admin' || l === 'push', triage: true, pull: true } } })) : out(403, {})
      const right = /^collaborators\/([\w-]+)\/permission$/.exec(rest)?.[1]; if (right) { if (!['admin', 'push'].includes(mine)) return out(403, {}); const k = Object.keys(accounts).find((a) => lower(a) === lower(right)); if (!k) return no(); const l = level(r, k); return out(200, { permission: l === 'push' ? 'write' : l === 'triage' ? 'read' : l ?? 'none', role_name: l ?? 'none', user: { login: k } }) }
      if (rest === 'commits') { const by = u.searchParams.get('author'); return out(200, (r.saves ?? []).filter((x) => !by || lower(x.login) === lower(by)).sort((a, b) => b.at.localeCompare(a.at)).slice(0, Number(u.searchParams.get('per_page') ?? 30)).map((x) => ({ author: { login: x.login }, commit: { committer: { date: x.at } } }))) }
      if (rest === 'keys') return admin ? part(r.keys ?? []) : no()
      if (rest === 'invitations') return admin ? part(r.asked.map((i) => invite(i, r))) : out(403, {})
      const drop = /^invitations\/(\d+)$/.exec(rest); if (drop && method === 'DELETE') { r.asked = r.asked.filter((i) => i.id !== Number(drop[1])); return out(204) }
      const one = /^collaborators\/([\w-]+)$/.exec(rest)?.[1]
      if (one) {
        if (method === 'GET') return level(r, one) ? out(204) : no(); if (!admin) return out(403, { message: 'Must have admin rights' })
        if (method === 'DELETE') { delete r.people[one]; r.asked = r.asked.filter((i) => lower(i.to) !== lower(one)); return out(204) }
        const k = Object.keys(accounts).find((a) => lower(a) === lower(one)); if (!k) return no()
        // The same request with another level changes the role of somebody who is already in. An owner of the organization stays one whatever is asked
        if (level(r, k)) { if (orgs[owner(r)] && body.permission) r.people[k] = body.permission; return out(204) }
        const had = r.asked.find((i) => lower(i.to) === lower(k)); if (!had) r.asked.push({ id: next++, to: k, by: who, level: body.permission ?? 'push', at: new Date().toISOString() }); return out(201, {})
      }
      const lock = /^issues\/(\d+)\/lock$/.exec(rest); if (lock && method === 'PUT') { const i = issues.find((x) => x.repo === r.id && x.number === Number(lock[1])); if (!i) return no(); if (!['admin', 'push'].includes(mine)) return out(403, {}); i.locked = true; return out(204) }
      const talk = /^issues\/(\d+)\/comments$/.exec(rest)
      const may = ['admin', 'push'].includes(mine), thread = (n: number) => issues.find((i) => i.repo === r.id && i.number === n)
      if (talk && method === 'POST') {
        const slip = slips.findIndex((s) => s.who === who), how = slip < 0 ? '' : slips.splice(slip, 1)[0]!.how; if (how === 'never arrived') return void res.destroy()
        if (!thread(Number(talk[1]))) return no(); if (thread(Number(talk[1]))!.locked && !may) return out(403, { message: 'This conversation is locked' })
        const at = new Date().toISOString(), c = { id: Math.max(0, ...comments.map((x) => x.id)) + 1, repo: r.id, n: Number(talk[1]), body: body.body, created_at: at, updated_at: at, issue_url: `https://api.github.com/x/issues/${talk[1]}`, user: { login: who }, reactions: {} }; comments.push(c); return how ? void res.destroy() : out(201, c)
      }
      const cheer = /^issues\/comments\/(\d+)\/reactions$/.exec(rest); if (cheer && method === 'POST') { const c = comments.find((x) => x.repo === r.id && x.id === Number(cheer[1])); if (!c) return no(); c.reactions[body.content] = (c.reactions[body.content] ?? 0) + 1; return out(201, {}) }
      const said = /^issues\/comments\/(\d+)$/.exec(rest); if (said && method === 'PATCH') { const c = comments.find((x) => x.repo === r.id && x.id === Number(said[1])); if (!c) return no(); if (c.user.login !== who && !may) return out(403, {}); c.body = body.body; c.updated_at = new Date(Date.now() + 60_000).toISOString(); return out(200, c) }
      if (said && method === 'DELETE') { const i = comments.findIndex((x) => x.repo === r.id && x.id === Number(said[1])); if (i < 0) return no(); if (comments[i]!.user.login !== who && !may) return out(403, {}); comments.splice(i, 1); return out(204) }
      const single = /^issues\/(\d+)$/.exec(rest); if (single && method === 'PATCH') { const i = thread(Number(single[1])); if (!i) return no(); if (i.user.login !== who && !may && ('title' in body || 'body' in body)) return out(403, {}); Object.assign(i, body); return out(200, i) }
      if (talk) return part(comments.filter((c) => c.repo === r.id && c.n === Number(talk[1])))
      if (rest === 'issues/comments') return part(comments.filter((c) => c.repo === r.id).reverse())
      if (rest === 'issues' && method === 'POST') { const i = { repo: r.id, number: issues.filter((x) => x.repo === r.id).length + 1, title: body.title, body: body.body, state: 'open', locked: false, user: { login: who } }; issues.push(i); return out(201, i) }
      if (rest === 'issues') return part(issues.filter((i) => i.repo === r.id && (u.searchParams.get('state') === 'all' || i.state === 'open')))
      return no()
    })
  })
  const was = new Map<string, number>(); save(); await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok))
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, log, orgs, accounts, tally, issues, comments,
    /** One person's connection, or everyone's. */
    offline: (v: boolean, who = '*') => { if (v) down.add(who); else down.delete(who) },
    /** The next message this person sends goes wrong on the way. */
    slip: (who: string, how: 'lost reply' | 'never arrived') => { slips.push({ who, how }) },
    close: () => { server.closeAllConnections(); server.close() },
    repo: (name: string) => { sync(); return repos.find((r) => r.name === name) }, titles: () => issues.map((i) => i.title), have: (r: { id?: number; name: string; by: string }) => { repos.push({ id: r.id ?? next++, name: r.name, open: false, people: { [r.by]: 'admin' }, asked: [] }); save() },
    /** An administrator invites somebody to everything, on GitHub's own page. */
    invite: (to: string, by: string) => { for (const r of repos) r.asked.push({ id: next++, to, by, level: 'push', at: new Date().toISOString() }) },
    /** This person says yes to everything they were invited to. */
    enter: (who: string) => { for (const r of repos) for (const i of r.asked.filter((x) => x.to === who)) { r.people[who] = i.level; r.asked = r.asked.filter((x) => x !== i) } save() },
    /** Makes every invitation to this person eight days old. */
    age: (login: string) => { for (const r of repos) for (const i of r.asked) if (i.to === login) i.at = new Date(Date.now() - 8 * 86_400_000).toISOString() }
  }
}
export const FERNHILL = { accounts: { 'nadia-osei': { name: 'Nadia Osei' }, 'theo-lind': { name: 'Theo Lind' }, 'priya-raman': { name: 'Priya Raman' }, 'jonah-vale': { name: 'Jonah Vale' }, 'mara-quinn': { name: 'Mara Quinn' }, 'sol-reyes': { name: 'Sol Reyes' }, fernhill: { name: 'Fernhill Supply', type: 'Organization' as const } }, orgs: { fernhill: { people: { 'nadia-osei': 'admin' as const } } } }
