import { existsSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { strFromU8, unzipSync } from 'fflate'
import { extname, join } from 'node:path'
import { run } from '../exec'
import { readTable, SHEETS, summary } from '../tables'
import { isHidden } from './paths'

/** Everything in the repository that has words in it, not only its Markdown files. */
const WORDS = 180_000, LARGEST = 40 * 1024 * 1024
const PLAIN = ['.txt', '.json', '.jsonl', '.yml', '.yaml', '.toml', '.sql', '.vtt', '.srt', '.py', '.js', '.mjs', '.ts', '.tsx', '.jsx', '.sh', '.css', '.xml'], RICH = ['.docx', '.doc', '.rtf', '.odt'], WEB = ['.html', '.htm']
const kind = (path: string) => extname(path).toLowerCase()
export const readable = (path: string) => [...PLAIN, ...RICH, ...WEB, ...SHEETS, '.pdf', '.pptx'].includes(kind(path))
/** The Mac's own PDF reader, for several files at once. The paths are arguments, never part of the script. */
const PDF = 'ObjC.import("PDFKit"); function run(a) { return JSON.stringify(a.map(function (p) { try { const d = $.PDFDocument.alloc.initWithURL($.NSURL.fileURLWithPath(p)); if (d.isNil()) return ""; let o = ""; for (let i = 0; i < d.pageCount && o.length < 200000; i++) o += (ObjC.unwrap(d.pageAtIndex(i).string) || "") + "\\n\\n"; return o } catch (e) { return "" } })) }'
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
const letters = (t: string) => t.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (all, d: string, h: string, n: string) => { const c = d ? Number(d) : h ? parseInt(h, 16) : 0; return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : NAMED[n?.toLowerCase()] ?? all })
/** The words of a web file. Nothing it links to is ever loaded. */
const web = (t: string) => letters(t.replace(/<!--[\s\S]*?-->|<(script|style|svg|head)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<\/(p|div|li|tr|h\d|section|td|th)>|<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' '))
const slides = (b: Uint8Array) => Object.entries(unzipSync(b, { filter: (f) => /^ppt\/slides\/slide\d+\.xml$/.test(f.name) && f.originalSize < LARGEST })).sort(([a], [b]) => Number(/\d+/.exec(a)![0]) - Number(/\d+/.exec(b)![0])).map(([, x], i) => `Slide ${i + 1}\n${[...strFromU8(x).matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => letters(m[1]!)).join('\n')}`).join('\n\n')
const tidy = (t: string) => { const c = t.replace(/\0|\r/g, '').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim(); return c.length > WORDS ? `${c.slice(0, WORDS)}\n\n[The file goes on. Only the first part is here.]` : c }

const shelves = new Map<string, Map<string, string>>()
/** The words of one file, or nothing when it has not been read. An empty string means it was read and holds none, as in a scan. */
export const wordsOf = (root: string, rel: string) => shelves.get(root)?.get(rel)
export const shelf = (root: string) => [...(shelves.get(root)?.entries() ?? [])]

/** Reads every file that is new since last time. Kept on this Mac by the file's own fingerprint, so nothing is read twice. What is in restricted/ is never opened. */
export async function learn(root: string, store: string): Promise<{ files: number; read: number; empty: string[] }> {
  const all = (await run('git', ['ls-files', '-s', '-z'], { cwd: root })).split('\0').filter(Boolean), listed = all.map((l) => l.slice(l.indexOf('\t') + 1)), files = all.flatMap((l) => { const m = /^100\d+ ([0-9a-f]+) 0\t([\s\S]+)$/.exec(l); return m && readable(m[2]!) && !m[2]!.split('/').some(isHidden) && existsSync(join(root, m[2]!)) && statSync(join(root, m[2]!)).size <= LARGEST ? [{ sha: m[1]!, rel: m[2]! }] : [] })
  let kept: Record<string, string> = {}; try { kept = JSON.parse(readFileSync(store, 'utf8')) as Record<string, string> } catch { /* the first time */ }
  const now: Record<string, string> = {}, fresh = new Map<string, string>(); for (const f of files) { if (f.sha in kept) now[f.sha] = kept[f.sha]!; else fresh.set(f.sha, f.rel) }
  const todo = [...fresh], pdfs = todo.filter(([, r]) => kind(r) === '.pdf'), rest = todo.filter(([, r]) => kind(r) !== '.pdf'), jobs: (() => Promise<void>)[] = []
  const pdf = async (set: [string, string][]): Promise<void> => {
    try { const said = JSON.parse(await run('/usr/bin/osascript', ['-l', 'JavaScript', '-e', PDF, ...set.map(([, r]) => join(root, r))], { timeout: 120_000 })) as string[]; set.forEach(([sha], i) => { now[sha] = tidy(said[i] ?? '') }) }
    catch { if (set.length > 1) for (const one of set) await pdf([one]) }
  }
  for (let i = 0; i < pdfs.length; i += 8) jobs.push(() => pdf(pdfs.slice(i, i + 8)))
  for (const [sha, rel] of rest) jobs.push(async () => {
    const at = join(root, rel), k = kind(rel)
    try { now[sha] = tidy(RICH.includes(k) ? await run('/usr/bin/textutil', ['-convert', 'txt', '-stdout', '-noload', at]) : SHEETS.includes(k) ? summary(readTable(rel, k, readFileSync(at))) : k === '.pptx' ? slides(readFileSync(at)) : WEB.includes(k) ? web(readFileSync(at, 'utf8')) : readFileSync(at, 'utf8')) } catch { /* tried again next time */ }
  })
  await Promise.all(Array.from({ length: 4 }, async () => { for (let j = jobs.shift(); j; j = jobs.shift()) await j() }))
  shelves.set(root, new Map(files.flatMap((f) => (f.sha in now ? [[f.rel, now[f.sha]!] as [string, string]] : []))))
  if (fresh.size && existsSync(join(store, '..'))) { writeFileSync(`${store}.tmp`, JSON.stringify(now), { mode: 0o600 }); renameSync(`${store}.tmp`, store) }
  // The Markdown files need no reading ahead: they are opened as they are, each time
  const plain = listed.filter((p) => p.endsWith('.md') && !p.split('/').some(isHidden)).length
  return { files: listed.length, read: plain + files.filter((f) => now[f.sha]).length, empty: files.filter((f) => !now[f.sha]).map((f) => f.rel) }
}
