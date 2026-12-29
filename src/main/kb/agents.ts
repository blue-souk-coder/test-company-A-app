import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

/** What ships with the app, for a Knowledge Base that has no version of its own. */
export const BROUGHT = import.meta.glob<string>('./crew/*.md', { query: '?raw', import: 'default', eager: true })

/** The company's own file for this job. One that was set up by hand may use its own first letters, as in "acme-kb-curator" for "kb-curator". */
export function agentFile(root: string, id: string): string | null {
  const dir = join(root, '.claude/agents'), exact = join(dir, `${id}.md`)
  if (existsSync(exact)) return exact
  const like = existsSync(dir) ? readdirSync(dir).sort().find((f) => f.endsWith(`-${id.replace(/^kb-/, '')}.md`) && !f.startsWith('kb-')) : undefined
  return like ? join(dir, like) : null
}
