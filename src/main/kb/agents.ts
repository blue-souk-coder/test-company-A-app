import { existsSync, readdirSync, readFileSync } from 'node:fs'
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

/** The four files every Knowledge Base starts with. */
export const FIRST = ['AGENTS.md', 'README.md', 'CONTRIBUTING.md', 'ONBOARDING.md'] as const
const BLANK = import.meta.glob<string>('./first/*.md', { query: '?raw', import: 'default', eager: true })
export type About = { owner?: string; company?: string; repo?: string; prefix?: string }
/** One of those files, filled in for this repository and the folders that are really in it. */
export function first(root: string, name: (typeof FIRST)[number], a: About = {}): string {
  const folders = readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('.') && d.name !== 'node_modules').map((d) => `- \`${d.name}/\``)
  const plain = (t: string | undefined, or: string) => t?.replace(/["\\\n<>`{}]/g, ' ').replace(/\s+/g, ' ').trim() || or, put: Record<string, string> = { owner: plain(a.owner, 'Not named'), company: plain(a.company, 'The company'), repo: a.repo ?? 'your-company/knowledge-base', prefix: a.prefix ?? 'kb-', today: new Date().toLocaleDateString('en-CA'), folders: folders.join('\n') || '- There are no folders yet.' }
  return BLANK[`./first/${name}`]!.replace(/\{\{(\w+)\}\}/g, (all, k: string) => put[k] ?? all)
}
/** The company's rulebook. Until a repository has one of its own, it works by the plain one in the app. */
export function rulebook(root: string): string {
  const own = join(root, 'AGENTS.md'); return existsSync(own) ? readFileSync(own, 'utf8') : first(root, 'AGENTS.md')
}
