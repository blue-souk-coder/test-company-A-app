import { strFromU8, unzipSync } from 'fflate'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { make, MakeInput, printed, type Studio } from '../src/main/make'
import { readChart, say, ticks } from '../src/shared/chart'
import { solve } from '../src/main/sheet'
import { BODY, SHEETS } from './paper'

const DOT = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
let laid = ''
const studio: Studio = { pdf: async (h) => { laid = h; return new Uint8Array([1]) }, picture: async (_h, width) => ({ png: DOT, width, height: 300 }) }
const inside = (b: Uint8Array) => Object.fromEntries(Object.entries(unzipSync(b)).map(([k, v]) => [k, /\.(xml|rels)$/.test(k) ? strFromU8(v) : '']))
const keep = (name: string, b: Uint8Array) => { if (process.env.MADE) { mkdirSync(process.env.MADE, { recursive: true }); writeFileSync(join(process.env.MADE, name), b) } }

it('reads a chart, forgives small slips and refuses what cannot be drawn', () => {
  const c = readChart('{"kind":"columns","labels":["Jan",2],"series":[{"name":"In","values":["$1,200",null,5]}],"unit":"$"}')!
  expect(c.labels).toEqual(['Jan', '2']); expect(c.series[0]!.values).toEqual([1200, null])
  for (const bad of ['', '{"kind":"columns"', '[]', '{"kind":"pie3d","labels":["a"]}', '{"kind":"line","labels":[],"series":[]}', '{"kind":"bars","labels":["a"],"series":[{"values":["n/a"]}]}', '{"kind":"share","labels":["a"],"series":[{"values":[0]}]}', '{"kind":"numbers","items":[]}']) expect(readChart(bad)).toBeNull()
  const s = readChart({ kind: 'share', labels: [...'abcdefgh'], series: [{ name: 'x', values: [1, 2, 3, 4, 5, 6, 7, 8] }] })!
  expect(s.labels).toEqual(['h', 'g', 'f', 'e', 'd', 'Everything else']); expect(s.series[0]!.values.at(-1)).toBe(6)
})
it('puts zero and clean numbers on the side', () => {
  expect(ticks(0, 43_000)).toEqual([0, 20_000, 40_000, 60_000]); expect(ticks(-30, 70)).toEqual([-50, -25, 0, 25, 50, 75]); expect(ticks(0, 0)).toContain(0)
  expect(say(-1234.5, '$')).toBe('-$1,234.50'); expect(say(12_400, '$', true)).toBe('$12.4K'); expect(say(5000, '$', 'all')).toBe('$5K'); expect(say(12, 'orders')).toBe('12 orders'); expect(say(4.5, '%')).toBe('4.5%')
})
it('lays out a PDF with the title once, the chart drawn, and nothing that can run or call out', async () => {
  await make({ kind: 'pdf', title: 'Spring <report>', body: `# Spring report\n\n${BODY}\n\n<script>alert(1)</script>\n\n![x](https://example.com/x.png)\n\n[bad](javascript:alert(1))` }, studio)
  expect(laid.match(/<h1/g)).toHaveLength(1); expect(laid).toContain('Spring &lt;report&gt;'); expect(laid.match(/<figure class="chart/g)!.length).toBeGreaterThan(2)
  expect(laid).toContain("default-src 'none'"); expect(laid).not.toMatch(/<script|<img|href="javascript|<details/)
  expect(printed({ kind: 'pdf', title: 'T', body: 'x' })).toContain('<p>x</p>')
})
it('makes a Word document with real headings, lists, tables and the chart', async () => {
  const b = await make({ kind: 'document', title: 'Spring report', body: BODY }, studio), f = inside(b); keep('spring.docx', b)
  const x = f['word/document.xml']!; expect(x).toMatch(/w:val="Title"/); expect(x).toMatch(/w:val="Heading1"|w:val="Heading2"/); expect(x).toContain('<w:tbl>'); expect(x).toContain('<w:numPr>'); expect(x).toContain('<w:drawing>'); expect(x).not.toContain('"kind"')
})
it('makes slides, one for each heading, with its charts drawn', async () => {
  const b = await make({ kind: 'slides', title: 'Spring report', body: BODY }, studio), f = inside(b); keep('spring.pptx', b)
  for (const [k, v] of Object.entries(f)) if (/^ppt\/slides\/slide/.test(k)) for (const p of v.match(/<a:p>.*?<\/a:p>/gs) ?? []) expect(p.split('<a:pPr').length).toBeLessThan(3)
  expect(Object.keys(f).filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k)).length).toBeGreaterThanOrEqual(5); expect(Object.keys(f).filter((k) => /media\/.*png$/.test(k)).length).toBeGreaterThanOrEqual(5)
})
it('makes a spreadsheet whose numbers, dates and sums are real, and whose chart follows its cells', async () => {
  const b = await make(MakeInput.parse({ kind: 'spreadsheet', title: 'Money', sheets: SHEETS }), studio), f = inside(b), x = f['xl/worksheets/sheet1.xml']!; keep('money.xlsx', b)
  expect(x).toContain('<f>SUM(B2:B5)</f><v>50200</v>'); expect(x).toContain('<f>B2-C2</f><v>1700</v>'); expect(x).toContain('<f>SUM(D2:D5)</f><v>8500</v>'); expect(x).toMatch(/s="5"><v>46\d{3}<\/v>/); expect(x).toContain('ySplit="1"')
  expect(f['xl/charts/chart1.xml']).toMatch(/<c:f>'Money in and out'!\$H\$2:\$H\$5<\/c:f>/)
  expect(f['xl/workbook.xml']!.match(/<sheet /g)).toHaveLength(2)
  // Formulas that could reach out of the file stay as words
  const bad = inside(await make({ kind: 'spreadsheet', title: 'x', sheets: [{ name: 'A', columns: [{ name: 'a' }], rows: [['=HYPERLINK("https://example.com","x")'], ['=WEBSERVICE("x")'], ["=cmd|'/c calc'!A0"], ['=SUM(A1:A2)']] }] }, studio))['xl/worksheets/sheet1.xml']!
  expect(bad.match(/<f>/g)).toHaveLength(1); expect(bad).toContain('<f>SUM(A1:A2)</f>')
})
it('works out plain formulas, and leaves the rest to the spreadsheet app', () => {
  const s = { name: 'A', columns: [{ name: 'a' }, { name: 'b' }], rows: [[2, 3], [4, '=A3*2'], ['=A4', '=B4']] }
  expect(['=A2+B2*2', '=(A2+B2)*2', '=-A2-1', '=SUM(A2:B3)', '=ROUND(AVERAGE(A2:A3)/7,2)', '=MAX(A2,B3,1)', '=10/4'].map((f) => solve(s, f))).toEqual([8, 10, -3, 17, 0.43, 8, 2.5])
  expect(['=A4', '=1/0', '=IF(A2>1,1,2)', "='B'!A2", '=A2)', '='].map((f) => solve(s, f))).toEqual([null, null, null, null, null, null])
})
it('says what is wrong, so the Chief of Staff can put it right', async () => {
  await expect(make({ kind: 'spreadsheet', title: 'x' }, studio)).rejects.toThrow(/needs sheets/); await expect(make({ kind: 'pdf', title: 'x' }, studio)).rejects.toThrow(/needs a body/)
  await expect(make({ kind: 'pdf', title: 'x', body: '```chart\n{"kind":\n```\n' }, studio)).rejects.toThrow(/could not be read/)
})
