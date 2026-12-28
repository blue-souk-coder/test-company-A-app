import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { z } from 'zod'
import { STONES, SYMBOLS, type Workspace } from '../../shared/types'
import { run } from '../exec'
import { agentFile, BROUGHT } from './agents'
import { split } from './pages'

const text = z.string().trim().min(1)
export const WorkspaceSchema = z.object({
  name: text.max(40), purpose: text.max(240), symbol: z.enum(SYMBOLS), stone: z.enum(STONES),
  members: z.array(text).min(1), reads: z.array(z.string().regex(/^[a-z][a-z0-9-]*\/([a-z0-9-]+\/)*$/)).min(1),
  always: z.array(text).default([]), never: z.array(text).default([]),
  recurring: z.array(z.object({
    name: text, every: z.enum(['day', 'weekday', 'weekly', 'monthly']), on_day: z.string().optional(),
    at: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), enabled: z.boolean(), ask: text
  })).default([]),
  save_prompts: z.enum(['when-finished', 'end-of-chat', 'never'])
})

export type Chief = { prompt: string; tools: Set<string>; effort: 'low' | 'medium' | 'high' }
const TOOL_MAP: Record<string, string> = { Read: 'read_file', Grep: 'search', Glob: 'list_files', Write: 'propose_change', Edit: 'propose_change' }

export function loadChief(root: string): Chief {
  // A Knowledge Base made by hand has its rulebook, and may have no Chief of Staff yet. The one in the app reads that rulebook and follows it.
  const file = agentFile(root, 'kb-chief-of-staff'), { meta, body } = split(file ? readFileSync(file, 'utf8') : BROUGHT['./crew/kb-chief-of-staff.md']!)
  const tools = new Set(String(meta.tools ?? '').split(',').map((t) => TOOL_MAP[t.trim()]).filter((t): t is string => !!t))
  tools.add('finish_deliverable')
  const effort = meta.effort === 'low' || meta.effort === 'high' ? meta.effort : 'medium'
  return { prompt: body.trim(), tools, effort }
}

export function loadWorkspaces(root: string, person = ''): Workspace[] {
  const dir = join(root, '.claude/workspaces')
  if (!existsSync(dir)) return []
  return readdirSync(dir).filter((f) => f.endsWith('.md') && f !== 'README.md').sort().flatMap((f) => {
    const { meta, body } = split(readFileSync(join(dir, f), 'utf8'))
    const parsed = WorkspaceSchema.safeParse(meta)
    if (!parsed.success) return []
    const w = parsed.data
    if (!w.members.includes('everyone') && !w.members.some((m) => m.toLowerCase() === person.toLowerCase())) return []
    return [{ ...w, id: f.replace(/\.md$/, ''), notes: body.trim() }]
  })
}

/** One git job at a time, so a refresh can never interleave with a save. */
let queue: Promise<unknown> = Promise.resolve()
export function exclusive<T>(job: () => Promise<T>): Promise<T> {
  const next = queue.then(job, job)
  queue = next.catch(() => {})
  return next
}

/** The branch this repository keeps its saved files on. Most call it main, and older ones master. */
export const trunk = (root: string): Promise<string> => run('git', ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD'], { cwd: root }).then((t) => t.trim().replace(/^origin\//, '') || 'main', () => 'main')

/** The newest saved version on GitHub and the one on this Mac. Reads only, and downloads nothing. */
export async function latest(root: string): Promise<{ remote: string; head: string }> {
  const [remote, head] = await Promise.all([run('git', ['ls-remote', 'origin', `refs/heads/${await trunk(root)}`], { cwd: root, timeout: 15_000 }), run('git', ['rev-parse', 'HEAD'], { cwd: root })])
  const sha = remote.split(/\s/)[0] ?? ''
  if (!/^[0-9a-f]{40,64}$/.test(sha)) throw new Error('GitHub did not answer')
  return { remote: sha, head: head.trim() }
}

/** Next to the company's folder and never inside it, where its checker would read Python's own notes as if they were company files. */
export const pythonBeside = (root: string) => join(dirname(root), '.checker')

export const CHECKER = 'docs/scripts/validate_frontmatter.py'
/** Runs the checker saved on main over another folder. Some take the folder as an argument. One that only looks beside itself is told it is in that folder. */
export async function checkFolder(root: string, dir: string): Promise<void> {
  const file = join(root, CHECKER); if (!existsSync(file)) return
  const python = [join(root, '.venv/bin/python'), join(pythonBeside(root), 'bin/python')].find(existsSync) ?? 'python3', takes = /\bargv\b|argparse/.test(readFileSync(file, 'utf8'))
  await run(python, takes ? [file, dir] : ['-c', 'import sys; code, at = sys.argv[1:3]; sys.argv = [at]; exec(compile(open(code, encoding="utf-8").read(), at, "exec"), {"__name__": "__main__", "__file__": at})', file, join(dir, CHECKER)])
}
