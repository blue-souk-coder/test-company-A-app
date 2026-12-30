import { zip, type Zippable } from 'fflate'
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, rmSync, unlinkSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { CHIEF } from '../shared/chief'
import { PC } from '../shared/computer'
import { RESET_WORD, type ResetView } from '../shared/reset'
import type { ChatView, Proposal } from '../shared/types'
import { run } from './exec'

/** Everything this app writes into its own folder. A reset removes these names and no others, so a file somebody else put there stays. A test reads the code and fails when a new one is missing here. */
export const OURS = ['settings.json', 'workspaces.json', 'chats', 'made', 'tables', 'books', 'books.json', 'drafts', 'proposals.json', 'team.json', 'team-saved.json', 'connections.json', 'shared.json', 'phones.json', 'commits.json', 'idea.json', 'foundation.json', 'library.json', 'past.json', 'spending.json', 'earlier.json', 'organization.json', 'updates.json', 'reports.json', 'reports', 'running.json', 'github'] as const
/** What the window itself remembers, such as words not sent yet. "Local State" stays: on Windows it holds the lock for keys, and nothing about the person. */
const WINDOW = ['Local Storage', 'Session Storage', 'IndexedDB', 'Cookies', 'Cookies-journal', 'Network', 'Network Persistent State', 'Cache', 'Code Cache', 'GPUCache', 'Service Worker', 'WebStorage', 'blob_storage', 'Preferences', 'DIPS', 'DIPS-wal', 'DIPS-shm', 'SharedStorage', 'SharedStorage-wal', 'TransportSecurity', 'Trust Tokens', 'Trust Tokens-journal']
/** Keys, a sign-in cut off halfway, and a file caught between two versions of itself. */
const ALSO = /^([\w-]+\.enc|sign-in-\w+|[\w-]+\.json\.(tmp|unreadable))$/
const MARK = 'reset.json'
/** Left behind so that nothing from an even older version of the app is brought along afterwards. */
export const AGAIN = 'started-again'
const mine = (name: string) => (OURS as readonly string[]).includes(name) || WINDOW.includes(name) || ALSO.test(name)

const read = <T>(dir: string, name: string, or: T): T => { try { return JSON.parse(readFileSync(join(dir, name), 'utf8')) as T } catch { return or } }
const inside = (dir: string) => { try { return readdirSync(dir) } catch { return [] } }
type Settings = { folder?: string; name?: string; company?: string; path?: { kind?: string } }
const waiting = (dir: string) => read<(Proposal & { dir: string })[]>(dir, 'proposals.json', []).filter((p) => !['saved', 'discarded'].includes(p.status))
const some = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`

/** Why the Knowledge Base on this computer has to stay, or nothing when all of it is safe on GitHub. */
export async function unsent(folder: string, drafts: string): Promise<string> {
  const git = (...a: string[]) => run('git', ['--no-optional-locks', ...a], { cwd: folder, plain: true, timeout: 60_000 })
  try {
    if (!lstatSync(folder).isDirectory() || !existsSync(join(folder, '.git'))) return 'It is not a folder this app made.'
    // Ignored files count too: nobody else has them. The Mac's own litter does not
    const changed = (await git('status', '--porcelain', '--ignored', '-z')).split('\0').filter((l) => l && !/(^|[/\s])(\.DS_Store|Thumbs\.db|desktop\.ini)$/.test(l))
    if (changed.length) return `${changed.length === 1 ? 'A file in it is' : `${changed.length} files in it are`} only on this ${PC}.`
    if ((await git('stash', 'list')).trim()) return `Work was set aside in it, and is only on this ${PC}.`
    if (!(await git('remote')).trim() || (await git('log', '--format=%h', '-n', '1', 'HEAD', '--branches', '--tags', '--not', '--remotes')).trim()) return 'Work in it was never sent to GitHub.'
    const home = real(drafts), others = (await git('worktree', 'list', '--porcelain')).split('\n').filter((l) => l.startsWith('worktree ')).map((l) => real(l.slice(9))).filter((p) => p !== real(folder) && !p.startsWith(home + sep) && existsSync(p))
    return others.length ? 'Another folder on this computer works from it.' : ''
  } catch (e) { console.error(`reset: ${(e as Error).message}`); return 'I could not make sure that everything in it is on GitHub.' }
}
/** One spelling for each folder. Windows has a short and a long one, and does not mind capitals. */
const real = (p: string) => { const at = (() => { try { return realpathSync.native(p) } catch { return resolve(p) } })(); return process.platform === 'win32' ? at.toLowerCase() : at }

/** Exactly what would go. It only looks. */
export async function look(dir: string, home: string, busy: string | null): Promise<ResetView> {
  const s = read<Settings>(dir, 'settings.json', {}), chats = inside(join(dir, 'chats')).filter((f) => f.endsWith('.json')).length, drafts = waiting(dir), team = read<{ waiting?: unknown[] }>(dir, 'team.json', {}).waiting?.length ?? 0
  const spaces = read<{ list?: unknown[] }>(dir, 'workspaces.json', {}).list?.length ?? 0, links = read<{ by?: string }[]>(dir, 'connections.json', []), keys = inside(dir).filter((f) => f.endsWith('.enc')), phones = read<{ list?: unknown[] }>(dir, 'phones.json', {}).list ?? [], files = inside(join(dir, 'made')).length + inside(join(dir, 'books')).length
  const goes = [
    chats && some(chats, 'chat'), files && 'The files made or added in chats', drafts.length && `${some(drafts.length, 'draft')} nobody approved yet: ${drafts.slice(0, 3).map((d) => d.title).join(', ')}${drafts.length > 3 ? ` and ${drafts.length - 3} more` : ''}`,
    team && `${some(team, 'team message')} not sent yet`, spaces && some(spaces, 'workspace of your own', 'workspaces of your own'), links.length && `${some(links.length, 'connection')}, with ${links.length === 1 ? 'its key' : 'their keys'}`,
    keys.includes('claude-key.enc') && `Your Claude key on this ${PC}`, phones.length && 'The iPhones connected to it', 'Your settings and how everything looks'
  ].filter((x): x is string => !!x)
  const lost = keys.includes('chat-key.enc') && s.path?.kind !== 'solo' ? [`Private messages already sent to this ${PC}. Its key goes too, so they cannot be opened here again, even after you come back.`] : []
  // Only a folder the app made itself, in the place where it makes them
  const folder = s.folder && existsSync(s.folder) && real(dirname(s.folder)) === real(home) ? s.folder : ''
  return { goes, lost, copy: folder ? { path: folder, why: await unsent(folder, join(dir, 'drafts')) } : null, shares: links.some((c) => !!c.by), busy: busy ?? '' }
}

const clean = (t: string) => t.replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60).replace(/[. ]+$/, '') || 'Untitled'
/** A copy to keep: chats and drafts anyone can read, and the settings as they are. Never a key, and nothing that opens one. */
export async function backup(dir: string, words: { where: string; text: string }[]): Promise<Uint8Array> {
  const out: Zippable = {}, put = (path: string, body: string | Uint8Array) => { let at = path; for (let n = 2; out[at]; n++) at = path.replace(/(\.[^./]*)?$/, ` ${n}$1`); out[at] = typeof body === 'string' ? new TextEncoder().encode(body) : body }
  const walk = (at: string, to: string) => { for (const f of inside(at)) { const p = join(at, f), s = lstatSync(p); if (s.isSymbolicLink()) continue; if (s.isDirectory()) walk(p, `${to}/${f}`); else if (s.isFile()) put(`${to}/${f}`, readFileSync(p)) } }
  for (const f of inside(join(dir, 'chats')).filter((x) => x.endsWith('.json'))) {
    const c = read<ChatView | null>(join(dir, 'chats'), f, null); if (!c?.items) continue
    const said = c.items.flatMap((i) => (i.type === 'user' ? [`**You**\n\n${i.text}`] : i.type === 'assistant' ? [`**${CHIEF.name}**\n\n${i.text}`] : i.type === 'made' ? [`*Made: ${i.made.name}*`] : i.type === 'deliverable' ? [`*${i.deliverable.title}*`] : []))
    put(`Chats/${(c.updatedAt || '').slice(0, 10)} ${clean(c.title)}.md`.replace('/ ', '/'), `# ${c.title}\n\n${said.join('\n\n')}\n`)
  }
  for (const d of waiting(dir)) for (const f of d.files ?? []) { const at = resolve(d.dir, f.path); if (relative(d.dir, at).startsWith('..') || !existsSync(at) || !lstatSync(at).isFile()) continue; put(`Drafts/${clean(d.title)}/${f.path}`, readFileSync(at)) }
  const team = (read<{ waiting?: { text?: string }[] }>(dir, 'team.json', {}).waiting ?? []).flatMap((w) => (w.text ? [{ where: 'Team chat, not sent', text: w.text }] : [])), all = [...words.filter((w) => w.text.trim()), ...team]
  if (all.length) put('Words not sent.txt', all.map((w) => `${w.where}\n${w.text}`).join('\n\n---\n\n'))
  walk(join(dir, 'made'), 'Files made in chats'); walk(join(dir, 'books'), 'Files added to chats')
  const links = read<{ name?: string; kind?: string }[]>(dir, 'connections.json', []); if (Array.isArray(links) && links.length) put('Settings/Connections.txt', links.map((c) => c.name || c.kind || '').join('\n'))
  for (const f of ['settings.json', 'workspaces.json', 'commits.json', 'library.json']) if (existsSync(join(dir, f))) put(`Settings/${f}`, readFileSync(join(dir, f)))
  walk(join(dir, 'chats'), 'Settings/chats')
  put('Read me first.txt', `A copy of what Knowledge Base kept on this computer, made on ${new Date().toLocaleString()}.\n\nThe chats and drafts open in any text editor. The settings are here for your records.\nThe app cannot load this copy back in. To use something again, open the file and add it to a chat.\nThere are no keys or passwords in it, and no messages from the team chat. It does hold what you wrote, so keep it somewhere private.\n`)
  return new Promise((ok, no) => zip(out, { level: 6 }, (e, d) => (e ? no(e) : ok(d))))
}

/** Writes down that somebody said yes. Nothing is removed until the app opens again, before it has read anything. */
export function agree(dir: string, word: string) {
  if (word !== RESET_WORD) throw new Error(`Type ${RESET_WORD} first`)
  writeFileSync(join(dir, MARK), JSON.stringify({ at: new Date().toISOString() }), { mode: 0o600 })
}
/** Finishes a reset that was agreed to. Only names from the list above, only in this folder, and a link is taken away without touching what it points to. */
export function finish(dir: string): 'none' | 'done' | 'stuck' {
  if (!existsSync(join(dir, MARK))) return 'none'
  let stuck = false
  for (const name of inside(dir)) {
    if (!mine(name)) continue; const at = join(dir, name)
    try { if (lstatSync(at).isSymbolicLink()) unlinkSync(at); else rmSync(at, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }) } catch (e) { stuck = true; console.error(`reset: ${basename(at)} ${(e as Error).message}`) }
  }
  if (stuck) return 'stuck' // The note stays, so the next start tries again before anything new is made
  writeFileSync(join(dir, AGAIN), ''); rmSync(join(dir, MARK), { force: true }); return 'done'
}
