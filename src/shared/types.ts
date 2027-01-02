import type { ResetView } from './reset'
import type { CareView, KeptReport, LauncherView, PartAsked, Rating, Told } from './care'
import type { Home, Joined, JoinView, Org, OrgDraft, OrgView, PersonState, Suggestion } from './org'
import type { Path } from './path'
import type { Handover, SharedView, Swap } from './shared'
import type { SignName } from './signs'
import { GOOGLE_KINDS, SIGN_IN, type GoogleKind, type SignInKind } from './services'
export const STONES = ['amber', 'moss', 'tide', 'heather', 'clay', 'sand', 'slate'] as const
export const SYMBOLS = ['card', 'chart', 'calendar', 'leaf', 'compass', 'box', 'people', 'book', 'spark', 'sun', 'moon', 'wave',
  'sprout', 'cup', 'bulb', 'heart', 'face-content', 'face-curious', 'face-sleepy', 'face-focused', 'face-cheerful', 'face-calm',
  'contour', 'briefcase', 'building', 'scales', 'shield', 'globe', 'pen', 'target', 'layers', 'flag', 'folder',
  'money', 'invoice', 'bank', 'growth', 'deal', 'cart', 'bag', 'tag', 'gift', 'megaphone', 'mail', 'phone', 'support', 'chat', 'coffee', 'hire', 'health', 'clock', 'tasks', 'map', 'crown', 'rocket', 'star', 'sparkles', 'bot',
  'code', 'bug', 'database', 'key', 'palette', 'camera', 'video', 'school', 'file', 'truck', 'factory', 'wrench', 'gear', 'home', 'plane', 'food', 'puzzle', 'alert', 'science'] as const
export type StoneName = (typeof STONES)[number]
/** Behind a face or symbol a person picks for themselves. Pearl is for these only, so the Knowledge Base never has to know it. */
export const BACKS = ['pearl', ...STONES] as const
export type BackName = (typeof BACKS)[number]
export type SymbolName = (typeof SYMBOLS)[number]
export const FACE = {
  build: [1, 2], hair: ['crop', 'part', 'bob', 'long', 'bun', 'curls', 'locs', 'scarf', 'shaved'], beard: ['none', 'stubble', 'moustache', 'goatee', 'full'],
  hat: ['none', 'cap', 'beanie', 'brim', 'beret'], wear: ['jacket', 'crew', 'turtleneck', 'collar'], extras: ['glasses', 'shades', 'earrings', 'necklace', 'nose', 'brow', 'tattoo', 'freckles']
} as const
export type Face = { build: 1 | 2; hair: (typeof FACE.hair)[number]; skin: number; tone: number; beard: (typeof FACE.beard)[number]; hat: (typeof FACE.hat)[number]; wear: (typeof FACE.wear)[number]; extras: (typeof FACE.extras)[number][] }
/** A face, when there is one, is shown in place of the symbol. */
export type Look = { stone: BackName; symbol: SymbolName; face?: Face }
export type SavePrompts = 'when-finished' | 'end-of-chat' | 'never'

export type Recurring = { name: string; every: 'day' | 'weekday' | 'weekly' | 'monthly'; on_day?: string; at: string; enabled: boolean; ask: string }
export type Workspace = {
  id: string; name: string; purpose: string; symbol: SymbolName; stone: StoneName; members: string[]
  reads: string[]; always: string[]; never: string[]; recurring: Recurring[]; save_prompts: SavePrompts; notes: string
  /** Made by this person, on this Mac only. */
  mine?: boolean
}

export type ProposalFile = { path: string; title: string; isNew: boolean; body: string; /** What changed in the organization, in words. */ turns?: { add: boolean; text: string }[] }
export type ProposalStatus = 'ready' | 'saving' | 'checking' | 'needs-founders' | 'saved' | 'discarded' | 'stuck'
export type Proposal = {
  /** The first files of a repository that had no rulebook, exactly as the app ships them. */
  first?: true
  id: string; title: string; summary: string; chatId: string | null; files: ProposalFile[]; diff: string; hash: string
  /** Something saved meanwhile changed the same words, so it has to be brought up to date first. */ behind?: true
  rules: boolean; /** Changes something that binds everyone in the organization. */ policy?: boolean; problems: string[]; status: ProposalStatus; note?: string; url?: string; createdAt: string
}

export type Deliverable = { id: string; title: string; body: string; workspace?: string | null; state: 'asking' | 'waiting' | 'quiet' | 'kept' | 'declined'
  /** The chat behind the scenes that drafts it, and why no draft came of it. */
  draft?: string; said?: string }
/** A commit being drafted behind the scenes. `share` is how far along it seems, from the steps taken so far. */
export type Drafting = { chat: string; title: string; doing: string; share: number; pieces: string[]; /** Has not begun yet. */ waiting?: true }
/** A PDF, document, spreadsheet or set of slides made in a chat. It waits on this Mac until the person saves a copy. */
export type MadeKind = 'pdf' | 'document' | 'spreadsheet' | 'slides'
export type Made = { id: string; name: string; title: string; kind: MadeKind }
export type ChatItem =
  | { type: 'made'; made: Made }
  | { type: 'user' | 'assistant' | 'notice'; text: string }
  | { type: 'activity'; text: string }
  | { type: 'deliverable'; deliverable: Deliverable }
  | { type: 'proposal'; proposalId: string }
export type ChatView = { id: string; workspace: string | null; title: string; items: ChatItem[]; busy: boolean; updatedAt: string; cost: number
  /** Workspaces this work belongs to, when it was done with the Chief of Staff. */
  homes?: string[]
  /** Set when this chat rests in an earlier setup. */
  earlier?: string }
export type Finished = { id: string; title: string; workspace: string | null; state: Deliverable['state']; draft?: string }
export type ChatSummary = Pick<ChatView, 'id' | 'workspace' | 'title' | 'updatedAt'> & { homes: string[]; work: Finished[] }

/** Something worth making from a file. `ask` is what the assistant is told when the person picks it. */
export type Offer = { title: string; why: string; ask: string }
/** A file someone added in setup or Settings, kept on this Mac until they start on it or let it go. */
export type Book = { id: string; name: string; about: string; offers: Offer[]; /** The offer they chose, by its place in the list. */ picked: number | null }

/** `google` is the older connection that held all of Google in one. */
export const KINDS = [...GOOGLE_KINDS, 'mercury', 'google', 'supabase', 'github', 'api', 'mcp', ...(Object.keys(SIGN_IN) as SignInKind[])] as const
export type ConnectionKind = (typeof KINDS)[number]
/** workspaces: null means everywhere. */
export type Connection = { id: string; kind: ConnectionKind; name: string; workspaces: string[] | null; url?: string; ok: boolean; checkedAt: string; /** Given by an administrator of the organization, who looks after it. */ by?: string; /** It works with a key, and so can be shared with others. A personal sign-in never can. */ keyed?: true }

/** One service being read for the company's past. */
export type PastSource = { id: string; name: string; kind: ConnectionKind; state: 'waiting' | 'reading' | 'done' | 'partly' | 'failed'; doing: string; found: number; /** What was read, in the reader's own words. */ covered: string; left: string }
export type PastFile = { path: string; title: string; about: string; /** Worth opening first. */ first: boolean }
export type PastStage = 'reading' | 'sorting' | 'writing' | 'checking' | 'ready' | 'kept' | 'empty' | 'stopped'
/** Bringing a company's past together, from every chosen service at once. Everything here is a draft until a person keeps it. */
export type PastView = { id: string; months: number; stage: PastStage; note: string; sources: PastSource[]; counts: { what: string; n: number }[]; latest: string[]; planned: number; written: number; picture: string; files: PastFile[]; asks: string[]; questions: string[]; proposal: string | null; chat: string | null; spent: number; most: number; /** The kept files have arrived in this Mac's copy. */ here: boolean }

/** A workspace's morning pull from its services. `day` is when it last ran, `since` what it has covered, `chat` where the result is. */
export type Pull = { on: boolean; days: 'day' | 'weekday' | 'weekly'; look: string; day: string; since: string; chat: string | null }
/** A workspace Claude suggests adding, with the services it should read. */
export type Fresh = { workspace: Omit<Workspace, 'id'>; connections: string[]; why: string; look: string }
/** Where each connected service belongs. Recommendations only: the person chooses. */
export type Plan = { ai: boolean; note?: string; places: { connection: string; workspace: string; why: string }[]; pulls: { workspace: string; look: string }[]; fresh: Fresh[]; missing: { workspace: string; service: string; why: string }[] }

/** What teammates see beside a message. Only what the person chose to show is ever sent. */
export type Card = { name: string; title?: string; company?: string }
export type TeamMessage = { id: number; channel: number; login: string; card: Card; text: string; at: string; cheers: Record<string, number>; /** Locked for another computer, so it cannot be read here. */ lost?: true; /** The mark it was given where it was written. */ own?: string }
/** Written here and not yet known to be on GitHub. `why` is there when GitHub turned it away, and `sent` while it may already have arrived. */
export type Unsent = { id: string; channel: number; text: string; at: string; why?: string; sent?: true }
/** `sign` is the chat's symbol. `mine` is true where GitHub lets this person change or delete it. */
export type TeamState = { status: 'unknown' | 'none' | 'ready' | 'offline'; repo: string; me: string; /** The connection is away. What was read before is still shown. */ offline: boolean; /** Whether this person may set the chat up. */ may: boolean; of?: { name: string; by: string }; channels: { id: number; name: string; unread: number; /** The other person, in a private conversation. */ with?: string; sign?: SignName; mine?: boolean; /** That person was taken out of the team. */ left?: true }[]; people: { login: string; card: Card; /** False until they have joined. */ here: boolean; canWrite: boolean; /** Where they came in the order of joining. */ joined: number; /** At their computer now. */ online?: true; /** When they last were, unless they hide it. */ seen?: string; /** When they last saved to the Knowledge Base, or null for never. */ saved?: string | null }[]; messages: TeamMessage[]; waiting: Unsent[] }

export type SyncState = { ok: boolean; at: string | null; head: string; behind: number; message: string; /** Files whose names this computer cannot hold. They are safe on GitHub. */ left?: string[] }
export const HUED = ['ocean', 'ice', 'sage', 'violet', 'rose', 'graphite'] as const, /** Bubbles can be white as well. Chat icons have an off-white of their own. */ TINTS = [...HUED, 'white'] as const, FINISHES = ['clear', 'frosted', 'solid'] as const, SHAPES = ['round', 'soft'] as const
/** How chats look to this person. */
export type Bubbles = { tint: (typeof TINTS)[number]; finish: (typeof FINISHES)[number]; shape: (typeof SHAPES)[number]; float: boolean }
export const GRAINS = ['both', 'glass', 'sand'] as const, FORMS = ['round', 'pebble'] as const
/** How the round chat icons look. `own` is off-white, with a slight tint of their own for each person. */
export type Orbs = { look: (typeof GRAINS)[number]; form: (typeof FORMS)[number]; tint: 'own' | (typeof HUED)[number] }
/** The color of the whole app, and of the sand when work is committed. */
export const GROUNDS = ['midnight', 'ocean', 'teal', 'forest', 'sage', 'indigo', 'violet', 'plum', 'rose', 'burgundy', 'black', 'charcoal', 'slate', 'silver'] as const, SANDS = ['gold', 'platinum', 'white', 'bronze'] as const
/** The line drawings that can sit behind the app. The hills are the one it starts with. */
export const BACKDROPS = ['hills', 'ridges', 'river', 'islands', 'hole', 'eclipse', 'dawn', 'galaxy', 'pulsar', 'aurora', 'peaks', 'lake', 'mist', 'meadow', 'still', 'tree', 'sea', 'dunes', 'rain', 'silk', 'veils', 'drift', 'airflow', 'circle', 'raked', 'none'] as const
/** Drawings from before, and the one that took the place of each. */
export const REDRAWN: Record<string, (typeof BACKDROPS)[number]> = { plate: 'rain', mandala: 'circle', ripples: 'rain', symbol: 'eclipse', strands: 'silk', sparks: 'galaxy', mountains: 'peaks', ocean: 'sea', garden: 'still', sky: 'galaxy', zion: 'dunes', yosemite: 'peaks', arches: 'dunes', canyon: 'dunes', cottage: 'tree', deer: 'tree', eagle: 'peaks', cardinal: 'meadow' }
export type Backdrop = (typeof BACKDROPS)[number]
/** A setup that was set aside when setup was run again. */
export type EarlierSetup = { id: string; at: string; company: string; repo: string; here: boolean; came: number; workspaces: (Pick<Workspace, 'id' | 'name' | 'purpose'> & Look)[]; chats: { id: string; title: string; updatedAt: string; workspace: string | null }[] }
export type Settings = {
  /** How loud, and when. In the opening it starts on, while working it starts off. */
  music: { intro: boolean; app: boolean; volume: number }
  setupDone: boolean; introSeen: boolean; theme: 'dark' | 'light'; repo: string; folder: string; company: string
  name: string; initials: string; github: string; looks: Record<string, Look>; monthlyLimit: number; fallback: boolean; runHere: string[]; tourSeen: boolean
  /** What the person told us about their company and their own work. */
  about: { company: string; work: string }
  /** Taking over a business, or keeping a far-apart team in step. */
  path: Path
  /** Times of day, on this Mac's clock. */
  /** The repository a person chose to let anyone read. Any other public one is not saved to. */
  publicFor: string
  /** The repository whose protection on GitHub went away when it became private. */
  guardFor: string
  syncAt: string[]; live: boolean; brief: { on: boolean; at: string }
  lastSync: string; /** The day of the last brief that was really written. */ lastBrief: string; briefChat: string | null; /** The brief that was opened last. */ briefRead: string | null; /** Days without a brief before the last one, until the person has answered about them. */ missed: number
  /** Job title, the company name as shown to teammates, and which of the two to show. */
  title: string; team: string; /** The company's logo, for this computer only. An organization's own takes its place. */ logo: string; card: { title: boolean; company: boolean }; /** Whether teammates see when this person is here. */ shown: boolean; chatSeen: number
  /** Set while setup is being run again: whose setup it was. */
  before: { repo: string; company: string; team: string } | null
  /** The quieter screens have been brought in once. */ calm: boolean
  bubbles: Bubbles; orbs: Orbs; /** Whose Claude account pays for this person's use. */
  keyOwner: 'company' | 'own'; ground: (typeof GROUNDS)[number]; sand: (typeof SANDS)[number]; backdrop: Backdrop
  /** The last message read in each team chat. */
  chatsRead: Record<string, number>
  /** Work that starts by itself, and the last day it ran. */
  routines: Record<'meetings' | 'sweep', { on: boolean; last: string }>
  /** Morning pulls, by workspace. */
  pulls: Record<string, Pull>
}
export type Sending = { n: number; of: number; went: number; done: boolean; /** What could not be sent, and why. */ left: { id: string; why: string }[] }
export type AppState = {
  /** The app's own updates, feedback and crash reports. Never on the phone. */ care: CareView | null
  settings: Settings; hasKey: boolean; sync: SyncState; workspaces: Workspace[]; ready: boolean; problem: string | null
  proposals: Proposal[]; chats: ChatSummary[]; spent: number; where: 'mac' | 'phone'
  /** How much of the repository has been read, and how many of the first files and helpers it still lacks. */
  library: { files: number; read: number; empty: number } | null; lacks: number
  /** The company's past, being brought in or ready to look over. */
  past: PastView | null
  /** Files waiting to be worked on. */
  books: Book[]
  connections: Connection[]; /** Whether this copy of the app is known to Google, so people can simply sign in. */ googleReady: boolean; crew: { id: string; job: string; ready: boolean }[]; isPublic: boolean | null; /** What someone joining types in. Empty for a person on their own, and until GitHub has answered. */ orgId: string; org: OrgView; /** Connections an administrator shares, and what waits for this person. Never on the phone. */ shared: SharedView
  /** Setups that were set aside, on this Mac. */
  earlier: number
  drafting: Drafting[]
  /** A workspace worth adding, noticed from recent chats. */
  idea: Fresh | null; /** Workspaces pulling right now. */ pulling: string[]; /** The newest update of each workspace, as it was written. */ updates: { workspace: string; chat: string; at: string; text: string }[]; /** Today's brief: being written, or why it has not come. */ brief: { writing: boolean; note: string }; /** Everything on its way after one press on Commit all. It goes on when the window is closed. */ sending: Sending | null
  /** Pieces of work not yet committed. */
  uncommitted: number
  /** For each chat with something to say about committing it: whether to ask, and what came of the last time. */
  sessions: Record<string, { ask: boolean; said?: string }>
}
export type PageHit = { path: string; title: string; excerpt: string; status: string; line: number }
export type PageView = { path: string; title: string; body: string; owner: string; status: string; updated: string; warnings: string[] }
export type StepLine = { id: string; label: string; state: 'waiting' | 'working' | 'done' | 'failed' | 'note'; detail?: string }
export type RepoCheck = { ok: boolean; repo: string; message: string; folder: string; canSave: boolean; company: string; isPublic: boolean | null; /** Nothing is in it yet, so it gets the starter files. */ empty?: boolean; /** The first files and helpers it does not have yet. */ lacks?: string[]; /** It is set up as an organization already. */ set?: true }
/** Work that is not in the Knowledge Base yet, grouped by where it was done. */
export type WorkSource = { id: string; kind: 'session' | 'chief' | 'space' | 'team' | 'private'; name: string; count: number; chats: number }
export type CommitRun = { chat: string; busy: boolean; failed: boolean; doing: string; said: string; drafts: string[]; left: number }
export type CommitView = { sync: SyncState; arrived: { title: string; by: string }[]; sources: WorkSource[]; run: CommitRun | null }
/** Whether an iPhone on this network can get through to this Mac. `blocked` is this Mac's own firewall. */
export type Reach = 'ok' | 'blocked' | 'offline'
export type PhoneInfo = { reach?: Reach; /** An iPhone has opened the page, and is about to connect. */ found?: boolean; /** The app is being run from its installer disk. */ disk?: boolean; on: boolean; qr?: string; url?: string; expiresAt?: number; devices: { id: string; name: string; seen: string }[]; error?: string }

/** Everything a screen can ask for. The Mac window uses IPC, the phone an encrypted socket. */
export type Api = {
  state(): Promise<AppState>
  setLook(p: { workspace: string; look: Look }): Promise<void>
  update(p: Partial<Pick<Settings, 'music' | 'theme' | 'shown' | 'tourSeen' | 'bubbles' | 'orbs' | 'ground' | 'backdrop' | 'sand' | 'keyOwner' | 'introSeen' | 'setupDone' | 'name' | 'initials' | 'monthlyLimit' | 'fallback' | 'runHere' | 'about' | 'path' | 'syncAt' | 'live' | 'brief' | 'title' | 'team' | 'logo' | 'card'>>): Promise<void>
  sync(): Promise<SyncState>
  /** Fetches the latest from everyone, then compares this person's work with it. Saves nothing. */
  commitCheck(p: { chat: string | null }): Promise<CommitView>
  /** Has the Chief of Staff draft files from the chosen work. Each one still waits for a person's approval. */
  commitBuild(p: { chat: string | null; sources: string[]; publicOk: boolean }): Promise<CommitView>
  /** Drafts commits from everything new in one chat, once its answer is finished. Each draft still waits for a person's approval. */
  commitSession(p: { chat: string }): Promise<void>
  suggest(p: { company: string; work: string; /** Adding to workspaces that are already there, so only what was asked for. */ adding?: boolean }): Promise<{ drafts: (Omit<Workspace, 'id'> & { why?: string })[]; ai: boolean; note?: string }>
  briefNow(): Promise<ChatView>
  /** Sums up the days without a brief, or lets them go. */
  catchUp(p: { yes: boolean }): Promise<ChatView | null>
  /** Approves exactly these drafts as they were shown, one after the other. It carries on when the screen is closed. */
  commitAll(p: { drafts: { id: string; hash: string }[] }): Promise<void>
  /** Starts or stops listening. What is heard arrives as `heard` events. Resolves once the microphone is on. */
  dictate(p: { on: boolean }): Promise<void>
  describe(p: { name: string; purpose: string; about: string; tools: string[]; items: string[]; watch: string[] }): Promise<{ about: string }>
  /** `replace` is for a setup that is run again: these take the place of this person's earlier ones. */
  addMine(p: { workspaces: Omit<Workspace, 'id'>[]; replace?: boolean }): Promise<void>
  saveMine(p: { id: string; workspace: Omit<Workspace, 'id'> }): Promise<void>
  removeMine(p: { id: string }): Promise<void>
  /** Puts the setup in use into the archive. Its chats rest there too, unless they come along. */
  setAside(p: { bring: boolean }): Promise<void>
  setups(): Promise<EarlierSetup[]>
  setupJoin(p: { id: string }): Promise<void>
  /** Trades places: the setup in use is archived, and this one comes back whole. */
  setupReturn(p: { id: string }): Promise<void>
  workspaceReturn(p: { id: string; workspace: string }): Promise<void>
  /** Asks for a change to a draft, in words. */
  revise(p: { id: string; text: string }): Promise<void>
  chatOpen(p: { id: string }): Promise<ChatView>
  chatSend(p: { id: string | null; workspace: string | null; text: string; files?: string[] }): Promise<ChatView>
  /** Reads a file's words so it can go with the next message. */
  attach(p: { name: string; data: string }): Promise<{ id: string; name: string; about: string; offers: Offer[] }>
  bookAdd(p: { name: string; data: string }): Promise<Book>
  bookPick(p: { id: string; offer: number | null }): Promise<void>
  /** Begins the chosen work in a chat of its own. */
  bookStart(p: { id: string; offer: number }): Promise<ChatView>
  bookRemove(p: { id: string }): Promise<void>
  routine(p: { id: 'meetings' | 'sweep'; on: boolean; now?: boolean }): Promise<ChatView | null>
  chatStop(p: { id: string }): Promise<void>
  /** Opens a file made in a chat, in whichever app the Mac uses for it. */
  /** Opens the list of what travels inside the app, and the license of each part. */
  licenses(): Promise<void>
  madeOpen(p: { chat: string; id: string }): Promise<void>
  /** Asks where to keep a copy, and gives back the folder's name, or null when the person changed their mind. */
  madeSave(p: { chat: string; id: string }): Promise<string | null>
  deliverable(p: { chat: string; id: string; keep: boolean }): Promise<ChatView>
  /** Puts one finished piece in a workspace, or nowhere for now. Saves nothing. */
  place(p: { chat: string; id: string; workspace: string | null }): Promise<ChatView>
  /** Drafts the chosen pieces for their workspaces. The person still approves the files. */
  fileSession(p: { chat: string; picks: { id: string; workspace: string | null }[] }): Promise<ChatView>
  connectionAdd(p: { kind: ConnectionKind; name: string; workspaces: string[] | null; url?: string; key?: string; header?: string }): Promise<Connection>
  /** One sign-in on Google's page. Each part the person allows there becomes a connection of its own. */
  connectionGoogle(p: { kinds: GoogleKind[]; workspaces: string[] | null }): Promise<Connection[]>
  /** Introduces this copy of the app to Google, with the file Google gives out. */
  googleClient(p: { file: string }): Promise<void>
  /** Shares a connection with the people chosen, on exactly the computers that were shown. Only an administrator can. */
  shareSet(p: { id: string; all: boolean; to: string[]; computers: { login: string; pub: string }[] }): Promise<void>
  /** Shares the file from Google with everyone. Each computer is still said yes to. */
  shareGoogle(): Promise<void>
  /** Says yes to one computer that is waiting. */
  shareApprove(p: { login: string; pub: string; ids: string[] }): Promise<void>
  /** Stops sharing one connection, or everything with one person. */
  shareStop(p: { id?: string; login?: string }): Promise<void>
  /** Puts a new key in place of one somebody should no longer have. */
  shareReplace(p: { id: string; key: string }): Promise<void>
  /** Asks GitHub who can still get in, before somebody hands the organization over. */
  orgHandover(): Promise<Handover>
  /** One administrator in place of another. Each of these is somebody's click, on their own computer. */
  orgSwap(): Promise<Swap | null>
  orgSwapStart(p: { from: string; to: string }): Promise<Proposal | null>
  orgSwapGive(p: { computers: string[] }): Promise<void>
  orgSwapTake(p: { leave: string[] }): Promise<Proposal | null>
  orgSwapFinish(): Promise<void>
  orgSwapStop(): Promise<void>
  connectionAssign(p: { id: string; workspaces: string[] | null }): Promise<void>
  connectionRemove(p: { id: string }): Promise<void>
  connectionCheck(p: { id: string }): Promise<boolean>
  /** months: 0 means everything. */
  bringHistory(p: { ids: string[]; months: 0 | 6 | 12 | 24; publicOk: boolean }): Promise<void>
  pastStop(): Promise<void>
  /** Carries on from where it stopped. What was already read is not read again. */
  pastAgain(): Promise<void>
  /** Approves the files the person left ticked, exactly as they were shown, and leaves out the rest. */
  pastKeep(p: { hash: string; keep: string[] }): Promise<Proposal>
  /** Clears it from the home screen. `drop` also turns the draft down. */
  pastClear(p: { drop: boolean }): Promise<void>
  team(p: { near: boolean }): Promise<TeamState>
  teamStart(): Promise<void>
  /** Tries a message again that GitHub turned away. */
  teamAgain(p: { id: string }): Promise<void>
  /** Takes back a message that has not left, and returns its words. */
  teamTake(p: { id: string }): Promise<string>
  teamMissing(): Promise<string[]>
  teamInvite(p: { login: string }): Promise<void>
  /** Adds a chat for everyone. Without a symbol, one is chosen from its name. */
  teamChannel(p: { name: string; sign?: SignName }): Promise<{ channel: number }>
  teamSign(p: { channel: number; sign: SignName }): Promise<void>
  /** Takes a chat out of everyone's app. GitHub keeps what was said. */
  teamDelete(p: { channel: number }): Promise<void>
  /** Asks which workspaces the connected services belong to. Changes nothing. */
  advise(p: { connection?: string }): Promise<Plan>
  /** Puts services in the workspaces the person chose, and sets up their morning pulls. */
  arrange(p: { places: { connection: string; workspaces: string[] }[]; pulls: { workspace: string; look: string }[]; publicOk: boolean }): Promise<void>
  /** Adds a suggested workspace, connected and ready. */
  grow(p: Fresh & { pull: boolean; publicOk: boolean }): Promise<{ id: string }>
  ideaLater(): Promise<void>
  pullSet(p: { workspace: string; on: boolean; days: Pull['days']; look: string; publicOk: boolean }): Promise<void>
  pullNow(p: { workspace: string }): Promise<ChatView>
  /** Opens the private conversation with one person, making it the first time. */
  teamPerson(p: { login: string }): Promise<{ channel: number }>
  teamPost(p: { channel: number; text: string }): Promise<void>
  teamCheer(p: { id: number; kind: string }): Promise<void>
  teamRead(p: { channel: number }): Promise<void>
  search(p: { text: string }): Promise<PageHit[]>
  page(p: { path: string }): Promise<PageView>
  approve(p: { id: string; hash: string; rulesConfirmed: boolean }): Promise<Proposal>
  discard(p: { id: string }): Promise<void>
  /** Puts a held up draft right. Sends nothing: the person still looks it over and approves it. */
  mend(p: { id: string }): Promise<Proposal>
  /** Puts a draft on top of what was saved after it was written. Sends nothing: the person looks it over again and approves it. */
  freshen(p: { id: string }): Promise<Proposal>
  /** Drafts the first files and helpers this Knowledge Base does not have, for a person to approve. */
  equip(): Promise<void>
  saveWorkspace(p: { id: string | null; workspace: Omit<Workspace, 'id'> }): Promise<Proposal>
  /** Whether the programs inside the app are all there. */
  whole(): Promise<boolean>
  /** Opens Apple's own installer for Git. */
  github(): Promise<{ login: string | null; company: string }>
  githubSignIn(): Promise<{ login: string }>
  checkRepo(p: { link: string }): Promise<RepoCheck>
  /** The same, by Organization ID. */
  checkId(p: { id: string }): Promise<RepoCheck>
  connect(p: { repo: string }): Promise<void>
  /** Who can read the Knowledge Base on GitHub. Only from a person's click, on the Mac. */
  visibility(p: { isPublic: boolean; sure: boolean; /** The people and services of an organization may be read too. */ named?: boolean }): Promise<void>
  createCompany(p: { company: string; repoName: string; founder: string; second?: string; isPublic: boolean; /** An empty repository that is already on GitHub. Without it, a new one is made. */ repo?: string }): Promise<void>
  /** Keeps what the administrator has filled in so far, on this computer. Without anything to keep, it only begins. */
  orgSave(p: Partial<Omit<OrgDraft, 'done' | 'began'>>): Promise<void>
  orgDrop(): Promise<void>
  /** Leaves setup for the app, and remembers what was put off. */
  orgFinish(): Promise<void>
  orgHomes(): Promise<Home[]>
  /** Whether a GitHub username belongs to somebody, and who. */
  orgPerson(p: { login: string }): Promise<{ login: string; name: string; picture: string } | null>
  /** Creates, shares and sends everything the review showed. Pressed again, it carries on where it stopped. */
  orgLaunch(): Promise<{ id: string; notes: string[] }>
  /** Starting points for each area of work, and one for everyone. */
  orgSuggest(p: { areas: Path['seat'][] }): Promise<Suggestion[]>
  orgPeople(): Promise<PersonState[]>
  orgInvite(p: { login: string; /** Given the right to look after it. Left out, the organization file says. */ admin?: boolean }): Promise<void>
  /** Takes away a person's access on GitHub. The file that lists them is changed apart from this. */
  /** Gives back the names of shared connections whose keys that person has already had. */
  orgShut(p: { login: string }): Promise<{ replace: string[] }>
  /** Drafts a change to the organization file, for an administrator to look over and approve. */
  orgChange(p: { edit: Partial<Pick<Org, 'about' | 'works' | 'zones' | 'claude' | 'connections' | 'people' | 'workspaces' | 'logo'>>; named?: boolean }): Promise<Proposal>
  orgGoogleDone(): Promise<void>
  orgCheck(): Promise<void>
  joinLook(p: { id: string }): Promise<JoinView>
  /** Says yes to the invitations that belong to this ID. */
  joinAccept(p: { id: string }): Promise<void>
  joinEnter(p: { id: string }): Promise<Joined>
  /** The little a new person says about themselves, and the workspaces for their area. */
  joinDone(p: { name: string; title: string; area: Path['seat'] }): Promise<void>
  setKey(p: { key: string; space?: string; owner?: Settings['keyOwner'] }): Promise<{ needsWorkspace: boolean }>
  removeKey(): Promise<void>
  phone(p: { action: 'status' | 'on' | 'off' | 'pair' | 'remove' | 'check' | 'firewall'; id?: string; useAddress?: boolean }): Promise<PhoneInfo>
  openExternal(p: { url: string }): Promise<void>
  /** Looks for a new version now, and restarts into one that is ready. Only ever from a click. */
  updateLook(): Promise<void>
  updateAuto(p: { on: boolean }): Promise<void>
  launcherLeave(): Promise<void>
  launcherShow(p: { show: LauncherView['show'] }): Promise<void>
  updateRestart(): Promise<void>
  /** Shows exactly what would be sent, or sends it. */
  tell(p: { kind: Told; text: string; rating?: Rating; screen: string; about?: PartAsked; name?: string; email?: string; picture?: string; send: boolean; id?: string; at?: string }): Promise<{ id: string; at: string; text: string; done?: 'sent' | 'kept' | 'mail' | 'copied'; picture?: string }>
  tellPicture(): Promise<{ picture: string }>
  tellAsk(p: { on?: boolean; seen?: PartAsked }): Promise<void>
  crashAnswer(p: { yes: boolean }): Promise<void>
  crashTold(): Promise<void>
  /** Something in the window failed. It is made safe before it is written down. */
  crashed(p: { name: string; message: string; stack: string }): Promise<void>
  kept(): Promise<KeptReport[]>
  keptDrop(p: { id: string }): Promise<void>
  /** Starting again on this computer: what would go, a copy to keep, and the yes itself. */
  resetLook(): Promise<ResetView>
  resetSave(p: { words: { where: string; text: string }[] }): Promise<{ name: string }>
  resetNow(p: { word: string; copy: boolean }): Promise<void>
  resetAsk(p: { on: boolean }): Promise<void>
}
export type Method = keyof Api
/** What a paired phone may ask for. Setup, the key, settings and pairing stay on the Mac. */
export const PHONE_METHODS: Method[] = ['state', 'sync', 'chatOpen', 'chatSend', 'chatStop', 'deliverable', 'commitSession', 'search', 'page', 'approve', 'discard', 'revise']

/** Dictation, as it happens. `text` is everything heard so far, and earlier words may still be corrected. */
export type Heard = { state?: 'asking' | 'fetching' | 'on' | 'off'; text?: string; level?: number }
export type AppEvent =
  | { type: 'heard'; heard: Heard }
  | { type: 'state' }
  | { type: 'chat'; chat: ChatView }
  | { type: 'delta'; chat: string; text: string }
  | { type: 'team'; team: TeamState }
  /** Someone clicked a notification. */
  | { type: 'talk'; channel: number }
  | { type: 'step'; line: StepLine }
  | { type: 'code'; code: string }
export type Client = Api & { on(fn: (e: AppEvent) => void): () => void }
