import { SEAT } from './path'
import { SIGN_IN } from './services'
import type { Listed, Org, Policy } from './org'

const OTHERS: Record<string, string> = { gmail: 'Gmail', calendar: 'Google Calendar', drive: 'Google Drive', meet: 'Google Meet', mercury: 'Mercury', github: 'GitHub' }
export const calledKind = (k: Listed): string => OTHERS[k] ?? (SIGN_IN as Record<string, { name: string }>)[k]?.name ?? k
export const POLICY: Record<Policy, string> = { own: 'Each person uses their own Claude key', company: 'The company gives each person a Claude key', either: 'A company key or their own, whichever a person prefers' }
/** The file in plain words, one fact on each line, so a person can read what they approve. */
export function facts(o: Org): string[] {
  return [`Name: ${o.name}`, ...(o.logo ? ['Its logo is shown to everyone in it'] : []), ...(o.about ? [`What it does: ${o.about.replace(/\s+/g, ' ')}`] : []), ...(o.works ? [`How the team works: ${o.works.replace(/\s+/g, ' ')}`] : []), ...(o.zones.length ? [`Time zones: ${o.zones.join(', ')}`] : []), `Claude: ${POLICY[o.claude]}`,
    ...o.connections.map((c) => `Everyone is offered ${calledKind(c.kind)}`), ...o.people.map((p) => `${p.name}${p.title ? `, ${p.title}` : ''}. ${SEAT[p.area]}.${p.login ? ` On GitHub as ${p.login}.` : ' GitHub username still to come.'}${p.admin ? ' Administrator.' : ''}`),
    ...o.workspaces.map((w) => `${w.area === 'everyone' ? 'Everyone' : SEAT[w.area]} starts with the workspace ${w.name}`), ...(o.by ? [`Set up by ${o.by.name}`] : [])]
}
export const inWords = (o: Org) => facts(o).map((l) => `- ${l.replace(/([\\`*_[\]])/g, '\\$1')}`).join('\n')
export function turns(was: Org, now: Org): { add: boolean; text: string }[] {
  const a = facts(was), b = facts(now)
  return [...a.filter((x) => !b.includes(x)).map((text) => ({ add: false, text })), ...b.filter((x) => !a.includes(x)).map((text) => ({ add: true, text })), ...(was.logo && now.logo && was.logo !== now.logo ? [{ add: true, text: 'The logo is a new one' }] : []), ...(was.key !== now.key ? [{ add: true, text: 'The administrator\u2019s chat key is a new one' }] : [])]
}
