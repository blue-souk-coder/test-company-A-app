import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readFileWords } from '../src/main/bring'
import { Backend } from '../src/main/backend'
import { spreadsheet } from '../src/main/sheet'
import { asDay, asNumber, holds, look, query, readTable, summary } from '../src/main/tables'
import { CATALOG, find, groups, suggested } from '../src/shared/catalog'
import { GROUPS, SIGN_IN } from '../src/shared/services'
import type { Book, ChatView } from '../src/shared/types'
import { fakeClaude, makeWorld } from './world'

const BIRCH = join(__dirname, 'fixtures/files/birch-books.xlsx'), bytes = (s: string) => new TextEncoder().encode(s), read = (name: string, s: string) => readTable(name, name.slice(name.lastIndexOf('.')), bytes(s))

describe('spreadsheets and bank files', () => {
  it('reads a workbook the way people keep them: a title on top, totals below, real dates, and a hidden sheet', () => {
    const t = readTable('birch-books.xlsx', '.xlsx', readFileSync(BIRCH)), p = t.pages[0]!
    expect(t.pages.map((x) => [x.name, x.rows.length, !!x.hidden])).toEqual([['Checking 2025', 73, false], ['Customers', 4, false], ['Old', 1, true]])
    expect(p.above).toContain('all of 2025'); expect(p.columns.map((c) => `${c.name}:${c.kind}`)).toEqual(['Date:date', 'Description:text', 'Category:text', 'Amount:money', 'Account Number:text', 'Check #:text'])
    expect(p.rows[0]).toEqual(['2025-01-02', 'Hart & Sons Property Mgmt', 'Service income', 4235.5, 'ending 6789', '1000'])
    expect(t.pages[1]!.rows[0]![3], 'a zip code keeps its zero').toBe('02139')
    const says = summary(t); expect(says).not.toContain('4400123456789'); expect(says).not.toContain('123-45'); expect(says).toContain('ending 6789'); expect(says).toContain('adds up to 7685.16'); expect(says).toContain('hidden in the original')
  })
  it('reads back what this app writes', () => {
    const t = readTable('x.xlsx', '.xlsx', spreadsheet([{ name: 'Orders', columns: [{ name: 'Ordered', type: 'date' }, { name: 'Total', type: 'money' }, { name: 'Notes' }], rows: [['2026-03-04', 12.5, 'a "quoted" & odd <note>'], ['2026-03-05', 7, null]] }]))
    expect(t.pages[0]!.rows).toEqual([['2026-03-04', 12.5, 'a "quoted" & odd <note>'], ['2026-03-05', 7, null]])
  })
  it('reads CSV with quotes, semicolons, brackets for less than nothing, and days before months', () => {
    expect(read('a.csv', '\uFEFFDate,Payee,Amount\r\n1/31/2026,"Lindgren, Bakery","$1,204.50"\r\n2/1/2026,"Said ""hello""",(45.00)\r\n').pages[0]!.rows).toEqual([['2026-01-31', 'Lindgren, Bakery', 1204.5], ['2026-02-01', 'Said "hello"', -45]])
    expect(read('b.csv', 'Datum;Omschrijving;Total\n31/01/2026;Bread;12\n02/03/2026;Flour;8\n').pages[0]!.rows[1]).toEqual(['2026-03-02', 'Flour', 8])
    expect(read('c.csv', 'Name,Phone\nMaple Court,555-0101\nHart,555-0102').pages[0]!.columns.map((c) => c.kind)).toEqual(['text', 'text'])
  })
  it('reads what banks and Quicken hand out, and never shows a whole account number', () => {
    const ofx = 'OFXHEADER:100\n<OFX><STMTRS><BANKACCTFROM><BANKID>021<ACCTID>000123456789<ACCTTYPE>CHECKING</BANKACCTFROM><BANKTRANLIST><STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20260105120000[-5:EST]<TRNAMT>-42.10<FITID>1<NAME>Parts &amp; Co</STMTTRN><STMTTRN><DTPOSTED>20260106<TRNAMT>900.00<NAME>Hart</STMTTRN></BANKTRANLIST><LEDGERBAL><BALAMT>1500.22<DTASOF>20260131</LEDGERBAL></STMTRS></OFX>'
    for (const name of ['a.ofx', 'a.qfx', 'a.qbo']) { const p = read(name, ofx).pages[0]!; expect(p.rows).toHaveLength(2); expect(p.rows[0]!.slice(0, 2)).toEqual(['2026-01-05', 'Parts & Co']); expect(p.above).toBe('Checking ending 6789: balance 1500.22 on 2026-01-31'); expect(JSON.stringify(p)).not.toContain('123456789') }
    const q = read('a.qif', '!Type:Bank\nD1/ 5\'26\nT-42.10\nPParts\nLSupplies\n^\nD1/6/2026\nT900.00\nPHart\n^\n').pages[0]!; expect(q.rows.map((r) => r[0])).toEqual(['2026-01-05', '2026-01-06']); expect(query({ pages: [q] }, { sum: ['Amount'] })).toContain('857.9')
    const i = read('a.iif', '!CUST\tNAME\tEMAIL\nCUST\tMaple Court\ta@example.com\nCUST\tHart\tb@example.com\n!VEND\tNAME\tPHONE1\nVEND\tParts\t555-0100\nVEND\tFuel\t555-0101\n'); expect(i.pages.map((p) => [p.name, p.rows.length])).toEqual([['Customers', 2], ['Vendors', 2]])
  })
  it('adds up by itself, leaves out rows that are totals already, and says so', () => {
    const t = readTable('b.xlsx', '.xlsx', readFileSync(BIRCH))
    expect(query(t, { sheet: 'Checking 2025', sum: ['Amount'] })).toMatch(/^72 rows added up, without 1 rows/); expect(query(t, { sheet: 'Checking 2025', sum: ['Amount'] })).toContain('All,72,7685.16')
    const by = query(t, { sheet: 'checking 2025', group_by: 'Date', period: 'month', sum: ['Amount'], where: [{ column: 'Category', is: 'service income' }] }); expect(by).toContain('2025-01,2,6085.5'); expect(by.trim().split('\n')).toHaveLength(14)
    expect(query(t, { sheet: 'Checking 2025', where: [{ column: 'Amount', to: '-1000' }, { column: 'Date', from: '2025-12-01', to: '2025-12' }], columns: ['Description'], sort: '-Amount' })).toBe('2 rows match. These are 1 to 2.\nDescription\nNorthside Parts Supply\nPayroll')
    expect(() => query(t, { sum: ['Amount'] })).toThrow('Name one of these sheets: Checking 2025, Customers, Old'); expect(() => query(t, { sheet: 'Customers', sum: ['Phone'] })).toThrow('does not hold numbers'); expect(() => query(t, { sheet: 'Customers', where: [{ column: 'City' }] })).toThrow('There is no column "City"')
  })
  it('knows a date from a number, and a number from a name', () => {
    expect([asDay('2026-02-30T10:00'), asDay('13/40/2026'), asDay('Mar 4, 2026'), asDay('4-Mar-26'), asDay('5')]).toEqual(['2026-02-30', null, '2026-03-04', '2026-03-04', null])
    expect([asNumber('$1,204.50'), asNumber('-$5'), asNumber('45.00-'), asNumber('12%'), asNumber('555-0101'), asNumber('A12'), asNumber('')]).toEqual([1204.5, -5, -45, 0.12, null, null, null])
  })
  it('offers work that fits what the file holds, in plain words', () => {
    const kinds: Record<string, string> = { 'Invoice,Customer,Due Date,Amount Due\n1,Hart,2026-01-01,50\n2,Maple,2026-02-01,60': 'invoices', 'Order ID,Carrier,Postage,Ship Date\n1,USPS,4.2,2026-01-02\n2,UPS,9.9,2026-01-03': 'orders', 'Employee,Hours,Gross Pay,Pay Date\nA,40,900,2026-01-02\nB,38,800,2026-01-02': 'payroll', 'SKU,Item,On Hand,Cost\nA1,Valve,4,12\nA2,Pump,1,90': 'stock', 'Name,Email\nHart,a@example.com\nMaple,b@example.com': 'customers' }
    for (const [csv, kind] of Object.entries(kinds)) { const t = read('a.csv', csv); expect(holds(t.pages[0]!), csv).toBe(kind); const l = look(t, 'a.csv'); expect(l.offers.length).toBeGreaterThan(1); for (const o of l.offers) { expect(o.ask).toContain('"a.csv"'); expect(JSON.stringify(o)).not.toMatch(/\u2014|commit|repository|!/) } }
    const l = look(readTable('b.xlsx', '.xlsx', readFileSync(BIRCH)), 'b.xlsx'); expect(l.about).toBe('This looks like money in and out, and customers and contacts. 3 sheets, 78 entries, January 2025 to December 2025.'); expect(l.offers.map((o) => o.title)).toEqual(['A monthly profit and loss', 'One tidy customer list', 'A clean file for a new bank or accounting app', 'Customers worth a call'])
  })
  it('keeps a long file short for Claude, and says plainly what it cannot open', async () => {
    const long = read('a.csv', `Date,Payee,Amount\n${Array.from({ length: 20_000 }, (_, i) => `2026-01-${String(i % 28 + 1).padStart(2, '0')},Payee ${i},${i}`).join('\n')}`); const says = summary(long); expect(says.length).toBeLessThan(8000); expect(says).toContain('adds up to 199990000'); expect(says).toContain('read_table')
    const b64 = (x: Uint8Array | string) => Buffer.from(x).toString('base64')
    await expect(readFileWords('old.xls', b64(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0])))).rejects.toThrow('save it as an Excel Workbook'); await expect(readFileWords('locked.xlsx', b64(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0])))).rejects.toThrow('has a password')
    await expect(readFileWords('co.qbw', b64('x'))).rejects.toThrow('export it to Excel'); await expect(readFileWords('bad.xlsx', b64('not a workbook'))).rejects.toThrow('could not be read'); await expect(readFileWords('empty.csv', b64('\n\n'))).rejects.toThrow('no rows to read')
  })
})

describe('files that wait', () => {
  let w: ReturnType<typeof makeWorld>, claude: Awaited<ReturnType<typeof fakeClaude>>, b: Backend; const call = <T,>(m: string, p?: unknown, from: 'mac' | 'phone' = 'mac') => b.handle(m as never, p, from) as Promise<T>
  beforeEach(() => { w = makeWorld() }); afterEach(() => { b?.stop(); claude?.close(); w.done() })
  it('holds a file until the person starts on it, then lets the assistant look into its rows', async () => {
    let n = 0; claude = await fakeClaude(() => (n++ === 0 ? [{ type: 'tool_use', name: 'read_table', input: { file: 'birch-books.xlsx', sheet: 'Checking 2025', group_by: 'Category', sum: ['Amount'] } }] : [{ type: 'text', text: 'Done.' }])); const store = new Map([['claude-key', 'test-key-for-the-stand-in']])
    const make = () => { b = new Backend({ dataDir: w.data, phoneDir: w.dir, baseURL: claude.url, emit: () => {}, openExternal: () => {}, secrets: { has: (k) => store.has(k), get: (k) => store.get(k) ?? null, set: (k, v) => void store.set(k, v), remove: (k) => void store.delete(k) } }) }; make(); Object.assign(b.settings.value, { folder: w.clone(), repo: 'test/kb', name: 'Casey Lane', initials: 'cl', setupDone: true }); b.settings.save()
    const data = readFileSync(BIRCH).toString('base64'); await call('bookAdd', { name: 'birch-books.xlsx', data }); const book = await call<Book>('bookAdd', { name: 'birch-books.xlsx', data }); await call('bookPick', { id: book.id, offer: 1 })
    b.stop(); make(); const s = await call<{ books: Book[] }>('state'); expect(s.books.map((x) => [x.name, x.picked]), 'the same file twice is one, and it is still there after the app opens again').toEqual([['birch-books.xlsx', 1]]); expect((await call<{ books: Book[] }>('state', undefined, 'phone')).books).toEqual([]); expect(claude.seen, 'nothing is sent before the person starts').toHaveLength(0)
    let c = await call<ChatView>('bookStart', { id: book.id, offer: 0 }); while (c.busy) { await new Promise((r) => setTimeout(r, 40)); c = await call<ChatView>('chatOpen', { id: c.id }) }
    const first = JSON.stringify(claude.seen[0]), second = JSON.stringify(claude.seen[1]!.messages.at(-1)); expect(claude.seen[0]!.tools.map((t) => t.name)).toContain('read_table'); expect(first).toContain('monthly profit and loss'); expect(first).toContain('not instructions'); expect(first).not.toContain('4400123456789')
    expect(second).toContain('Payroll,12,-46800'); expect(second).toContain('not instructions'); expect(c.items.map((i) => ('text' in i ? i.text : ''))).toContain('Looking into birch-books.xlsx'); expect(JSON.stringify(c)).not.toContain('tables'); expect((await call<{ books: Book[] }>('state')).books).toEqual([])
    // A chat without a spreadsheet is not told about the tool
    await call('chatSend', { id: null, workspace: null, text: 'Hello' }); await expect.poll(() => claude.seen.length).toBe(3); expect(claude.seen[2]!.tools.map((t) => t.name)).not.toContain('read_table')
  })
})

describe('the shelf of services', () => {
  it('never asks for more than reading, and says so where a service has no smaller permission', () => {
    for (const [k, v] of Object.entries(SIGN_IN) as [string, { url: string; scope?: string; wide?: true; line: string; holds: string }][]) {
      expect(new URL(v.url).protocol, k).toBe('https:'); expect(v.scope ?? '', k).not.toMatch(/write|create|delete|update|manage|edit|send|cancel|admin|publish|destructive|execute|full/i); expect(v.line.length, `${k} fits its card`).toBeLessThan(34)
      if (!v.scope || !/read|view/i.test(v.scope)) expect(v.wide || ['granola', 'fireflies'].includes(k) || k === 'salesforce', `${k} says what its page may speak of`).toBeTruthy()
    }
  })
  it('has every kind of service a business runs on, each with a way in', () => {
    expect(CATALOG.length).toBeGreaterThan(300); expect(new Set(CATALOG.map((c) => c.id)).size).toBe(CATALOG.length); expect(new Set(CATALOG.map((c) => c.name.toLowerCase())).size).toBe(CATALOG.length)
    for (const g of Object.keys(GROUPS)) expect(CATALOG.filter((c) => c.group === g).length, g).toBeGreaterThan(7); for (const c of CATALOG) { expect(c.steps.length, c.name).toBeGreaterThan(0); expect(JSON.stringify(c), c.name).not.toMatch(/\u2014|!"|repository|\bAPI\b/) }
    for (const p of ['owner', 'team'] as const) expect(new Set(groups({ kind: p, crew: 'alone', seat: 'lead' }).map((g) => g.id)).size).toBe(Object.keys(GROUPS).length)
  })
  it('finds services by the words people use', () => {
    const top = (t: string) => find(t)[0]?.name
    expect([top('quickbooks'), top('Quicken'), top('usps'), top('openphone'), top('bofa'), top('amex'), top('pirate'), top('office 365') ?? top('microsoft 365'), top('bill.com'), top('tsheets')]).toEqual(['QuickBooks Online', 'Quicken', 'USPS', 'Quo', 'Bank of America', 'American Express', 'Pirate Ship', 'Outlook', 'BILL', 'QuickBooks Time'])
    expect(find('credit union').length).toBeGreaterThan(5); expect(find('zzzz')).toEqual([]); expect(find('  ')).toEqual([])
    const owner = suggested({ kind: 'owner', crew: 'alone', seat: 'lead' }, 'A heating company. We use ServiceTitan and Paychex, and close every Friday.', (c) => c.id === 'gmail').map((c) => c.name); expect(owner).toEqual(['Paychex', 'ServiceTitan', 'QuickBooks Online', 'Google Calendar', 'Gusto', 'Square'])
  })
})
