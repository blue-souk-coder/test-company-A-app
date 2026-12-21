import type Anthropic from '@anthropic-ai/sdk'
import picomatch from 'picomatch'
import { z } from 'zod'
import { listPages, readPage, searchPages } from './kb/pages'
import { ProposeInput, type Stored } from './kb/proposals'

export type ToolContext = {
  root: string; reads: string[] | null
  activity(text: string): void
  draft(input: z.infer<typeof ProposeInput>): Promise<Stored>
  deliver(title: string, body: string): string
}

const schemas = {
  list_files: z.object({ pattern: z.string().max(200).optional() }),
  read_file: z.object({ path: z.string().min(1).max(300) }),
  search: z.object({ text: z.string().min(1).max(200) }),
  propose_change: ProposeInput,
  finish_deliverable: z.object({ title: z.string().trim().min(3).max(120), body: z.string().trim().min(20).max(200_000) })
}
export type ToolName = keyof typeof schemas

const str = (description: string) => ({ type: 'string' as const, description })
const DEFS: Record<ToolName, Omit<Anthropic.Beta.BetaTool, 'name'>> = {
  list_files: { description: 'List pages in the Knowledge Base. Use it to see what exists in a folder.', input_schema: { type: 'object', properties: { pattern: str('Optional glob such as finance/**') }, additionalProperties: false } },
  read_file: { description: 'Read one page in full, with any warnings about its age or status. Read a page before relying on it.', input_schema: { type: 'object', properties: { path: str('Path such as operations/shipping-carriers.md') }, required: ['path'], additionalProperties: false } },
  search: { description: 'Find pages by plain words. Returns the best matches with a short excerpt.', input_schema: { type: 'object', properties: { text: str('A few words to look for') }, required: ['text'], additionalProperties: false } },
  propose_change: {
    description: 'Draft new or changed pages for a person to look over. Give the full text of each page, including its settings block. This saves nothing: only the person can approve it. If the result lists problems, fix them by calling again with the same proposal_id.',
    input_schema: { type: 'object', properties: {
      title: str('Short title of the change in plain words'), summary: str('What changes and why, with the source, in one or two sentences'),
      files: { type: 'array', items: { type: 'object', properties: { path: str('Path ending in .md'), content: str('The whole page') }, required: ['path', 'content'], additionalProperties: false } },
      proposal_id: str('Only when revising a draft from this conversation')
    }, required: ['title', 'summary', 'files'], additionalProperties: false }
  },
  finish_deliverable: { description: 'Hand over a finished piece of work, such as a report, checklist or summary. The app shows it and asks once whether to keep it. This saves nothing.', input_schema: { type: 'object', properties: { title: str('Short title'), body: str('The finished text in Markdown, starting with a # title') }, required: ['title', 'body'], additionalProperties: false } }
}

export function toolDefs(allowed: Set<string>): Anthropic.Beta.BetaTool[] {
  return (Object.keys(DEFS) as ToolName[]).filter((n) => allowed.has(n)).map((name) => ({ name, ...DEFS[name], eager_input_streaming: true }))
}

export async function runTool(name: string, input: unknown, allowed: Set<string>, ctx: ToolContext): Promise<{ content: string; is_error?: boolean }> {
  if (!allowed.has(name) || !(name in schemas)) return { content: 'There is no such tool here', is_error: true }
  const parsed = schemas[name as ToolName].safeParse(input)
  if (!parsed.success) return { content: JSON.stringify({ INVALID_INPUT: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) }), is_error: true }
  try {
    switch (name as ToolName) {
      case 'list_files': {
        const { pattern } = parsed.data as z.infer<typeof schemas.list_files>
        ctx.activity('Looking through the Knowledge Base')
        const all = listPages(ctx.root, ctx.reads)
        const some = pattern ? ((match) => all.filter((f) => match(f)))(picomatch(pattern, { dot: true })) : all
        return { content: some.slice(0, 400).join('\n') || 'No pages match' }
      }
      case 'read_file': {
        const page = readPage(ctx.root, (parsed.data as { path: string }).path, ctx.reads)
        ctx.activity(`Reading ${page.title}`)
        return { content: `${page.warnings.map((w) => `NOTE: ${w}\n`).join('')}<page path="${page.path}">\n${page.raw}\n</page>` }
      }
      case 'search': {
        const { text } = parsed.data as { text: string }
        ctx.activity(`Searching for "${text}"`)
        const hits = searchPages(ctx.root, text, ctx.reads, 15)
        return { content: hits.map((h) => `${h.path} (${h.title}${h.status ? `, ${h.status}` : ''}): ${h.excerpt}`).join('\n') || 'Nothing found' }
      }
      case 'propose_change': {
        ctx.activity('Drafting the page')
        const p = await ctx.draft(parsed.data as z.infer<typeof ProposeInput>)
        return { content: JSON.stringify({ proposal_id: p.id, pages: p.files.map((f) => f.path), problems: p.problems, next: p.problems.length ? 'Fix these problems and call again with this proposal_id' : 'Shown to the person, who decides whether to approve it' }) }
      }
      case 'finish_deliverable': {
        const d = parsed.data as { title: string; body: string }
        return { content: ctx.deliver(d.title, d.body) }
      }
    }
  } catch (e) { return { content: (e as Error).message, is_error: true } }
}
