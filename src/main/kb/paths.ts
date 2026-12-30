import { existsSync, realpathSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { ORG_FILE } from '../../shared/org'
import { refusal } from './names'

const HIDDEN = ['.git', '.githooks', '.venv', 'node_modules', 'restricted']
const RULES = [/^AGENTS\.md$/i, /(^|\/)CLAUDE\.md$/i, /^\.claude\//i, /^\.github\//i, /^docs\/schema\//i, /^governance\/policies\//i]
const ALWAYS_OPEN = ['docs/']

export class PathError extends Error {}

function inside(root: string, target: string) {
  const rel = relative(root, target)
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)
}

/** Turns a path the model supplied into a real one, or refuses. Follows symlinks before deciding. */
export function safePath(root: string, given: string): { full: string; rel: string } {
  if (!given || given.includes('\0') || isAbsolute(given)) throw new PathError('Use a path inside the Knowledge Base')
  const realRoot = realpathSync(root)
  const full = resolve(realRoot, given)
  if (!inside(realRoot, full)) throw new PathError('That path is outside the Knowledge Base')
  let probe = full
  while (!existsSync(probe)) probe = dirname(probe)
  const real = realpathSync(probe)
  if (real !== realRoot && !inside(realRoot, real)) throw new PathError('That path is outside the Knowledge Base')
  const rel = relative(realRoot, join(real, relative(probe, full))).split(sep).join('/')
  if (rel.split('/').some((part) => HIDDEN.includes(part.toLowerCase()))) throw new PathError('That folder is off limits')
  return { full, rel }
}

/** The model may write files and nothing else: no scripts, settings or workflows. */
export function writablePath(root: string, given: string) {
  const p = safePath(root, given)
  const low = p.rel.toLowerCase()
  if (!low.endsWith('.md')) throw new PathError('Only files ending in .md can be changed here')
  if (low.startsWith('docs/scripts/') || low.startsWith('.github/')) throw new PathError('That folder is off limits')
  const no = refusal(realpathSync(root), p.rel); if (no) throw new PathError(no)
  return p
}

export const isHidden = (name: string) => HIDDEN.includes(name.toLowerCase())
/** The organization file is in the same folder as the rules, and says for itself which of its changes bind everyone. */
export const isRules = (rel: string) => rel !== ORG_FILE && RULES.some((r) => r.test(rel))
export const inScope = (rel: string, reads: string[] | null) =>
  !reads || !rel.includes('/') || [...reads, ...ALWAYS_OPEN].some((r) => rel.startsWith(r))
