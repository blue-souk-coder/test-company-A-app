/** One spelling of the company's name for everyone who joins, worked out from where its Knowledge Base lives. */
const SMALL = /^(of|and|the|for|in|on|at|by|to|a|an)$/
const flat = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
/** Capitalizes each word that was typed or stored in small letters. "eBay" and "IBM" stay as they are. */
export const proper = (name: string) => name.trim().split(/[\s_-]+/).filter(Boolean).map((w, i) => (w !== w.toLowerCase() || (i && SMALL.test(w)) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ').slice(0, 60)

export type Owner = { login: string; name?: string | null; type?: string }
/** `known` are other places the name may be written properly: the README, or what the person typed. */
export function companyName(owner: Owner, readme = '', typed = ''): string {
  const title = /^# (.+?): Knowledge Base\s*$/m.exec(readme)?.[1] ?? '', shown = owner.name?.trim() ?? ''
  if (owner.type !== 'Organization') return proper(title || typed)
  if (shown && /\s/.test(shown)) return proper(shown)
  // "papercamel" says nothing about where one word ends. The same letters written out somewhere else do.
  const spelled = [title, typed, ...(readme.match(/\b[A-Z][\w']*(?: [A-Z][\w']*)+\b/g) ?? [])].find((x) => /\s/.test(x) && flat(x) === flat(owner.login))
  return proper(spelled || shown || owner.login)
}
