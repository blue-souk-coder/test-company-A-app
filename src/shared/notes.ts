/** A workspace keeps what it produces, what it watches, and a few first questions, as plain lists in its notes. */
const PRODUCES = 'What this workspace produces', WATCHES = 'What to keep an eye on', ASKS = 'Good first requests'
const listUnder = (notes: string, heading: string): string[] => {
  const part = notes.split(/^## /m).find((p) => p.startsWith(`${heading}\n`))
  return part ? part.split('\n').flatMap((l) => { const m = /^- (.+)/.exec(l); return m ? [m[1]!.trim()] : [] }) : []
}
export const produces = (notes: string) => listUnder(notes, PRODUCES)
export const watches = (notes: string) => listUnder(notes, WATCHES)
export const requests = (notes: string) => listUnder(notes, ASKS)
export const writeNotes = (name: string, items: string[], asks: string[], watch: string[] = []) => {
  const part = (title: string, rows: string[], after?: string) => (rows.length ? [`## ${title}`, rows.map((i) => `- ${i}`).join('\n'), ...(after ? [after] : [])] : [])
  return [`# ${name}`, ...part(PRODUCES, items, 'Hand each of these over as finished work, so the person can choose to keep it.'), ...part(WATCHES, watch), ...part(ASKS, asks)].join('\n\n')
}
