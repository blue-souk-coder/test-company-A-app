import { readdirSync, readFileSync, statSync } from 'node:fs'
import { CHIEF } from '../../shared/chief'
import { join } from 'node:path'
import { parse } from 'yaml'
import type { PageHit, PageView } from '../../shared/types'
import { inScope, isHidden, safePath } from './paths'

const BLOCK = /^---\n([\s\S]*?)\n---\n/
const MAX = 200_000

export function split(text: string): { meta: Record<string, unknown>; body: string } {
  const m = BLOCK.exec(text)
  if (!m) return { meta: {}, body: text }
  try { return { meta: (parse(m[1]!) as Record<string, unknown>) ?? {}, body: text.slice(m[0].length) } }
  catch { return { meta: {}, body: text.slice(m[0].length) } }
}

export const titleOf = (rel: string, meta: Record<string, unknown>, body: string) =>
  String(meta.title ?? /^# (.+)$/m.exec(body)?.[1] ?? rel)

const day = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : v ? String(v) : '')

export function listPages(root: string, reads: string[] | null): string[] {
  const out: string[] = []
  const walk = (dir: string) => {
    for (const e of readdirSync(join(root, dir), { withFileTypes: true })) {
      const rel = dir ? `${dir}/${e.name}` : e.name
      if (e.isSymbolicLink() || isHidden(e.name)) continue
      if (e.isDirectory()) { if (rel !== '.github' && rel !== 'archive/scratch') walk(rel) }
      else if (e.name.endsWith('.md') && inScope(rel, reads)) out.push(rel)
    }
  }
  walk('')
  return out.sort()
}

export function warnings(meta: Record<string, unknown>, today = new Date().toISOString().slice(0, 10)): string[] {
  const w: string[] = []
  if (meta.status === 'superseded') w.push(`Replaced by ${meta.superseded_by ?? 'a newer file'}`)
  else if (meta.status && meta.status !== 'active') w.push(`This file is marked ${meta.status}`)
  const next = day(meta.next_review)
  if (next && next < today) w.push(`Due for review on ${next}, so it may be out of date`)
  return w
}

export function readPage(root: string, given: string, reads: string[] | null): PageView & { raw: string } {
  const { full, rel } = safePath(root, given)
  if (!inScope(rel, reads)) throw new Error(`This workspace does not cover that folder. Suggest choosing ${CHIEF.name} in the side menu and asking there`)
  if (statSync(full).size > MAX) throw new Error('That file is too large to read here')
  const raw = readFileSync(full, 'utf8')
  const { meta, body } = split(raw)
  return { path: rel, title: titleOf(rel, meta, body), body, raw, owner: String(meta.owner ?? ''), status: String(meta.status ?? ''), updated: day(meta.last_updated), warnings: warnings(meta) }
}

export function searchPages(root: string, text: string, reads: string[] | null, limit = 40): PageHit[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 12)
  if (!words.length) return []
  const hits: (PageHit & { score: number })[] = []
  for (const rel of listPages(root, reads)) {
    const { meta, body } = split(readFileSync(join(root, rel), 'utf8'))
    const title = titleOf(rel, meta, body)
    const low = body.toLowerCase(), head = `${title} ${meta.summary ?? ''} ${meta.tags ?? ''}`.toLowerCase()
    const found = words.filter((w) => low.includes(w) || head.includes(w))
    if (!found.length) continue
    const lines = body.split('\n')
    let best = 0, bestN = -1
    lines.forEach((l, i) => { const n = found.filter((w) => l.toLowerCase().includes(w)).length; if (n > bestN) { best = i; bestN = n } })
    const score = found.length * 10 + words.filter((w) => head.includes(w)).length * 6 - (rel.endsWith('README.md') ? 12 : 0) - (meta.status === 'superseded' ? 15 : 0)
    hits.push({ path: rel, title, excerpt: lines[best]!.replace(/[#|*`]/g, ' ').trim().slice(0, 220), status: String(meta.status ?? ''), line: best + 1, score })
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, limit).map(({ score: _, ...h }) => h)
}
