import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { agentFile, BROUGHT, FIRST, first, type About } from './agents'
import { fit, schemaOf } from './fields'
import { CREW_IDS } from './specialists'

export { FOUNDATION } from '../../shared/foundation'
const agent = (id: string) => `.claude/agents/${id}.md`
const has = (paths: string[], id: string) => { const like = `-${id.replace(/^kb-/, '')}.md`; return paths.some((p) => p === agent(id) || (p.startsWith('.claude/agents/') && p.endsWith(like))) }
/** Which of the four first files and the six helpers a repository does not have, from the list of what is in it. */
export const lacks = (paths: string[]): string[] => { const low = new Set(paths.map((p) => p.toLowerCase())); return [...FIRST.filter((f) => !low.has(f.toLowerCase())), ...CREW_IDS.filter((id) => !has(paths, id)).map(agent)] }

/** How many of them this copy does not have. */
export const short = (root: string) => FIRST.filter((f) => !existsSync(join(root, f))).length + CREW_IDS.filter((id) => !agentFile(root, id)).length

/** What this copy still needs to be a full Knowledge Base. It never touches a file that is already there. */
export function missing(root: string, a: About): { path: string; content: string }[] {
  const prefix = /^\^([a-z0-9]+-)/.exec(schemaOf(root).properties?.id?.pattern ?? '')?.[1]
  const pages = FIRST.filter((f) => !existsSync(join(root, f))).map((f) => ({ path: f as string, content: first(root, f, { ...a, prefix }) }))
  return [...fit(root, pages).pages, ...CREW_IDS.filter((id) => !agentFile(root, id)).map((id) => ({ path: agent(id), content: BROUGHT[`./crew/${id}.md`]! }))]
}
