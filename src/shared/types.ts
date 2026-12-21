export const STONES = ['amber', 'moss', 'tide', 'heather', 'clay', 'sand', 'slate'] as const
export const SYMBOLS = ['card', 'chart', 'calendar', 'leaf', 'compass', 'box', 'people', 'book', 'spark', 'sun', 'moon', 'wave',
  'sprout', 'cup', 'bulb', 'heart', 'face-content', 'face-curious', 'face-sleepy', 'face-focused', 'face-cheerful', 'face-calm',
  'contour', 'briefcase', 'building', 'scales', 'shield', 'globe', 'pen', 'target', 'layers', 'flag', 'folder'] as const
export type StoneName = (typeof STONES)[number]
export type SymbolName = (typeof SYMBOLS)[number]
export const FACE = {
  build: [1, 2], hair: ['crop', 'part', 'bob', 'long', 'bun', 'curls', 'locs', 'scarf', 'shaved'], beard: ['none', 'stubble', 'moustache', 'goatee', 'full'],
  hat: ['none', 'cap', 'beanie', 'brim', 'beret'], wear: ['jacket', 'crew', 'turtleneck', 'collar'], extras: ['glasses', 'shades', 'earrings', 'necklace', 'nose', 'brow', 'tattoo', 'freckles']
} as const
export type Face = { build: 1 | 2; hair: (typeof FACE.hair)[number]; skin: number; tone: number; beard: (typeof FACE.beard)[number]; hat: (typeof FACE.hat)[number]; wear: (typeof FACE.wear)[number]; extras: (typeof FACE.extras)[number][] }
/** A face, when there is one, is shown in place of the symbol. */
export type Look = { stone: StoneName; symbol: SymbolName; face?: Face }
export type SavePrompts = 'when-finished' | 'end-of-chat' | 'never'

export type Recurring = { name: string; every: 'day' | 'weekday' | 'weekly' | 'monthly'; on_day?: string; at: string; enabled: boolean; ask: string }
export type Workspace = {
  id: string; name: string; purpose: string; symbol: SymbolName; stone: StoneName; members: string[]
  reads: string[]; always: string[]; never: string[]; recurring: Recurring[]; save_prompts: SavePrompts; notes: string
  /** Made by this person, on this Mac only. */
  mine?: boolean
}

export type ProposalFile = { path: string; title: string; isNew: boolean; body: string }
export type ProposalStatus = 'ready' | 'saving' | 'checking' | 'needs-founders' | 'saved' | 'discarded' | 'stuck'
export type Proposal = {
  id: string; title: string; summary: string; chatId: string | null; files: ProposalFile[]; diff: string; hash: string
  rules: boolean; problems: string[]; status: ProposalStatus; note?: string; url?: string; createdAt: string
}

export type Deliverable = { id: string; title: string; body: string; state: 'asking' | 'waiting' | 'quiet' | 'kept' | 'declined' }
export type ChatItem =
  | { type: 'user' | 'assistant' | 'notice'; text: string }
  | { type: 'activity'; text: string }
  | { type: 'deliverable'; deliverable: Deliverable }
  | { type: 'proposal'; proposalId: string }
export type ChatView = { id: string; workspace: string | null; title: string; items: ChatItem[]; busy: boolean; updatedAt: string; cost: number }
export type ChatSummary = Pick<ChatView, 'id' | 'workspace' | 'title' | 'updatedAt'>

export type SyncState = { ok: boolean; at: string | null; head: string; behind: number; message: string }
export type Settings = {
  setupDone: boolean; introSeen: boolean; theme: 'dark' | 'light'; repo: string; folder: string; company: string
  name: string; initials: string; github: string; looks: Record<string, Look>; monthlyLimit: number; fallback: boolean; runHere: string[]; tourSeen: boolean
  /** What the person told us about their company and their own work. */
  about: { company: string; work: string }
  /** Times of day, on this Mac's clock. */
  syncAt: string[]; live: boolean; brief: { on: boolean; at: string }
  lastSync: string; lastBrief: string; briefChat: string | null
}
export type AppState = {
  settings: Settings; hasKey: boolean; sync: SyncState; workspaces: Workspace[]; ready: boolean; problem: string | null
  proposals: Proposal[]; chats: ChatSummary[]; spent: number; where: 'mac' | 'phone'
}
export type PageHit = { path: string; title: string; excerpt: string; status: string; line: number }
export type PageView = { path: string; title: string; body: string; owner: string; status: string; updated: string; warnings: string[] }
export type StepLine = { id: string; label: string; state: 'waiting' | 'working' | 'done' | 'failed' | 'note'; detail?: string }
export type ToolCheck = { id: string; label: string; ok: boolean; detail: string; fix?: string }
export type RepoCheck = { ok: boolean; repo: string; message: string; folder: string; canSave: boolean }
export type PhoneInfo = { on: boolean; qr?: string; url?: string; expiresAt?: number; devices: { id: string; name: string; seen: string }[]; error?: string }

/** Everything a screen can ask for. The Mac window uses IPC, the phone an encrypted socket. */
export type Api = {
  state(): Promise<AppState>
  setLook(p: { workspace: string; look: Look }): Promise<void>
  update(p: Partial<Pick<Settings, 'theme' | 'tourSeen' | 'introSeen' | 'setupDone' | 'name' | 'initials' | 'monthlyLimit' | 'fallback' | 'runHere' | 'about' | 'syncAt' | 'live' | 'brief'>>): Promise<void>
  sync(): Promise<SyncState>
  suggest(p: { company: string; work: string }): Promise<{ drafts: Omit<Workspace, 'id'>[]; ai: boolean; note?: string }>
  briefNow(): Promise<ChatView>
  /** Starts the Mac's own dictation in the field that has the cursor. */
  dictate(): Promise<void>
  describe(p: { name: string; purpose: string; about: string; tools: string[]; items: string[]; watch: string[] }): Promise<{ about: string }>
  addMine(p: { workspaces: Omit<Workspace, 'id'>[] }): Promise<void>
  saveMine(p: { id: string; workspace: Omit<Workspace, 'id'> }): Promise<void>
  removeMine(p: { id: string }): Promise<void>
  chatOpen(p: { id: string }): Promise<ChatView>
  chatSend(p: { id: string | null; workspace: string | null; text: string }): Promise<ChatView>
  chatStop(p: { id: string }): Promise<void>
  deliverable(p: { chat: string; id: string; keep: boolean }): Promise<ChatView>
  search(p: { text: string }): Promise<PageHit[]>
  page(p: { path: string }): Promise<PageView>
  approve(p: { id: string; hash: string; rulesConfirmed: boolean }): Promise<Proposal>
  discard(p: { id: string }): Promise<void>
  saveWorkspace(p: { id: string | null; workspace: Omit<Workspace, 'id'> }): Promise<Proposal>
  tools(): Promise<ToolCheck[]>
  github(): Promise<{ login: string | null }>
  githubSignIn(): Promise<{ login: string }>
  checkRepo(p: { link: string }): Promise<RepoCheck>
  connect(p: { repo: string }): Promise<void>
  createCompany(p: { company: string; repoName: string; founder: string; second?: string; isPublic: boolean }): Promise<void>
  setKey(p: { key: string; space?: string }): Promise<{ needsWorkspace: boolean }>
  removeKey(): Promise<void>
  phone(p: { action: 'status' | 'on' | 'off' | 'pair' | 'remove'; id?: string; useAddress?: boolean }): Promise<PhoneInfo>
  openExternal(p: { url: string }): Promise<void>
}
export type Method = keyof Api
/** What a paired phone may ask for. Setup, the key, settings and pairing stay on the Mac. */
export const PHONE_METHODS: Method[] = ['state', 'sync', 'chatOpen', 'chatSend', 'chatStop', 'deliverable', 'search', 'page', 'approve', 'discard']

export type AppEvent =
  | { type: 'state' }
  | { type: 'chat'; chat: ChatView }
  | { type: 'delta'; chat: string; text: string }
  | { type: 'step'; line: StepLine }
  | { type: 'code'; code: string }
export type Client = Api & { on(fn: (e: AppEvent) => void): () => void }
