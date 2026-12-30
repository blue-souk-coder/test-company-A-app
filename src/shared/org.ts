import { z } from 'zod'
import { CHIEF } from './chief'
import { SEATS, type Seat } from './path'
import { GOOGLE_KINDS, SIGN_IN, type GoogleKind, type SignInKind } from './services'
import { STONES, SYMBOLS, type Workspace } from './types'

/**
 * What an organization decided once, for everyone who joins it. It is one small file in the Knowledge Base, holds nothing secret, and gives nobody
 * any rights: who may read, save or administer is only ever GitHub's answer. The assistant can read it and has no way to write it.
 */
export const ORG_FILE = '.claude/organization.json', FORMAT = 1
export const POLICIES = ['own', 'company', 'either'] as const
export type Policy = (typeof POLICIES)[number]
/** Connections a whole organization can list, because each person signs in to them as themselves. Anything that needs one shared key is not among them. */
export const LISTED = [...GOOGLE_KINDS, 'mercury', 'github', ...(Object.keys(SIGN_IN) as SignInKind[])] as [GoogleKind, ...(GoogleKind | SignInKind | 'mercury' | 'github')[]]
export type Listed = (typeof LISTED)[number]
export const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/

/** How long a logo may be, as text. Around 30 KB, so the file stays quick to fetch. */
export const LOGO_MAX = 40_000
/** The size of a small PNG written as text, or nothing when it is anything else. A picture that says it is huge is not opened. */
export function logoSize(t: string): { w: number; h: number } | null {
  if (t.length > LOGO_MAX || !/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/.test(t)) return null
  try { const b = atob(t.slice(22, 54)), n = (i: number) => [0, 1, 2, 3].reduce((x, k) => x * 256 + b.charCodeAt(i + k), 0), w = n(16), h = n(20); return w > 0 && h > 0 && w <= 640 && h <= 640 ? { w, h } : null } catch { return null }
}
export const LogoSchema = z.string().max(LOGO_MAX).refine((t) => !t || !!logoSize(t))
const line = (n: number) => z.string().trim().max(n).regex(/^[^<>\n]*$/), folder = z.string().regex(/^[a-z][a-z0-9-]*\/([a-z0-9-]+\/)*$/)
export const PersonSchema = z.object({ login: z.union([z.literal(''), z.string().regex(LOGIN)]), name: line(60).min(1), title: line(60).default(''), area: z.enum(SEATS).catch('other'), admin: z.boolean().default(false) })
export type Person = z.infer<typeof PersonSchema>
export const SuggestionSchema = z.object({
  area: z.enum([...SEATS, 'everyone']), name: line(40).min(1), purpose: z.string().trim().min(1).max(240), symbol: z.enum(SYMBOLS).catch('compass'), stone: z.enum(STONES).catch('tide'),
  reads: z.array(folder).min(1).max(20), always: z.array(z.string().max(300)).max(8).default([]), never: z.array(z.string().max(300)).max(8).default([]), notes: z.string().max(8000).default('')
})
export type Suggestion = z.infer<typeof SuggestionSchema>
/** Kept loose at the top, so a file from a slightly newer app keeps what this one does not know when it is written again. */
export const OrgSchema = z.looseObject({
  format: z.literal(FORMAT), id: z.string().max(24), name: line(60).min(2), about: z.string().max(6000).default(''), works: z.string().max(2000).default(''), zones: z.array(z.string().max(60)).max(12).default([]),
  claude: z.enum(POLICIES), connections: z.array(z.object({ kind: z.enum(LISTED) })).max(60).default([]), people: z.array(PersonSchema).max(500).default([]),
  workspaces: z.array(SuggestionSchema).max(40).default([]), by: z.object({ name: line(60), login: z.string().regex(LOGIN) }).nullable().default(null),
  /** The administrator's public chat key. Nothing uses it to open anything yet. */
  key: z.string().regex(/^[\w-]{43}$/).nullable().default(null),
  /** Shown to everyone in it. One that is not sound is left out, and nothing else is lost. */
  logo: LogoSchema.optional().catch(undefined)
})
export type Org = z.infer<typeof OrgSchema>
export type Trouble = 'newer' | 'unreadable'

/** Reads the file as something a stranger may have written. Whatever it holds, the answer is a sound organization or a plain reason why not. */
export function readOrg(text: string): { org: Org } | { trouble: Trouble } {
  if (text.length > 600_000) return { trouble: 'unreadable' }
  let v: unknown; try { v = JSON.parse(text) } catch { return { trouble: 'unreadable' } }
  const format = typeof v === 'object' && v && 'format' in v ? (v as { format: unknown }).format : null
  if (typeof format === 'number' && Number.isInteger(format) && format > FORMAT) return { trouble: 'newer' }
  const r = OrgSchema.safeParse(v); if (!r.success) return { trouble: 'unreadable' }
  const logins = r.data.people.map((p) => p.login.toLowerCase()).filter(Boolean)
  return new Set(logins).size === logins.length ? { org: r.data } : { trouble: 'unreadable' }
}
const SECRET = /(?<![A-Za-z0-9])(?:(?:ghp_|gho_|ghu_|ghs_|github_pat_|AKIA)[A-Za-z0-9_]{12,}|sk-[A-Za-z0-9_-]{16,}|xox[abp]-[A-Za-z0-9-]{10,}|GOCSPX-[\w-]{10,})/
/** The file as it is saved: always in the same order, so two people's versions compare line by line. Anything that looks like a key stops it. */
export function writeOrg(o: Org): string {
  const { format, id, name, about, works, zones, claude, connections, people, workspaces, by, key, logo, ...rest } = OrgSchema.parse(o), put = (logo?: string) => `${JSON.stringify({ format, id, name, about, works, zones, claude, connections, people, workspaces, by, key, ...rest, ...(logo ? { logo } : {}) }, null, 2)}\n`
  if (SECRET.test(put())) throw new Error('Something in it looks like a password or key. Take it out first.')
  return put(logo)
}
/** Rules that bind everyone, or say who decides. Changing one of them asks for a second yes. */
export const bindsAll = (was: Org | null, now: Org | null): boolean => {
  const of = (o: Org | null) => o && JSON.stringify([o.claude, o.id, o.key, o.by?.login.toLowerCase() ?? '', o.people.filter((p) => p.admin).map((p) => p.login.toLowerCase()).sort()])
  return !!was && of(was) !== of(now)
}

/** Everything the administrator has filled in so far. It stays on their computer until Launch, and nothing in it is secret. */
export type OrgStep = 'list' | 'about' | 'home' | 'claude' | 'google' | 'connections' | 'people' | 'workspaces' | 'review' | 'launch' | 'ready'
export const ORG_STEPS: OrgStep[] = ['list', 'about', 'home', 'claude', 'google', 'connections', 'people', 'workspaces', 'review', 'launch', 'ready']
const Draft = {
  logo: LogoSchema,
  at: z.enum(ORG_STEPS as [OrgStep, ...OrgStep[]]), name: line(60), about: z.string().max(6000), works: z.string().max(2000), zones: z.array(z.string().max(60)).max(12),
  /** `fresh` makes a new Knowledge Base in `owner`. `link` uses one that is on GitHub already. `move` takes the one this person has now into `owner`. */
  home: z.object({ how: z.enum(['', 'fresh', 'link', 'move']), owner: z.string().max(39), repoName: z.string().max(80), repo: z.string().max(200) }),
  you: z.object({ name: line(60), title: line(60), area: z.enum(SEATS) }),
  claude: z.enum(POLICIES), google: z.enum(['', 'done', 'asked', 'later']), connections: z.array(z.enum(LISTED)).max(60), people: z.array(PersonSchema).max(500), peopleLater: z.boolean(), workspaces: z.array(SuggestionSchema).max(40).nullable(),
  /** Said yes to people and services being named in a Knowledge Base anyone can read. */
  named: z.boolean()
}
export const DraftPatch = z.object(Draft).partial()
export type OrgDraft = z.infer<z.ZodObject<typeof Draft>> & { /** What Launch has already finished, so it can carry on where it stopped. */ done: string[]; /** The repository Launch began to make, which is therefore ours to go on filling. */ began: string }
export const EMPTY: OrgDraft = { logo: '', at: 'list', name: '', about: '', works: '', zones: [], home: { how: '', owner: '', repoName: '', repo: '' }, you: { name: '', title: '', area: 'lead' }, claude: 'company', google: '', connections: [], people: [], peopleLater: false, workspaces: null, named: false, done: [], began: '' }

/** Reads people out of whatever was pasted: a spreadsheet, a list with commas, or one name on each line. */
export function readPeople(text: string): Person[] {
  const area = (t: string): Seat | null => { const l = t.toLowerCase(); return /^(all|lead|leadership|the whole company|founders?|executive|management)$/.test(l) ? 'lead' : /^(tech|technology|engineering|product|it|development)$/.test(l) ? 'technology' : /^(money|finance|accounting|accounts)$/.test(l) ? 'money' : /^(sales|customers?|support)$/.test(l) ? 'sales' : /^(marketing|brand|content)$/.test(l) ? 'marketing' : /^(operations|ops|logistics)$/.test(l) ? 'operations' : null }
  const guess = (title: string): Seat => /\b(ceo|founder|president|general manager|owner)\b/i.test(title) ? 'lead' : /market|brand|content|design/i.test(title) ? 'marketing' : /engineer|develop|technical|technology|cto|product|data/i.test(title) ? 'technology' : /financ|account|cfo|book-?keep/i.test(title) ? 'money' : /sales|customer|support|account manager/i.test(title) ? 'sales' : /operat|logist|warehouse|office/i.test(title) ? 'operations' : 'other'
  const out: Person[] = []
  for (const raw of text.split(/\r?\n/).slice(0, 500)) {
    const cells = raw.split(raw.includes('\t') ? '\t' : raw.includes(';') ? ';' : ',').map((c) => c.replace(/[<>]/g, '').replace(/^["'\s]+|["'\s]+$/g, '').replace(/^\s*(?:[-*\u2022]|\d+[.)])\s+/, '')).filter(Boolean)
    if (!cells.length || (/^(full )?name$/i.test(cells[0]!) && cells.length > 1)) continue
    const p: Person = { login: '', name: '', title: '', area: 'other', admin: false }; let said: Seat | null = null
    for (const c of cells) {
      const at = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([A-Za-z0-9-]{1,39})\/?$/i.exec(c)?.[1] ?? /^@([A-Za-z0-9-]{1,39})$/.exec(c)?.[1]
      if (at && LOGIN.test(at)) p.login = at
      else if (/^(admin|administrator)$/i.test(c)) p.admin = true
      else if (/@.+\./.test(c)) continue // An email address has no use here, and is not kept
      else if (!p.name) p.name = c.slice(0, 60)
      else if (!said && area(c)) said = area(c)
      else if (!p.title) p.title = c.slice(0, 60)
      else if (!p.login && LOGIN.test(c) && !/\s/.test(c)) p.login = c
    }
    if (!p.name) { if (!p.login) continue; p.name = p.login }
    p.area = said ?? guess(p.title); if (!out.some((x) => p.login ? x.login.toLowerCase() === p.login.toLowerCase() : x.name === p.name)) out.push(p)
  }
  return out
}

/** Where the installers are. Shown in the welcome message, and on the screen of an app that is too old. */
export const DOWNLOAD = 'https://github.com/blue-souk-coder/test-company-A-app/releases/latest'
export const welcome = (o: { name: string; id: string; claude: Policy }) => `Hello, and welcome to the ${o.name} Knowledge Base. It is one app for our files, our team chat and an assistant named ${CHIEF.name}.

1. Accept nothing by email yet. The app does it for you.
2. Download the app: ${DOWNLOAD}
3. Open it and type our Organization ID: ${o.id}
4. Sign in to GitHub, or create a free account there first.

${o.claude === 'own' ? 'You will need a Claude key of your own. The app shows you how to get one.' : o.claude === 'company' ? 'You will need a Claude key. I will send you yours separately, so please do not ask for it in a group chat.' : 'You will need a Claude key. Use your own, or ask me for one.'}

It takes about five minutes. The ID is an address, not a password: it only works for people who were invited.`
export const askFor = (name: string) => `Hi, I am setting up our Knowledge Base${name ? ` for ${name}` : ''}. Could you send me your GitHub username? If you do not have an account, you can create a free one at https://github.com/signup. Your username is at the top of your profile page there.`
export const inviteMe = (login: string) => `Hi, could you invite me to our Knowledge Base? My GitHub username is ${login}.`

/** The part of the file a person receives when they join: workspaces for their own area, and those meant for everyone. */
export const forArea = (o: Pick<Org, 'workspaces'>, area: Seat): Omit<Workspace, 'id'>[] => o.workspaces.filter((w) => w.area === area || w.area === 'everyone').map(({ area: _, ...w }) => ({ ...w, members: ['everyone'], recurring: [], save_prompts: 'when-finished' }))

export type PersonState = { login: string; name: string; title: string; area: Seat; admin: boolean; /** `joined` has said yes to the invitation. `asked` has one waiting. `expired` had one for seven days. `none` was never sent one. `username` has no GitHub name here yet. */ state: 'joined' | 'asked' | 'expired' | 'none' | 'username' | 'unknown'; chat: boolean; since?: string; listed: boolean }
export type Home = { login: string; name: string; owner: boolean; /** Whether this person may make a repository there. Null when GitHub did not say. */ may: boolean | null; plan: 'free' | 'paid' | '' }
/** What GitHub says about an ID, for the person signed in on this computer. `none` never tells whether the ID leads anywhere. */
export type JoinView =
  | { state: 'wrong' | 'signed-out' | 'offline' }
  | { state: 'none' | 'expired'; login: string; by?: string }
  | { state: 'invited'; login: string; by: { login: string; name: string }; chat: boolean; days: number }
  | { state: 'ready'; login: string; repo: string }
export type Joined = { state: 'set' | 'unfinished' | Trouble; org: Org | null; you: Person | null; chat: boolean; canSave: boolean }
export type OrgView = { /** The file as everyone here has it, or null. */ org: Org | null; trouble: Trouble | null; draft: OrgDraft | null; /** GitHub's answer, never a setting. Null until it has answered. */ admin: boolean | null; /** An organization account owns it, not one person. */ owned: boolean | null; left: ('google' | 'people' | 'usernames' | 'second')[] }
/** Where someone can ask a person for help with setup. While it is empty, the app offers nothing. */
export const HELP = ''
/** What to send whoever looks after Google, so they can do that part by themselves. */
export const googleSteps = (name: string) => `Hi, could you let our Knowledge Base app sign in with Google${name ? ` for ${name}` : ''}? It takes about 15 minutes, once, and it is free. You need to be an administrator of our Google Workspace.

1. Make a project called Knowledge Base: ${CLOUD.project}
2. Turn on Gmail, Calendar, Drive and Meet for it: ${CLOUD.parts}
3. Tell Google about the app: ${CLOUD.about}
   Name it Knowledge Base, and under Audience choose Internal, so only our own people can use it.
4. Make a sign-in for it: ${CLOUD.client}
   Choose Desktop app as the type, name it Knowledge Base, and press Create. Then download the JSON file.
5. Send me that file in a private message, not in a group chat.

The app only ever reads. It cannot send, change or delete anything.`
export const CLOUD = { project: 'https://console.cloud.google.com/projectcreate', parts: 'https://console.cloud.google.com/flows/enableapi?apiid=gmail.googleapis.com,calendar-json.googleapis.com,drive.googleapis.com,meet.googleapis.com', about: 'https://console.cloud.google.com/auth/overview', client: 'https://console.cloud.google.com/auth/clients/create' }
export const NEW_ORG = 'https://github.com/account/organizations/new?plan=free'
export const orgSteps = (name: string) => `Hi, could you make a free GitHub organization${name ? ` for ${name}` : ''}? Our Knowledge Base will live there, so it belongs to the company and not to one person.

1. Open ${NEW_ORG}
2. Choose a name, enter a contact email, and say it belongs to a business.
3. Under People, invite me and make me an Owner, so I can finish setting it up.`
