import type { ReactNode } from 'react'
import Markdown from 'react-markdown'
import gfm from 'remark-gfm'
import { useStore } from './store'

/** Turns a link inside a file into a path from the top of the Knowledge Base, or null if it goes elsewhere. */
export function pageLink(from: string, href: string): string | null {
  if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('//') || href.startsWith('#')) return null
  const parts = href.startsWith('/') ? [] : from.split('/').slice(0, -1)
  for (const p of decodeURIComponent(href.split('#')[0]!).split('/')) { if (p === '..') parts.pop(); else if (p && p !== '.') parts.push(p) }
  const path = parts.join('/')
  return path.endsWith('.md') ? path : null
}
/** A link in the middle of a sentence. A real button would sit in a box of its own and push the words after it onto another line. */
const Ref = ({ go, out, title, children }: { go: () => void; out?: boolean; title?: string; children: ReactNode }) => <span role="button" tabIndex={0} className={out ? 'source out' : 'source'} title={title} onClick={go} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go() } }}>{children}</span>
/** What is still being written may stop halfway through a link or a bold word. Shows it as it will look, without the marks. */
export const settle = (t: string) => {
  const at = Math.max(t.lastIndexOf('\n\n'), 0), done = t.slice(0, at)
  let line = t.slice(at)
  if ((done.match(/^```/gm)?.length ?? 0) % 2 || /^```/m.test(line)) return t
  line = line.replace(/!?\[([^\]\n]*)(\]\([^)\n]*|\])?$/, '$1').replace(/(^|\n)[ \t]*(#{1,6}|[-*+]|\d+\.)[ \t]*$/, '$1').replace(/(^|[^*])\*$/, '$1')
  const row = line.lastIndexOf('\n') + 1, tail = line.slice(row)
  return done + line.slice(0, row) + ((tail.match(/\*\*/g)?.length ?? 0) % 2 ? (/\*\*\s*$/.test(tail) ? tail.replace(/\*\*\s*$/, '') : `${tail.trimEnd()}**`) : tail)
}
/** Figures line up on the right, so a column can be read down at a glance. */
type Node = { type: string; value?: string; align?: (string | null)[]; children?: Node[] }
const says = (n?: Node): string => n?.value ?? n?.children?.map(says).join('') ?? ''
const figures = () => (tree: Node) => { for (const t of tree.children ?? []) if (t.type === 'table') { const rows = t.children!.slice(1); t.align = (t.align ?? []).map((a, i) => a ?? (rows.length && rows.every((r) => /^[-+(]?[$€£]?\d[\d,.]*\s?(%|k|m|bn|percent)?\)?$/i.test(says(r.children?.[i]).trim())) ? 'right' : null)) } }
export function Text({ children, from = '' }: { children: string; from?: string }) {
  const { show, api, act, phone } = useStore()
  return (
    <div className="text"><Markdown remarkPlugins={[gfm, figures]} components={{
      img: ({ alt }) => <em>{alt}</em>,
      ol: (p) => <ol start={p.start} style={p.start && p.start !== 1 ? { counterReset: `n ${p.start - 1}` } : undefined}>{p.children}</ol>,
      table: (p) => <div className="table"><table>{p.children}</table></div>,
      a: ({ href = '', children: c }) => {
        const path = pageLink(from, href)
        if (path) return <Ref go={() => show({ kind: 'page', path })}>{c}</Ref>
        if (!/^https:/.test(href)) return <span>{c}</span>
        return phone ? <a href={href} target="_blank" rel="noreferrer noopener">{c}</a> : <Ref out title={href} go={() => void act(() => api.openExternal({ url: href }))}>{c}</Ref>
      }
    }}>{children}</Markdown></div>
  )
}
