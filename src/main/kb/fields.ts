import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { stringify } from 'yaml'
import { z } from 'zod'
import { listPages, split } from './pages'

/** Every company decides for itself which settings a file must have. This reads that from its schema, instead of assuming the app's own. */
type Rule = { enum?: unknown[]; pattern?: string }
type Schema = { required?: string[]; additionalProperties?: boolean; properties?: Record<string, Rule> }
export type Page = { path: string; content: string }
export type Want = { path: string; title: string; summary: string; keys: string[] }

export function schemaOf(root: string): Schema {
  const at = join(root, 'docs/schema/frontmatter.schema.json')
  try { return existsSync(at) ? JSON.parse(readFileSync(at, 'utf8')) as Schema : {} } catch { return {} }
}
const allowed = (s: Schema, key: string) => s.properties?.[key]?.enum?.filter((v): v is string => typeof v === 'string')
const write = (meta: Record<string, unknown>, body: string) => `---\n${stringify(meta, { lineWidth: 0 })}---\n${body}`

/** Takes out what this company's schema does not know or does not allow, and lists what it still asks for. Nothing is made up here. */
export function fit(root: string, pages: Page[]): { pages: Page[]; wants: Want[] } {
  const s = schemaOf(root), wants: Want[] = []; if (!s.properties) return { pages, wants }
  return { wants, pages: pages.map((p) => {
    const { meta, body } = split(p.content); if (!Object.keys(meta).length) return p
    const keys: string[] = []
    for (const [k, v] of Object.entries(meta)) {
      if (!(k in s.properties!)) { delete meta[k]; continue }
      const ok = allowed(s, k); if (ok?.length && typeof v === 'string' && !ok.includes(v)) { delete meta[k]; keys.push(k) }
    }
    for (const k of s.required ?? []) if (!(k in meta) && !keys.includes(k)) keys.push(k)
    if (keys.length) wants.push({ path: p.path, title: String(meta.title ?? p.path), summary: String(meta.summary ?? ''), keys })
    return { path: p.path, content: write(meta, body) }
  }) }
}

/** What to ask Claude, with how the company's own files answer the same question. */
export function question(root: string, wants: Want[]) {
  const s = schemaOf(root), keys = [...new Set(wants.flatMap((w) => w.keys))], seen: Record<string, Record<string, string[]>> = Object.fromEntries(keys.map((k) => [k, {}]))
  for (const path of listPages(root, null)) {
    const { meta } = split(readFileSync(join(root, path), 'utf8'))
    for (const k of keys) { const v = meta[k]; if (typeof v !== 'string') continue; const list = (seen[k]![v] ??= []); if (list.length < 12) list.push(`${path}: ${String(meta.title ?? '')}`) }
  }
  const field = (k: string) => { const ok = allowed(s, k); return { type: 'string', ...(ok?.length ? { enum: [...new Set([...ok, ''])] } : {}) } }
  const props = { n: { type: 'integer' }, ...Object.fromEntries(keys.map((k) => [k, field(k)])) }
  const format = { type: 'json_schema', schema: { type: 'object', additionalProperties: false, required: ['files'], properties: { files: { type: 'array', items: { type: 'object', additionalProperties: false, required: Object.keys(props), properties: props } } } } }
  const text = `This Knowledge Base asks for settings that these new files do not have yet. Fill in each one the way its existing files do. Go by what each file is about, and by the rulebook. If you cannot tell, give an empty string: a person will fill it in.\n\nThe settings to fill in: ${keys.join(', ')}\n\nHow existing files use them:\n${JSON.stringify(seen)}\n\nThe new files:\n${JSON.stringify(wants.map((w, i) => ({ n: i + 1, path: w.path, title: w.title, summary: w.summary, needs: w.keys })))}`.replace(/</g, '\\u003c')
  return { text, format, shape: z.object({ files: z.array(z.object({ n: z.number() }).catchall(z.string())) }) }
}

export function fill(root: string, pages: Page[], wants: Want[], said: { files: ({ n: number } & Record<string, unknown>)[] }): Page[] {
  const s = schemaOf(root)
  return pages.map((p) => {
    const i = wants.findIndex((w) => w.path === p.path), a = i < 0 ? undefined : said.files.find((f) => f.n === i + 1); if (!a) return p
    const { meta, body } = split(p.content)
    for (const k of wants[i]!.keys) { const v = a[k], ok = allowed(s, k); if (typeof v === 'string' && v && (!ok?.length || ok.includes(v))) meta[k] = v }
    return { path: p.path, content: write(meta, body) }
  })
}
