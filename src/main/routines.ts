import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Settings } from '../shared/types'
import { listPages, split } from './kb/pages'
import { dayKey } from './rhythm'

export type OpenItem = { owner: string; task: string; due: string; proposed: boolean; path: string; mine: boolean }
const LINE = /^\s*[-*] \[ \] @([^:\n]{1,60}):\s*(.+?)(?:\s*\(due (\d{4}-\d{2}-\d{2})(, proposed)?\))?\s*$/gm
/** Every open action in the record, soonest first. Ticked ones, old files and templates drop out. */
export function openItems(root: string, name: string): OpenItem[] {
  const me = name.trim().toLowerCase(), first = me.split(/\s+/)[0] ?? '', out: OpenItem[] = []
  for (const path of listPages(root, null)) {
    if (/^(docs|archive)\//.test(path)) continue
    const { meta, body } = split(readFileSync(join(root, path), 'utf8'))
    if (['superseded', 'archived', 'deprecated'].includes(String(meta.status))) continue
    for (const [, owner, task, due = '', proposed] of body.matchAll(LINE)) { const who = owner!.trim().toLowerCase(); out.push({ owner: owner!.trim(), task: task!.trim(), due, proposed: !!proposed, path, mine: !!me && (who === me || who === first) }) }
  }
  return out.sort((a, b) => (a.due || '9').localeCompare(b.due || '9'))
}

/** Work that starts by itself when someone switches it on. Each ends in a report or a draft, never a save. */
export const ROUTINES = { meetings: { at: '17:00', days: [1, 2, 3, 4, 5], title: 'Meeting notes' }, sweep: { at: '16:00', days: [5], title: 'Weekly check' } } as const
export type Routine = keyof typeof ROUTINES
/** Due from its time until midnight, so a Mac that was asleep catches up the same day. */
export function routineDue(r: Routine, s: Pick<Settings, 'routines'>, now: Date): boolean {
  const { at, days } = ROUTINES[r], mine = s.routines[r]
  return mine.on && mine.last !== dayKey(now) && (days as readonly number[]).includes(now.getDay()) && `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}` >= at
}
export function routineRequest(r: Routine, now: Date, last: string, google = ''): string {
  if (r === 'sweep') return `Do the weekly check of the Knowledge Base. Today is ${dayKey(now)}.

1. List files whose next_review date has passed, with the owner.
2. Have kb-consistency look for active files that contradict each other, and quote both sides with their files.
3. Say what changed this week, grouped by folder. Point out any change to AGENTS.md, the policies or the schema.

Only report. Do not draft or change anything. If all is well, say so in one line.`
  return `File the meeting notes from ${last ? `after ${last}` : 'the last 7 days'} until now, using the connection ${google}.

1. Find the meeting notes and the transcripts. In Google Drive they are the Gemini notes. Read the transcript when there is one, not only the summary.
2. Skip any meeting already filed: search meetings/ for its document ID in source_document.
3. For each new meeting, write a file in meetings/YYYY/MM/<type>/ from docs/templates/meeting-note.md: attendees, decisions, and actions under "## Actions and owners" as "- [ ] @owner: task (due YYYY-MM-DD)". If no date was agreed, suggest one and write "(due YYYY-MM-DD, proposed)". Use the spellings in docs/glossary.md.
4. Put the document ID in source_document and its link in source_url. Leave out private remarks about people.
5. Propose them together in one draft for me to approve.

End with what you filed and, if a calendar is connected, any meeting on it today that has no notes. If there is nothing new, say so in one line and draft nothing.`
}
