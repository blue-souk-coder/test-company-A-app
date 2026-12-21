import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import { STONES, SYMBOLS, type SyncState, type Workspace } from '../../shared/types'
import { run } from '../exec'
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
  const file = join(root, '.claude/agents/kb-chief-of-staff.md')
  if (!existsSync(file) || !existsSync(join(root, 'AGENTS.md'))) throw new Error('This Knowledge Base is not finished yet. Ask whoever set it up to merge the first pull request on GitHub.')
  const { meta, body } = split(readFileSync(file, 'utf8'))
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

/** The newest saved version on GitHub and the one on this Mac. Reads only, and downloads nothing. */
export async function latest(root: string): Promise<{ remote: string; head: string }> {
  const [remote, head] = await Promise.all([run('git', ['ls-remote', 'origin', 'refs/heads/main'], { cwd: root, timeout: 15_000 }), run('git', ['rev-parse', 'HEAD'], { cwd: root })])
  const sha = remote.split(/\s/)[0] ?? ''
  if (!/^[0-9a-f]{40,64}$/.test(sha)) throw new Error('GitHub did not answer')
  return { remote: sha, head: head.trim() }
}

export async function syncNow(root: string): Promise<SyncState> {
  let ok = true, message: string
  try { message = (await run('/bin/bash', [join(root, 'docs/scripts/kb-sync.sh')], { cwd: root, timeout: 45_000 })).trim() }
  catch (e) { ok = false; message = (e as Error).message }
  const head = await run('git', ['rev-parse', '--short', 'HEAD'], { cwd: root }).then((s) => s.trim(), () => '')
  const behind = await run('git', ['rev-list', '--count', 'HEAD..origin/main'], { cwd: root }).then((s) => Number(s.trim()) || 0, () => 0)
  return { ok, at: ok ? new Date().toISOString() : null, head, behind, message }
}
