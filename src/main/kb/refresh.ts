import type { SyncState } from '../../shared/types'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { run } from '../exec'
import { held, inUse, passOver } from './names'
import { trunk } from './repo'

const OWN = (root: string) => `The copy in ${root} has changes that are not on GitHub, so it was left as it is and may be missing something newer. Save or undo those changes, then try again.`
const list = (t: string) => t.split('\0').filter(Boolean)
/** Nothing missing, nothing extra: this computer holds exactly what is saved on GitHub. Says how many files that is. */
export async function exact(root: string): Promise<number> {
  const git = (...a: string[]) => run('git', a, { cwd: root }).then((t) => t.trim()), main = await trunk(root)
  if ((await git('status', '--porcelain', '--untracked-files=no')) || (await git('rev-parse', 'HEAD')) !== (await git('rev-parse', `origin/${main}`))) throw new Error(OWN(root))
  return list(await run('git', ['ls-files', '-z'], { cwd: root })).length
}

export async function syncNow(root: string): Promise<SyncState> {
  let ok = true, message: string, left: string[] = []
  try { ({ message, left } = await refresh(root)) }
  catch (e) { ok = false; message = (e as Error).message }
  const main = await trunk(root), head = await run('git', ['rev-parse', '--short', 'HEAD'], { cwd: root }).then((s) => s.trim(), () => '')
  const behind = await run('git', ['rev-list', '--count', `HEAD..origin/${main}`], { cwd: root }).then((s) => Number(s.trim()) || 0, () => 0)
  // Fetched is not the same as up to date. A copy with changes of its own is left alone, and the person is told.
  if (behind && ok) { ok = false; message = OWN(root) }
  return { ok, at: ok ? new Date().toISOString() : null, head, behind, message, ...(left.length ? { left } : {}) }
}

/** A careful refresh, the same as kb-sync.sh in the folder, which is only for people who work by hand. It moves main forward when nothing is unfinished, and never merges or resets. */
async function refresh(root: string): Promise<{ message: string; left: string[] }> {
  const git = (...a: string[]) => run('git', a, { cwd: root, timeout: 45_000 }), main = await trunk(root)
  await git('fetch', '--quiet', 'origin')
  if ((await git('branch', '--show-current')).trim() !== main) return { message: 'fetched only: this copy has unfinished work', left: [] }
  return forward(root, `origin/${main}`)
}

/** Brings the folder up to what was fetched. A file open in another program is said so before anything moves. */
export async function forward(root: string, to: string): Promise<{ message: string; left: string[] }> {
  const git = (...a: string[]) => run('git', a, { cwd: root, timeout: 120_000 }), sha = (await git('rev-parse', to)).trim()
  const unfinished = () => git('status', '--porcelain', '--untracked-files=no').then((t) => !!t.trim())
  if (await unfinished() && !await resume(root, sha)) return { message: 'fetched only: this copy has unfinished work', left: [] }
  const busy = held(root, list(await git('diff', '--name-only', '--no-renames', '-z', 'HEAD', sha))); if (busy.length) throw new Error(inUse(busy))
  const left = await passOver(root, sha)
  await git('merge', '--ff-only', '--quiet', sha); return { message: 'synced', left }
}

/**
 * An update that was cut off, by a file in use or a computer switched off, leaves some files already new. When everything that differs is exactly what GitHub
 * holds, nobody wrote it by hand, so it is marked as arrived and the rest can follow. Not one letter in the folder is changed here.
 */
async function resume(root: string, sha: string): Promise<boolean> {
  const git = (args: string[], stdin?: string) => run('git', args, { cwd: root, ...(stdin === undefined ? {} : { stdin }) })
  if ((await git(['rev-parse', 'HEAD'])).trim() === sha || !await git(['merge-base', '--is-ancestor', 'HEAD', sha]).then(() => true, () => false)) return false
  const moved = new Set(list(await git(['diff', '--name-only', '--no-renames', '-z', 'HEAD', sha]))), changed = list(await git(['diff', '--name-only', '--no-renames', '-z', 'HEAD'])), extra = list(await git(['ls-files', '--others', '-z'])).filter((p) => moved.has(p))
  if (!changed.every((p) => moved.has(p))) return false
  const there = new Map(list(await git(['ls-tree', '-r', '-z', sha])).map((l) => [l.slice(l.indexOf('\t') + 1), l.split(/[ \t]/)[2]!])), all = [...changed, ...extra]
  for (const p of all) { const now = existsSync(join(root, p)) ? (await git(['hash-object', '--', p])).trim() : undefined; if (now !== there.get(p)) return false }
  await git(['update-index', '--add', '--remove', '-z', '--stdin'], all.map((p) => `${p}\0`).join('')); return true
}
