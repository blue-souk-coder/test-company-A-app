import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { delimiter, join, resolve } from 'node:path'

// The files every new company starts from, with only invented content in them. Tests never read a real Knowledge Base.
const STARTER = join(import.meta.dirname, '../resources/starter.tar.gz')
// Only for asking the original checker the same questions as ours. The app itself never uses it
const VENV = resolve(process.env.KB_VENV ?? join(import.meta.dirname, '../../test-company-A-KB/.venv'))
export const PYTHON = ['bin/python', 'Scripts/python.exe'].map((p) => join(VENV, p)).find((p) => existsSync(p))
export const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()

/** Stands in for the GitHub command. "Merging" squashes the branch into main, as GitHub would. */
const GH = `#!/usr/bin/env node
const { execFileSync } = require('node:child_process'), fs = require('node:fs')
const a = process.argv.slice(2), W = process.env.TCA_WORLD || __dirname + '/..', O = W + '/origin.git', LOG = W + '/gh.log', PRS = W + '/prs.json'
fs.appendFileSync(LOG, JSON.stringify(a) + '\\n')
const git = (...x) => execFileSync('git', x, { cwd: O, encoding: 'utf8' }).trim()
const prs = fs.existsSync(PRS) ? JSON.parse(fs.readFileSync(PRS)) : []
const MAIN = git('symbolic-ref', '--short', 'HEAD')
const at = (n) => a[a.indexOf(n) + 1]
const [x, y] = a
// With several people in one test, each has their own GitHub account, and what they may open is decided by the stand-in for GitHub itself
const WHO = process.env.TCA_WHO || 'test-user', HUB = W + '/hub.json', MADE = W + '/created.json', hub = fs.existsSync(HUB) ? JSON.parse(fs.readFileSync(HUB)) : null, made = fs.existsSync(MADE) ? JSON.parse(fs.readFileSync(MADE)) : []
if (hub) {
  const name = x === 'repo' ? a[2] : x === 'api' && y.startsWith('repos/') ? y.split('/').slice(1, 3).join('/') : '', mine = made.some((m) => m.name === name && m.by === WHO), level = mine ? 'admin' : (hub[(name || '').toLowerCase()] || {})[WHO]
  if (x === 'auth' && y === 'token') { console.log('token-' + WHO); process.exit(0) }
  if (x === 'api' && y === 'user') { if (fs.existsSync(W + '/busy-' + WHO)) { fs.rmSync(W + '/busy-' + WHO); process.exit(1) } console.log(JSON.stringify({ login: WHO, id: 7 })); process.exit(0) }
  if (x === 'repo' && y === 'create') { if (fs.existsSync(W + '/no-create')) { console.error('HTTP 403: You need admin access to the organization'); process.exit(1) } made.push({ name: a[2], by: WHO, open: a.includes('--public') }); fs.writeFileSync(MADE, JSON.stringify(made)); process.exit(0) }
  if (name && !level) { console.error('GraphQL: Could not resolve to a Repository (HTTP 404)'); process.exit(1) }
  if (x === 'repo' && y === 'view') { console.log(JSON.stringify({ nameWithOwner: name, viewerPermission: level === 'admin' ? 'ADMIN' : 'WRITE', isPrivate: !fs.existsSync(W + '/public'), isEmpty: !git('for-each-ref', 'refs/heads'), defaultBranchRef: { name: MAIN } })); process.exit(0) }
  if (x === 'pr' && y === 'create' && fs.existsSync(W + '/break')) { fs.rmSync(W + '/break'); console.error('error connecting to api.github.com'); process.exit(1) }
  if (x === 'pr' && y === 'list') { console.log(JSON.stringify(prs.map((p, i) => ({ ...p, url: 'https://github.com/test/kb/pull/' + (i + 1) })).filter((p) => p.head === at('--head')))); process.exit(0) }
}
if (x === '--version') console.log('gh test')
else if (x === 'auth' && y === 'token') console.log('stand-in-token')
else if (x === 'api' && y === 'user') console.log('{"login":"test-user","id":1}')
else if (x === 'api' && y.startsWith('repositories/')) { if (y !== 'repositories/1234567890') { console.error('gh: Not Found (HTTP 404)'); process.exit(1) } console.log('{"id":1234567890,"full_name":"acme/kb"}') }
else if (x === 'api' && y.startsWith('repos/') && at('--jq') === '.id') console.log('1234567890')
else if (x === 'api' && y === 'user/orgs') console.log('[{"login":"acmegoods"}]')
else if (x === 'api' && y.startsWith('users/')) console.log(JSON.stringify({ login: y.slice(6), name: null, type: 'Organization' }))
else if (x === 'api' && y.endsWith('/readme')) console.log('# Test Company A: Knowledge Base\\n\\nThe home of Acme Goods.')
else if (x === 'api' && a.includes('.allow_auto_merge')) console.log(String(!fs.existsSync(W + '/checks.json')))
else if (x === 'api' && y.endsWith('/protection') && a.includes('--jq')) { if (fs.existsSync(W + '/public') || fs.existsSync(W + '/paid')) console.log('frontmatter,links,markdownlint'); else { console.error('HTTP 403: Upgrade to GitHub Pro'); process.exit(1) } }
else if (x === 'api' && y.includes('/branches/')) console.log('true')
else if (x === 'api' && y.includes('/git/trees/')) console.log(JSON.stringify({ whole: true, paths: git('ls-tree', '-r', '--name-only', 'HEAD').split('\\n') }))
else if (x === 'api' && y.includes('/contents/')) console.log('AGENTS.md')
else if (x === 'pr' && y === 'checks') console.log(3)
else if (x === 'repo' && y === 'edit' && a.includes('--visibility')) { if (fs.existsSync(W + '/not-admin')) { console.error('HTTP 403: Must have admin rights to Repository.'); process.exit(1) } if (at('--visibility') === 'public') fs.writeFileSync(W + '/public', ''); else fs.rmSync(W + '/public', { force: true }) }
else if (x === 'repo' && y === 'view') { if (a[2].includes('missing')) { console.error('Could not resolve to a Repository'); process.exit(1) } console.log(JSON.stringify({ nameWithOwner: a[2], viewerPermission: 'ADMIN', isPrivate: !fs.existsSync(W + '/public'), isEmpty: !git('for-each-ref', 'refs/heads'), defaultBranchRef: { name: MAIN } })) }
else if (x === 'repo' && y === 'clone') execFileSync('git', ['clone', '--quiet', ...a.slice(5), O, a[3]])
else if (x === 'pr' && y === 'create') { prs.push({ head: at('--head'), title: at('--title'), state: 'OPEN' }); fs.writeFileSync(PRS, JSON.stringify(prs)); console.log('https://github.com/test/kb/pull/' + prs.length) }
else if (x === 'pr' && y === 'merge' && a.includes('--auto') && fs.existsSync(W + '/checks.json')) { console.error('GraphQL: Auto merge is not allowed for this repository'); process.exit(1) }
else if (x === 'pr' && y === 'merge') { const p = prs[a[2].split('/').pop() - 1]; if (a.includes('--match-head-commit') && at('--match-head-commit') !== git('rev-parse', p.head)) { console.error('Head branch was modified'); process.exit(1) } const tree = git('rev-parse', p.head + '^{tree}'); const c = git('-c', 'user.name=GitHub', '-c', 'user.email=g@example.invalid', 'commit-tree', tree, '-p', MAIN, '-m', p.title); git('update-ref', 'refs/heads/' + MAIN, c); p.state = 'MERGED'; fs.writeFileSync(PRS, JSON.stringify(prs)) }
else if (x === 'pr' && y === 'close') { prs[a[2].split('/').pop() - 1].state = 'CLOSED'; fs.writeFileSync(PRS, JSON.stringify(prs)) }
else if (x === 'pr' && y === 'view') { const { state } = prs[a[2].split('/').pop() - 1]; console.log(a.includes('--jq') ? state : JSON.stringify({ state, mergeStateStatus: fs.existsSync(W + '/dirty') ? 'DIRTY' : undefined, statusCheckRollup: fs.existsSync(W + '/checks.json') ? JSON.parse(fs.readFileSync(W + '/checks.json')) : [] })) }
`

/** Written out here on purpose: a change of model is a decision, and it has rules of its own. */
const MODEL = 'claude-sonnet-5-6'
export type Block = { type: 'text'; text: string } | { type: 'tool_use'; name: string; input: unknown }
export type Script = (body: { system: { text: string }[]; tools: { name: string }[]; messages: { role: string; content: unknown }[]; output_config?: { format?: { schema?: any } } }) => Block[]

/** Stands in for the Claude API, streaming the same events. */
export async function fakeClaude(script: (body: Parameters<Script>[0]) => Block[] | Promise<Block[]>) {
  const seen: Parameters<Script>[0][] = []
  let n = 0
  const server = createServer((req, res) => {
    if (req.method === 'GET' && /organization/.test(String(req.headers.authorization)) && !req.headers['anthropic-workspace-id']) return void res.writeHead(400, { 'content-type': 'application/json' }).end(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: 'This API key is not scoped to a workspace, so this request must include the anthropic-workspace-id header with the ID of the workspace to use.' } }))
    if (req.method === 'GET') { const ok = !/wrong|undefined/.test(String(req.headers.authorization)); res.writeHead(ok ? 200 : 401, { 'content-type': 'application/json' }).end(JSON.stringify(ok ? { id: MODEL, type: 'model' } : { type: 'error', error: { type: 'authentication_error', message: 'bad key' } })); return }
    let raw = ''
    req.on('data', (d) => { raw += d })
    req.on('end', async () => {
      const body = JSON.parse(raw); seen.push(body)
      // What Claude turns down whatever is asked. Every request the app makes in any test is held to it
      const { model, thinking, output_config: o, tool_choice: t, messages } = body, no = [[model !== MODEL, 'model'], [thinking?.type !== 'adaptive', 'thinking'], [!o?.effort, 'effort'], [['temperature', 'top_p', 'top_k'].some((k) => k in body), 'sampling'], [t && !['auto', 'none'].includes(t.type), 'tool_choice'], [messages.at(-1).role === 'assistant', 'prefill'], [/"(nullable|minLength|maxLength|minItems|maxItems)":/.test(JSON.stringify(o?.format ?? '')), 'schema']].filter(([bad]) => bad).map(([, what]) => what)
      if (no.length) { console.error('Claude would turn this down:', no.join(', ')); return void res.writeHead(400, { 'content-type': 'application/json' }).end(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: `not supported: ${no.join(', ')}` } })) }
      let blocks: Block[]
      try { blocks = await script(body) } catch (e) { return void res.writeHead(400, { 'content-type': 'application/json' }).end(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: (e as Error).message } })) }
      res.writeHead(200, { 'content-type': 'text/event-stream' })
      const send = (type: string, v: object) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...v })}\n\n`)
      send('message_start', { message: { id: `msg_${++n}`, type: 'message', role: 'assistant', model: MODEL, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 100, output_tokens: 1 } } })
      for (const [index, b] of blocks.entries()) {
        if (b.type === 'text') {
          send('content_block_start', { index, content_block: { type: 'text', text: '' } })
          for (const word of b.text.match(/\S+\s*/g) ?? []) { send('content_block_delta', { index, delta: { type: 'text_delta', text: word } }); if (process.env.TCA_SLOW) await new Promise((r) => setTimeout(r, 12)) }
        } else {
          send('content_block_start', { index, content_block: { type: 'tool_use', id: `toolu_${n}_${index}`, name: b.name, input: {} } })
          send('content_block_delta', { index, delta: { type: 'input_json_delta', partial_json: JSON.stringify(b.input) } })
        }
        send('content_block_stop', { index })
      }
      send('message_delta', { delta: { stop_reason: (blocks as { stop?: string }).stop ? (blocks as { stop?: string }).stop : blocks.some((b) => b.type === 'tool_use') ? 'tool_use' : 'end_turn', stop_sequence: null }, usage: { output_tokens: 50 } })
      send('message_stop', {})
      res.end()
    })
  })
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok))
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, seen, close: () => server.close() }
}

/** The app looks and behaves as on Windows, on a real one or dressed as one. */
export const ON_WINDOWS = process.platform === 'win32' || process.env.TCA_TEST_OS === 'win32'
/** Where each draft stands, for a commit that did not arrive. */
export const drafts = (page: { evaluate: (f: () => Promise<string>) => Promise<string> }) => page.evaluate(async () => { const s = (await (window as any).bridge.call('state')).value; return JSON.stringify({ drafts: s.proposals.map((p: any) => [p.title, p.status, p.note, p.problems, p.sentAt, p.url]), sync: s.sync, now: new Date().toISOString() }) })
/** GitHub's Windows machines have no graphics card, so scenes take longer to draw there. */
export const patient = (ms: number) => (process.platform === 'win32' ? ms * 4 : ms)
/** A Git command that was still running can hold a folder for a moment, and Node does not always wait for it. */
export function clear(dir: string) { for (let i = 0; ; i++) { try { return rmSync(dir, { recursive: true, force: true }) } catch (e) { if (i > 60) { if (process.platform === 'win32') return; /* A window that is still closing. It is a folder for tests, and Windows clears it */ throw e } Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250) } } }
/** A company with three shared workspaces, or none, whatever the Knowledge Base beside us holds today. */
export function makeWorld({ shared = true } = {}) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'tca-')))
  const origin = join(dir, 'origin.git'), bin = join(dir, 'bin'), home = join(dir, 'kb'), data = join(dir, 'data')
  for (const d of [bin, home, data]) mkdirSync(d)
  execFileSync('git', ['init', '--quiet', '--bare', '--initial-branch', 'main', origin])
  for (const k of ['receive.autogc', 'maintenance.auto']) git(origin, 'config', k, 'false') // Git tidies up in the background after a push, and a copy made at that moment can miss a file
  const prep = join(dir, 'prep'), spaces = join(prep, '.claude/workspaces')
  git(dir, 'init', '--quiet', '--initial-branch', 'main', prep); git(prep, 'remote', 'add', 'origin', origin); execFileSync(process.platform === 'win32' ? join(process.env.SystemRoot!, 'System32/tar.exe') : 'tar', ['-xzf', STARTER, '-C', prep]); mkdirSync(spaces, { recursive: true })
  for (const f of readdirSync(spaces)) if (f !== 'README.md') rmSync(join(spaces, f))
  if (shared) cpSync(join(import.meta.dirname, 'fixtures/workspaces'), spaces, { recursive: true })
  git(prep, 'add', '-A', '-f'); git(prep, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '--quiet', '--no-verify', '--allow-empty', '-m', 'Workspaces for the test'); git(prep, 'push', '--quiet', 'origin', 'HEAD:main')
  writeFileSync(join(bin, 'gh'), GH, { mode: 0o755 })
  const PATH = [bin, process.env.PATH].join(delimiter)
  process.env.TCA_TEST_PATH = PATH; process.env.TCA_TEST_HOME = home; process.env.TCA_WORLD = dir
  const clone = (name = 'test-company-A-KB') => {
    const to = join(home, name)
    git(dir, 'clone', '--quiet', origin, to)
    git(to, 'config', 'core.hooksPath', '.githooks')
    return to
  }
  /** Someone else saves a page, straight to the shared copy. */
  const colleague = (path: string | Record<string, string>, content: string, title = '') => { const at = join(dir, 'colleague'), files = typeof path === 'string' ? { [path]: content } : path; rmSync(at, { recursive: true, force: true }); git(dir, 'clone', '--quiet', origin, at); for (const [f, text] of Object.entries(files)) { mkdirSync(join(at, f, '..'), { recursive: true }); writeFileSync(join(at, f), text, { mode: text.startsWith('#!') ? 0o755 : 0o644 }) } git(at, 'add', '-A'); git(at, '-c', 'user.name=Sam Reed', '-c', 'user.email=s@example.invalid', 'commit', '--quiet', '--no-verify', '-m', title || content); git(at, 'push', '--quiet', 'origin', 'HEAD:main') }
  /** Puts a repository somebody made without the app in place of the template, on a branch of any name. */
  const instead = (files: Record<string, string | Buffer>, branch = 'main') => {
    const at = join(dir, 'instead'); mkdirSync(at); git(at, 'init', '--quiet', '-b', branch); for (const r of git(origin, 'for-each-ref', '--format=%(refname)').split('\n').filter(Boolean)) git(origin, 'update-ref', '-d', r)
    git(origin, 'symbolic-ref', 'HEAD', `refs/heads/${branch}`); if (!Object.keys(files).length) return
    for (const [path, content] of Object.entries(files)) { mkdirSync(join(at, path, '..'), { recursive: true }); writeFileSync(join(at, path), content) }
    git(at, 'add', '-A', '-f'); git(at, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '--quiet', '-m', 'As it was'); git(at, 'push', '--quiet', origin, `HEAD:refs/heads/${branch}`)
  }
  return { dir, origin, home, data, PATH, clone, colleague, instead, log: () => join(dir, 'gh.log'), done: () => clear(dir) }
}
export const PAGE = (id: string, title: string, body: string) => `---\nid: tca-${id}\ntitle: "${title}"\nowner: Avery Stone\nstatus: active\nlast_updated: 2026-12-21\ntags: [test]\nprimary_domain: operations\n---\n\n# ${title}\n\n${body}\n`

/** Stands in for the parts of GitHub that team chat uses, with one teammate already there. */
export async function fakeGitHub() {
  let made = false
  const issues: { number: number; title: string; body?: string; state: string; user: { login: string } }[] = [], comments: { id: number; body: string; created_at: string; issue_url: string; user: { login: string }; reactions: Record<string, number> }[] = []
  const say = (login: string, n: number, body: string) => comments.unshift({ id: comments.length + 1, body, created_at: new Date().toISOString(), issue_url: `https://api.github.com/x/issues/${n}`, user: { login }, reactions: {} })
  const server = createServer((req, res) => {
    let raw = ''; req.on('data', (d) => { raw += d }); req.on('end', () => {
      const p = new URL(req.url!, 'http://x').pathname, post = req.method === 'POST', body = raw ? JSON.parse(raw) : {}, n = Number(/issues\/(\d+)\/comments$/.exec(p)?.[1]), cheer = /comments\/(\d+)\/reactions$/.exec(p)
      const out = (status: number, data: unknown = {}) => void res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(data))
      if (post && p.endsWith('/repos')) { made = true; return out(201, { private: true }) }
      if (p.endsWith('/user')) return out(200, { login: 'test-user' })
      if (!made) return out(404)
      if (post && cheer) { const c = comments.find((x) => x.id === Number(cheer[1]))!; c.reactions[body.content] = (c.reactions[body.content] ?? 0) + 1; return out(201) }
      if (post && n) { say('test-user', n, body.body); return out(201, comments[0]) }
      if (post && p.endsWith('/issues')) { const i = { number: issues.length + 1, title: body.title, body: body.body, state: 'open', user: { login: 'test-user' } }; issues.push(i); return out(201, i) }
      const one = issues.find((i) => p.endsWith(`/issues/${i.number}`)); if (one && req.method === 'PATCH') { Object.assign(one, body); return out(200, one) }
      if (/\/repos\/[^/]+\/[^/]+$/.test(p)) return out(200, { permissions: { push: true } })
      if (n) return out(200, comments.filter((c) => c.issue_url.endsWith(`/${n}`)).reverse())
      return p.endsWith('/issues/comments') ? out(200, comments) : p.endsWith('/issues') ? out(200, issues.filter((i) => i.state === 'open')) : out(404)
    })
  })
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok))
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, say, channel: (t: string) => issues.find((i) => i.title === t)!.number, close: () => server.close() }
}
