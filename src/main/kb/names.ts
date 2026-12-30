import { existsSync, readdirSync, readFileSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { run } from '../exec'

const WIN = process.platform === 'win32'
/** Names Windows keeps for itself, whatever comes after the first dot. */
const RESERVED = /^(con|prn|aux|nul|conin\$|conout\$|com[0-9\u00b9\u00b2\u00b3]|lpt[0-9\u00b9\u00b2\u00b3])[ ]*(\.|$)/i
/** Other ways to write .git on Windows. No file may ever land there. */
const DISGUISED = /^(\.git|git~\d)[ .]*$/i
/** Whether a name can exist on every computer the app is for. */
export const fits = (path: string) => path.split('/').every((n) => !!n && !/[<>:"|?*\\\x00-\x1f]/.test(n) && !/[ .]$/.test(n) && !RESERVED.test(n) && !DISGUISED.test(n) && Buffer.byteLength(n) <= 255)
/** Two names that a Mac or Windows computer takes for one: apart only in capitals, or in how an accent is written. */
export const fold = (path: string) => path.normalize('NFC').toLowerCase()

/** The files a computer cannot hold beside the others. They stay safe on GitHub. The first of two names that clash is kept. */
export function unfit(paths: string[], windows = WIN): string[] {
  const seen = new Set<string>(), out: string[] = []
  for (const p of paths) { const k = fold(p); if ((windows && !fits(p)) || seen.has(k)) out.push(p); else seen.add(k) }
  return out
}
/** A name as it is written, for a list where some marks mean something. */
const plain = (p: string) => `!/${p.replace(/[\\*?[\]! #]/g, '\\$&')}`

/** Makes sure files this computer cannot hold are passed over, so they never stop the rest and never look changed. Says which. */
export async function passOver(root: string, at: string): Promise<string[]> {
  if (process.platform === 'linux') return []
  const git = (args: string[], stdin?: string) => run('git', args, { cwd: root, timeout: 120_000, ...(stdin === undefined ? {} : { stdin }) })
  const all = (await git(['ls-tree', '-r', '-z', '--name-only', at])).split('\0').filter(Boolean), out = unfit(all), list = (await git(['rev-parse', '--git-path', 'info/sparse-checkout'])).trim(), file = join(root, list), had = existsSync(file) ? readFileSync(file, 'utf8') : ''
  if (!out.length && !had) return []
  // Names with a line break in them cannot be written in the list, and Git would stop at them. Nobody has one by accident.
  const want = ['/*', ...out.filter((p) => !/[\r\n]/.test(p)).map(plain)].join('\n') + '\n'; if (want === had) return out
  // Git refuses the whole folder over one such name. The list keeps every one of them off this computer, including those that pass for .git
  if (WIN) await git(['config', 'core.protectNTFS', out.some((p) => !fits(p)) ? 'false' : 'true'])
  // Of two names that clash, exactly one is passed over. Without this, Git takes both for the same one, or finds the first and thinks it is the second
  if (out.some((p) => WIN ? fits(p) : true)) { await git(['config', 'core.ignorecase', 'false']); await git(['config', 'sparse.expectFilesOutsideOfPatterns', 'true']) }
  await git(['sparse-checkout', 'set', '--no-cone', '--stdin'], want)
  return out
}

/** Files another program holds, so nothing can be put in their place. Only Windows does this. */
export const held = (root: string, paths: string[]) => (WIN ? paths : []).filter((p) => { const at = join(root, p); if (!existsSync(at)) return false; try { renameSync(at, at); return false } catch (e) { return ['EBUSY', 'EPERM', 'EACCES'].includes((e as NodeJS.ErrnoException).code ?? '') } })
export const inUse = (paths: string[]) => `${paths[0]!.split('/').pop()} is open in another program${paths.length > 1 ? `, and so ${paths.length === 2 ? 'is one more file' : `are ${paths.length - 1} more files`}` : ''}. Close it there, then try again.`

/** Why a new file may not have this name, or nothing. Asked on every computer, so a file made on one never breaks another. */
export function refusal(root: string, rel: string): string {
  const parts = rel.split('/'); if (existsSync(join(root, rel)) && exactly(root, parts)) return ''
  const bad = parts.find((n) => !fits(n)); if (bad !== undefined) return `"${bad}" is not a name every computer can hold. Leave out marks such as : ? * " < > |, and dots or spaces at the end`
  let at = root
  for (const n of parts) { const near = existsSync(at) ? readdirSync(at).find((x) => x !== n && fold(x) === fold(n)) : undefined; if (near && !readdirSync(at).includes(n)) return `There is already "${near}" here. Write the name exactly like that, since some computers take the two for one`; at = join(at, n) }
  return rel.length > 200 ? 'That name and its folders are too long for some computers. Choose a shorter one' : ''
}
const exactly = (root: string, parts: string[]) => { let at = root; for (const n of parts) { if (!readdirSync(at).includes(n)) return false; at = join(at, n) } return true }
