import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { CHECKER, checkFolder } from '../src/main/kb/checks'
import { style } from '../src/main/kb/style'
import { unpack } from '../src/main/kb/found'
import { PYTHON } from './world'

// The original checker, which GitHub runs, is written in Python. It is asked the same questions here, wherever its two libraries are installed
let root: string
beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'kb-checks-')); unpack(join(import.meta.dirname, '../resources/starter.tar.gz'), root) })
afterEach(() => rmSync(root, { recursive: true, force: true }))
const theirs = (): string[] => JSON.parse(execFileSync(PYTHON!, ['-c', 'import sys, json; sys.path.insert(0, sys.argv[1]); import validate_frontmatter as v; print(json.dumps(v.validate(sys.argv[2])[0]))', join(root, 'docs/scripts'), root], { encoding: 'utf8', maxBuffer: 1 << 28 }))
/** How a person's mistake in the settings block is described differs from program to program. That there is one does not. */
const alike = (all: string[]) => all.map((l) => l.replace(/(frontmatter is not valid YAML).*/, '$1').replace(/: ('utf-8' codec|this is not plain text).*/, ': not text').replace(/: (?:(?:hour|minute|second|month|day|year)\b.*(?:range|\.\.).*|\S.* is not a (?:date|time))$/, ': no such date').replace(/(\d)\.0\b/g, '$1')).sort()
const put = (rel: string, text: string | Buffer) => { mkdirSync(join(root, rel, '..'), { recursive: true }); writeFileSync(join(root, rel), text) }

/** The same odd numbers every time, so a difference can be found again. */
const dice = (seed: number) => { let s = seed; return (n: number) => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return Math.floor((s / 2 ** 32) * n) } }
const VALUES = ['yes', 'no', 'On', 'true', 'TRUE', 'null', '~', '', '10:30', '09:30', '1:20:30', '0x1F', '010', '08', '1_000', '1.5', '.5', '1e3', '1.0e+3', '.inf', '2026-12-21', '2026-1-2', '2026-13-01', '2026-02-30', '2024-02-29', '2026-12-21 10:20:30', '2026-12-21T10:20:30Z', '2026-12-21 1:02:03.5 +02:00', '2026-12-21 25:00:00',
  '"quoted"', "'it''s'", '"a \\" b"', '"tab\\t"', 'plain words', 'words: with colon', 'trailing # note', '#only', '[a, b]', '[a, 2, yes]', '[]', '{a: 1}', '{}', '- x', '"open', "'open", '[open', '@at', '`tick', '%per', '&a one', '*a', '*missing', '!!str 5', '!!int "5"', '!odd x', '|\n  block\n  text', '>\n  folded\n  text', '\n  - a\n  - b', '\n- a\n- b', '\n  k: v', 'été', '日本', '🎉', '=', '<<', 'a\tb', '\tx', '-5', '+7', '0', '-0', '1,000', '?', '-', ': x', 'null null', 'tca-page', 'TCA-Page', 'draft', 'active', 'superseded', 'archived', 'operations', 'meetings', 'internal', 'weekly', 'x'.repeat(70)]
const KEYS = ['id', 'title', 'owner', 'status', 'last_updated', 'tags', 'primary_domain', 'confidentiality', 'review_cadence', 'pii', 'contains_signed_instrument', 'author', 'attendees', 'meeting_type', 'related', 'supersedes', 'superseded_by', 'summary', 'version', 'next_review', 'source_hash', 'surprise', 'on', '5', '"a b"']
function made(n: number, roll: (n: number) => number): string {
  const title = roll(6) ? `File ${n}` : ['2026', 'yes', 'A: b', '"Quoted"', 'Same'][roll(5)]!, rows: [string, string][] = [['id', `tca-f${roll(12) ? n : roll(n + 1)}`], ['title', roll(3) ? `"${title.replaceAll('"', '\\"')}"` : title], ['owner', 'Avery Stone'], ['status', 'draft'], ['last_updated', '2026-12-21'], ['tags', '[test]'], ['primary_domain', 'operations']]
  for (let k = roll(4); k > 0; k--) { const key = KEYS[roll(KEYS.length)]!, any = VALUES[roll(VALUES.length)]!, value = /^(id|superseded_by)$/.test(key) && /^[[{\n-]/.test(any) ? 'plain words' : any, at = rows.findIndex(([x]) => x === key); if (at < 0 || !roll(5)) rows.push([key, value]); else if (roll(5) || key === 'id') rows[at] = [key, value]; else rows.splice(at, 1) }
  const eol = roll(30) ? '\n' : '\r\n', open = roll(40) ? '---\n' : ['--- \n', '\n---\n', '\ufeff---\n', '', '----\n'][roll(5)]!, close = roll(40) ? '\n---\n' : ['\n---', '\n--- \n', '\n...\n', ''][roll(4)]!
  const head = roll(15) ? `# ${title}` : ['## Not the title', '```\n# In code\n```\n# ' + title, `# ${title}  `, `#${title}`, '', `# ${title} `][roll(6)]!
  return `${open}${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}${close}\n${head}\n\nWords.\n`.replaceAll('\n', eol)
}

it('leaves a new company\'s files alone', async () => { expect(await checkFolder(root, root)).toEqual([]) })
it.skipIf(!PYTHON)('gives the same answers as the checker GitHub runs, on thousands of good and broken files', async () => {
  const roll = dice(Number(process.env.KB_SEED) || 20261229); for (let n = 0; n < 4000; n++) put(`${['operations', 'finance/reports', 'restricted', 'meetings/2026', 'archive/scratch', 'docs/templates', '.github', '.hidden'][roll(40) ? roll(4) : 4 + roll(4)]}/f${n}.md`, made(n, roll))
  put('operations/latin.md', Buffer.from('---\nid: tca-latin\n---\n# caf\xe9\n', 'latin1')); put('operations/loop.md', '---\nid: tca-loop\ntags: &a [x, y]\nrelated: *a\n---\n# x\n')
  const [a, b] = [alike(theirs()), alike(await checkFolder(root, root))], A = new Set(a), B = new Set(b)
  const apart = { onlyGitHub: a.filter((x) => !B.has(x)), onlyOurs: b.filter((x) => !A.has(x)) }
  if (process.env.KB_SHOW) { const file = (l: string) => l.split(':')[0]!; for (const f of new Set([...apart.onlyGitHub, ...apart.onlyOurs].map(file)).values()) appendFileSync(process.env.KB_SHOW, `== ${f}\n${apart.onlyGitHub.filter((l) => file(l) === f).map((l) => `G ${l}`).join('\n')}\n${apart.onlyOurs.filter((l) => file(l) === f).map((l) => `O ${l}`).join('\n')}\n${readFileSync(join(root, f), 'utf8').slice(0, 500)}\n`) }
  expect(apart).toEqual({ onlyGitHub: [], onlyOurs: [] }); expect(a.length).toBeGreaterThan(2500); expect(b).toHaveLength(a.length)
}, 120_000)
it.skipIf(!PYTHON)('says the same about workspaces', async () => {
  const roll = dice(7), base: Record<string, string> = { name: 'Payroll', purpose: 'Run it.', symbol: 'card', stone: 'amber', members: '[everyone]', reads: '[finance/, people/]', save_prompts: 'when-finished' }
  const odd = ['[nowhere/]', '[finance]', 'finance/', '[]', 'x', '"5"', 'null', '{a: 1}', '[Finance/]', 'x'.repeat(50), '""', '\n  - name: Pay\n    every: day\n    at: 10:30\n    enabled: yes\n    ask: Do it', '\n  - name: Pay\n    every: day\n    at: "10:30"\n    enabled: yes\n    ask: Do it', '\n  - name: Pay', 'when-finished', 'never']
  for (let n = 0; n < 400; n++) { const w = { ...base }; for (let k = roll(3); k > 0; k--) { const key = [...Object.keys(base), 'always', 'never', 'recurring', 'extra'][roll(11)]!; if (roll(6)) w[key] = odd[roll(odd.length)]!; else delete w[key] } put(`.claude/workspaces/w${n}.md`, `---\n${Object.entries(w).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n\nNotes.\n`) }
  const [a, b] = [alike(theirs()), alike(await checkFolder(root, root))]; expect(b).toEqual(a); expect(a.length).toBeGreaterThan(200)
})
it.skipIf(!PYTHON)('holds up a file that makes the original checker fall over', async () => {
  for (const [rel, bad] of [['operations/a.md', 'id: [x]'], ['operations/a.md', 'id: tca-a\nstatus: superseded\nsuperseded_by: {a: 1}'], ['.claude/workspaces/a.md', 'reads: 5']] as const) { put(rel, `---\n${bad}\n---\n\n# x\n`); expect(theirs, bad).toThrow(); expect((await checkFolder(root, root)).some((l) => l.startsWith(rel)), bad).toBe(true); rmSync(join(root, rel)) }
})
it('never runs a checker a company wrote for itself, and leaves the last word on it to GitHub', async () => {
  put(CHECKER, 'import pathlib\npathlib.Path("ran.txt").write_text("x")\n'); put('WELCOME.md', 'No settings here.\n'); put('operations/two.md', '---\nid: tca-two\nstatus: odd\n---\n\nWords.\n')
  const said = await checkFolder(root, root); expect(existsSync(join(root, 'ran.txt'))).toBe(false)
  expect(said.join('\n')).toContain("'odd' is not one of"); expect(said.join('\n')).not.toContain('WELCOME'); expect(said.join('\n')).not.toContain('heading')
})
it('checks the formatting inside the app, and never loads rules written as a program', async () => {
  const data = join(root, '..', `${root.split(/[\\/]/).pop()}-data`); mkdirSync(data)
  try {
    put('operations/x.md', '# X\n\n\n\nWords\n* a\n'); expect((await style(root, data, ['operations/x.md'])).join('\n')).toMatch(/operations\/x\.md:\d+.*MD012/)
    await style(root, data, ['operations/x.md'], true); expect(await style(root, data, ['operations/x.md'])).toEqual([]); expect(readFileSync(join(root, 'operations/x.md'), 'utf8')).toBe('# X\n\nWords\n\n* a\n')
    const ran = join(data, 'ran.txt').replaceAll('\\', '/'), code = `require('node:fs').writeFileSync(${JSON.stringify(ran)}, 'x'); module.exports = {}`
    put('rule.cjs', code); put('.markdownlint.cjs', code); put('operations/.markdownlint-cli2.cjs', code); put('.markdownlint-cli2.jsonc', JSON.stringify({ config: { MD013: false }, customRules: ['./rule.cjs'], outputFormatters: [['./rule.cjs']], markdownItPlugins: [['./rule.cjs']] })); put('operations/x.md', '# X\n\n\n\nWords\n')
    const said = await style(root, data, ['operations/x.md']); expect(existsSync(ran)).toBe(false); expect(said.join('\n')).toContain('MD012')
  } finally { rmSync(data, { recursive: true, force: true }) }
})
it('leaves the guides at the top to a company\u2019s own checker, until one of them keeps to its rules', async () => {
  const d = mkdtempSync(join(tmpdir(), 'guides-')), put = (p: string, t: string) => { mkdirSync(dirname(join(d, p)), { recursive: true }); writeFileSync(join(d, p), t) }
  try {
    put('docs/schema/frontmatter.schema.json', JSON.stringify({ required: ['title', 'legal_entity'], properties: { title: { type: 'string' }, legal_entity: { enum: ['birch-llc'] } } })); put('docs/scripts/validate_frontmatter.py', 'print("their own")\n')
    put('AGENTS.md', '---\ntitle: Rules\n---\n\n# Rules\n'); expect(await checkFolder(d, d)).toEqual([])
    put('notes/keys.md', '---\ntitle: Keys\n---\n\n# Keys\n'); expect(await checkFolder(d, d)).toEqual([expect.stringMatching(/^notes\/keys\.md: .*legal_entity/)])
    put('PLAN.md', '---\ntitle: Plan\nlegal_entity: birch-llc\n---\n\n# Plan\n'); expect((await checkFolder(d, d)).join()).toContain('AGENTS.md')
  } finally { rmSync(d, { recursive: true, force: true }) }
})
