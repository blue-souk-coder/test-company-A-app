/** A workspace keeps its description, the tools it involves, what it produces and what it watches as plain sections in its notes. */
export const PART = { about: 'About this workspace', tools: 'Tools the person uses', produces: 'What this workspace produces', watches: 'What to keep an eye on', asks: 'Good first requests' } as const
type Part = keyof typeof PART
const AFTER: Partial<Record<Part, string>> = {
  produces: 'Hand each of these over as finished work, so the person can choose to keep it.',
  tools: 'These are not connected, so you cannot open them. When you need something from one, ask the person to paste or export it.'
}
const split = (notes: string) => notes.split(/^(?=## )/m)
const body = (notes: string, part: Part) => split(notes).find((p) => p.startsWith(`## ${PART[part]}\n`))?.replace(/^.*\n/, '').trim() ?? ''
const list = (notes: string, part: Part) => body(notes, part).split('\n').flatMap((l) => { const m = /^- (.+)/.exec(l); return m ? [m[1]!.trim()] : [] })
export const about = (notes: string) => body(notes, 'about')
export const tools = (notes: string) => list(notes, 'tools')
export const produces = (notes: string) => list(notes, 'produces')
export const watches = (notes: string) => list(notes, 'watches')
export const requests = (notes: string) => list(notes, 'asks')

/** Rewrites one section and leaves everything else in the notes as it was. */
export function putPart(notes: string, part: Part, value: string | string[]): string {
  const text = Array.isArray(value) ? value.map((v) => v.replace(/\s+/g, ' ').trim()).filter(Boolean).map((v) => `- ${v}`).join('\n') : value.replace(/^#+\s*/gm, '').trim()
  const fresh = text ? `## ${PART[part]}\n\n${text}${AFTER[part] ? `\n\n${AFTER[part]}` : ''}` : '', all = split(notes).map((p) => p.trim()).filter(Boolean)
  const heads = Object.values(PART).map((h) => `## ${h}\n`), mine = `## ${PART[part]}\n`, at = all.findIndex((p) => p.startsWith(mine))
  if (at >= 0) all.splice(at, 1, fresh)
  else { const order = heads.indexOf(mine), next = all.findIndex((p) => heads.findIndex((h) => p.startsWith(h)) > order); all.splice(next < 0 ? all.length : next, 0, fresh) }
  return all.filter(Boolean).join('\n\n')
}
export const writeNotes = (name: string, p: { about?: string; tools?: string[]; items: string[]; asks: string[]; watch?: string[] }) =>
  ([['about', p.about ?? ''], ['tools', p.tools ?? []], ['produces', p.items], ['watches', p.watch ?? []], ['asks', p.asks]] as const).reduce((n, [part, value]) => putPart(n, part, value as string | string[]), `# ${name}`)
