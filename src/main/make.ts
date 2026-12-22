import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import remarkGfm from 'remark-gfm'
import remarkParse from 'remark-parse'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import Markdown from 'react-markdown'
import { unified } from 'unified'
import { z } from 'zod'
import css from '../shared/chart.css?raw'
import { readChart, type Chart } from '../shared/chart'
import { Picture } from '../shared/Picture'
import type { MadeKind } from '../shared/types'
import { spreadsheet } from './sheet'

/** The parts only the desktop can do: turning a laid-out page into a PDF or a picture. */
export type Studio = { pdf(html: string): Promise<Uint8Array>; picture(html: string, width: number): Promise<{ png: Uint8Array; width: number; height: number }> }
export const EXTENSION: Record<MadeKind, string> = { pdf: 'pdf', document: 'docx', spreadsheet: 'xlsx', slides: 'pptx' }

const cell = z.union([z.string().max(4000), z.number(), z.null()])
export const MakeInput = z.object({
  kind: z.enum(['pdf', 'document', 'spreadsheet', 'slides']), title: z.string().trim().min(2).max(120), body: z.string().max(200_000).optional(),
  sheets: z.array(z.object({ name: z.string().trim().min(1).max(60), columns: z.array(z.object({ name: z.string().max(120), type: z.enum(['text', 'number', 'money', 'percent', 'date']).optional() })).min(1).max(40), rows: z.array(z.array(cell).max(40)).max(5000), total: z.boolean().optional(), chart: z.unknown().optional() })).min(1).max(12).optional(),
  currency: z.enum(['$', '€', '£']).optional()
})
export type Make = z.infer<typeof MakeInput>
type Node = { type: string; value?: string; depth?: number; ordered?: boolean | null; start?: number | null; checked?: boolean | null; lang?: string | null; url?: string; alt?: string | null; align?: (string | null)[]; children?: Node[] }
const words = (n: Node): string => n.value ?? n.alt ?? n.children?.map(words).join('') ?? ''
const isNumber = (t: string) => /^[-+(]?[$€£]?\d[\d,.]*\s?(%|k|m|bn)?\)?$/i.test(t.trim())
/** The body in parts, with one title however the text began. */
function read(m: Make): Node[] {
  const tree = unified().use(remarkParse).use(remarkGfm).parse(m.body ?? '') as Node, all = tree.children ?? []
  return all[0]?.type === 'heading' && all[0].depth === 1 ? all.slice(1) : all
}
const chartIn = (n: Node) => (n.type === 'code' && n.lang === 'chart' ? readChart(n.value ?? '') : null)
const today = () => new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })

const PAPER = `:root { --ink:#121A29; --soft:#3C485B; --muted:#5A667A; --line:#D9DFE9; --chart-ground:#FFF } ${css}`
const HEAD = `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">`
const SHEET = `body { margin:0; color:#121A29; font:11pt/1.6 -apple-system,BlinkMacSystemFont,sans-serif; -webkit-print-color-adjust:exact } h1,h2,h3,h4 { font-family:ui-serif,'New York',Georgia,serif; font-weight:500; line-height:1.25; letter-spacing:-.01em; break-after:avoid; margin:1.5em 0 .45em } header { padding-bottom:14pt; margin-bottom:20pt; border-bottom:1px solid #D9DFE9 } header h1 { font-size:27pt; font-weight:400; margin:0 } header p { margin:6pt 0 0; color:#5A667A; font-size:10pt } h1 { font-size:20pt } h2 { font-size:16pt } h3 { font-size:12.5pt; font-weight:600 } h4 { font-size:11pt; font-weight:600 } p,ul,ol { margin:0 0 .85em; orphans:3; widows:3 } li { margin:.25em 0 } ul,ol { padding-left:1.4em } ul::marker,li::marker { color:#5A667A } a { color:#2F5D9B; text-decoration:none } blockquote { margin:0 0 1em; padding-left:12pt; border-left:2px solid #D9DFE9; color:#3C485B } pre { background:#F1F4F9; border-radius:6pt; padding:10pt; font-size:9pt; white-space:pre-wrap } code { font-family:ui-monospace,Menlo,monospace; font-size:.9em } hr { border:0; border-top:1px solid #D9DFE9; margin:18pt 0 } table { border-collapse:collapse; width:100%; margin:0 0 1.2em; font-size:9.5pt; line-height:1.4 } th { text-align:left; font-weight:600; background:#F1F4F9 } th,td { padding:6pt 8pt; border-bottom:1px solid #D9DFE9; vertical-align:top; font-variant-numeric:tabular-nums } tr,table,.chart { break-inside:avoid } thead { display:table-header-group } .chart.chart { margin:4pt 0 16pt }`
const draw = (chart: Chart, width: number) => renderToStaticMarkup(createElement(Picture, { chart, still: true, width }))

type Tree = { type: string; align?: (string | null)[]; children?: Tree[] }
const figures = () => (tree: Tree) => { for (const t of tree.children ?? []) if (t.type === 'table') { const rows = t.children!.slice(1) as Node[]; t.align = (t.align ?? []).map((a, i) => a ?? (rows.length && rows.every((r) => isNumber(words(r.children![i] ?? { type: 'x' }))) ? 'right' : null)) } }
export function printed(m: Make): string {
  const body = (m.body ?? '').replace(/^\s*# .*\n?/, '')
  const text = renderToStaticMarkup(createElement(Markdown, {
    remarkPlugins: [remarkGfm, figures], children: body, components: {
      img: ({ alt }) => createElement('em', null, alt), a: ({ href = '', children }) => (/^(https?:|mailto:)/.test(href) ? createElement('a', { href }, children) : createElement('span', null, children)),
      pre: ({ children, node }) => { const code = node?.children[0], c = code?.type === 'element' && String(code.properties.className ?? '') === 'language-chart' && code.children[0]?.type === 'text' ? readChart(code.children[0].value) : null; return c ? createElement(Picture, { chart: c, still: true, width: 600 }) : createElement('pre', null, children) }
    }
  }))
  return `<!doctype html><html><head>${HEAD}<style>${PAPER}${SHEET}</style></head><body>${renderToStaticMarkup(createElement('header', null, createElement('h1', null, m.title), createElement('p', null, today())))}${text}</body></html>`
}
const plate = (c: Chart, width: number) => `<!doctype html><html><head>${HEAD}<style>${PAPER} body { margin:0; background:#FFF } .chart.chart { margin:0; border:0; border-radius:0; padding:6px 2px }</style></head><body><div id="plate" style="width:${width}px">${draw(c, width - 4)}</div></body></html>`

async function word(m: Make, studio: Studio): Promise<Uint8Array> {
  const d = await import('docx'), LINE = { style: d.BorderStyle.SINGLE, size: 4, color: 'D9DFE9' }, NONE = { style: d.BorderStyle.NONE, size: 0, color: 'auto' }
  type Inline = InstanceType<typeof d.TextRun> | InstanceType<typeof d.ExternalHyperlink>
  const runs = (list: Node[] = [], on: { bold?: boolean; italics?: boolean; strike?: boolean; color?: string } = {}): Inline[] => list.flatMap((n): Inline[] => {
    if (n.type === 'strong') return runs(n.children, { ...on, bold: true })
    if (n.type === 'emphasis') return runs(n.children, { ...on, italics: true })
    if (n.type === 'delete') return runs(n.children, { ...on, strike: true })
    if (n.type === 'break') return [new d.TextRun({ break: 1 })]
    if (n.type === 'inlineCode') return [new d.TextRun({ ...on, text: n.value ?? '', font: 'Menlo', size: 19 })]
    if (n.type === 'link') return /^(https?:|mailto:)/.test(n.url ?? '') ? [new d.ExternalHyperlink({ link: n.url!, children: runs(n.children, { ...on, color: '2F5D9B' }) as InstanceType<typeof d.TextRun>[] })] : runs(n.children, on)
    if (n.children) return runs(n.children, on)
    return [new d.TextRun({ ...on, text: (n.value ?? n.alt ?? '').replace(/\n/g, ' ') })]
  })
  const LEVEL = [d.HeadingLevel.HEADING_1, d.HeadingLevel.HEADING_1, d.HeadingLevel.HEADING_2, d.HeadingLevel.HEADING_3], out: (InstanceType<typeof d.Paragraph> | InstanceType<typeof d.Table>)[] = []
  let counts = 0
  const list = (n: Node, level: number, ref: string) => { for (const li of n.children ?? []) for (const [i, part] of (li.children ?? []).entries()) {
    if (part.type === 'list') list(part, Math.min(level + 1, 3), part.ordered ? `n${++counts}` : 'dots')
    else out.push(new d.Paragraph({ spacing: { after: 80 }, ...(i ? { indent: { left: 360 * (level + 1) } } : { numbering: { reference: ref.startsWith('n') ? 'numbers' : 'dots', level, instance: ref.startsWith('n') ? Number(ref.slice(1)) : 0 } }), children: [...(li.checked === null || li.checked === undefined || i ? [] : [new d.TextRun(li.checked ? '☑ ' : '☐ ')]), ...runs(part.children)] }))
  } }
  for (const n of read(m)) {
    const c = chartIn(n)
    if (c) { const p = await studio.picture(plate(c, 620), 620); out.push(new d.Paragraph({ spacing: { before: 120, after: 240 }, children: [new d.ImageRun({ type: 'png', data: p.png, transformation: { width: 600, height: Math.round((p.height / p.width) * 600) }, altText: { name: 'Chart', title: c.title, description: `${c.title}. ${c.labels.map((l, i) => `${l}: ${c.series.map((s) => s.values[i] ?? 'none').join(', ')}`).join('; ')}`.slice(0, 900) } })] })) }
    else if (n.type === 'heading') out.push(new d.Paragraph({ heading: LEVEL[Math.min(n.depth ?? 2, 4) - 1]!, keepNext: true, children: runs(n.children) }))
    else if (n.type === 'list') { if (n.ordered) counts++; list(n, 0, n.ordered ? `n${counts}` : 'dots') }
    else if (n.type === 'blockquote') for (const p of n.children ?? []) out.push(new d.Paragraph({ indent: { left: 280 }, border: { left: { ...LINE, size: 12, space: 10 } }, children: runs(p.children ?? [p], { color: '3C485B' }) }))
    else if (n.type === 'code') for (const l of (n.value ?? '').split('\n')) out.push(new d.Paragraph({ spacing: { after: 0 }, shading: { type: d.ShadingType.CLEAR, fill: 'F1F4F9' }, children: [new d.TextRun({ text: l || ' ', font: 'Menlo', size: 18 })] }))
    else if (n.type === 'thematicBreak') out.push(new d.Paragraph({ border: { bottom: LINE }, children: [] }))
    else if (n.type === 'table') {
      const rows = n.children ?? [], across = rows[0]?.children?.length ?? 1, right = Array.from({ length: across }, (_, i) => n.align?.[i] === 'right' || (rows.length > 1 && rows.slice(1).every((r) => isNumber(words(r.children?.[i] ?? { type: 'x' })))))
      const long = Array.from({ length: across }, (_, i) => Math.min(40, Math.max(8, ...rows.map((r) => words(r.children?.[i] ?? { type: 'x' }).length)))), sum = long.reduce((a, b) => a + b, 0), sizes = long.map((l) => Math.round((l / sum) * 9360))
      out.push(new d.Table({ width: { size: 9360, type: d.WidthType.DXA }, columnWidths: sizes, borders: { top: LINE, bottom: LINE, left: NONE, right: NONE, insideHorizontal: LINE, insideVertical: NONE }, rows: rows.map((r, at) => new d.TableRow({ tableHeader: !at, cantSplit: true, children: Array.from({ length: across }, (_, i) => new d.TableCell({ width: { size: sizes[i]!, type: d.WidthType.DXA }, margins: { top: 70, bottom: 70, left: 100, right: 100 }, ...(at ? {} : { shading: { type: d.ShadingType.CLEAR, fill: 'E6ECF5' } }), children: [new d.Paragraph({ spacing: { after: 0 }, alignment: right[i] ? d.AlignmentType.RIGHT : d.AlignmentType.LEFT, children: runs(r.children?.[i]?.children, at ? {} : { bold: true }) })] })) })) }), new d.Paragraph({ children: [] }))
    } else if (n.children) out.push(new d.Paragraph({ children: runs(n.children) }))
  }
  const serif = (size: number, before: number) => ({ run: { font: 'Georgia', size, color: '121A29', bold: false }, paragraph: { spacing: { before, after: 120 } } })
  const doc = new d.Document({
    title: m.title, creator: 'Knowledge Base', features: { updateFields: false },
    styles: { default: { document: { run: { font: 'Arial', size: 22, color: '121A29' }, paragraph: { spacing: { after: 160, line: 300 } } }, title: serif(52, 0), heading1: serif(32, 360), heading2: serif(26, 280), heading3: { ...serif(23, 240), run: { font: 'Georgia', size: 23, color: '121A29', bold: true } } }, paragraphStyles: [{ id: 'Normal', name: 'Normal', quickFormat: true, run: { font: 'Arial', size: 22, color: '121A29' }, paragraph: { spacing: { after: 160, line: 300 } } }] },
    numbering: { config: [{ reference: 'dots', levels: [0, 1, 2, 3].map((level) => ({ level, format: d.LevelFormat.BULLET, text: level % 2 ? '◦' : '•', alignment: d.AlignmentType.LEFT, style: { paragraph: { indent: { left: 360 * (level + 1), hanging: 260 } } } })) }, { reference: 'numbers', levels: [0, 1, 2, 3].map((level) => ({ level, format: level % 2 ? d.LevelFormat.LOWER_LETTER : d.LevelFormat.DECIMAL, text: `%${level + 1}.`, alignment: d.AlignmentType.LEFT, style: { paragraph: { indent: { left: 360 * (level + 1), hanging: 320 } } } })) }] },
    sections: [{ properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 1300, bottom: 1300, left: 1440, right: 1440 } } }, footers: { default: new d.Footer({ children: [new d.Paragraph({ alignment: d.AlignmentType.RIGHT, children: [new d.TextRun({ children: [d.PageNumber.CURRENT], size: 18, color: '5A667A' })] })] }) }, children: [new d.Paragraph({ heading: d.HeadingLevel.TITLE, children: [new d.TextRun(m.title)] }), new d.Paragraph({ spacing: { after: 320 }, border: { bottom: { ...LINE, space: 12 } }, children: [new d.TextRun({ text: today(), color: '5A667A', size: 20 })] }), ...out] }]
  })
  return new Uint8Array(await d.Packer.toBuffer(doc))
}

/** Each ## heading starts a slide. One idea a slide: words that do not fit carry on to the next. */
async function slides(m: Make, studio: Studio): Promise<Uint8Array> {
  const mod = await import('pptxgenjs') as unknown as { default: unknown }, Deck = (typeof mod.default === 'function' ? mod.default : (mod.default as { default: unknown }).default) as new () => import('pptxgenjs').default, deck = new Deck()
  deck.layout = 'LAYOUT_WIDE'; deck.title = m.title; deck.author = 'Knowledge Base'; deck.theme = { headFontFace: 'Georgia', bodyFontFace: 'Arial' }
  const INK = '121A29', SOFT = '3C485B', MUTED = '5A667A', LINE = 'D9DFE9', all = read(m), first = all.findIndex((n) => n.type === 'heading' && n.depth! <= 2), intro = first < 0 ? all : all.slice(0, first)
  const cover = deck.addSlide(); cover.background = { color: '091228' }
  cover.addText(m.title, { x: 0.9, y: 2.2, w: 11.5, h: 1.7, fontFace: 'Georgia', fontSize: 44, color: 'F2EFE9', valign: 'bottom', fit: 'shrink' }); cover.addText(first > 0 && intro[0]?.type === 'paragraph' ? words(intro[0]).slice(0, 220) : today(), { x: 0.9, y: 4.05, w: 10.5, h: 1.1, fontFace: 'Arial', fontSize: 18, color: 'C2CCDF', valign: 'top' })
  const sets: { title: string; parts: Node[] }[] = first < 0 ? [{ title: m.title, parts: all }] : []; if (first > 0 && intro.length > (intro[0]?.type === 'paragraph' ? 1 : 0)) sets.push({ title: m.title, parts: intro.slice(intro[0]?.type === 'paragraph' ? 1 : 0) })
  for (const n of first < 0 ? [] : all.slice(first)) if (n.type === 'heading' && n.depth! <= 2) sets.push({ title: words(n), parts: [] }); else sets.at(-1)!.parts.push(n)
  type Run = { text: string; options: Record<string, unknown> }
  const inline = (list: Node[] = [], on: Record<string, unknown> = {}): Run[] => list.flatMap((n) => (n.type === 'strong' ? inline(n.children, { ...on, bold: true, color: INK }) : n.type === 'emphasis' ? inline(n.children, { ...on, italic: true }) : n.type === 'link' && /^https?:/.test(n.url ?? '') ? [{ text: words(n), options: { ...on, hyperlink: { url: n.url } } }] : n.children ? inline(n.children, on) : [{ text: (n.value ?? n.alt ?? '').replace(/\n/g, ' '), options: { ...on } }]))
  const lines = (n: Node, level = 0): { runs: Run[]; size: number }[] => {
    if (n.type === 'list') return (n.children ?? []).flatMap((li) => (li.children ?? []).flatMap((p) => (p.type === 'list' ? lines(p, level + 1) : [{ runs: inline(p.children, { bullet: n.ordered ? { type: 'number' } : { indent: 16 }, indentLevel: Math.min(level, 2) }), size: words(p).length }])))
    if (n.type === 'heading') return [{ runs: inline(n.children, { bold: true, color: INK }), size: words(n).length }]
    if (n.type === 'blockquote') return (n.children ?? []).flatMap((p) => lines(p, level))
    const runs = n.children ? inline(n.children) : [{ text: words(n), options: {} }]; return runs.length ? [{ runs, size: words(n).length }] : []
  }
  for (const set of sets) {
    const text = set.parts.filter((n) => !chartIn(n) && n.type !== 'table' && n.type !== 'thematicBreak').flatMap((n) => lines(n)), shows = set.parts.filter((n) => chartIn(n) || n.type === 'table'), pages: { text: typeof text; show?: Node }[] = []
    // A chart or table takes the right side when the words beside it are short, or a slide of its own
    const beside = shows.length > 0 && text.length > 0 && text.length <= 6 && text.reduce((a, l) => a + l.size, 0) < 420, room = beside ? 99 : 9
    let page: typeof text = [], used = 0; for (const l of text) { const h = beside ? 0 : Math.ceil(Math.max(1, l.size) / 88); if (page.length && used + h > room) { pages.push({ text: page }); page = []; used = 0 } page.push(l); used += h } if (page.length) pages.push({ text: page })
    shows.forEach((show, i) => { if (beside && !i) pages[0]!.show = show; else pages.push({ text: [], show }) }); if (!pages.length) pages.push({ text: [] })
    for (const [i, p] of pages.entries()) {
      const s = deck.addSlide(); s.background = { color: 'FFFFFF' }; s.slideNumber = { x: 12.3, y: 6.95, w: 0.6, h: 0.3, fontFace: 'Arial', fontSize: 10, color: MUTED, align: 'right' }
      s.addText(`${set.title}${i ? ' (continued)' : ''}`, { x: 0.7, y: 0.45, w: 11.9, h: 0.95, fontFace: 'Georgia', fontSize: 30, color: INK, valign: 'middle', fit: 'shrink', margin: 0 })
      const side = !!p.text.length && !!p.show, at = side ? { x: 5.6, w: 7 } : { x: 0.7, w: 11.9 }
      if (p.text.length) s.addText(p.text.flatMap((l) => l.runs.map((r, k) => ({ text: r.text, options: { ...r.options, ...(k ? { bullet: undefined } : {}), breakLine: k === l.runs.length - 1 } }))) as never, { x: 0.7, y: 1.65, w: side ? 4.5 : 11.9, h: 5.1, fontFace: 'Arial', fontSize: side ? 17 : 19, color: SOFT, valign: 'top', paraSpaceAfter: 10, lineSpacingMultiple: 1.12, margin: 0, fit: 'shrink' })
      const c = p.show ? chartIn(p.show) : null
      // As a picture it looks the same everywhere: in PowerPoint, Keynote, Google Slides, and a preview in the mail
      if (c) { const wide = side ? 560 : 860, k = await studio.picture(plate(c, wide), wide), scale = Math.min(at.w / k.width, 5.1 / k.height), w = k.width * scale; s.addImage({ data: `data:image/png;base64,${Buffer.from(k.png).toString('base64')}`, x: at.x + (side ? (at.w - w) / 2 : 0), y: 1.6, w, h: k.height * scale, altText: c.title || 'Chart' }) }
      else if (p.show) { const rows = (p.show.children ?? []).slice(0, 13); s.addTable(rows.map((r, n) => (r.children ?? []).map((x, col) => ({ text: words(x), options: { bold: !n, color: n ? SOFT : INK, fill: { color: n ? 'FFFFFF' : 'E6ECF5' }, align: rows.length > 1 && rows.slice(1).every((q) => isNumber(words(q.children?.[col] ?? { type: 'x' }))) ? 'right' as const : 'left' as const } }))), { ...at, y: 1.65, fontFace: 'Arial', fontSize: side ? 13 : 16, rowH: side ? 0.36 : 0.44, border: { type: 'solid', pt: 0.5, color: LINE }, margin: 0.08, valign: 'middle' }); const more = (p.show.children?.length ?? 0) - 13; if (more > 0) s.addText(`And ${more} more ${more === 1 ? 'row' : 'rows'}`, { ...at, y: 6.6, h: 0.3, fontFace: 'Arial', fontSize: 11, color: MUTED, margin: 0 }) }
    }
  }
  // The library repeats a paragraph's settings before every change of style in it, which PowerPoint calls damage. Once is right.
  const files = unzipSync(new Uint8Array(await deck.write({ outputType: 'nodebuffer' }) as Buffer))
  for (const f of Object.keys(files)) if (/^ppt\/slides\/slide\d+\.xml$/.test(f)) files[f] = strToU8(strFromU8(files[f]!).replace(/(<\/a:r>)<a:pPr\b(?:[^>]*\/>|[^>]*>.*?<\/a:pPr>)/gs, '$1'))
  return zipSync(files)
}

/** Makes the file. Nothing here touches the Knowledge Base. */
export async function make(m: Make, studio: Studio): Promise<Uint8Array> {
  if (m.kind === 'spreadsheet') {
    if (!m.sheets) throw new Error('A spreadsheet needs sheets, each with columns and rows')
    return spreadsheet(m.sheets.map((s) => ({ ...s, chart: s.chart ? readChart(s.chart) : null })), m.currency)
  }
  if (!m.body?.trim()) throw new Error('This needs a body, in Markdown')
  for (const b of m.body.matchAll(/^```chart\s*\n([\s\S]*?)^```/gm)) if (!readChart(b[1]!)) throw new Error('One of the charts could not be read. Check its JSON and try again.')
  return m.kind === 'pdf' ? studio.pdf(printed(m)) : m.kind === 'document' ? word(m, studio) : slides(m, studio)
}
