/**
 * What may leave this computer about a crash. Nothing is searched for and removed: every word is dropped unless it is on the short list
 * below, so a name nobody thought of cannot slip through. The same goes for places in the code, which must be the app's own files.
 */
const WORDS = new Set(`a after already an and argument arguments array assign async at await be before bigint boolean buffer call callback cannot circular class closed code constructor convert could
data defined delete destroyed did directory disk end ended error exceeded exist exists expected expression extensible failed file for found from function handle has have identifier in input instance instanceof invalid is
it iterable iterator json large length limit loop maximum memory method missing module must never no not null number object of off on only open operation or out parse parameter pending permission promise properties property
prototype range read reading received reference regular rejected renderer required size stack state stream string structure super symbol syntax than that the this timed timeout to token too type undefined unexpected
unhandled unknown unterminated valid value values was when while with write writing already initialized initialization lexical declaration access`.split(/\s+/))
const CODES = new Set(['EACCES', 'EADDRINUSE', 'EBADF', 'EBUSY', 'ECONNREFUSED', 'ECONNRESET', 'EEXIST', 'EINVAL', 'EIO', 'EISDIR', 'EMFILE', 'ENOENT', 'ENOMEM', 'ENOSPC', 'ENOTDIR', 'ENOTEMPTY', 'ENOTFOUND', 'EPERM', 'EPIPE', 'EROFS', 'ETIMEDOUT', 'EXDEV'])
const TYPES = new Set(['Error', 'TypeError', 'RangeError', 'ReferenceError', 'SyntaxError', 'EvalError', 'URIError', 'AggregateError', 'DOMException', 'CommandError', 'AbortError', 'ZodError', 'NotFoundError', 'InvalidStateError', 'QuotaExceededError'])
const GONE = '\u2026'

/** A crash in words from the list, with a mark wherever something was left out. Anything between quotation marks goes first, because that is where a value is. */
export function safeWords(message: string, hide: string[] = []): string {
  const banned = new Set(hide.flatMap((h) => h.toLowerCase().split(/[^\p{L}\p{N}]+/u)).filter((w) => w.length > 2))
  // Two of the same mark enclose a value. An apostrophe inside a word does not
  const bare = message.slice(0, 2000).replace(/(?<![\p{L}\p{N}])(["'`])[\s\S]*?\1(?![\p{L}\p{N}])/gu, ` ${GONE} `).replace(/["\u201c`][\s\S]*$/u, ` ${GONE}`)
  const out: string[] = []
  for (const raw of bare.split(/\s+/)) {
    if (!raw) continue
    const m = /^\(?([A-Za-z]+)([.,:;)]*)$/.exec(raw), word = m?.[1] ?? '', fine = !!m && !banned.has(word.toLowerCase()) && (CODES.has(word) || (WORDS.has(word.toLowerCase()) && /^[A-Z]?[a-z]+$|^JSON$/.test(word)))
    if (fine) out.push(word); else if (out.at(-1) !== GONE) out.push(GONE)
  }
  return out.slice(0, 60).join(' ')
}
export const safeType = (name: string) => (TYPES.has(name) ? name : 'Error')

export type Frame = { fn: string; file: string; line: number; col: number }
/** Where in the app's own code it happened. A place outside the app, and any folder on the way to it, is left out. A function can take its name from somebody's data, so a name stays only when `code`, the app's own file, has it written in it. */
export function safeFrames(stack: string, hide: string[] = [], code: (file: string) => string = () => ''): Frame[] {
  const banned = hide.map((h) => h.toLowerCase()).filter((h) => h.length > 2), known = (t: string) => banned.some((h) => t.toLowerCase().includes(h))
  return stack.split('\n').flatMap((l): Frame[] => {
    const at = /^\s*at (?:(.*) \()?([^()]*?):(\d{1,7}):(\d{1,7})\)?\s*$/.exec(l); if (!at) return []
    const path = at[2]!.replaceAll('\\', '/'), i = path.lastIndexOf('/out/'), own = i < 0 ? null : /^out\/(?:main|preload|renderer|phone)\/(?:[\w-]{1,40}\/){0,2}[\w.-]{1,60}\.(?:js|cjs|mjs)$/.exec(path.slice(i + 1)), inside = /^node:(?:internal\/)?[a-z_]+(?:\/[a-z_]+){0,3}$/.exec(path)
    const file = own?.[0] ?? inside?.[0]; if (!file || known(file)) return []
    const said = (at[1] ?? '').replace(/ \[as .*$/, '').replace(/^(?:async |new )+/, ''), text = own && said ? code(file) : '', fn = /^[\w$]{1,40}(?:\.[\w$]{1,40}){0,2}$/.test(said) && !known(said) && said.split('.').every((w) => new RegExp(`(?<![\\w$])${w.replace(/\$/g, '\\$')}(?![\\w$])`).test(text)) ? said : ''
    return [{ fn, file, line: Number(at[3]), col: Number(at[4]) }]
  }).slice(0, 30)
}

/** Keys and passwords somebody pasted by mistake. Used on what a person writes to us, and the person sees the result before it goes. */
const KEYS = [
  /-----BEGIN [^-]+-----[\s\S]*?(?:-----END [^-]+-----|$)/g, /\bsk-[A-Za-z0-9_-]{12,}/g, /\bsk_(?:live|test)_\w{8,}/g, /\b(?:gh[pousr]_|github_pat_)\w{12,}/g, /\bAIza[\w-]{20,}/g, /\bya29\.[\w.-]{12,}/g, /\bGOCSPX-[\w-]{10,}/g, /\bxox[a-z]-[\w-]{8,}/g, /\bAKIA[A-Z0-9]{12,}/g,
  /\beyJ[\w-]{8,}\.[\w-]{8,}(?:\.[\w-]*)?/g, /\b(?:secret|ntn|pat|shpat|shpss|pk|rk|whsec|glpat|npm|key|token)[-_:][\w-]{16,}/gi, /\bBearer\s+[\w.~+/-]{12,}=*/gi, /((?:password|passcode|passwort|secret|api key|token)\s*(?:is|:|=)\s*)\S+/gi, /\b(?=[\w+/-]*\d)(?=[\w+/-]*[A-Za-z])[\w+/-]{32,}={0,2}/g
]
export const MASK = '[a key was taken out]'
export const withoutKeys = (text: string) => KEYS.reduce((t, k) => t.replace(k, (all, lead) => (typeof lead === 'string' && all.startsWith(lead) ? `${lead}${MASK}` : MASK)), text)
