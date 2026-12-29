import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { SyncState } from '../../shared/types'
import { run } from '../exec'
import { CHECKER, pythonBeside } from './repo'

export async function syncNow(root: string): Promise<SyncState> {
  let ok = true, message: string
  const script = join(root, 'docs/scripts/kb-sync.sh')
  try { message = existsSync(script) ? (await run('/bin/bash', [script], { cwd: root, timeout: 45_000 })).trim() : await refresh(root) }
  catch (e) { ok = false; message = (e as Error).message }
  const head = await run('git', ['rev-parse', '--short', 'HEAD'], { cwd: root }).then((s) => s.trim(), () => '')
  const behind = await run('git', ['rev-list', '--count', 'HEAD..origin/main'], { cwd: root }).then((s) => Number(s.trim()) || 0, () => 0)
  return { ok, at: ok ? new Date().toISOString() : null, head, behind, message }
}

/** The same careful refresh as kb-sync.sh, for a Knowledge Base without that file. It moves main forward only when nothing is unfinished, and never merges or resets. */
async function refresh(root: string): Promise<string> {
  const git = (...a: string[]) => run('git', a, { cwd: root, timeout: 45_000 })
  await git('fetch', '--quiet', 'origin')
  if ((await git('branch', '--show-current')).trim() !== 'main' || (await git('status', '--porcelain', '--untracked-files=no')).trim()) return 'fetched only: this copy has unfinished work'
  await git('merge', '--ff-only', '--quiet', 'origin/main'); return 'synced'
}

/** Prepares this copy the way bootstrap.sh does, for a Knowledge Base without that file: a private Python for its checker. Nothing in the shared files changes. */
export async function prepare(root: string): Promise<void> {
  const own = join(root, 'docs/scripts/bootstrap.sh')
  if (existsSync(own)) { await run('/bin/bash', [own], { cwd: root, timeout: 240_000 }); return }
  if (!existsSync(join(root, CHECKER))) return
  await run('python3', ['--version']).catch(() => { throw new Error('Python 3 is missing. Install it with: brew install python') })
  const at = pythonBeside(root)
  if (!existsSync(join(at, 'bin/python'))) await run('python3', ['-m', 'venv', at], { cwd: dirname(root), timeout: 120_000 })
  await run(join(at, 'bin/python'), ['-m', 'pip', 'install', '--quiet', '--disable-pip-version-check', 'pyyaml>=6,<7', 'jsonschema>=4.20,<5'], { cwd: dirname(root), timeout: 240_000 })
}
