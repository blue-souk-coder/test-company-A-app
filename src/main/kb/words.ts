import { strFromU8, unzipSync } from 'fflate'

/** Reads PDF, Word and similar files with nothing but the app itself. A Mac has readers of its own for these, and uses them. */
const LARGEST = 40 * 1024 * 1024
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
export const letters = (t: string) => t.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (all, d: string, h: string, n: string) => { const c = d ? Number(d) : h ? parseInt(h, 16) : 0; return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : NAMED[n?.toLowerCase()] ?? all })
/** The words of a web file. Nothing it links to is ever loaded. */
export const web = (t: string) => letters(t.replace(/<!--[\s\S]*?-->|<(script|style|svg|head)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<\/(p|div|li|tr|h\d|section|td|th)>|<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' '))
const part = (b: Uint8Array, name: string) => { const x = unzipSync(b, { filter: (f) => f.name === name && f.originalSize < LARGEST })[name]; if (!x) throw new Error('unreadable'); return strFromU8(x) }

/** Word keeps its words in runs. What was deleted while changes were tracked is kept under another name, and is left out. */
export const docx = (b: Uint8Array) => letters([...part(b, 'word/document.xml').matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:(tab|br|cr)(?:\s[^>]*)?\/>|<\/w:(p|tc)>/g)].map((m) => m[1] ?? (m[2] === 'tab' ? '\t' : m[3] === 'tc' ? '\t' : '\n')).join('').replace(/\n\t/g, '\t'))
export const odt = (b: Uint8Array) => letters(part(b, 'content.xml').replace(/<office:(automatic-styles|font-face-decls)\b[\s\S]*?<\/office:\1>|<text:(deletion|tracked-changes)\b[\s\S]*?<\/text:\2>/g, '').replace(/<text:(tab)\b[^>]*\/>/g, '\t').replace(/<text:s(?:\s[^>]*)?\/>/g, ' ').replace(/<text:line-break\/>|<\/text:(p|h)>/g, '\n').replace(/<[^>]+>/g, ''))

/** Parts of a rich text file that hold settings and pictures. */
const ASIDE = /^(fonttbl|colortbl|stylesheet|info|pict|object|themedata|colorschememapping|datastore|latentstyles|listtable|listoverridetable|rsidtbl|generator|xmlnstbl|fldinst|header\w?|footer\w?|filetbl|expandedcolortbl)$/, SAID: Record<string, string> = { par: '\n', line: '\n', sect: '\n', page: '\n', row: '\n', cell: '\t', tab: '\t', emdash: '\u2014', endash: '\u2013', lquote: '\u2018', rquote: '\u2019', ldblquote: '\u201c', rdblquote: '\u201d', bullet: '\u2022' }
export function rtf(t: string): string {
  let out = '', skip = 0, uc = 1, page = 'windows-1252', bytes: number[] = []; const stack: { off: boolean; uc: number }[] = []; let off = false
  const flush = () => { if (!bytes.length) return; let d: TextDecoder; try { d = new TextDecoder(page) } catch { d = new TextDecoder('windows-1252') } out += d.decode(new Uint8Array(bytes)); bytes = [] }
  for (const m of t.matchAll(/\\([a-z]+)(-?\d+)? ?|\\'([0-9a-f]{2})|\\([^a-z])|([{}])|[\r\n]+|([^\\{}\r\n]+)/gi)) {
    const [, word, num, hex, mark, brace, text] = m
    if (hex) { if (skip > 0) skip--; else if (!off) bytes.push(parseInt(hex, 16)); continue }
    flush()
    if (brace === '{') { stack.push({ off, uc }); skip = 0 } else if (brace === '}') { const s = stack.pop(); if (s) ({ off, uc } = s); skip = 0 }
    else if (mark === '*') off = true
    else if (mark) { if (!off) out += mark === '~' ? '\u00a0' : mark === '_' ? '-' : mark === '\n' || mark === '\r' ? '\n' : '\\{}'.includes(mark) ? mark : '' }
    else if (word) { const w = word.toLowerCase(); if (w === 'ansicpg' && num) page = `windows-${num}`; else if (w === 'uc' && num) uc = Number(num); else if (ASIDE.test(w)) off = true; else if (w === 'u' && num) { if (!off) out += String.fromCharCode((Number(num) + 65536) % 65536); skip = uc } else if (!off && SAID[w]) out += SAID[w] }
    else if (text && !off) { out += text.slice(skip); skip = Math.max(0, skip - text.length) }
  }
  flush(); return out
}

export async function pdf(b: Uint8Array, most = 200_000): Promise<string> {
  const { getDocumentProxy } = await import('unpdf'), d = await getDocumentProxy(new Uint8Array(b), { verbosity: 0 }); let out = ''
  try {
    for (let i = 1; i <= d.numPages && out.length < most; i++) { const p = await d.getPage(i), c = await p.getTextContent(); for (const x of c.items) if ('str' in x) out += x.str + (x.hasEOL ? '\n' : ''); out += '\n\n'; p.cleanup(); await new Promise((r) => setImmediate(r)) }
  } finally { await d.loadingTask.destroy() }
  return out
}
/** Word files from before 2007. */
async function doc(b: Uint8Array) { const { default: Reader } = await import('word-extractor'); return (await new Reader().extract(Buffer.from(b))).getBody({ filterUnicode: false }) }

const starts = (b: Uint8Array, ...x: number[]) => x.every((n, i) => b[i] === n)
/** The words of one file. What it really is counts for more than what it is called: many a .doc is something else inside. */
export async function wordsIn(kind: string, b: Uint8Array): Promise<string> {
  if (kind === '.pdf') return pdf(b)
  if (kind === '.html' || kind === '.htm') return web(strFromU8(b))
  if (starts(b, 0x7b, 0x5c, 0x72, 0x74, 0x66)) return rtf(Buffer.from(b).toString('latin1'))
  if (starts(b, 0x50, 0x4b)) return kind === '.odt' ? odt(b) : docx(b)
  if (starts(b, 0xd0, 0xcf, 0x11, 0xe0)) return doc(b)
  throw new Error('unreadable')
}
