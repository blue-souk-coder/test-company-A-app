/** A workspace keeps what it produces, and a few first questions, as plain lists in its notes. */
const PRODUCES = 'What this workspace produces', ASKS = 'Good first requests'
export const listUnder = (notes: string, heading: string): string[] => {
  const part = notes.split(/^## /m).find((p) => p.startsWith(`${heading}\n`))
  return part ? part.split('\n').flatMap((l) => (/^- (.+)/.exec(l)?.[1] ? [/^- (.+)/.exec(l)![1]!.trim()] : [])) : []
}
export const produces = (notes: string) => listUnder(notes, PRODUCES)
export const requests = (notes: string) => listUnder(notes, ASKS)
export const writeNotes = (name: string, items: string[], asks: string[]) =>
  [`# ${name}`, ...(items.length ? [`## ${PRODUCES}`, items.map((i) => `- ${i}`).join('\n'), 'Hand each of these over as finished work, so the person can choose to keep it.'] : []), ...(asks.length ? [`## ${ASKS}`, asks.map((i) => `- ${i}`).join('\n')] : [])].join('\n\n')
