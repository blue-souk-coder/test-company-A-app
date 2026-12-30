/** What an administrator sees of the connections they share. No key is ever part of it. */
export type SharedItem = {
  id: string; name: string; /** `google-file` is the file that lets everyone sign in to Google. */ kind: 'api' | 'supabase' | 'mercury' | 'mcp' | 'google-file'
  by: { login: string; name: string }; /** Everyone in the organization, whoever joins. */ all: boolean; to: string[]; /** Left out, when it goes to everyone else. */ not: string[]
  /** People with a copy on at least one computer. */ has: string[]
  /** Its key is on this computer, so it can be given to more people or replaced from here. */ mine: boolean
  /** People who had the key it still uses, and should not any more. */ had: string[]
}
/** A computer that something is waiting for. An administrator says yes to exactly this one. */
export type SharedAsk = { login: string; name: string; pub: string; code: string; at: string; /** They already receive things on another computer. */ again: boolean; items: { id: string; name: string }[] }
export type SharedView = {
  /** `yes`, or why nothing can be shared here. `person`: one person's account owns it. */ can: 'yes' | 'person' | 'no' | 'unknown'
  items: SharedItem[]; asks: SharedAsk[]
  /** People whose computers can be given something today. */ people: { login: string; name: string; computers: { pub: string; code: string; at: string }[] }[]
  /** Chosen for this person, and not here yet. */ waiting: { id: string; name: string; by: string }[]
  /** The file from Google is on this computer, and nobody else has been given it. */ google: boolean
  /** How this computer names itself, to read out to an administrator. */ code: string
  /** People the organization file calls administrators, and GitHub does not. Nothing they post is believed. */ doubt: string[]
}
export const NOTHING: SharedView = { can: 'unknown', items: [], asks: [], people: [], waiting: [], google: false, code: '', doubt: [] }
export type Handover = {
  /** Null wherever GitHub did not say. */ org: string; owner: boolean | null
  owners: { login: string; name: string; you: boolean; listed: boolean }[] | null
  others: { login: string; how: 'owner' | 'member' | 'guest' | 'invited'; admin: boolean }[] | null
  inside: number; /** Keys that open the Knowledge Base for a machine, not a person. */ machines: string[] | null
  /** Invitations to the GitHub organization itself. */ pending: { login: string; admin: boolean }[] | null
}
