import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, sep } from 'node:path'
import { gunzipSync } from 'fflate'
import { run } from '../exec'

/** Opens the starter files. Returns the ones marked as programs, for people who work in the folder by hand. */
export function unpack(archive: string, to: string): string[] {
  const d = gunzipSync(readFileSync(archive)), words = (a: number, n: number) => { const b = d.subarray(a, a + n), end = b.indexOf(0); return new TextDecoder().decode(end < 0 ? b : b.subarray(0, end)) }, programs: string[] = []
  for (let at = 0; at + 512 <= d.length && d[at] !== 0;) {
    const size = parseInt(words(at + 124, 12).trim() || '0', 8), kind = d[at + 156], before = words(at + 345, 155), name = `${before ? `${before}/` : ''}${words(at, 100)}`.replace(/^\.\//, ''), full = join(to, name)
    if (isAbsolute(name) || !`${full}${sep}`.startsWith(`${to}${sep}`)) throw new Error('The starter files are damaged. Install the app again.')
    if (kind === 53 && name) mkdirSync(full, { recursive: true })
    else if (kind === 48 || kind === 0) { mkdirSync(dirname(full), { recursive: true }); writeFileSync(full, d.subarray(at + 512, at + 512 + size)); if (parseInt(words(at + 100, 8).trim(), 8) & 0o100) { chmodSync(full, 0o755); programs.push(name) } }
    at += 512 + Math.ceil(size / 512) * 512
  }
  return programs
}

const EXAMPLES = ['meetings/2026/12/external/2026-12-09-carrier-review.md', 'operations/shipping-carriers.md', 'finance/payroll-calendar.md', 'finance/month-end-checklist.md']
const ONLY_FOR_THE_TEST = /fictional|public test|test repository is public|while this test/i, OLD_PLIST = 'docs/scripts/com.test-company-a.kb-sync.plist'
export type Company = { name: string; repo: string; github: string; founder: string; second?: string; owner?: boolean }
const here = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Turns the starter files into one company's own. The same steps as docs/scripts/init_company.py, which stays in the folder for people who work by hand. */
export async function found(root: string, c: Company, today = here(new Date())): Promise<void> {
  const slug = c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''), folder = c.repo.split('/')[1] ?? ''
  if (!slug) throw new Error('The company name needs at least one letter or number')
  if (!/^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(c.repo) || !/^[A-Za-z0-9-]+$/.test(c.github)) throw new Error('That is not a GitHub repository')
  for (const v of [c.name, c.founder, c.second ?? '']) if (/["\\\n<>`$:#[\]{}|]/.test(v)) throw new Error('Names cannot contain quotes, brackets or symbols such as : # $')
  const parts = slug.split('-'), prefix = parts.length >= 3 ? parts.map((w) => w[0]).join('') : parts[0]!.slice(0, 12)
  const swaps: [string, string][] = [
    ...(c.second ? [] : [['Both founders, Avery Stone and Jordan Reyes, sign off', 'The founder, Avery Stone, signs off'], ['where each did', 'where'], ['Both founders approve', 'The founder approves'], ['need both founders', 'need the founder'], ['Both founders', 'The founder'], ['both founders', 'the founder']] as [string, string][]),
    ['blue-souk-coder/test-company-A-KB', c.repo], ['@blue-souk-coder', `@${c.github}`], ['cd test-company-A-KB', `cd ${folder}`], ['kb/test-company-A-KB', `kb/${folder}`], ['com.test-company-a.', `com.${slug}.`], ['test-company-a-', `${slug}-`], ['Test Company A', c.name],
    ['Avery Stone and Jordan Reyes', c.second ? `${c.founder} and ${c.second}` : c.founder], ['Avery Stone', c.founder], ['Jordan Reyes', c.second || c.founder], ['Ask Avery ', `Ask ${c.founder.trim().split(/\s+/)[0]} `], ['2026-12-21', today]
  ]
  for (const e of EXAMPLES) rmSync(join(root, e), { force: true })
  const decision = join(root, 'governance/decisions/2026-12-21-review-path.md'); if (existsSync(decision)) renameSync(decision, join(root, `governance/decisions/${today}-review-path.md`))
  if (existsSync(join(root, OLD_PLIST))) renameSync(join(root, OLD_PLIST), join(root, `docs/scripts/com.${slug}.kb-sync.plist`))
  for (const rel of (await run('git', ['ls-files', '-co', '--exclude-standard', '-z'], { cwd: root })).split('\0').filter(Boolean)) {
    const file = join(root, rel), name = rel.split('/').pop()!, md = name.endsWith('.md'); if (!existsSync(file) || name === 'init_company.py' || name === 'test_init_company.py') continue
    const was = readFileSync(file, 'utf8'); let now = was
    if (md) now = (now.match(/[^\n]*\n|[^\n]+$/g) ?? []).filter((l) => !ONLY_FOR_THE_TEST.test(l) || l.startsWith('| [restricted/]')).join('').replaceAll('. Empty in this test', '')
    for (const [old, to] of swaps) now = now.split(old).join(to)
    now = now.replace(/\btca-/g, () => `${prefix}-`)
    if (c.owner && !name.endsWith('.py')) now = now.replace(/\bfounder/g, 'owner').replace(/\bFounder/g, 'Owner').replaceAll('A owner', 'An owner').replaceAll('a owner', 'an owner') // Someone who took the business over did not found it
    if (md) now = now.replace(/\n{3,}/g, '\n\n')
    if (now !== was) writeFileSync(file, now)
  }
}
