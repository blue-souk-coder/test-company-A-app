import type { Connection } from '../shared/types'

/** What the Chief of Staff is asked to do when someone brings in the past from a service. It ends in a draft to approve, like everything else. */
export function historyRequest(c: Connection, months: number, now = new Date()): string {
  const from = new Date(now); from.setMonth(now.getMonth() - months)
  const span = months ? `from ${from.toLocaleDateString('en-CA')} to ${now.toLocaleDateString('en-CA')}` : 'from the very beginning until today'
  return `Bring the history from ${c.name} (connection ${c.id}) into the Knowledge Base, ${span}.

1. First see how much there is. If it is more than you can read in one go, start with the most recent part, work backwards, and tell me exactly which dates you covered.
2. Read it with the connection, page by page.
3. Turn it into a small number of useful pages: what happened over time, the people and companies that matter, decisions, commitments, recurring costs or topics, and open questions. Summarize. Do not copy whole messages or full transaction lists, and leave out private details about people, account numbers, and anything that looks like a password or key.
4. Have kb-ingester and kb-consistency look over the drafts.
5. Propose the pages together in one draft for me to approve. Name ${c.name} and the dates as the source on each page, and mark them status: draft.

End by telling me what you covered, what you left out, and what to bring in next. If I say "keep going", carry on from where you stopped.`
}
