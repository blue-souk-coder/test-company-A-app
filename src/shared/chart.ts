/** What a chart is: a few plain lists, written by the Chief of Staff in a ```chart block and drawn by the app. */
export const KINDS_OF_CHART = ['columns', 'bars', 'line', 'share', 'numbers', 'steps'] as const
export type Series = { name: string; values: (number | null)[] }
export type Chart = { kind: (typeof KINDS_OF_CHART)[number]; title: string; note: string; unit: string; stacked: boolean; labels: string[]; series: Series[]; items: { label: string; value: string; note: string }[] }

/** Said to the Chief of Staff, so it never draws with characters. */
export const HOW_TO_CHART = `# Charts and pictures

The app draws real charts. Whenever a chart, graph or diagram is asked for, or would make numbers easier to grasp, write a fenced block marked chart that holds JSON. Never draw with #, |, dashes or other characters, and never say you cannot show a chart.

\`\`\`chart
{"kind":"columns","title":"Orders by month","unit":"$","labels":["Jan","Feb"],"series":[{"name":"Paid","values":[1200,1450]}],"note":"Source: March report"}
\`\`\`

- kind: columns (amounts over time or by group), bars (ranking, or long names), line (a trend over many points), share (parts of one whole, one series, at most 6 parts), numbers (a few headline figures), steps (a process or timeline).
- unit: "$", "€", "£", "%" or a short word such as "orders". Values are plain numbers. Use null for a gap and minus for money out. At most 6 series, all in the same unit: different units need separate charts. Add "stacked":true when the parts add up to a total.
- numbers takes "items":[{"label":"Cash","value":"$48,200","note":"up 4% on May"}]. steps takes "items":[{"label":"Order arrives","note":"Same day"}].
- Only use figures you were given or have read. Say where they come from in "note". The person can already see the figures under the chart, so do not repeat them in a table. In files for the Knowledge Base, use a table instead of a chart.`

const words = (v: unknown, max: number) => (typeof v === 'string' || typeof v === 'number' ? String(v).replace(/\s+/g, ' ').trim().slice(0, max) : '')
const amount = (v: unknown) => { const n = typeof v === 'string' && v.trim() ? Number(v.replace(/[$€£,%\s]/g, '')) : v; return typeof n === 'number' && Number.isFinite(n) ? n : null }
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
/** Reads a chart block. Gives null when there is nothing in it that can be drawn. */
export function readChart(text: string | unknown): Chart | null {
  let x: Record<string, unknown>
  try { x = (typeof text === 'string' ? JSON.parse(text) : text) as Record<string, unknown> } catch { return null }
  if (!x || typeof x !== 'object') return null
  const kind = KINDS_OF_CHART.find((k) => k === x.kind); if (!kind) return null
  const labels = list(x.labels).slice(0, 60).map((l) => words(l, 60)), row = (o: unknown) => (o && typeof o === 'object' ? o : {}) as Record<string, unknown>
  const series = list(x.series).slice(0, kind === 'share' ? 1 : 6).map((s, i) => ({ name: words(row(s).name, 40) || `Series ${i + 1}`, values: labels.map((_, n) => amount(list(row(s).values)[n])) }))
  const items = list(x.items).slice(0, 12).map((i) => ({ label: words(row(i).label, 80), value: words(row(i).value, 24), note: words(row(i).note, 120) })).filter((i) => i.label)
  const c: Chart = { kind, title: words(x.title, 120), note: words(x.note, 200), unit: words(x.unit, 16), stacked: x.stacked === true, labels, series, items }
  if (kind === 'numbers' || kind === 'steps') return items.length ? c : null
  if (kind === 'share') {
    // More than six parts are hard to tell apart, so the smallest go together
    const parts = labels.map((l, i) => ({ l, v: series[0]?.values[i] ?? 0 })).filter((p) => p.v > 0).sort((a, b) => b.v - a.v), top = parts.length > 6 ? [...parts.slice(0, 5), { l: 'Everything else', v: parts.slice(5).reduce((n, p) => n + p.v, 0) }] : parts
    return top.length ? { ...c, labels: top.map((p) => p.l), series: [{ name: series[0]!.name, values: top.map((p) => p.v) }] } : null
  }
  return labels.length && series.some((s) => s.values.some((v) => v !== null)) ? c : null
}
export const say = (v: number, unit: string, short: boolean | 'all' = false) => {
  const big = short === 'all' ? Math.abs(v) >= 1000 : short && Math.abs(v) >= 10_000, n = Math.abs(v).toLocaleString('en-US', big ? { notation: 'compact', maximumFractionDigits: 1 } : { maximumFractionDigits: 2, minimumFractionDigits: !short && /^[$€£]$/.test(unit) && v % 1 ? 2 : 0 })
  return `${v < 0 ? '-' : ''}${/^[$€£]$/.test(unit) ? unit : ''}${n}${unit === '%' ? '%' : !short && unit && !/^[$€£]$/.test(unit) ? ` ${unit}` : ''}`
}
/** Clean numbers for the side of a chart, always with zero among them. */
export function ticks(low: number, high: number): number[] {
  const lo = Math.min(0, low), hi = Math.max(0, high), span = hi - lo || 1, raw = span / 4, ten = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((m) => m * ten).find((s) => s >= raw)!
  const out: number[] = []; for (let v = Math.floor(lo / step + 1e-9) * step; v < hi + step * 0.999; v += step) out.push(Number(v.toPrecision(12)))
  return out
}
/** The chart in rows, for the figures under it and for files that show a table. */
export const chartRows = (c: Chart): string[][] => c.items.length && !c.series.length ? c.items.map((i) => [i.label, i.value, i.note]) : [['', ...c.series.map((s) => s.name)], ...c.labels.map((l, i) => [l, ...c.series.map((s) => { const v = s.values[i]; return v === null || v === undefined ? '' : say(v, c.unit) })])]
/** Validated for color blindness on these backgrounds, in this order. Never reorder. */
export const HUES = { light: ['#257DE0', '#F47230', '#00B894', '#F2A600', '#EE7FAC', '#008A17'], dark: ['#338CED', '#E76624', '#00A888', '#D28E05', '#E24D8B', '#0AAC23'] }
