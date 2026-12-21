import Markdown from 'react-markdown'
import gfm from 'remark-gfm'
import { useStore } from './store'

/** Turns a link inside a page into a path from the top of the Knowledge Base, or null if it goes elsewhere. */
export function pageLink(from: string, href: string): string | null {
  if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('//') || href.startsWith('#')) return null
  const parts = href.startsWith('/') ? [] : from.split('/').slice(0, -1)
  for (const p of decodeURIComponent(href.split('#')[0]!).split('/')) { if (p === '..') parts.pop(); else if (p && p !== '.') parts.push(p) }
  const path = parts.join('/')
  return path.endsWith('.md') ? path : null
}
export function Text({ children, from = '' }: { children: string; from?: string }) {
  const { show, api, act, phone } = useStore()
  return (
    <div className="text"><Markdown remarkPlugins={[gfm]} components={{
      img: ({ alt }) => <em>{alt}</em>,
      table: (p) => <div className="table"><table>{p.children}</table></div>,
      a: ({ href = '', children: c }) => {
        const path = pageLink(from, href)
        if (path) return <button className="source" onClick={() => show({ kind: 'page', path })}>{c}</button>
        if (!/^https:/.test(href)) return <span>{c}</span>
        return phone ? <a href={href} target="_blank" rel="noreferrer noopener">{c}</a> : <button className="source out" title={href} onClick={() => void act(() => api.openExternal({ url: href }))}>{c}</button>
      }
    }}>{children}</Markdown></div>
  )
}
