import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { faultsIn, inWords, shown, type Rules } from './schema'
import { readSettings, Unreadable } from './settings'

export const CHECKER = 'docs/scripts/validate_frontmatter.py', PAGES = 'docs/schema/frontmatter.schema.json', SPACES = 'docs/schema/workspace.schema.json'
/** Every version of the checker that new Knowledge Bases have come with. Ours gives the same answers as these. */
const OURS = ['642c8af6cc4a52b69498ed5a26937b51106d7f0c1d2d8251531a99c8c9486a93']
const SKIP = ['README.md', 'CLAUDE.md'], AWAY = ['archive/scratch/', 'docs/templates/', '.claude/', '.github/', '.git/', '.venv/', 'node_modules/'], LOOSE = ['ONBOARDING.md', 'CONTRIBUTING.md', 'CHANGELOG.md', 'LICENSE.md']
/** Whether GitHub runs a checker this company wrote for itself. Then ours looks only for what any checker would, and GitHub's has the last word. */
export function ownChecker(root: string): boolean {
  const at = join(root, CHECKER)
  return existsSync(at) && !OURS.includes(createHash('sha256').update(readFileSync(at, 'utf8').replace(/\r\n/g, '\n')).digest('hex'))
}

const said = (v: unknown) => (typeof v === 'string' ? v : shown(v))
/** To the original checker, true and 1 are one id. */
const key = (v: unknown) => (typeof v === 'boolean' ? Number(v) : v ?? null)
const yes = (v: unknown) => !(v === undefined || v === null || v === false || v === 0 || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'object' && v !== null && !Object.keys(v).length))
function heading(body: string): string | null {
  let fenced = false
  // eslint-disable-next-line no-control-regex
  for (const line of body.split(/[\n\x0b\x0c\x1c-\x1e\x85\u2028\u2029]/)) { if (line.startsWith('```')) fenced = !fenced; else if (!fenced && line.startsWith('# ')) return line.slice(2).trim() }
  return null
}
const order = (a: string, b: string) => { const x = a.split('/'), y = b.split('/'); for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i]! < y[i]! ? -1 : 1; return x.length - y.length }
function pagesIn(root: string, away: string[]): string[] {
  const out: string[] = [], walk = (dir: string) => { for (const e of readdirSync(join(root, dir), { withFileTypes: true })) { const rel = dir + e.name; if (e.isDirectory()) { if (!away.includes(`${rel}/`)) walk(`${rel}/`) } else if (e.name.endsWith('.md')) out.push(rel) } }
  walk(''); return out.sort(order)
}
async function text(at: string): Promise<string> {
  try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await readFile(at)) } catch (e) { if (e instanceof TypeError) throw new Unreadable('this is not plain text'); throw e }
}
const rulesAt = (root: string, rel: string): Rules | null => { try { return JSON.parse(readFileSync(join(root, rel), 'utf8')) as Rules } catch { return null } }

/** A company's own checker may leave the guides at the top alone. It looks at them when one that is already there keeps to the rules. */
const covers = (root: string, schema: Rules) => readdirSync(root).some((f) => {
  if (!f.endsWith('.md') || SKIP.includes(f) || LOOSE.includes(f)) return false
  try { return !faultsIn(readSettings(readFileSync(join(root, f), 'utf8')).meta, schema).length } catch { return false }
})

/**
 * What is wrong with the files in `dir`, by the rules saved in `root`. Everything here is read, and nothing in either folder is run.
 */
export async function checkFolder(root: string, dir: string): Promise<string[]> {
  if (!existsSync(join(root, CHECKER))) return []
  const own = ownChecker(root), schema = rulesAt(dir, PAGES) ?? (own && !existsSync(join(dir, PAGES)) ? {} : null), spaces = rulesAt(dir, SPACES), wrong: string[] = [], ids = new Map<unknown, string>(), chains: [string, unknown][] = []
  if (!schema) return [`${PAGES}: the rules for files cannot be read`]
  for (const rel of pagesIn(dir, own ? [...AWAY, '_templates/', 'docs/schema/', 'docs/scripts/'] : AWAY)) {
    const name = rel.split('/').pop()!; if (SKIP.includes(name) || (own && LOOSE.includes(name))) continue
    let meta: Record<string, unknown>, body: string
    try { ({ meta, body } = readSettings(await text(join(dir, rel)))) } catch (e) {
      if (!(e instanceof Unreadable)) throw e
      // A file that never had settings, in a company with a checker of its own, was let through on purpose
      if (!(own && e.message === 'no frontmatter' && existsSync(join(root, rel)) && !readFileSync(join(root, rel), 'utf8').startsWith('---'))) wrong.push(`${rel}: ${e.message}`)
      continue
    }
    if (!own || rel.includes('/') || covers(root, schema)) wrong.push(...faultsIn(meta, schema).map((f) => `${rel}: ${inWords(f)}`))
    const id = key(meta.id)
    if (!own && heading(body) !== (meta.title ?? null)) wrong.push(`${rel}: the # heading must match title`)
    if (ids.has(id) && !(own && id === null)) wrong.push(`${rel}: duplicate id, also in ${ids.get(id)}`)
    ids.set(id, rel)
    if (!own && (yes(meta.pii) || yes(meta.contains_signed_instrument)) && !rel.startsWith('restricted/')) wrong.push(`${rel}: personal data or signed instrument outside restricted/`)
    if (!own && meta.status === 'superseded' && !yes(meta.superseded_by)) wrong.push(`${rel}: superseded pages need superseded_by`)
    if (yes(meta.superseded_by)) chains.push([rel, meta.superseded_by])
  }
  wrong.push(...chains.filter(([, to]) => !ids.has(key(to))).map(([rel, to]) => `${rel}: superseded_by ${said(to)} not found`))
  const at = join(dir, '.claude/workspaces')
  if (spaces && existsSync(at)) for (const f of readdirSync(at).filter((x) => x.endsWith('.md') && x !== 'README.md').sort()) {
    const rel = `.claude/workspaces/${f}`
    let meta: Record<string, unknown>
    try { ({ meta } = readSettings(await text(join(at, f)))) } catch (e) { if (!(e instanceof Unreadable)) throw e; wrong.push(`${rel}: ${e.message}`); continue }
    wrong.push(...faultsIn(meta, spaces).map((x) => `${rel}: ${inWords(x)}`))
    const reads = Array.isArray(meta.reads) ? meta.reads : typeof meta.reads === 'string' ? [...meta.reads] : typeof meta.reads === 'object' && meta.reads ? Object.keys(meta.reads) : []
    for (const r of reads.map(said)) if (!(existsSync(join(dir, r)) && statSync(join(dir, r)).isDirectory())) wrong.push(`${rel}: reads ${r} does not exist`)
  }
  return wrong
}
