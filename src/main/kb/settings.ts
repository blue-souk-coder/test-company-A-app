import { isAlias, isMap, isScalar, isSeq, parseDocument, visit, type Node } from 'yaml'

/**
 * Reads the settings block on a file the way the checker GitHub runs reads it. That one follows an older edition of YAML,
 * where a bare "no" means false and 10:30 is a number, so the same file could otherwise pass here and fail there.
 */
const BLOCK = /^---\n([\s\S]*?)\n---\n/
const YES = /^(?:yes|Yes|YES|true|True|TRUE|on|On|ON)$/, NO = /^(?:no|No|NO|false|False|FALSE|off|Off|OFF)$/, NOTHING = /^(?:~|null|Null|NULL|)$/
const WHOLE = /^(?:[-+]?0b[01_]+|[-+]?0[0-7_]+|[-+]?(?:0|[1-9][0-9_]*)|[-+]?0x[0-9a-fA-F_]+|[-+]?[1-9][0-9_]*(?::[0-5]?[0-9])+)$/
const PART = /^(?:[-+]?(?:[0-9][0-9_]*)\.[0-9_]*(?:[eE][-+][0-9]+)?|\.[0-9][0-9_]*(?:[eE][-+][0-9]+)?|[-+]?[0-9][0-9_]*(?::[0-5]?[0-9])+\.[0-9_]*|[-+]?\.(?:inf|Inf|INF)|\.(?:nan|NaN|NAN))$/
const DAY = /^(\d{4})-(\d\d)-(\d\d)$/, MOMENT = /^(\d{4})-(\d\d?)-(\d\d?)(?:[Tt]|[ \t]+)(\d\d?):(\d\d):(\d\d)(?:\.(\d*))?(?:[ \t]*(Z|([-+])(\d\d?)(?::(\d\d))?))?$/
// eslint-disable-next-line no-control-regex
const ODD = /[^\x09\x0a\x0d\x20-\x7e\x85\xa0-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/u
export class Unreadable extends Error {}
const two = (n: number | string) => String(n).padStart(2, '0')

function number(t: string): number {
  const v = t.replaceAll('_', ''), sign = v.startsWith('-') ? -1 : 1, d = v.replace(/^[-+]/, '')
  if (d.includes(':')) return sign * d.split(':').reduce((n, x) => n * 60 + Number(x), 0)
  if (/^0b/.test(d) || /^0x/.test(d)) return sign * Number(d)
  if (/^0[0-7]+$/.test(d)) return sign * parseInt(d, 8)
  if (/^\.inf$/i.test(d)) return sign * Infinity
  return /^\.nan$/i.test(d) ? NaN : sign * Number(d)
}
function day(y: string, m: string, d: string) {
  if (+y < 1 || +m < 1 || +m > 12 || +d < 1 || +d > new Date(Date.UTC((+y % 400) + 2000, +m, 0)).getUTCDate()) throw new Unreadable(`${y}-${m}-${d} is not a date`)
  return `${y}-${two(m)}-${two(d)}`
}
function plain(t: string): unknown {
  if (NOTHING.test(t)) return null
  if (YES.test(t)) return true; if (NO.test(t)) return false
  if (WHOLE.test(t) || PART.test(t)) return number(t)
  let m = DAY.exec(t); if (m) return day(m[1]!, m[2]!, m[3]!)
  m = MOMENT.exec(t)
  if (m) {
    const on = day(m[1]!, m[2]!, m[3]!); if (+m[4]! > 23 || +m[5]! > 59 || +m[6]! > 59) throw new Unreadable(`${t} is not a time`)
    const part = m[7] ? `.${m[7].slice(0, 6).padEnd(6, '0')}` : ''
    return `${on} ${two(m[4]!)}:${m[5]}:${m[6]}${part === '.000000' ? '' : part}${!m[8] ? '' : m[8] === 'Z' ? '+00:00' : `${m[9]}${two(m[10]!)}:${m[11] ?? '00'}`}`
  }
  if (t === '=' || t === '<<') throw new Unreadable(`frontmatter is not valid YAML: ${t} means nothing by itself`)
  return t
}
/** Settings and body. What cannot be read says why, in a few plain words. */
export function readSettings(raw: string): { meta: Record<string, unknown>; body: string } {
  const text = raw.replace(/\r\n?/g, '\n'), found = BLOCK.exec(text); if (!found) throw new Unreadable('no frontmatter')
  const bad = (why: string) => new Unreadable(`frontmatter is not valid YAML: ${why.split('\n')[0]}`)
  if (ODD.test(found[1]!)) throw bad('it holds a character that does not belong in a file')
  const doc = parseDocument(found[1]!, { schema: 'failsafe', version: '1.1', uniqueKeys: false, merge: false, prettyErrors: false, logLevel: 'silent' })
  if (doc.errors.length) throw bad(doc.errors[0]!.message)
  if (tabbed(found[1]!, doc)) throw bad('it has a tab where a space belongs')
  const names = new Set<string>()
  visit(doc, { Node: (_k, n) => { const a = isAlias(n) ? undefined : n.anchor; if (a && names.has(a)) throw bad(`${a} is named twice`); if (a) names.add(a) } })
  visit(doc, { Alias: (_k, n) => { if (!n.resolve(doc)) throw bad(`nothing is called ${n.source}`) } })
  let steps = 0
  const value = (n: Node | null | undefined): unknown => {
    if (++steps > 20_000) throw bad('it refers to itself')
    if (!n) return null
    if (isAlias(n)) return value(n.resolve(doc))
    const tag = n.tag?.replace(/^(?:tag:yaml\.org,2002:|!!)/, '')
    if (tag && isScalar(n) && /^(?:int|float|bool|null|timestamp)$/.test(tag)) { const v = forced(tag, String(n.value ?? '')); if (v === undefined) throw bad(`${String(n.value)} is not a ${tag}`); return v }
    if (tag && !['str', 'seq', 'map'].includes(tag)) throw bad(`could not determine a constructor for the tag '${n.tag}'`)
    if (isScalar(n)) {
      if (n.type === 'PLAIN') return tag === 'str' ? String(n.value ?? '') : plain(String(n.source ?? ''))
      const words = String(n.value ?? ''), last = n.type?.startsWith('BLOCK') && (n.range?.[1] ?? 0) >= found[1]!.length
      return last ? words.replace(/\n$/, '') : words // The block stops just before its last line ends
    }
    if (isSeq(n)) return n.items.map((x) => value(x as Node))
    if (!isMap(n)) return null
    const own: Record<string, unknown> = {}, under: Record<string, unknown> = {}
    for (const p of n.items) {
      const k = p.key as Node | null
      if (isScalar(k) && k.type === 'PLAIN' && k.source === '<<') { const from = value(p.value as Node), all = Array.isArray(from) ? from : [from]; for (const x of [...all].reverse()) { if (typeof x !== 'object' || !x || Array.isArray(x)) throw bad('expected a mapping or list of mappings for merging'); Object.assign(under, x) } continue }
      const name = value(k); if (typeof name === 'object' && name !== null) throw bad('found unhashable key')
      put(own, String(name), value(p.value as Node))
    }
    return Object.keys(under).length ? { ...under, ...own } : own
  }
  const meta = value(doc.contents as Node | null)
  if (typeof meta !== 'object' || !meta || Array.isArray(meta)) throw new Unreadable('frontmatter is empty')
  return { meta: meta as Record<string, unknown>, body: text.slice(found[0].length) }
}
function forced(tag: string, t: string): unknown {
  if (tag === 'null') return null
  if (tag === 'bool') return YES.test(t) ? true : NO.test(t) ? false : undefined
  if (tag === 'timestamp') return DAY.test(t) || MOMENT.test(t) ? plain(t) : undefined
  return WHOLE.test(t) || (tag === 'float' && PART.test(t)) ? number(t) : undefined
}
/** A tab may only stand inside quotes, a block of text or a note. */
function tabbed(text: string, doc: ReturnType<typeof parseDocument>): boolean {
  if (!text.includes('\t')) return false
  let left = text
  visit(doc, { Scalar: (_k, n) => { if (n.type !== 'PLAIN' && n.range) left = left.slice(0, n.range[0]) + '"'.repeat(n.range[1] - n.range[0]) + left.slice(n.range[1]) } })
  return left.split('\n').some((l) => l.replace(/(^| )#.*$/, '').includes('\t'))
}
const put = (o: Record<string, unknown>, k: string, v: unknown) => Object.defineProperty(o, k, { value: v, enumerable: true, configurable: true, writable: true })
