import { useLayoutEffect, useRef, useState } from 'react'
import { chartRows, say, ticks, type Chart } from './chart'

const hue = (i: number) => `var(--hue-${i + 1})`, TALL = 210, letters = (t: string) => t.length * 6.6
const cut = (t: string, wide: number) => (letters(t) <= wide ? t : `${t.slice(0, Math.max(3, Math.floor(wide / 6.6) - 1)).trimEnd()}…`)
/** A bar with its outer end rounded and its foot square on the baseline. */
const column = (x: number, w: number, from: number, to: number, round = true) => { const r = round ? Math.min(4, w / 2, Math.abs(from - to)) : 0, d = to < from ? 1 : -1; return `M${x} ${from}V${to + d * r}Q${x} ${to} ${x + r} ${to}H${x + w - r}Q${x + w} ${to} ${x + w} ${to + d * r}V${from}Z` }
const row = (y: number, h: number, from: number, to: number, round = true) => { const r = round ? Math.min(4, h / 2, Math.abs(from - to)) : 0, d = to > from ? 1 : -1; return `M${from} ${y}H${to - d * r}Q${to} ${y} ${to} ${y + r}V${y + h - r}Q${to} ${y + h} ${to - d * r} ${y + h}H${from}Z` }

/** One chart, drawn from plain lists. `still` leaves out what only works on a screen, for files and print. */
export function Picture({ chart: c, still, width }: { chart: Chart; still?: boolean; width?: number }) {
  const box = useRef<HTMLDivElement>(null), [wide, setWide] = useState(width ?? 620), [at, setAt] = useState<number | null>(null)
  useLayoutEffect(() => { const b = box.current; if (!b || width) return; const see = () => setWide(Math.max(240, Math.round(b.clientWidth))); see(); const o = new ResizeObserver(see); o.observe(b); return () => o.disconnect() }, [width])
  const drawn = c.kind === 'columns' || c.kind === 'line' || c.kind === 'bars', many = c.series.length > 1
  return (
    <figure className={`chart of-${c.kind}`} aria-label={c.title || 'Chart'}>
      {c.title && <figcaption>{c.title}</figcaption>}
      {drawn && many && <ul className="c-keys">{c.series.map((s, i) => <li key={i}><i style={{ background: hue(i) }} />{s.name}</li>)}</ul>}
      <div className="c-plot" ref={box} onMouseLeave={() => setAt(null)}>
        {c.kind === 'columns' || c.kind === 'line' ? <Upright c={c} wide={wide} at={at} setAt={setAt} /> : c.kind === 'bars' ? <Across c={c} wide={wide} at={at} setAt={setAt} /> : c.kind === 'share' ? <Share c={c} at={at} setAt={setAt} /> : c.kind === 'numbers' ? <dl>{c.items.map((i, n) => <div key={n}><dt>{i.label}</dt><dd>{i.value}</dd>{i.note && <dd className="c-aside">{i.note}</dd>}</div>)}</dl> : <ol>{c.items.map((i, n) => <li key={n}><b>{n + 1}</b><span><strong>{i.label}</strong>{(i.value || i.note) && <small>{[i.value, i.note].filter(Boolean).join('. ')}</small>}</span></li>)}</ol>}
      </div>
      {!still && at !== null && drawn && <p className="c-read" aria-hidden="true"><strong>{c.labels[at]}</strong>{c.series.map((s, i) => { const v = s.values[at]; return <span key={i}>{many && <i style={{ background: hue(i) }} />}{many ? `${s.name} ` : ''}<b>{v === null || v === undefined ? 'no figure' : say(v, c.unit)}</b></span> })}</p>}
      {c.note && !(at !== null && drawn && !still) && <p className="c-note">{c.note}</p>}
      {!still && (drawn || c.kind === 'share') && <details><summary>See the figures</summary><div className="table"><table><thead><tr>{chartRows(c)[0]!.map((h, i) => <th key={i} style={i ? { textAlign: 'right' } : undefined}>{h}</th>)}</tr></thead><tbody>{chartRows(c).slice(1).map((r, n) => <tr key={n}>{r.map((v, i) => <td key={i} style={i ? { textAlign: 'right' } : undefined}>{v}</td>)}</tr>)}</tbody></table></div></details>}
    </figure>
  )
}
type Drawn = { c: Chart; wide: number; at: number | null; setAt: (n: number | null) => void }
/** The lowest and highest the marks reach, counting stacks as one. */
const reach = (c: Chart) => { const all = c.labels.flatMap((_, i) => { const v = c.series.map((s) => s.values[i] ?? 0); return c.stacked && c.kind !== 'line' ? [v.filter((x) => x > 0).reduce((a, b) => a + b, 0), v.filter((x) => x < 0).reduce((a, b) => a + b, 0)] : v }); return ticks(Math.min(...all), Math.max(...all)) }

function Upright({ c, wide, at, setAt }: Drawn) {
  const marks = reach(c), low = marks[0]!, high = marks.at(-1)!, left = Math.max(...marks.map((m) => letters(say(m, c.unit, high >= 10_000 || low <= -10_000 ? 'all' : true)))) + 12, inner = wide - left - 8, top = 18, n = c.labels.length, band = inner / n
  const y = (v: number) => top + (1 - (v - low) / (high - low || 1)) * TALL, mid = (i: number) => left + band * (i + 0.5), line = c.kind === 'line', one = c.series.length === 1, sets = c.stacked && !line ? 1 : c.series.length
  const w = Math.min(24, Math.max(2, (band * 0.72 - 2 * (sets - 1)) / sets)), every = Math.max(1, Math.ceil(Math.min(90, Math.max(...c.labels.map(letters)) + 12) / band)), base = y(0)
  const told = !line && one && n <= 12 && Math.max(...c.series[0]!.values.map((v) => letters(say(v ?? 0, c.unit, true)))) < band - 4
  return (
    <svg width={wide} height={top + TALL + 28} viewBox={`0 0 ${wide} ${top + TALL + 28}`} role="img" aria-label={`${c.title}. The figures are listed under the chart.`}>
      {marks.map((m) => <g key={m}><line x1={left} x2={wide - 8} y1={y(m)} y2={y(m)} className={m === 0 ? 'c-base' : 'c-rule'} />{<text x={left - 10} y={y(m) + 4} textAnchor="end">{say(m, c.unit, high >= 10_000 || low <= -10_000 ? 'all' : true)}</text>}</g>)}
      {line && at !== null && <line x1={mid(at)} x2={mid(at)} y1={top} y2={top + TALL} className="c-cross" />}
      {!line && c.labels.map((_, i) => { let up = 0, down = 0; const vals = c.series.map((s) => s.values[i] ?? 0), last = (sign: number) => vals.findLastIndex((v) => v * sign > 0)
        return <g key={i} opacity={at === null || at === i ? 1 : 0.45}>{c.series.map((s, k) => { const v = s.values[i]; if (!v) return null
          if (sets === 1 && !one) { const from = v > 0 ? up : down, to = from + v; if (v > 0) up = to; else down = to; const a = y(from), b = y(to), end = last(Math.sign(v)) === k; return <path key={k} d={column(mid(i) - w / 2, w, a - (from ? Math.sign(v) * 2 : 0), Math.abs(a - b) < 3 ? b - Math.sign(v) : b, end)} fill={hue(k)} /> }
          return <path key={k} d={column(mid(i) - (w * sets + 2 * (sets - 1)) / 2 + k * (w + 2), w, base, y(v))} fill={hue(k)} /> })}
          {told && c.series[0]!.values[i] !== null && <text x={mid(i)} y={y(c.series[0]!.values[i]!) + (c.series[0]!.values[i]! < 0 ? 15 : -7)} textAnchor="middle" className="c-value">{say(c.series[0]!.values[i]!, c.unit, true)}</text>}</g> })}
      {line && c.series.map((s, k) => { let pen = false; const d = s.values.map((v, i) => { if (v === null) { pen = false; return '' } const p = `${pen ? 'L' : 'M'}${mid(i)} ${y(v)}`; pen = true; return p }).join(''), end = s.values.findLastIndex((v) => v !== null), alone = (i: number) => s.values[i] !== null && s.values[i - 1] == null && s.values[i + 1] == null
        return <g key={k}><path d={d} fill="none" stroke={hue(k)} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />{s.values.map((v, i) => (v !== null && (i === end || i === at || alone(i)) ? <circle key={i} cx={mid(i)} cy={y(v)} r="5" fill={hue(k)} className="c-dot-mark" /> : null))}
          {one && end >= 0 && <text x={Math.min(mid(end), wide - 10)} y={y(s.values[end]!) - 11} textAnchor="end" className="c-value">{say(s.values[end]!, c.unit, true)}</text>}</g> })}
      {c.labels.map((l, i) => (i % every ? null : <text key={i} x={mid(i)} y={top + TALL + 20} textAnchor="middle">{cut(l, band * every - 4)}</text>))}
      {c.labels.map((_, i) => <rect key={i} x={left + band * i} y={0} width={band} height={top + TALL + 28} fill="transparent" onMouseEnter={() => setAt(i)} />)}
    </svg>
  )
}
function Across({ c, wide, at, setAt }: Drawn) {
  const marks = reach(c), low = marks[0]!, high = marks.at(-1)!, one = c.series.length === 1, sets = c.stacked ? 1 : c.series.length, h = sets === 1 ? 20 : 12, each = h * sets + 2 * (sets - 1) + 16
  const names = Math.min(wide * 0.36, Math.max(...c.labels.map(letters)) + 12), end = one ? Math.max(...c.series[0]!.values.map((v) => letters(say(v ?? 0, c.unit, true)))) + 12 : 8, minus = one && low < 0 ? end : 0
  const x = (v: number) => names + minus + ((v - low) / (high - low || 1)) * (wide - names - end - minus), tall = each * c.labels.length
  return (
    <svg width={wide} height={tall + (one ? 6 : 26)} viewBox={`0 0 ${wide} ${tall + (one ? 6 : 26)}`} role="img" aria-label={`${c.title}. The figures are listed under the chart.`}>
      {!one && marks.map((m) => <g key={m}><line x1={x(m)} x2={x(m)} y1={0} y2={tall} className="c-rule" /><text x={x(m)} y={tall + 18} textAnchor={m === high ? 'end' : 'middle'}>{say(m, c.unit, high >= 10_000 || low <= -10_000 ? 'all' : true)}</text></g>)}
      <line x1={x(0)} x2={x(0)} y1={0} y2={tall} className="c-base" />
      {c.labels.map((l, i) => { let up = 0, down = 0; const vals = c.series.map((s) => s.values[i] ?? 0); return <g key={i} opacity={at === null || at === i ? 1 : 0.45}><text x={0} y={each * i + each / 2 + 4} className="c-name">{cut(l, names - 10)}</text>
        {c.series.map((s, k) => { const v = s.values[i]; if (!v) return null
          if (sets === 1 && !one) { const from = v > 0 ? up : down, to = from + v; if (v > 0) up = to; else down = to; return <path key={k} d={row(each * i + 8, h, x(from) + (from ? Math.sign(v) * 2 : 0), x(to), vals.findLastIndex((q) => q * Math.sign(v) > 0) === k)} fill={hue(k)} /> }
          return <path key={k} d={row(each * i + 8 + k * (h + 2), h, x(0), x(v))} fill={hue(k)} /> })}
        {one && c.series[0]!.values[i] !== null && <text x={x(c.series[0]!.values[i]!) + (c.series[0]!.values[i]! < 0 ? -8 : 8)} y={each * i + each / 2 + 4} textAnchor={c.series[0]!.values[i]! < 0 ? 'end' : 'start'} className="c-value">{say(c.series[0]!.values[i]!, c.unit, true)}</text>}
        <rect x={0} y={each * i} width={wide} height={each} fill="transparent" onMouseEnter={() => setAt(i)} /></g> })}
    </svg>
  )
}
function Share({ c, at, setAt }: Omit<Drawn, 'wide'>) {
  const vals = c.series[0]!.values.map((v) => v ?? 0), all = vals.reduce((a, b) => a + b, 0), part = (v: number) => { const p = (v / all) * 100; return p && p < 1 ? 'under 1%' : `${Math.round(p)}%` }
  return <><div className="c-whole" role="img" aria-label={c.labels.map((l, i) => `${l} ${part(vals[i]!)}`).join(', ')}>{vals.map((v, i) => <i key={i} style={{ flexGrow: v, background: hue(i), opacity: at === null || at === i ? 1 : 0.45 }} onMouseEnter={() => setAt(i)} />)}</div>
    <ul className="c-parts-of">{c.labels.map((l, i) => <li key={i} onMouseEnter={() => setAt(i)}><i style={{ background: hue(i) }} /><span>{l}</span>{c.unit !== '%' && <em>{say(vals[i]!, c.unit)}</em>}<b>{part(vals[i]!)}</b></li>)}</ul></>
}
