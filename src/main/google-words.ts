import { readFileWords } from './bring'

/** Google answers for machines. These turn each answer into the few words that matter, so more of a company's past fits in one reading. */
type Part = { mimeType?: string; headers?: { name: string; value: string }[]; body?: { data?: string }; parts?: Part[] }
type Letter = { id: string; threadId: string; snippet?: string; payload?: Part }
const LETTER = 12_000
const plain = (html: string) => html.replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, '\'').replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ').replace(/\n\s*\n\s*/g, '\n\n').trim()
/** Without the older messages quoted underneath, which are read in their own right. */
const fresh = (t: string) => t.replace(/\r/g, '').split(/\n(?:On .{8,200}wrote:|-{2,} ?(?:Original|Forwarded) message ?-{2,}|From: .+\nSent: )/s)[0]!.replace(/^>.*$/gm, '').replace(/\n{3,}/g, '\n\n').trim()
const heads = (p?: Part) => Object.fromEntries((p?.headers ?? []).filter((h) => /^(from|to|cc|date|subject)$/i.test(h.name)).map((h) => [h.name.toLowerCase(), h.value])) as Record<string, string>

export function letter(text: string): string {
  try {
    const m = JSON.parse(text) as Letter; if (!m.payload) return text
    const words: string[] = [], rich: string[] = [], walk = (p: Part) => { const d = p.body?.data; if (d && p.mimeType === 'text/plain') words.push(Buffer.from(d, 'base64url').toString('utf8')); if (d && p.mimeType === 'text/html') rich.push(plain(Buffer.from(d, 'base64url').toString('utf8'))); p.parts?.forEach(walk) }
    walk(m.payload); const said = fresh(words.join('\n').trim() || rich.join('\n'))
    return JSON.stringify({ id: m.id, threadId: m.threadId, ...heads(m.payload), text: said.slice(0, LETTER) || 'There are no words in this message' })
  } catch { return text }
}
/** One line for each message: when, who, what about, and how it begins. */
export const line = (text: string) => { const m = JSON.parse(text) as Letter, h = heads(m.payload), day = new Date(h.date ?? ''); return [m.id, Number.isNaN(+day) ? h.date ?? '' : day.toISOString().slice(0, 10), h.from, `to ${(h.to ?? '').slice(0, 120)}`, h.subject || 'no subject', plain(m.snippet ?? '').slice(0, 160)].join(' | ') }

type Event = { id: string; status?: string; summary?: string; start?: { dateTime?: string; date?: string }; attendees?: { email?: string; displayName?: string; resource?: boolean; self?: boolean; responseStatus?: string }[]; organizer?: { email?: string }; description?: string; recurringEventId?: string; attachments?: { title?: string; fileId?: string }[] }
export function events(text: string): string {
  try {
    const d = JSON.parse(text) as { items?: Event[]; nextPageToken?: string }; if (!d.items) return text
    return `${d.items.filter((e) => e.status !== 'cancelled').map((e) => [(e.start?.dateTime ?? e.start?.date ?? '').slice(0, 16), e.summary ?? 'Busy', `with ${(e.attendees ?? []).filter((a) => !a.resource).slice(0, 12).map((a) => a.displayName || a.email).join(', ') || 'nobody else'}`, ...(e.attendees?.some((a) => a.self && a.responseStatus === 'declined') ? ['you declined this'] : []), ...(e.recurringEventId ? [`repeats (${e.recurringEventId.slice(0, 40)})`] : []), ...(e.description ? [plain(e.description).replace(/\s+/g, ' ').slice(0, 200)] : []), ...(e.attachments ?? []).map((a) => `attached: ${a.title} (${a.fileId})`)].join(' | ')).join('\n') || 'No events in this period'}${d.nextPageToken ? `\nMore: ask again with pageToken=${d.nextPageToken}` : ''}`
  } catch { return text }
}

const KINDS: Record<string, string> = { 'application/pdf': '.pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx', 'application/msword': '.doc', 'application/rtf': '.rtf', 'text/plain': '.txt', 'text/markdown': '.md', 'text/csv': '.csv', 'text/html': '.html' }
/** The words of a PDF or Word file kept in Drive. */
export async function words(r: Response): Promise<string> {
  const kind = KINDS[(r.headers.get('content-type') ?? '').split(';')[0]!.trim()]
  if (!kind) throw new Error('That kind of file has no words to read here')
  if (Number(r.headers.get('content-length') ?? 0) > 10 * 1024 * 1024) throw new Error('That file is too large to read here. The limit is 10 MB.')
  return (await readFileWords(`file${kind}`, Buffer.from(await r.arrayBuffer()).toString('base64'))).text
}
