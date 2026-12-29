import { execFileSync } from 'node:child_process'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { zipSync, strToU8 } from 'fflate'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { Backend } from '../src/main/backend'
import { FOUNDATION } from '../src/main/kb/foundation'
import type { AppEvent, AppState, Connection, PageHit, PageView, Proposal, RepoCheck, StepLine } from '../src/shared/types'
import { fakeClaude, git, makeWorld, type Block, type Script } from './world'

let w: ReturnType<typeof makeWorld>, claude: Awaited<ReturnType<typeof fakeClaude>>, b: Backend, lines: Map<string, StepLine>, script: Script
const call = <T,>(m: string, p?: unknown) => b.handle(m as never, p, 'mac') as Promise<T>, state = () => call<AppState>('state')
const follow = () => (b as unknown as { approvals: { follow(): Promise<void> } }).approvals.follow()
beforeEach(async () => {
  w = makeWorld(); lines = new Map(); script = () => [{ type: 'text', text: 'Yes.' }]; claude = await fakeClaude((x) => script(x)); const store = new Map([['claude-key', 'a-stand-in-key']])
  b = new Backend({ dataDir: w.data, phoneDir: w.dir, baseURL: claude.url, openExternal: () => {}, emit: (e: AppEvent) => { if (e.type === 'step') lines.set(e.line.id, e.line) }, web: (async (u: URL | string) => new Response(JSON.stringify(String(u).includes('api.github.com') ? [{ name: 'shop' }] : {}), { headers: { 'content-type': 'application/json' } })) as typeof fetch, secrets: { has: (n) => store.has(n), get: (n) => store.get(n) ?? null, set: (n, v) => void store.set(n, v), remove: (n) => void store.delete(n) } })
  Object.assign(b.settings.value, { name: 'Casey Lane', initials: 'cl', github: '1+test-user', team: 'Birch Heating' })
})
afterEach(() => { b.stop(); claude.close(); w.done() })

/** Word files and PDFs are read with programs every Mac has. Until Windows has its own way, they are only looked for on a Mac. */
const MAC = process.platform === 'darwin'
/** One page with these words on it, as small as a PDF can be. */
const pdf = (words: string) => { const s = `BT /F1 18 Tf 40 700 Td (${words}) Tj ET`, parts = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 600 800]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>', `<</Length ${s.length}>>stream\n${s}\nendstream`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>']; let out = '%PDF-1.4\n'; const at = parts.map((p, i) => { const o = out.length; out += `${i + 1} 0 obj\n${p}\nendobj\n`; return o }), x = out.length; return `${out}xref\n0 6\n0000000000 65535 f \n${at.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF` }
const docx = (words: string) => Buffer.from(zipSync({ '[Content_Types].xml': strToU8('<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'), '_rels/.rels': strToU8('<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'), 'word/document.xml': strToU8(`<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${words}</w:t></w:r></w:p></w:body></w:document>`) }))
const plain = () => ({
  'README.md': '# Birch Heating\n\nOur notes.\n', 'notes/vans.md': '# Vans\n\nWe have two vans.\n', 'notes/boiler.docx': docx('The Thornbury boiler is serviced every March.'), 'notes/lease.pdf': pdf('The Wexcombe lease ends in June'),
  'notes/scan.pdf': pdf(''), 'notes/old.html': '<html><head><title>x</title><style>p{color:red}</style></head><body><p>Fitters &amp; helpers meet in Larkhall</p><script>secretScript()</script></body></html>', 'notes/prices.csv': 'Item,Price\nPump,120\nValve,15\n',
  'notes/plan.pptx': Buffer.from(zipSync({ 'ppt/slides/slide1.xml': strToU8('<p:sld><a:t>Quenby expansion</a:t></p:sld>') })), 'notes/van.png': Buffer.from([1, 2, 3]), 'restricted/pay.txt': 'Zebulon earns nothing', 'restricted/pay.md': '# Pay\n\nZebulon\n'
})

it('turns a plain repository into a working Knowledge Base, and saves nothing by itself', async () => {
  w.instead(plain(), 'master'); writeFileSync(join(w.dir, 'checks.json'), '[]') // No checks of its own, and GitHub does not merge by itself
  const r = await call<RepoCheck>('checkRepo', { link: 'github.com/birch/notes' }); expect(r).toMatchObject({ ok: true, empty: false }); expect(r.message).toContain('9 files every Knowledge Base needs are missing')
  await call('connect', { repo: 'birch/notes' }); const folder = join(w.home, 'notes')
  expect([...lines.values()].filter((l) => l.state === 'failed')).toEqual([]); expect(lines.get('copy')!.label).toBe('An exact copy of GitHub, 11 files'); expect(lines.get('first')).toMatchObject({ state: 'note' })
  expect(git(folder, 'rev-parse', 'HEAD')).toBe(git(w.origin, 'rev-parse', 'master')); expect(git(folder, 'status', '--porcelain')).toBe('')
  // Every kind of file is found and read. What is restricted, and what is only code or styling, is not.
  const find = async (text: string) => (await call<PageHit[]>('search', { text })).map((h) => h.path)
  for (const [word, path] of [...(MAC ? [['Thornbury', 'notes/boiler.docx'], ['Wexcombe', 'notes/lease.pdf']] as const : []), ['Larkhall', 'notes/old.html'], ['Valve', 'notes/prices.csv'], ['Quenby', 'notes/plan.pptx']] as const) expect(await find(word)).toEqual([path])
  expect(await find('Zebulon')).toEqual([]); expect(await find('secretScript')).toEqual([]); if (MAC) { expect((await call<PageView>('page', { path: 'notes/lease.pdf' })).body).toContain('ends in June'); await expect(call('page', { path: 'notes/scan.pdf' })).rejects.toThrow(/may be a scan/) }
  await expect(call('page', { path: 'notes/van.png' })).rejects.toThrow(/not a file with words/); await expect(call('page', { path: 'restricted/pay.txt' })).rejects.toThrow()
  expect((await state()).library).toMatchObject(MAC ? { files: 11, read: 7, empty: 1 } : { files: 11 })
  // The four first files and the six helpers wait as a draft. The README that was there is not among them.
  const p = (await state()).proposals.find((x) => x.title === FOUNDATION)!; expect(p.problems).toEqual([]); expect(p.first).toBe(true)
  expect(p.files.map((f) => f.path).sort()).toEqual(['.claude/agents/kb-consistency.md', '.claude/agents/kb-curator.md', '.claude/agents/kb-ingester.md', '.claude/agents/kb-normalizer.md', '.claude/agents/kb-registry-sweeper.md', '.claude/agents/kb-voice-check.md', 'AGENTS.md', 'CONTRIBUTING.md', 'ONBOARDING.md'])
  expect(p.diff).toContain('`notes/`'); expect(p.diff).not.toMatch(/\{\{|Test Company|tca-/); expect(git(w.origin, 'branch', '--list', 'kb/*')).toBe('')
  await expect(call('approve', { id: p.id, hash: p.hash, rulesConfirmed: false })).rejects.toThrow()
  // One yes, and it goes all the way in, on the branch this repository uses.
  await call('approve', { id: p.id, hash: p.hash, rulesConfirmed: true }); await follow(); await b.refresh()
  expect(git(w.origin, 'show', 'master:README.md')).toContain('Our notes'); expect(git(w.origin, 'ls-tree', '-r', '--name-only', 'master')).toContain('AGENTS.md'); expect(git(folder, 'rev-parse', 'HEAD')).toBe(git(w.origin, 'rev-parse', 'master'))
  expect((await state()).lacks).toBe(0); await call('connect', { repo: 'birch/notes' }); expect(lines.get('first')).toMatchObject({ state: 'done' }); expect((await state()).proposals.filter((x) => x.title === FOUNDATION && x.status === 'ready')).toEqual([])
}, 120_000)

it('takes no for an answer, and works without the files until someone asks for them', async () => {
  w.instead(plain()); await call('connect', { repo: 'birch/notes' }); const p = (await state()).proposals[0]!; await call('discard', { id: p.id }); await call('connect', { repo: 'birch/notes' })
  expect((await state()).proposals).toEqual([]); expect((await state()).lacks).toBe(9); expect((await state()).crew.every((c) => c.ready)).toBe(true); expect((await state()).problem).toBeNull()
  await call('equip'); expect((await state()).proposals[0]).toMatchObject({ title: FOUNDATION, status: 'ready' })
}, 120_000)

it('fills a repository that is still empty with the starter files', async () => {
  w.instead({}); const r = await call<RepoCheck>('checkRepo', { link: 'birch/fresh' }); expect(r).toMatchObject({ ok: true, empty: true }); expect(r.message).toContain('It is empty')
  await call('createCompany', { company: 'Birch Heating', repoName: 'fresh', founder: 'Casey Lane', isPublic: false, repo: 'birch/fresh' }); const names = git(w.origin, 'ls-tree', '-r', '--name-only', 'main').split('\n')
  for (const f of ['AGENTS.md', 'README.md', 'CONTRIBUTING.md', 'ONBOARDING.md', ...['curator', 'ingester', 'normalizer', 'voice-check', 'consistency', 'registry-sweeper'].map((a) => `.claude/agents/kb-${a}.md`)]) expect(names).toContain(f)
  expect(readFileSync(w.log(), 'utf8')).not.toContain('["repo","create"'); expect((await state()).lacks).toBe(0); expect((await state()).proposals).toEqual([])
  // It is never poured over something that is there
  rmSync(join(w.home, 'fresh'), { recursive: true, force: true }); await expect(call('createCompany', { company: 'Birch Heating', repoName: 'fresh', founder: 'Casey Lane', isPublic: false, repo: 'birch/fresh' })).rejects.toThrow(/not empty any more/)
}, 180_000)

it('never calls a copy exact, or up to date, when it is not', async () => {
  w.instead(plain()); await call('connect', { repo: 'birch/notes' }); const folder = join(w.home, 'notes')
  writeFileSync(join(folder, 'notes/vans.md'), '# Vans\n\nHalf finished.\n'); w.colleague('notes/keys.md', '# Keys\n\nOn the hook.\n', 'Keys')
  await expect(call('connect', { repo: 'birch/notes' })).rejects.toThrow(/changes that are not on GitHub/); expect(readFileSync(join(folder, 'notes/vans.md'), 'utf8')).toContain('Half finished')
  expect(await b.refresh()).toMatchObject({ ok: false, behind: 1 }); git(folder, 'checkout', '--quiet', '.'); expect(await b.refresh()).toMatchObject({ ok: true, behind: 0 })
}, 60_000)

/** A company with a schema of its own, stricter than the app's, and a checker that also warns. */
const ENTITIES = ['birch-llc', 'birch-export', 'n/a'], CHECK = `import json, pathlib, sys
import yaml
root = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ".").resolve(); schema = json.loads((root / "docs/schema/frontmatter.schema.json").read_text()); bad = 0; warned = 0
for p in sorted(root.rglob("*.md")):
    rel = p.relative_to(root).as_posix()
    if rel.startswith((".claude", ".git")) or p.name in ("README.md", "AGENTS.md"): continue
    text = p.read_text(); meta = yaml.safe_load(text.split("---")[1]) if text.startswith("---") else {}
    for k in schema["required"]:
        if k not in meta: print(f"FAIL {rel}: '{k}' is a required property"); bad += 1
    for k, v in meta.items():
        rule = schema["properties"].get(k)
        if rule is None: print(f"FAIL {rel}: '{k}' was unexpected"); bad += 1
        elif "enum" in rule and v not in rule["enum"]: print(f"FAIL {rel}: {v!r} is not one of {rule['enum']}"); bad += 1
    if str(meta.get("next_review", "9")) < "2026-06-01": print(f"WARN {rel}: next_review is in the past"); warned += 1
print(f"{bad} error(s), {warned} warning(s)"); sys.exit(1 if bad else 0)
`
const S = { type: 'string' }, strict = () => {
  const page = (id: string, more = 'legal_entity: birch-llc\n') => `---\nid: bh-${id}\ntitle: "File ${id}"\nowner: Casey Lane\nstatus: active\nlast_updated: 2026-01-01\ntags: [test]\nprimary_domain: operations\nsummary: "About ${id}"\n${more}---\n\n# File ${id}\n\nWords.\n`
  const files: Record<string, string> = { 'AGENTS.md': '# Rules\n\nFile by subject.\n', 'README.md': '# Birch Heating Knowledge Base\n\nHello.\n', 'CONTRIBUTING.md': page('contributing'), 'ONBOARDING.md': page('onboarding'), 'docs/scripts/validate_frontmatter.py': CHECK, 'finance/broken.md': page('broken', ''),
    'docs/schema/frontmatter.schema.json': JSON.stringify({ required: ['id', 'title', 'owner', 'status', 'last_updated', 'tags', 'primary_domain', 'legal_entity'], additionalProperties: false, properties: { id: { ...S, pattern: '^bh-[a-z0-9-]+$' }, title: S, owner: S, status: { enum: ['active', 'draft'] }, last_updated: S, tags: {}, primary_domain: S, legal_entity: { enum: ENTITIES }, summary: S, next_review: S, meeting_type: { enum: ['board', 'founder-review'] }, attendees: {}, confidentiality: S, pii: {} } }) }
  for (const a of ['kb-curator', 'drive-ingester', 'frontmatter-normalizer', 'house-voice-check', 'cross-doc-consistency', 'reviewer-registry-sweeper']) files[`.claude/agents/bh-${a}.md`] = `---\nname: bh-${a}\n---\n\nThe Birch way.\n`
  for (let i = 0; i < 230; i++) files[`${i < 215 ? 'operations' : 'strategy'}/f${i}.md`] = page(`f${i}`, `legal_entity: birch-llc\n${i < 20 ? 'next_review: 2026-02-01\n' : ''}`)
  return files
}
const F = (title: string, kind: string, more = {}) => ({ kind, title, detail: `${title}, as agreed with Dana Reed.`, when: '2026-10-04', who: ['Dana Reed'], source: 'email from Dana Reed, 2026-10-04', link: '', document: '', sure: 'high', standing: 'current', ...more })
let plan = '', answers = true
const crew: Script = (body) => {
  const props = body.output_config?.format?.schema?.properties, say = (x: unknown): Block[] => [{ type: 'text', text: JSON.stringify(x) }], text = JSON.stringify(body.messages), turn = body.messages.filter((m) => m.role === 'assistant').length
  if (props?.files?.items?.properties?.legal_entity) return say({ files: [1, 2].map((n) => ({ n, legal_entity: answers ? 'birch-export' : '', ...(props.files.items.properties.meeting_type ? { meeting_type: 'founder-review' } : {}) })) })
  if (props?.picture) { plan = text; return say({ picture: 'You heat homes.', files: [{ area: 'operations', title: 'Working with Harbor', date: '', attendees: [], meeting_type: 'none', about: 'Rates', findings: [1], first: true }, { area: 'meeting', title: 'Carrier review', date: '2026-10-04', attendees: ['Dana Reed'], meeting_type: 'internal', about: 'What was said', findings: [2], first: false }], questions: [], asks: [] }) }
  if (props?.issues) return say({ issues: [] })
  if (props?.files) return say({ files: [1, 2].filter((n) => text.includes(`File ${n}:`)).map((n) => ({ n, summary: 'Harbor carries it.', tags: ['carriers'], body: '## Agreed\n\nHarbor carries every order, and the rate holds until spring.' })) })
  return turn === 0 ? [{ type: 'tool_use', name: 'read_service', input: { path: 'user/repos' } }] : turn === 1 ? [{ type: 'tool_use', name: 'note_findings', input: { findings: [F('Harbor carries every order', 'partner'), F('Carrier review', 'meeting')] } }] : [{ type: 'tool_use', name: 'finish_reading', input: { covered: 'All of it', left_out: '' } }]
}
const bring = async () => {
  w.instead(strict()); script = crew; await call('connect', { repo: 'birch/strict' }); expect(lines.get('first')).toMatchObject({ state: 'done' }); expect((await state()).lacks).toBe(0); await call('update', { setupDone: true })
  const c = await call<Connection>('connectionAdd', { kind: 'github', name: 'GitHub', workspaces: null }); await call('bringHistory', { ids: [c.id], months: 6, publicOk: true }); await expect.poll(async () => (await state()).past?.stage, { timeout: 60_000 }).toMatch(/ready|stopped/)
  const s = await state(); if (!s.proposals[0]) throw new Error(JSON.stringify(s.past)); return s.proposals[0]
}

it('brings history into a repository with stricter rules, and it can be committed', async () => {
  answers = true; const p = await bring(); expect(p.problems).toEqual([]); expect((await state()).past!.note).toBe('')
  expect(p.diff).toContain('legal_entity: birch-export'); expect(p.diff).toContain('meeting_type: founder-review'); expect(p.files).toHaveLength(2)
  expect(plan).toContain('File f229'); expect(plan).toContain('Plan only what it is missing') // All of what is there, not the first 200
  await call('pastKeep', { hash: p.hash, keep: p.files.map((f) => f.path) }); await follow(); expect(git(w.origin, 'show', '--name-only', '--format=', 'main').split('\n').sort()).toEqual(p.files.map((f) => f.path).sort())
  await b.refresh(); expect(git(join(w.home, 'strict'), 'rev-parse', 'HEAD')).toBe(git(w.origin, 'rev-parse', 'main'))
}, 180_000)

it('says what holds a draft up, without the noise, and puts it right at one press', async () => {
  answers = false; const p = await bring(); expect(p.problems.length).toBeGreaterThan(0); expect(p.problems.every((x) => p.files.some((f) => x.includes(f.path)) && x.includes('legal_entity'))).toBe(true)
  await expect(call('approve', { id: p.id, hash: p.hash, rulesConfirmed: false })).rejects.toThrow(); const before = git(w.origin, 'rev-parse', 'main')
  // Sunday can open it, whichever chat it came from
  script = (body) => JSON.stringify(body.messages.at(-1)).includes('tool_result') ? [{ type: 'text', text: 'Two settings are missing.' }] : [{ type: 'tool_use', name: 'read_draft', input: { proposal_id: p.id } }, { type: 'tool_use', name: 'read_draft', input: { proposal_id: p.id, path: p.files[0]!.path } }]
  const seen = claude.seen.length; await call('chatSend', { id: null, workspace: null, text: 'What is wrong with that draft?' }); await expect.poll(() => claude.seen.length, { timeout: 20_000 }).toBeGreaterThan(seen + 1); const told = JSON.stringify(claude.seen.at(-1)!.messages)
  expect(told).toContain('held up by the checks'); expect(told).toContain('legal_entity'); expect(told).toContain('Harbor carries every order'); expect(told).not.toContain('"is_error":true')
  // A chat from an older version keeps the tools it began with, is handed the draft, and gets past thinking that no longer fits
  type Kept = { tools: string[]; busy: boolean; items: { type: string; text?: string }[] }
  const old = (b as unknown as { chats: { load(id: string): Kept } }).chats.load(p.chatId!); old.tools = old.tools.filter((t) => t !== 'read_draft'); const tools = [...old.tools], from = claude.seen.length
  script = (body) => { if (!JSON.stringify(body).includes('drop_block')) throw new Error('messages.1.content.0: Invalid `signature` in `thinking` block. The block is bound to a different conversation.'); return [{ type: 'text', text: 'Those are its settings.' }] }
  await call('revise', { id: p.id, text: 'Fill in the settings' }); await expect.poll(() => claude.seen.length > from + 1 && !old.busy, { timeout: 20_000 }).toBe(true)
  expect(old.tools).toEqual(tools); expect(claude.seen.length).toBe(from + 2); expect(old.items.at(-1)).toMatchObject({ type: 'assistant', text: 'Those are its settings.' }); expect(JSON.stringify(claude.seen.at(-1)!.messages)).toContain('Harbor carries every order')
  script = crew; answers = true; const fixed = await call<Proposal>('mend', { id: p.id }); expect(fixed.problems).toEqual([]); expect(fixed.hash).not.toBe(p.hash); expect(git(w.origin, 'rev-parse', 'main')).toBe(before)
  await expect(call('approve', { id: p.id, hash: p.hash, rulesConfirmed: false })).rejects.toThrow(); await call('approve', { id: p.id, hash: fixed.hash, rulesConfirmed: false }); await follow(); expect(git(w.origin, 'rev-parse', 'main')).not.toBe(before)
}, 180_000)
