import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { split } from './pages'

/** The six specialists from the setup guide. The Chief of Staff hands them work; people never have to pick one. */
export const CREW = {
  'kb-curator': 'Finds the right home for a page',
  'kb-ingester': 'Turns source material into pages without changing its wording',
  'kb-normalizer': 'Adds the settings every page needs',
  'kb-voice-check': 'Checks the writing against the house voice',
  'kb-consistency': 'Finds pages that contradict each other',
  'kb-registry-sweeper': 'Prepares the quarterly review of who looks after what'
} as const
export type SpecialistId = keyof typeof CREW
export const CREW_IDS = Object.keys(CREW) as [SpecialistId, ...SpecialistId[]]
export type Specialist = { id: SpecialistId; job: string; prompt: string; tools: Set<string> }

/** Looking only. Whatever a specialist's own file allows, here it can never draft or save. */
const LOOK: Record<string, string> = { Read: 'read_file', Grep: 'search', Glob: 'list_files', Bash: 'recent_changes' }
const HERE = `You are working inside the desktop app for the Chief of Staff, who gave you the task below. You can look at pages and nothing else. You cannot run commands, change files or save. Where your instructions mention running the checker or showing a diff, return your findings or the full proposed text instead: the app runs the checker itself and the person approves. Be brief and specific.`

export function loadSpecialist(root: string, id: SpecialistId): Specialist {
  const file = join(root, '.claude/agents', `${id}.md`)
  if (!existsSync(file)) throw new Error('That specialist is not in this Knowledge Base')
  const { meta, body } = split(readFileSync(file, 'utf8'))
  const tools = new Set(String(meta.tools ?? '').split(',').map((t) => LOOK[t.trim()]).filter((t): t is string => !!t))
  return { id, job: CREW[id], prompt: `${body.trim()}\n\n# Working in the app\n\n${HERE}`, tools }
}
export const crewHere = (root: string) => CREW_IDS.map((id) => ({ id, job: CREW[id], ready: existsSync(join(root, '.claude/agents', `${id}.md`)) }))
