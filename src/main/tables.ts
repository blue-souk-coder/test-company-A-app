import { strFromU8, unzipSync } from 'fflate'
import type { Offer } from '../shared/types'

/** Spreadsheets, and the files banks and accounting programs hand out, read into plain rows. All counting and adding is done here, so nobody has to trust a guessed total. */
export type Cell = string | number | null
export type ColumnKind = 'text' | 'number' | 'money' | 'date'
export type Column = { name: string; kind: ColumnKind }
export type Page = { name: string; /** Words that stood above the column names. */ above: string; columns: Column[]; rows: Cell[][]; hidden?: true }
export type Table = { pages: Page[] }
export const SHEETS = ['.xlsx', '.xlsm', '.csv', '.tsv', '.ofx', '.qfx', '.qbo', '.qif', '.iif']
const UNPACKED = 160 * 1024 * 1024, ROWS = 100_000, WIDE = 120

const day = (y: number, m: number, d: number) => (m >= 1 && m <= 12 && d >= 1 && d <= 31 && y > 1900 && y < 2200 ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null)
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], full = (y: number) => (y < 100 ? (y > 69 ? 1900 : 2000) + y : y)
/** A written date as year, month and day. `first` says whether the day or the month comes first where both could be. */
export function asDay(t: string, first: 'month' | 'day' = 'month'): string | null {
  const s = t.trim(); let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/.exec(s)
  if (m) return day(+m[1]!, +m[2]!, +m[3]!)
  if ((m = /^(\d{1,2})[-/. ]+(\d{1,2})[-/.' ]+(\d{2}|\d{4})(?: .*)?$/.exec(s))) return first === 'month' ? day(full(+m[3]!), +m[1]!, +m[2]!) : day(full(+m[3]!), +m[2]!, +m[1]!)
  if ((m = /^([A-Za-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})$/.exec(s))) return day(+m[3]!, MONTHS.indexOf(m[1]!.toLowerCase()) + 1, +m[2]!)
  if ((m = /^(\d{1,2})[- ]([A-Za-z]{3})[a-z]*[- ,]+(\d{2}|\d{4})$/.exec(s))) return day(full(+m[3]!), MONTHS.indexOf(m[2]!.toLowerCase()) + 1, +m[1]!)
  return null
}
/** "$1,204.50", "(45.00)" and "45.00-" as numbers. */
export function asNumber(t: string): number | null {
  const s = t.trim(); if (!/^[-+(]*\s*[$€£]?\s*[-+]?(\d{1,3}(,\d{3})+|\d+)?(\.\d+)?\s*%?\)?(\s*-|\s?(CR|DR))?$/i.test(s) || !/\d/.test(s)) return null
  const n = Number(s.replace(/[^\d.]/g, '')); return Number.isFinite(n) ? (/^\s*\(|-/.test(s) ? -n : n) * (s.includes('%') ? 0.01 : 1) : null
}
const MONEY = /amount|total|balance|price|cost|paid|payment|debit|credit|fee|revenue|sales|income|expense|profit|gross|\bnet\b|wage|salary|tax|deposit|withdraw|value|money|charge|spent|received|owed|due\b(?! date)|postage/i
/** Numbers that name something, and must never be added up. */
const NAMES = /zip|postal|phone|fax|\bid\b|\bno\b\.?|number|#|sku|code|year|check|ref|account|acct|tracking|upc|barcode/i
/** What belongs to one person or one account, and is cut to its last four digits before anyone sees it. */
const PRIVATE = /\bssn\b|social sec|routing|\baba\b|card (no|num|#)|(account|acct)\.? ?(no|num|#)|\biban\b|passport|driver'?s? lic/i
const mask = (v: Cell, column: string): Cell => {
  if (v === null) return v
  const t = String(v)
  if (PRIVATE.test(column) && t.replace(/\D/g, '').length > 4) return `ending ${t.replace(/[^\dA-Za-z]/g, '').slice(-4)}`
  return typeof v === 'string' ? t.replace(/\b\d{3}-\d{2}-(\d{4})\b/g, 'ending $1').replace(/\b(?:\d[ -]?){12,15}(\d{4})\b/g, (all, end: string) => (luhn(all) ? `ending ${end}` : all)) : v
}
const luhn = (t: string) => { const d = t.replace(/\D/g, '').split('').reverse().map(Number); return d.reduce((n, x, i) => n + (i % 2 ? (x * 2 > 9 ? x * 2 - 9 : x * 2) : x), 0) % 10 === 0 }
/** Rows that add up the others, which would count everything twice. */
export const summing = (r: Cell[]) => { const t = r.find((c) => typeof c === 'string' && c.trim()); return typeof t === 'string' && /^((grand|sub|net|sheet|year)[- ]?)*totals?\b/i.test(t.trim()) }

/** Finds the row of column names, sets each column's kind, and leaves out what is empty. */
export function page(name: string, grid: Cell[][], hidden = false): Page | null {
  const filled = (r: Cell[] | undefined) => (r ?? []).filter((c) => c !== null && c !== '').length, rows = grid.filter((r) => filled(r)); if (!rows.length) return null
  const texty = (c: Cell) => typeof c === 'string' || (typeof c === 'number' && c > 1990 && c < 2101 && Number.isInteger(c)), widest = Math.max(...rows.slice(0, 40).map(filled))
  const plain = (r: Cell[]) => { const f = r.filter((c) => c !== null && c !== ''); return f.every((c) => texty(c) && (typeof c !== 'string' || asNumber(c) === null || /^\d{4}$/.test(c))) && f.some((c) => typeof c === 'string' && !asDay(c)) }
  let at = rows.slice(0, 25).findIndex((r, i) => filled(r) >= Math.max(2, Math.ceil(widest * 0.5)) && plain(r) && i + 1 < rows.length); if (rows.length === 1 && filled(rows[0]) > 1) at = 0
  if (at < 0 && widest === 1 && rows.length > 1 && typeof rows[0]!.find((c) => c !== null) === 'string') at = 0
  const above = at > 0 ? rows.slice(0, at).map((r) => r.filter((c) => c !== null && c !== '').join(' ')).join('. ').slice(0, 300) : '', body = rows.slice(at + 1, at + 1 + ROWS), head = at < 0 ? [] : rows[at]!
  const width = Math.min(WIDE, Math.max(head.length, ...body.slice(0, 2000).map((r) => r.length))), keep = Array.from({ length: width }, (_, i) => i).filter((i) => (head[i] ?? '') !== '' || body.some((r) => (r[i] ?? '') !== ''))
  const used = new Set<string>(), columns = keep.map((i, n): Column => { const base = String(head[i] ?? '').replace(/\s+/g, ' ').trim().slice(0, 60) || `Column ${n + 1}`; let title = base, k = 2; while (used.has(title.toLowerCase())) title = `${base} ${k++}`; used.add(title.toLowerCase()); return { name: title, kind: 'text' } })
  const out = body.map((r) => keep.map((i): Cell => { const c = r[i] ?? null; return typeof c === 'string' ? c.replace(/\s+/g, ' ').trim() || null : c }))
  columns.forEach((c, i) => {
    const some = out.map((r) => r[i]!).filter((v): v is string | number => v !== null).slice(0, 3000); if (!some.length) return
    const words = some.filter((v): v is string => typeof v === 'string'), share = (n: number) => n / some.length >= 0.85
    const first = words.some((w) => { const m = /^(\d{1,2})[-/.](\d{1,2})[-/.]/.exec(w.trim()); return !!m && +m[1]! > 12 && +m[2]! <= 12 }) ? 'day' : 'month'
    if (share(words.filter((w) => asDay(w, first)).length)) { c.kind = 'date'; for (const r of out) if (typeof r[i] === 'string') r[i] = asDay(r[i] as string, first) ?? r[i]!; return }
    const named = NAMES.test(c.name) && !MONEY.test(c.name) || PRIVATE.test(c.name)
    if (named || words.some((w) => /^0\d/.test(w))) { for (const r of out) if (typeof r[i] === 'number') r[i] = String(r[i]); return }
    if (share(some.length - words.length + words.filter((w) => asNumber(w) !== null).length)) { c.kind = MONEY.test(c.name) || words.some((w) => /[$€£]/.test(w)) ? 'money' : 'number'; for (const r of out) if (typeof r[i] === 'string') r[i] = asNumber(r[i] as string) ?? r[i]! }
  })
  for (const r of out) columns.forEach((c, i) => { r[i] = mask(r[i]!, c.name) })
  return { name: name.slice(0, 60) || 'Sheet', above: String(mask(above, '')), columns, rows: out, ...(hidden ? { hidden: true as const } : {}) }
}

/** Words between commas, tabs or semicolons, with quotes that may hold any of them. */
export function grid(text: string, by?: string): Cell[][] {
  const t = text.replace(/^\uFEFF/, ''), head = t.slice(0, 4000), mark = by ?? [',', '\t', ';', '|'].map((c) => [c, head.split('\n').slice(0, 10).reduce((n, l) => n + l.split(c).length - 1, 0)] as const).sort((a, b) => b[1] - a[1])[0]![0], out: Cell[][] = []; let row: Cell[] = [], cell = '', quoted = false
  const end = () => { row.push(cell === '' ? null : cell); cell = '' }
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!
    if (quoted) { if (c !== '"') cell += c; else if (t[i + 1] === '"') { cell += '"'; i++ } else quoted = false }
    else if (c === '"' && cell === '') quoted = true
    else if (c === mark) end()
    else if (c === '\n') { end(); out.push(row); row = []; if (out.length > ROWS + 50) break }
    else if (c !== '\r') cell += c
  }
  if (cell || row.length) { end(); out.push(row) }
  return out
}

const plain = (s: string) => s.replace(/&#x([\da-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(+d)).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').replace(/_x000D_/g, '')
const attr = (s: string, n: string) => { const m = new RegExp(`(?:^|\\s)(?:\\w+:)?${n}="([^"]*)"`).exec(s); return m ? plain(m[1]!) : undefined }
const words = (x: string) => [...x.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => plain(m[1]!)).join('')
const column = (ref: string) => [...ref.replace(/\d+$/, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1
function excel(bytes: Uint8Array): Page[] {
  let size = 0; const files = unzipSync(bytes, { filter: (f) => { if (!/^xl\/(workbook\.xml|sharedStrings\.xml|styles\.xml|_rels\/workbook\.xml\.rels|worksheets\/[^/]+\.xml)$/i.test(f.name)) return false; if ((size += f.originalSize) > UNPACKED) throw new Error('too large'); return true } })
  const get = (path: string) => { const k = Object.keys(files).find((f) => f.toLowerCase() === path.toLowerCase()); return k ? strFromU8(files[k]!).replace(/<(\/?)[A-Za-z]\w*:/g, '<$1') : '' }
  const book = get('xl/workbook.xml'), links = new Map([...get('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b([^>]*)>/g)].map((m) => [attr(m[1]!, 'Id'), attr(m[1]!, 'Target')?.replace(/^\/?(xl\/)?/, 'xl/')])), shared = [...get('xl/sharedStrings.xml').matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map((m) => words(m[1] ?? ''))
  // A date is only a number that is shown as one
  const styles = get('xl/styles.xml'), shown = new Map([...styles.matchAll(/<numFmt\b([^>]*)>/g)].map((m) => [attr(m[1]!, 'numFmtId'), attr(m[1]!, 'formatCode') ?? ''])), dated = [...(/<cellXfs\b[\s\S]*?<\/cellXfs>/.exec(styles)?.[0] ?? '').matchAll(/<xf\b([^>]*)>/g)].map((m) => { const id = attr(m[1]!, 'numFmtId') ?? '0', n = +id, code = shown.get(id); return code !== undefined ? /[dy]|m{3}/i.test(code.replace(/"[^"]*"|\[[^\]]*\]|\\./g, '')) : (n >= 14 && n <= 17) || n === 22 || (n >= 27 && n <= 36) || (n >= 50 && n <= 58) }), from = /date1904="(1|true)"/.test(book) ? 24_107 : 25_569
  return [...book.matchAll(/<sheet\b([^>]*)>/g)].flatMap((m) => {
    const xml = get(links.get(attr(m[1]!, 'id')) ?? ''), out: Cell[][] = []
    for (const r of xml.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const row: Cell[] = []; let next = 0
      for (const c of (r[1] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = attr(c[1]!, 'r'), at = ref ? column(ref) : next, kind = attr(c[1]!, 't') ?? 'n', body = c[2] ?? '', v = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(body)?.[1]; next = at + 1; if (at >= WIDE) continue
        while (row.length < at) row.push(null)
        row[at] = kind === 'inlineStr' ? words(body) : v === undefined || kind === 'e' ? null : kind === 's' ? shared[+v] ?? null : kind === 'str' ? plain(v) : kind === 'b' ? (v === '1' ? 'Yes' : 'No') : kind === 'd' ? v.slice(0, 10) : dated[+(attr(c[1]!, 's') ?? 0)] ? new Date((Math.floor(+v) - from) * 86_400_000).toISOString().slice(0, 10) : +v
      }
      out.push(row); if (out.length > ROWS + 50) break
    }
    const p = page(attr(m[1]!, 'name') ?? 'Sheet', out, /state="(hidden|veryHidden)"/.test(m[1]!)); return p ? [p] : []
  })
}
/** What a bank hands out for Quicken and QuickBooks. */
function bank(t: string): Page[] {
  const one = (x: string, n: string) => plain(new RegExp(`<${n}>([^<\\r\\n]*)`, 'i').exec(x)?.[1]?.trim() ?? ''), date = (s: string) => (/^\d{8}/.test(s) ? day(+s.slice(0, 4), +s.slice(4, 6), +s.slice(6, 8)) : null), rows: Cell[][] = [], about: string[] = []
  for (const s of t.split(/<(?:CC)?STMTRS>/i).slice(1)) {
    const end = one(s, 'ACCTID').replace(/\W/g, '').slice(-4), name = `${one(s, 'ACCTTYPE').toLowerCase().replace(/^./, (c) => c.toUpperCase()) || 'Card'} ending ${end || 'unknown'}`, left = /<LEDGERBAL>([\s\S]*)/i.exec(s)?.[1]
    if (left) about.push(`${name}: balance ${one(left, 'BALAMT')} on ${date(one(left, 'DTASOF')) ?? 'an unknown day'}`)
    for (const x of s.split(/<STMTTRN>/i).slice(1)) rows.push([date(one(x, 'DTPOSTED')), one(x, 'NAME') || one(x, 'PAYEE') || null, one(x, 'MEMO') || null, Number(one(x, 'TRNAMT').replace(/,/g, '')) || 0, name, one(x, 'CHECKNUM') || null])
  }
  const p = page('Transactions', [['Date', 'Description', 'Memo', 'Amount', 'Account', 'Check number'], ...rows]); if (!p || !rows.length) return []
  return [{ ...p, above: about.join('. ') }]
}
function quicken(t: string): Page[] {
  const rows: Cell[][] = []; let account = '', kind = ''
  for (const part of t.split(/^\^\s*$/m)) {
    const lines = part.split(/\r?\n/).filter(Boolean); for (const l of lines) if (l.startsWith('!')) kind = l.slice(1).trim().toLowerCase()
    const f = (c: string) => lines.find((l) => l.startsWith(c) && !l.startsWith('!'))?.slice(1).trim() ?? ''
    if (kind === 'account') { if (f('N')) account = f('N') } else if (kind.startsWith('type:') && f('D')) rows.push([asDay(f('D').replace(/\s+/g, '')), f('P') || null, f('M') || null, f('L') || null, asNumber(f('T') || f('U')), account || null, f('N') || null])
  }
  const p = page('Transactions', [['Date', 'Payee', 'Memo', 'Category', 'Amount', 'Account', 'Check number'], ...rows]); return p && rows.length ? [p] : []
}
/** QuickBooks Desktop's own lists and entries. Each kind of line has its own column names. */
function lists(t: string): Page[] {
  const heads = new Map<string, Cell[]>(), rows = new Map<string, Cell[][]>(), NAME: Record<string, string> = { TRNS: 'Entries', SPL: 'Entry lines', CUST: 'Customers', VEND: 'Vendors', ACCNT: 'Accounts', INVITEM: 'Items', EMP: 'Employees' }
  for (const r of grid(t, '\t')) { const k = String(r[0] ?? ''); if (k.startsWith('!')) heads.set(k.slice(1), r.slice(1)); else if (heads.has(k)) rows.set(k, [...(rows.get(k) ?? []), r.slice(1)]) }
  return [...rows].flatMap(([k, r]) => { const p = page(NAME[k] ?? k, [heads.get(k)!, ...r]); return p ? [p] : [] })
}

const text = (b: Uint8Array) => { if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b); try { return new TextDecoder('utf-8', { fatal: true }).decode(b) } catch { return new TextDecoder('windows-1252').decode(b) } }
export function readTable(name: string, kind: string, bytes: Uint8Array): Table {
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) throw new Error(`${name} is from an older Excel, or has a password. Open it, choose Save As, pick Excel Workbook (.xlsx) without a password, and add that.`)
  let pages: Page[]
  try { pages = kind === '.xlsx' || kind === '.xlsm' ? excel(bytes) : ['.ofx', '.qfx', '.qbo'].includes(kind) ? bank(text(bytes)) : kind === '.qif' ? quicken(text(bytes)) : kind === '.iif' ? lists(text(bytes)) : [page('Rows', grid(text(bytes), kind === '.tsv' ? '\t' : undefined))].filter((p) => p !== null) }
  catch (e) { throw new Error(/too large/.test((e as Error).message) ? `${name} is too large to open here. Save the part you need as its own file.` : `${name} could not be read. It may be damaged.`) }
  if (!pages.some((p) => p.rows.length)) throw new Error(`There are no rows to read in ${name}`)
  return { pages }
}

type What = 'ledger' | 'invoices' | 'customers' | 'orders' | 'payroll' | 'stock' | 'report' | 'other'
/** What a sheet seems to hold, judged by its column names. */
export function holds(p: Page): What {
  const n = p.columns.map((c) => c.name.toLowerCase()), has = (r: RegExp) => n.some((x) => r.test(x)), money = p.columns.some((c) => c.kind === 'money' || c.kind === 'number'), dates = p.columns.some((c) => c.kind === 'date')
  if (has(/net pay|gross pay|hours worked|overtime|withhold|wages?$|pay ?(date|period|rate)/) || (has(/employee/) && has(/hours|pay|salary/))) return 'payroll'
  if (has(/on hand|reorder|in stock|qty available|stock level|quantity on|units? in/) || (has(/sku|item|part/) && has(/quantity|qty/) && has(/cost|price/) && !dates)) return 'stock'
  if (has(/tracking|postage|carrier|ship(ped|ping|ment)|order ?(id|no|number|#|date|total)|\border\b/)) return 'orders'
  if (has(/invoice|inv ?#|due date|open balance|amount due|days? (late|overdue)/)) return 'invoices'
  if (money && dates && has(/amount|debit|credit|deposit|withdraw|balance|paid|payment|total|income|expense|spent|received/)) return 'ledger'
  if (has(/e-?mail|phone|mobile/) && has(/name|customer|client|company|contact/)) return 'customers'
  if (p.columns.filter((c) => c.kind === 'money' || c.kind === 'number').length >= 2 && p.rows.length < 400 && p.rows.some(summing)) return 'report'
  return 'other'
}
const SAYS: Record<What, string> = { ledger: 'money in and out', invoices: 'invoices', customers: 'customers and contacts', orders: 'orders and shipping', payroll: 'payroll', stock: 'stock', report: 'a finished report', other: 'a list' }
const OFFERS: Record<What, (f: string) => Offer[]> = {
  ledger: (f) => [
    { title: 'A monthly profit and loss', why: 'What came in, what went out, and what was left, side by side.', ask: `Turn ${f} into a monthly profit and loss I can open as a spreadsheet. Group what came in and what went out by category, put the months side by side, and tell me the three things that stand out. Ask me before you guess at a category.` },
    { title: 'A clean file for a new bank or accounting app', why: 'The same entries, tidied so another program can load them.', ask: `Make a clean copy of ${f} that I can load into a new bank or accounting app: one row for each entry, with date, description, category, money in and money out. Ask me which app it is for, take out entries that appear twice, and list anything you had to leave out.` },
    { title: 'Bills that come back every month', why: 'What you pay for again and again, and what you could stop.', ask: `Find everything in ${f} that is paid again and again. List who it is paid to, how much, how often, when it was last paid, and what it adds up to in a year. Point out any that went up or look forgotten.` },
    { title: 'A budget for the next 12 months', why: 'Built from what really happened, so you can see lean months coming.', ask: `Use ${f} to draft a budget for the next 12 months as a spreadsheet. Start from what really came in and went out in each month, show the lean months, and say plainly which numbers are guesses.` }],
  invoices: (f) => [
    { title: 'Who owes you, oldest first', why: 'Every open invoice, and which to chase today.', ask: `Use ${f} to list who still owes money, oldest first, with the amount and how late it is. Then draft a short, friendly reminder for the three that matter most.` },
    { title: 'Your best customers', why: 'Who brings in the most, and who has gone quiet.', ask: `Use ${f} to show which customers brought in the most in each year, and which good ones have not been billed in the last six months.` }],
  customers: (f) => [
    { title: 'One tidy customer list', why: 'Doubles joined, gaps marked, ready to use.', ask: `Turn ${f} into one tidy customer list I can open as a spreadsheet. Join entries that are the same customer, mark what is missing, and list any you were not sure about.` },
    { title: 'Customers worth a call', why: 'A first note to introduce yourself, and who should get it.', ask: `Use ${f} to pick the customers I should get in touch with first and say why. Then draft a short, warm note that introduces me. Ask me what you need to know.` }],
  orders: (f) => [
    { title: 'What shipping really costs you', why: 'By month and by carrier, with the orders that cost too much.', ask: `Use ${f} to show what shipping costs by month and by carrier or service, and which orders cost the most to send. Say what is missing if the file does not hold the cost.` },
    { title: 'What sells, and when', why: 'Your best sellers and your busy weeks.', ask: `Use ${f} to show what sells best, how it changes through the year, and which weeks are busiest. Make one chart, and tell me what to have ready for the next busy stretch.` }],
  payroll: (f) => [
    { title: 'What payroll costs each month', why: 'Totals by month, with paydays ahead.', ask: `Use ${f} to show what payroll costs each month in total, and make a calendar of the next paydays. Leave out what any one person earns unless I ask.` },
    { title: 'Payroll dates and duties', why: 'What has to happen before each payday, and who does it.', ask: `Use ${f} to draft a checklist of what has to happen before each payday. Mark anything to confirm with our accountant, and leave out what any one person earns.` }],
  stock: (f) => [
    { title: 'What to reorder', why: 'What is running low, and what is only taking up space.', ask: `Use ${f} to make a reorder list: what is running low, how much to order, and from whom if it says. Then list what has barely moved.` },
    { title: 'What your stock is worth', why: 'The value on the shelf, by kind.', ask: `Use ${f} to show what the stock is worth, by kind, and where most of the money sits. Say plainly what is missing.` }],
  report: (f) => [
    { title: 'This report in plain words', why: 'What it says, and what to ask your accountant.', ask: `Explain ${f} to me in plain words: what it says about the business, what changed, and the questions I should ask our accountant.` },
    { title: 'A chart of how things are going', why: 'The numbers that matter, at a glance.', ask: `Make one or two simple charts from ${f} that show how the business is going, and say in two sentences what they show.` }],
  other: (f) => [
    { title: 'What this holds, in plain words', why: 'A short tour of the file, and what it could be used for.', ask: `Look through ${f} and tell me in plain words what it holds, what looks out of date or missing, and the two most useful things we could make from it.` },
    { title: 'A tidy version', why: 'The same facts, cleaned up and easy to read.', ask: `Make a tidy version of ${f} that I can open as a spreadsheet: clear column names, doubles joined, dates and amounts written one way. List what you changed.` }]
}
/** For papers without rows. */
export const papers = (name: string): Offer[] => [
  { title: 'The dates and promises in it', why: 'What is due, who owes what, and when.', ask: `Go through "${name}" and list every date, deadline, amount and promise in it, with who it binds. Put the most urgent first.` },
  { title: 'A file the whole company can use', why: 'Its facts, kept where everyone can find them.', ask: `Turn "${name}" into a file for our Knowledge Base. Keep its facts exact, name the original as the source, and ask me about anything unclear.` },
  { title: 'What it says, in plain words', why: 'The short version, and what to ask about.', ask: `Explain "${name}" to me in plain words, and list what I should ask our accountant or lawyer about.` }]

const nice = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }), many = (n: number, one: string) => `${n.toLocaleString('en-US')} ${one}${n === 1 ? '' : one === 'entry' ? '' : 's'}`.replace(/ entry$/, n === 1 ? ' entry' : ' entries')
const reach = (p: Page): [string, string] | null => { let lo = '', hi = ''; p.columns.forEach((c, i) => { if (c.kind === 'date') for (const r of p.rows) { const v = r[i]; if (typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v)) { if (!lo || v < lo) lo = v; if (v > hi) hi = v } } }); return lo ? [lo, hi] : null }
/** What the person is told about their file, and what could be made of it. */
export function look(t: Table, name: string): { about: string; offers: Offer[] } {
  const full = t.pages.filter((p) => p.rows.length), kinds = [...new Set([...full].sort((a, b) => b.rows.length - a.rows.length).map(holds))], best = kinds.filter((k) => k !== 'other'), use = best.length ? best : ['other' as const], n = full.reduce((x, p) => x + p.rows.length, 0), spans = full.map(reach).filter((r) => r !== null), lo = spans.map((s) => s[0]).sort()[0], hi = spans.map((s) => s[1]).sort().at(-1)
  const about = `This looks like ${use.slice(0, 2).map((k) => SAYS[k]).join(', and ')}. ${full.length > 1 ? `${many(full.length, 'sheet')}, ` : ''}${many(n, 'entry')}${lo && hi ? `, ${nice(lo) === nice(hi) ? nice(lo) : `${nice(lo)} to ${nice(hi)}`}` : ''}.`
  // The best of each kind first, so a file with several kinds shows its range
  const all = use.map((k) => OFFERS[k](`"${name}"`)), offers: Offer[] = []; for (let i = 0; i < 4; i++) for (const o of all) if (o[i] && offers.length < 4) offers.push(o[i]!)
  return { about, offers }
}

const round = (n: number) => Math.round(n * 100) / 100, quote = (c: Cell) => { const s = c === null ? '' : String(c); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
const csv = (cols: Column[], rows: Cell[][]) => [cols.map((c) => quote(c.name)).join(','), ...rows.map((r) => r.map(quote).join(','))].join('\n')
/** What the assistant is given: the shape of every sheet and its true totals, and all of it when it is short. */
export function summary(t: Table, most = 40_000): string {
  const parts = t.pages.map((p) => {
    const sums = p.rows.filter((r) => !summing(r)), facts = p.columns.map((c, i) => {
      const v = sums.map((r) => r[i]!).filter((x) => x !== null)
      if (c.kind === 'date') { const d = (v as string[]).filter((x) => /^\d{4}-/.test(x)).sort(); return `${c.name} (date): ${d[0] ?? 'none'} to ${d.at(-1) ?? 'none'}` }
      if (c.kind !== 'text') { const x = v.filter((y): y is number => typeof y === 'number'); return `${c.name} (${c.kind}): adds up to ${round(x.reduce((a, b) => a + b, 0))}, from ${round(x.reduce((a, b) => Math.min(a, b), Infinity))} to ${round(x.reduce((a, b) => Math.max(a, b), -Infinity))}` }
      const count = new Map<string, number>(); for (const x of v) count.set(String(x), (count.get(String(x)) ?? 0) + 1)
      return `${c.name} (text): ${count.size} different${count.size && count.size <= 40 ? `, such as ${[...count].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => `${k.slice(0, 40)} (${n})`).join('; ')}` : ''}`
    })
    return { p, says: `Sheet "${p.name}"${p.hidden ? ', hidden in the original' : ''}: ${p.rows.length} rows.${p.above ? ` Above the columns: ${p.above}.` : ''}${sums.length < p.rows.length ? ` ${p.rows.length - sums.length} of them are totals, left out of the sums below.` : ''}\n${facts.map((f) => `- ${f}`).join('\n')}` }
  }), whole = parts.map(({ p }) => csv(p.columns, p.rows)), all = whole.reduce((n, x) => n + x.length, 0) <= most
  return parts.map((x, i) => `${x.says}\n${all ? 'All rows' : 'The first rows'}:\n${all ? whole[i] : csv(x.p.columns, x.p.rows.slice(0, 12)).slice(0, 4000)}`).join('\n\n') + (all ? '' : '\n\nThis file is long. Use read_table to find rows and to add things up. Never add up by hand, and never call a total complete unless read_table gave it.')
}

export type Query = { sheet?: string; where?: { column: string; is?: string; contains?: string; from?: string; to?: string }[]; group_by?: string; period?: 'month' | 'year'; sum?: string[]; columns?: string[]; sort?: string; start?: number; count?: number }
/** Rows that match, or sums of them. */
export function query(t: Table, q: Query): string {
  const p = q.sheet ? t.pages.find((x) => x.name.toLowerCase() === q.sheet!.toLowerCase()) : t.pages.length === 1 ? t.pages[0] : undefined; if (!p) throw new Error(`Name one of these sheets: ${t.pages.map((x) => x.name).join(', ')}`)
  const at = (n: string) => { const i = p.columns.findIndex((c) => c.name.toLowerCase() === n.trim().toLowerCase()); if (i < 0) throw new Error(`There is no column "${n}". The columns are: ${p.columns.map((c) => c.name).join(', ')}`); return i }
  const tests = (q.where ?? []).map((w) => { const i = at(w.column), num = p.columns[i]!.kind === 'money' || p.columns[i]!.kind === 'number'; const bound = (b: string) => { if (!num) return b; const n = asNumber(b); if (n === null) throw new Error(`"${b}" is not a number`); return n }, lo = w.from === undefined ? undefined : bound(w.from), hi = w.to === undefined ? undefined : bound(w.to)
    return (r: Cell[]) => { const v = r[i]!, s = v === null ? '' : String(v).toLowerCase(); return (w.is === undefined || (num ? v === asNumber(w.is) : s === w.is.toLowerCase())) && (w.contains === undefined || s.includes(w.contains.toLowerCase())) && (lo === undefined || (v !== null && v >= lo)) && (hi === undefined || (v !== null && (v <= hi || (typeof hi === 'string' && s.startsWith(hi.toLowerCase()))))) } })
  const found = p.rows.filter((r) => tests.every((x) => x(r)))
  if (q.sum?.length || q.group_by) {
    const real = found.filter((r) => !summing(r)), g = q.group_by ? at(q.group_by) : -1, sums = (q.sum ?? []).map(at), out = new Map<string, number[]>()
    for (const i of sums) if (p.columns[i]!.kind === 'text' || p.columns[i]!.kind === 'date') throw new Error(`"${p.columns[i]!.name}" does not hold numbers`)
    for (const r of real) { const v = g < 0 ? 'All' : String(r[g] ?? '(empty)'), k = q.period && /^\d{4}-\d\d-\d\d$/.test(v) ? v.slice(0, q.period === 'year' ? 4 : 7) : v, a = out.get(k) ?? [0, ...sums.map(() => 0)]; a[0]!++; sums.forEach((i, n) => { const x = r[i]; if (typeof x === 'number') a[n + 1]! += x }); out.set(k, a) }
    const rows = [...out].sort((a, b) => (q.period || !sums.length ? a[0].localeCompare(b[0]) : Math.abs(b[1][1]!) - Math.abs(a[1][1]!))), shown = rows.slice(0, 400)
    return `${real.length} rows added up${found.length > real.length ? `, without ${found.length - real.length} rows that were totals already` : ''}.${rows.length > shown.length ? ` ${rows.length} groups. Only the largest ${shown.length} are here.` : ''}\n${[g < 0 ? 'Rows' : p.columns[g]!.name, 'Count', ...sums.map((i) => p.columns[i]!.name)].map(quote).join(',')}\n${shown.map(([k, a]) => [k, ...a.map(round)].map(quote).join(',')).join('\n')}`
  }
  const by = q.sort ? at(q.sort.replace(/^-/, '')) : -1, sorted = by < 0 ? found : [...found].sort((a, b) => { const x = a[by]!, y = b[by]!; return (x === null ? 1 : y === null ? -1 : x < y ? -1 : x > y ? 1 : 0) * (q.sort!.startsWith('-') ? -1 : 1) })
  const from = Math.max(0, q.start ?? 0), n = Math.min(300, Math.max(1, q.count ?? 100)), cols = q.columns?.length ? q.columns.map(at) : p.columns.map((_, i) => i), rows = sorted.slice(from, from + n)
  return `${found.length} rows match. These are ${rows.length ? `${from + 1} to ${from + rows.length}` : 'none'}.\n${csv(cols.map((i) => p.columns[i]!), rows.map((r) => cols.map((i) => r[i]!)))}`
}
