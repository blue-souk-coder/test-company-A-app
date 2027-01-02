import { existsSync, readFileSync } from 'node:fs'
import { readToday } from './today'
import { join } from 'node:path'
import { stringify } from 'yaml'
import nacl from 'tweetnacl'
import { z } from 'zod'
import { SIGNS, signFor } from '../shared/signs'
import { BACKDROPS, REDRAWN, BACKS, HUED, FACE, FINISHES, FORMS, GRAINS, GROUNDS, KINDS, SANDS, SHAPES, SYMBOLS, TINTS, type Api, type AppEvent, type AppState, type ChatView, type CommitView, type Drafting, type Sending, type StepLine, type EarlierSetup, type SymbolName, type Fresh, type Method, type Reach, type Settings, type SyncState, type Workspace } from '../shared/types'
import { advance, commitRequest, gather, newWork, type Found, type Marks } from './commit'
import { Approvals } from './approvals'
import { Connections } from './connections'
import { Google } from './google'
import { McpSignIn } from './mcp'
import { GOOGLE_KINDS } from '../shared/services'
import { Past } from './past'
import { crewHere } from './kb/specialists'
import { alone, CREWS, KINDS as PATHS, SEATS, situation, UNASKED } from '../shared/path'
import { CHEERS, Team, type Outbox, type Saved } from './team'
import { Shared } from './shared'
import { Swaps } from './swap'
import { NOTHING } from '../shared/shared'
import { Chats, testKey } from './chats'
import type { Studio } from './make'
import { readPage, searchPages } from './kb/pages'
import { Proposals } from './kb/proposals'
import { FOUNDATION, missing, short } from './kb/foundation'
import { learn } from './kb/library'
import { exclusive, latest, loadChief, loadWorkspaces, WorkspaceSchema } from './kb/repo'
import { syncNow } from './kb/refresh'
import { Phone, type Device } from './phone'
import { PC, WINDOWS } from '../shared/computer'
import { about as aboutFile, Books } from './books'
import { readFileWords, type Brought } from './bring'
import { openItems, ROUTINES, routineDue, routineRequest, type Routine } from './routines'
import { about as aboutIn, tools as toolsIn } from '../shared/notes'
import type { Asked } from './advise'
import { LOOK, newPull, pullDue, pullRequest, roundRequest, shareOut } from './pulls'
import { briefDue, briefRequest, catchUpRequest, dayKey, daysMissed, lastSlot } from './rhythm'
import { run } from './exec'
import { isDue } from './schedule'
import type { Secrets } from './secrets'
import { Earlier, type Kept } from './earlier'
import { kbHome, Setup } from './setup'
import { agree, backup, look as resetLook } from './reset'
import { RESET_WORD } from '../shared/reset'
import { SignIn } from './account'
import { GitHub } from './github'
import { fromId } from '../shared/orgid'
import { Organization } from './org'
import { forAreas } from './suggest'
import { DraftPatch, LogoSchema, forArea, LISTED, LOGIN, PersonSchema, SuggestionSchema, POLICIES } from '../shared/org'
import { JsonFile } from './store'
import { KINDS_TOLD, PARTS_ASKED, RATINGS, type CareView, type LauncherView, type PartAsked } from '../shared/care'
import type { Reports } from './reports'
import type { Updates } from './updates'

/** The app looking after itself. Left out in tests that are about something else. */
export type Care = { launcher: { view: () => LauncherView; show: (show: LauncherView['show']) => void; leave: () => void }; version: string; reports: Reports; updates: Updates; auto: { get: () => boolean; set: (on: boolean) => void }; picture: () => Promise<string>; again: { asked: boolean; /** Puts the copy where the person finds it, and says its name. */ save: (d: Uint8Array) => string; trash: (folder: string) => Promise<void>; restart: () => void } }

const NEAR: [SymbolName, SymbolName[]][] = [['card', ['money', 'invoice', 'bank', 'cart', 'bag', 'tag', 'gift']], ['chart', ['growth', 'database']], ['people', ['deal', 'hire', 'support', 'chat', 'phone', 'mail', 'coffee', 'crown']], ['calendar', ['clock', 'tasks']], ['book', ['file', 'school', 'folder', 'scales', 'pen']], ['box', ['truck', 'factory', 'wrench', 'gear', 'layers', 'briefcase', 'puzzle']], ['bulb', ['sparkles', 'science', 'palette', 'rocket', 'star']], ['heart', ['health']]]
const NOTES = ['meet', 'granola', 'fireflies', 'google', 'drive'] as const
const PULLED = 'What is new'
const FRESH: Settings = { music: { intro: true, app: false, volume: 0.6 }, setupDone: false, introSeen: false, theme: 'dark', repo: '', folder: '', company: '', name: '', initials: '', github: '', logo: '', looks: {}, monthlyLimit: 25, fallback: true, runHere: [], tourSeen: false, publicFor: '', guardFor: '', about: { company: '', work: '' }, path: UNASKED, syncAt: ['06:00', '18:00'], live: true, brief: { on: true, at: '07:00' }, lastSync: '', lastBrief: '', briefChat: null, briefRead: null, missed: 0, title: '', team: '', card: { title: true, company: true }, shown: true, chatSeen: 0, chatsRead: {}, before: null, bubbles: { tint: 'white', finish: 'solid', shape: 'round', float: false }, calm: false, orbs: { look: 'both', form: 'pebble', tint: 'own' }, ground: 'black', backdrop: 'hills', sand: 'gold', keyOwner: 'company', routines: { meetings: { on: false, last: '' }, sweep: { on: false, last: '' } }, pulls: {} }
const id = z.string().min(1).max(80), text = z.string().max(60_000)
const workspace = WorkspaceSchema.extend({ notes: z.string().max(20_000) }), about = z.object({ company: z.string().trim().max(6000), work: z.string().trim().max(6000) }), time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
const look = z.string().trim().max(1000)
const face = z.object({ build: z.union([z.literal(1), z.literal(2)]), hair: z.enum(FACE.hair), skin: z.number().int().min(0).max(5), tone: z.number().int().min(0).max(5), beard: z.enum(FACE.beard), hat: z.enum(FACE.hat), wear: z.enum(FACE.wear), extras: z.array(z.enum(FACE.extras)).max(8) })
const computer = z.object({ login: z.string().regex(LOGIN), pub: z.string().regex(/^[\w-]{43}$/) })
const inputs: Partial<Record<Method, z.ZodType>> = {
  setLook: z.object({ workspace: id, look: z.object({ stone: z.enum(BACKS), symbol: z.enum(SYMBOLS), face: face.optional() }) }),
  update: z.object({ music: z.object({ intro: z.boolean(), app: z.boolean(), volume: z.number().min(0).max(1) }), theme: z.enum(['dark', 'light']), introSeen: z.boolean(), tourSeen: z.boolean(), setupDone: z.boolean(), name: z.string().trim().min(1).max(60).regex(/^[^<>\n"]+$/), initials: z.string().trim().regex(/^[A-Za-z]{1,4}$/), title: z.string().trim().max(60).regex(/^[^<>\n]*$/), team: z.string().trim().max(60).regex(/^[^<>\n]*$/), logo: LogoSchema, card: z.object({ title: z.boolean(), company: z.boolean() }), shown: z.boolean(), monthlyLimit: z.number().min(1).max(10_000), fallback: z.boolean(), runHere: z.array(id).max(50), about, path: z.object({ kind: z.enum(['', ...PATHS]), crew: z.enum(CREWS), seat: z.enum(SEATS), runs: z.boolean().optional() }), syncAt: z.array(time).min(1).max(6), live: z.boolean(), brief: z.object({ on: z.boolean(), at: time }), bubbles: z.object({ tint: z.enum(TINTS), finish: z.enum(FINISHES), shape: z.enum(SHAPES), float: z.boolean() }), orbs: z.object({ look: z.enum(GRAINS), form: z.enum(FORMS), tint: z.enum(['own', ...HUED]) }), ground: z.enum(GROUNDS), sand: z.enum(SANDS), backdrop: z.enum(BACKDROPS), keyOwner: z.enum(['company', 'own']) }).partial().strict(),
  commitCheck: z.object({ chat: id.nullable() }), commitSession: z.object({ chat: id }), commitBuild: z.object({ chat: id.nullable(), sources: z.array(z.string().min(1).max(100)).min(1).max(60), publicOk: z.boolean() }),
  setAside: z.object({ bring: z.boolean() }), setupJoin: z.object({ id }), setupReturn: z.object({ id }), workspaceReturn: z.object({ id, workspace: id }),
  chatOpen: z.object({ id }), chatSend: z.object({ id: id.nullable(), workspace: id.nullable(), text, files: z.array(id).max(5).optional() }), attach: z.object({ name: z.string().min(1).max(300), data: z.string().max(14_000_000) }), bookAdd: z.object({ name: z.string().min(1).max(300), data: z.string().max(14_000_000) }), bookPick: z.object({ id, offer: z.number().int().min(0).max(9).nullable() }), bookStart: z.object({ id, offer: z.number().int().min(0).max(9) }), bookRemove: z.object({ id }), routine: z.object({ id: z.enum(['meetings', 'sweep']), on: z.boolean(), now: z.boolean().optional() }), chatStop: z.object({ id }), madeOpen: z.object({ chat: id, id }), madeSave: z.object({ chat: id, id }),
  deliverable: z.object({ chat: id, id, keep: z.boolean() }), search: z.object({ text: z.string().max(200) }), page: z.object({ path: z.string().max(300) }),
  catchUp: z.object({ yes: z.boolean() }), commitAll: z.object({ drafts: z.array(z.object({ id, hash: z.string().length(64) })).min(1).max(60) }),
  approve: z.object({ id, hash: z.string().length(64), rulesConfirmed: z.boolean() }), discard: z.object({ id }), revise: z.object({ id, text: z.string().trim().min(2).max(6000) }),
  saveWorkspace: z.object({ id: z.string().regex(/^[a-z0-9-]{1,60}$/).nullable(), workspace }),
  place: z.object({ chat: id, id, workspace: id.nullable() }), fileSession: z.object({ chat: id, picks: z.array(z.object({ id, workspace: id.nullable() })).min(1).max(12) }),
  connectionAdd: z.object({ kind: z.enum(KINDS), name: z.string().trim().min(1).max(40).regex(/^[^<>\n"]+$/), workspaces: z.array(id).max(50).nullable(), url: z.string().max(500).optional(), key: z.string().max(4000).optional(), header: z.string().max(60).optional() }), connectionGoogle: z.object({ kinds: z.array(z.enum(GOOGLE_KINDS)).min(1).max(4), workspaces: z.array(id).max(50).nullable() }), googleClient: z.object({ file: z.string().max(10_000) }),
  connectionAssign: z.object({ id, workspaces: z.array(id).max(50).nullable() }), connectionRemove: z.object({ id }), connectionCheck: z.object({ id }), pastClear: z.object({ drop: z.boolean() }), pastKeep: z.object({ hash: z.string().length(64), keep: z.array(z.string().max(300)).min(1).max(60) }), bringHistory: z.object({ ids: z.array(id).min(1).max(30), months: z.union([z.literal(0), z.literal(6), z.literal(12), z.literal(24)]), publicOk: z.boolean() }),
  team: z.object({ near: z.boolean() }), teamInvite: z.object({ login: z.string().regex(/^[A-Za-z0-9-]{1,60}$/) }), teamRead: z.object({ channel: z.number().int().positive() }), teamChannel: z.object({ name: z.string().trim().min(1).max(40), sign: z.enum(SIGNS).optional() }), teamSign: z.object({ channel: z.number().int().positive(), sign: z.enum(SIGNS) }), teamDelete: z.object({ channel: z.number().int().positive() }),
  advise: z.object({ connection: id.optional() }), arrange: z.object({ places: z.array(z.object({ connection: id, workspaces: z.array(id).max(50) })).max(30), pulls: z.array(z.object({ workspace: id, look })).max(50), publicOk: z.boolean() }),
  grow: z.object({ workspace, connections: z.array(id).max(30), why: z.string().max(400), look, pull: z.boolean(), publicOk: z.boolean() }), pullSet: z.object({ workspace: id, on: z.boolean(), days: z.enum(['day', 'weekday', 'weekly']), look, publicOk: z.boolean() }), pullNow: z.object({ workspace: id }), teamPerson: z.object({ login: z.string().regex(/^[A-Za-z0-9-]{1,60}$/) }), teamPost: z.object({ channel: z.number().int().positive(), text: z.string().trim().min(1).max(8000) }), teamAgain: z.object({ id: z.string().regex(/^\w{8,40}$/) }), teamTake: z.object({ id: z.string().regex(/^\w{8,40}$/) }), teamCheer: z.object({ id: z.number().int().positive(), kind: z.enum(CHEERS) }),
  describe: z.object({ name: z.string().max(80), purpose: z.string().max(400), about: z.string().max(2000), tools: z.array(z.string().max(80)).max(20), items: z.array(z.string().max(200)).max(20), watch: z.array(z.string().max(200)).max(20) }),
  suggest: z.object({ company: z.string().trim().max(6000), work: z.string().trim().min(10).max(6000), adding: z.boolean().optional() }), dictate: z.object({ on: z.boolean() }), addMine: z.object({ workspaces: z.array(workspace).min(1).max(8), replace: z.boolean().optional() }), saveMine: z.object({ id, workspace }), removeMine: z.object({ id }),
  checkRepo: z.object({ link: z.string().max(300) }), checkId: z.object({ id: z.string().max(40) }), connect: z.object({ repo: z.string().max(200) }),
  visibility: z.object({ isPublic: z.boolean(), sure: z.boolean(), named: z.boolean().optional() }),
  orgSwapStart: z.object({ from: z.string().regex(LOGIN), to: z.string().regex(LOGIN) }), orgSwapGive: z.object({ computers: z.array(computer.shape.pub).min(1).max(20) }), orgSwapTake: z.object({ leave: z.array(id).max(100) }),
  shareSet: z.object({ id, all: z.boolean(), to: z.array(z.string().regex(LOGIN)).max(500), computers: z.array(computer).max(500) }), shareApprove: computer.extend({ ids: z.array(id).min(1).max(100) }), shareStop: z.object({ id: id.optional(), login: z.string().regex(LOGIN).optional() }).refine((x) => !!x.id || !!x.login), shareReplace: z.object({ id, key: z.string().trim().min(1).max(4000) }),
  orgSave: DraftPatch, orgSuggest: z.object({ areas: z.array(z.enum(SEATS)).max(7) }), orgPerson: z.object({ login: z.string().max(80) }), orgInvite: z.object({ login: z.string().regex(LOGIN), admin: z.boolean().optional() }), orgShut: z.object({ login: z.string().regex(LOGIN) }),
  orgChange: z.object({ edit: z.object({ about: z.string().trim().max(6000), works: z.string().trim().max(2000), zones: z.array(z.string().max(60)).max(12), claude: z.enum(POLICIES), connections: z.array(z.object({ kind: z.enum(LISTED) })).max(60), people: z.array(PersonSchema).max(500), workspaces: z.array(SuggestionSchema).max(40), logo: LogoSchema }).partial().strict(), named: z.boolean().optional() }),
  joinLook: z.object({ id: z.string().max(40) }), joinAccept: z.object({ id: z.string().max(40) }), joinEnter: z.object({ id: z.string().max(40) }), joinDone: z.object({ name: z.string().trim().min(1, 'Your name goes here').max(60).regex(/^[^<>\n"]+$/), title: z.string().trim().max(60).regex(/^[^<>\n]*$/), area: z.enum(SEATS) }),
  createCompany: z.object({ company: z.string().trim().min(2).max(60), repoName: z.string().max(80), founder: z.string().trim().min(2).max(60), second: z.string().trim().max(60).optional(), isPublic: z.boolean(), repo: z.string().max(200).optional() }),
  mend: z.object({ id }), freshen: z.object({ id }),
  setKey: z.object({ key: z.string().trim().min(20).max(300), space: z.string().trim().max(100).optional(), owner: z.enum(['company', 'own']).optional() }),
  phone: z.object({ action: z.enum(['status', 'on', 'off', 'pair', 'remove', 'check', 'firewall']), id: id.optional(), useAddress: z.boolean().optional() }),
  openExternal: z.object({ url: z.string().max(2000) }),
  tell: z.object({ kind: z.enum(KINDS_TOLD), text: z.string().max(4000), rating: z.enum(RATINGS).optional(), screen: z.string().max(60), about: z.enum(Object.keys(PARTS_ASKED) as [PartAsked, ...PartAsked[]]).optional(), name: z.string().max(80).optional(), email: z.string().trim().max(120).regex(/^$|^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/, 'That email address does not look right').optional(), picture: z.string().max(8_000_000).startsWith('data:image/png;base64,').optional(), send: z.boolean(), id: z.string().regex(/^[0-9a-f]{32}$/).optional(), at: z.iso.datetime().optional() }),
  tellAsk: z.object({ on: z.boolean().optional(), seen: z.enum(Object.keys(PARTS_ASKED) as [PartAsked, ...PartAsked[]]).optional() }), crashAnswer: z.object({ yes: z.boolean() }), updateAuto: z.object({ on: z.boolean() }), launcherShow: z.object({ show: z.enum(['always', 'news']) }),
  crashed: z.object({ name: z.string().max(80), message: z.string().max(4000), stack: z.string().max(20_000) }), keptDrop: z.object({ id: z.string().regex(/^[0-9a-f]{32}$/) }),
  resetSave: z.object({ words: z.array(z.object({ where: z.string().max(200), text: z.string().max(200_000) })).max(200) }), resetNow: z.object({ word: z.string().max(20), copy: z.boolean() }), resetAsk: z.object({ on: z.boolean() })
}

const WORKSPACE_ID = /^wrkspc_[A-Za-z0-9]+$/
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export class Backend {
  settings: JsonFile<Settings>
  private mine: JsonFile<{ list: Workspace[] }>
  private devices: JsonFile<{ on: boolean; list: Device[] }>
  sync: SyncState = { ok: true, at: null, head: '', behind: 0, message: '' }
  private proposals: Proposals
  private approvals: Approvals
  private chats: Chats
  private earlier: Earlier
  private setup: Setup
  private phone: Phone
  private connections: Connections
  private google: Google
  private past: Past
  private team: Team
  private talk: JsonFile<Outbox & { read: Record<string, Record<string, number>> }>
  private orgs: Organization
  private shared: Shared
  private swaps: Swaps
  private isPublic: boolean | null = null; private org = { repo: '', id: '' }
  private commits: JsonFile<{ marks: Marks; runs: { chat: string; left: number; failed: boolean; /** Drafted behind the scenes, from one chat. */ quiet?: true }[] }>
  private idea: JsonFile<{ at: string; fresh: Fresh | null }>
  private building: { chat: string; marks: Marks; from?: string } | null = null
  private timers: NodeJS.Timeout[] = []
  private ran = new Set<string>()
  private brought = new Map<string, Brought>()
  private books: Books
  private foundation: JsonFile<{ done: string[] }>
  private library: AppState['library'] = null; private reading: Promise<void> | null = null

  constructor(private o: { care?: Care; licenses?: () => Promise<void> | void; dataDir: string; phoneDir: string; secrets: Pick<Secrets, 'has' | 'get' | 'set' | 'remove'>; emit: (e: AppEvent) => void; openExternal: (url: string) => void; dictate?: (on: boolean) => Promise<void> | void; studio?: Studio; starter?: string; openFile?: (path: string) => Promise<void>; saveFile?: (path: string, name: string) => Promise<string | null>; notify?: (from: string, text: string, channel: number) => void; /** Whether somebody is using this computer now. */ awake?: () => boolean; web?: typeof fetch; reach?: () => Promise<Reach>; baseURL?: string; every?: number }) {
    this.settings = new JsonFile(join(o.dataDir, 'settings.json'), FRESH)
    { const b: string = this.settings.value.backdrop; if (!(BACKDROPS as readonly string[]).includes(b)) this.settings.value.backdrop = REDRAWN[b] ?? 'hills' }
    // The round chat icons repeat the button above them, so they rest once. Settings brings them back, and that is then kept.
    if (!this.settings.value.calm) { this.settings.value.calm = true; if (this.settings.value.setupDone) this.settings.value.bubbles = { ...this.settings.value.bubbles, float: false }; this.settings.save() }
    // Someone updating from the first version sees the new opening once.
    if (this.settings.value.setupDone && !this.settings.value.lastSync) { this.settings.value.introSeen = false; this.settings.value.lastSync = 'updated'; this.settings.save() }
    this.devices = new JsonFile(join(o.dataDir, 'phones.json'), { on: false, list: [] as Device[] })
    this.mine = new JsonFile(join(o.dataDir, 'workspaces.json'), { list: [] as Workspace[] })
    this.earlier = new Earlier(o.dataDir); this.books = new Books(o.dataDir, () => this.emit({ type: 'state' }))
    this.commits = new JsonFile(join(o.dataDir, 'commits.json'), { marks: { chats: {}, team: {} } as Marks, runs: [] as { chat: string; left: number; failed: boolean; quiet?: true }[] })
    this.foundation = new JsonFile(join(o.dataDir, 'foundation.json'), { done: [] as string[] })
    this.idea = new JsonFile(join(o.dataDir, 'idea.json'), { at: '', fresh: null as Fresh | null })
    const changed = () => this.emit({ type: 'state' })
    this.proposals = new Proposals(o.dataDir, () => this.root(), () => this.settings.value.initials, changed, () => this.settings.value.repo)
    this.approvals = new Approvals(this.proposals, () => ({ name: this.settings.value.name || 'Someone', email: `${this.settings.value.github || 'app'}@users.noreply.github.com` }), () => void this.refresh(), { open: async () => { const was = this.isPublic, now = await this.open_(); if (now !== was) this.emit({ type: 'state' }); return now }, chosen: () => this.settings.value.publicFor === this.settings.value.repo, admin: async () => (await this.orgs.rightsNow()).admin, named: () => this.orgs.named() })
    const account = new SignIn({ vault: o.secrets, dir: o.dataDir, earlier: () => !!this.settings.value.folder || !!process.env.TCA_TEST_PATH })
    const token = async () => { const t = await account.token(); if (!t) throw new Error('Sign in to GitHub first'); return t }
    // Private messages open with this key alone. One that is there but cannot be read just now is never replaced.
    const chatKey = (): string | null => { if (o.secrets.has('chat-key')) return o.secrets.get('chat-key'); const k = Buffer.from(nacl.box.keyPair().secretKey).toString('base64url'); try { o.secrets.set('chat-key', k); return k } catch { return null } }
    const talk = this.talk = new JsonFile(join(o.dataDir, 'team.json'), { waiting: [], read: {} } as Outbox & { read: Record<string, Record<string, number>> }), kept = new JsonFile(join(o.dataDir, 'team-saved.json'), { it: null as Saved | null }), s0 = this.settings.value
    // What was read before version 1.00 was not kept apart for each Knowledge Base
    if (!Object.keys(talk.value.read).length && s0.repo && (s0.chatSeen || Object.keys(s0.chatsRead).length)) { talk.value.read[s0.repo] = { ...s0.chatsRead, all: s0.chatSeen }; talk.save() }
    this.connections = new Connections(o.dataDir, o.secrets, this.google = new Google(o.secrets, o.openExternal, o.web), new McpSignIn(o.secrets, o.openExternal, o.web), token, changed, o.web, () => this.shared?.number() ?? 0)
    this.team = new Team({ repo: () => ((this.settings.value.setupDone || this.orgs.running) && this.settings.value.path.kind !== 'solo' ? this.settings.value.repo : ''), me: () => this.settings.value.github.replace(/^\d+\+/, ''), token, web: o.web, card: () => this.card(), key: chatKey, seen: (c) => { const r = talk.value.read[this.settings.value.repo]; return Math.max(r?.all ?? 0, r?.[c] ?? 0) }, setSeen: (c, n) => { (talk.value.read[this.settings.value.repo] ??= {})[c] = n; talk.save() }, org: () => this.orgs.view().org, admin: () => this.orgs.view().admin, outbox: talk, saved: { load: () => kept.value.it, save: (it) => { kept.value.it = it; kept.save() } }, ...(process.env.TCA_TEST_PATH ? { patience: 1500 } : {}), emit: () => this.o.emit({ type: 'team', team: this.team.view() }), notify: (from, text, channel) => o.notify?.(from, text, channel), awake: () => o.awake?.() ?? false, hide: () => !this.settings.value.shown, head: () => this.sync.head, looked: (open) => void this.shared.look(open) })
    this.shared = new Shared({ dir: o.dataDir, github: new GitHub(token, o.web), team: this.team, connections: this.connections, google: this.google, repo: () => this.settings.value.repo, me: () => this.settings.value.github.replace(/^\d+\+/, ''), org: () => this.orgs.view().org, key: chatKey, changed })
    this.chats = new Chats({ studio: o.studio, connections: this.connections, dir: o.dataDir, root: () => this.root(), settings: () => this.settings.value, sync: () => this.sync, key: () => o.secrets.get('claude-key'), space: () => { const id = o.secrets.get('claude-workspace'); return id && WORKSPACE_ID.test(id) ? id : null }, workspaces: () => this.workspaces(), proposals: this.proposals, emit: (e) => { if (e.type === 'chat') { this.built(e.chat); this.pulled(e.chat); this.briefed(e.chat) } this.emit(e); if (e.type === 'chat' && !e.chat.busy && this.queue.length) void this.next() }, baseURL: o.baseURL })
    this.past = new Past({ dir: o.dataDir, repo: () => this.settings.value.repo, root: () => this.root(), who: () => { const v = this.settings.value; return { name: v.name, company: v.team || v.company, about: [situation(v.path), v.about.company, v.about.work].filter(Boolean).join('\n') } }, changed, connections: this.connections, chats: this.chats, proposals: this.proposals })
    this.setup = new Setup((e) => this.emit(e), () => this.settings.value, (p) => this.set(p), o.starter, (onCode) => account.begin(onCode))
    this.orgs = new Organization({
      dir: o.dataDir, github: new GitHub(token, o.web), setup: this.setup, team: this.team, proposals: this.proposals, settings: () => this.settings.value, set: (p) => this.set(p), root: () => this.root(), changed, line: (line) => this.emit({ type: 'step', line }),
      key: () => { const k = chatKey(); return k && Buffer.from(nacl.box.keyPair.fromSecretKey(Buffer.from(k, 'base64url')).publicKey).toString('base64url') }, open: (job) => this.connect(job), after: () => this.complete(),
      approve: async (p) => { if (p.status !== 'saved') await this.approvals.approve({ id: p.id, hash: p.hash, rulesConfirmed: true }) }, follow: () => this.approvals.follow(), refresh: () => this.refresh(), isPublic: () => this.open_(), share: () => this.shared.file(),
      moved: (from, to) => { this.proposals.moved(from, to); this.team.moved(from, to); this.shared.moved(from, to); const r = this.talk.value.read; if (r[from]) { r[to] = r[from]; delete r[from]; this.talk.save() } const f = this.foundation.value; f.done = f.done.map((r) => (r === from ? to : r)); this.foundation.save() }
    })
    this.swaps = new Swaps({ github: new GitHub(token, o.web), orgs: this.orgs, shared: this.shared, repo: () => this.settings.value.repo, me: () => this.settings.value.github.replace(/^\d+\+/, ''), org: () => this.orgs.view().org })
    if (o.care) o.care.reports.hide = () => this.names()
    this.phone = new Phone({ dir: o.phoneDir, load: () => this.devices.value.list, save: (list) => { this.devices.value.list = list; this.devices.save() }, handle: (m, p) => this.handle(m, p, 'phone'), changed, reach: o.reach, openExternal: o.openExternal })
  }
  private emit(e: AppEvent) { this.o.emit(e); this.phone?.broadcast(e) }
  private set(p: Partial<Settings>) { Object.assign(this.settings.value, p); this.settings.save(); this.emit({ type: 'state' }) }
  private root() {
    const f = this.settings.value.folder
    if (!f || !existsSync(f)) throw new Error('The Knowledge Base folder is missing. Run setup again from Settings.')
    return f
  }

  /** Closes everything to somebody, and says which keys they have already had. Being let out of GitHub comes first, because it matters most. */
  private async leave(login: string): Promise<{ replace: string[] }> {
    let wrong: Error | null = null; try { await this.orgs.shut(login) } catch (e) { wrong = e as Error }
    if (this.shared.view().items.length) try { await this.shared.stop({ login }) } catch (e) { wrong ??= new Error(`They are off GitHub. What you shared with them is still marked as theirs, so press Stop sharing beside each connection. ${(e as Error).message}`) }
    if (wrong) throw wrong; return { replace: this.shared.view().items.filter((i) => i.had.some((l) => l.toLowerCase() === login.toLowerCase())).map((i) => i.name) }
  }

  /** The company's shared workspaces, then this person's own. An own one hides its shared twin. */
  private workspaces(): Workspace[] {
    const own = this.mine.value.list, ids = new Set(own.map((w) => w.id.replace(/^my-/, '')))
    return [...own, ...loadWorkspaces(this.root(), this.settings.value.name).filter((w) => !ids.has(w.id))]
  }

  async start() {
    if (this.devices.value.on && !WINDOWS) await this.phone.on().catch(() => {})
    if (this.settings.value.folder) { void this.rhythm(new Date(), true).then(() => this.again()).catch(() => {}); void this.open_().then(() => this.emit({ type: 'state' })) }
    this.team.pace(false); if (this.orgs.view().org) void this.orgs.rightsNow()
    this.timers = [setInterval(() => void this.check(), this.o.every ?? 30_000), setInterval(() => void this.approvals.follow().catch(() => {}), 15_000), setInterval(() => this.tick(new Date()), 20_000), setInterval(() => void this.rhythm(new Date()), 30_000)]
  }
  private card() { const s = this.settings.value; return { name: s.name, ...(s.card.title && s.title ? { title: s.title } : {}), ...(s.card.company && s.team ? { company: s.team } : {}) } }
  /** Asked of GitHub once for each Knowledge Base, and again only when it could not answer. */
  private async orgId() {
    const { repo, setupDone, path, team, company } = this.settings.value; if (!repo || !setupDone || alone(path) || this.org.repo === repo) return
    this.org = { repo, id: '' }; try { this.org.id = await this.setup.idOf(repo, team || company); this.emit({ type: 'state' }) } catch { setTimeout(() => { if (this.org.repo === repo && !this.org.id) this.org.repo = '' }, 60_000).unref() }
  }
  /** The ID as it was first handed out, as long as it still leads here. A name may change later, and the letters in front would change with it. */
  private chosenId(id: string) { const first = this.orgs.view().org?.id; return first && id && fromId(first) === fromId(id) ? first : id }
  /** Whether strangers can read this Knowledge Base. Asked again each time it matters. */
  private async open_() { this.isPublic = await run('gh', ['repo', 'view', this.settings.value.repo, '--json', 'isPrivate']).then((t) => (JSON.parse(t) as { isPrivate?: boolean }).isPrivate !== true, () => null); return this.isPublic }
  private async show(isPublic: boolean, sure: boolean, named = false) {
    const { repo } = this.settings.value
    if (!repo) throw new Error('Set up your Knowledge Base first')
    if (isPublic && !sure) throw new Error('Confirm that anyone on the internet may read it')
    const { org } = this.orgs.view(); if (isPublic && !named && org && (org.people.length || org.connections.length)) throw new Error('This would also show the names of your people and the services you use. Say yes to that too, or take them out of the organization first.')
    if (this.proposals.raw().some((p) => p.status === 'saving' || (p.status === 'checking' && !p.note))) throw new Error('A commit is on its way to GitHub. Wait until it is done, then try again.')
    await exclusive(async () => {
      const now = await this.open_()
      if (now === null) throw new Error('No connection to GitHub. Nothing was changed. Try again when you are online.')
      // Going private counts from this moment, even if GitHub is slow to answer
      if (!isPublic) this.set({ publicFor: '' })
      if (now !== isPublic) await this.setup.show(repo, isPublic)
      if ((await this.open_()) !== isPublic) throw new Error('GitHub did not change it. Try again in a minute.')
      if (isPublic) { this.set({ publicFor: repo }); if (named) this.orgs.nameFor(repo) }
    }).finally(() => this.emit({ type: 'state' }))
    await this.refresh()
  }
  /** What a restart would interrupt, in words for the person who asked for it. */
  working(): string | null {
    if (this.chats.list().some((c) => this.chats.view(c.id).busy)) return 'An answer is still being written. Restart when it is finished.'
    if (this.proposals.raw().some((p) => p.status === 'saving') || (this.sending && !this.sending.done)) return 'A commit is on its way to GitHub. Restart in a moment.'
    return this.orgs.running ? 'Your organization is still being set up. Restart when it is finished.' : null
  }
  private unfinished() { return this.working()?.replace(/Restart (when it is finished|in a moment)\.$/, 'This can go ahead when it is finished.') ?? null }
  /** Names a crash report must not carry, whatever else happens. */
  private names() { const s = this.settings.value, { org } = this.orgs.view(); return [s.name, s.company, s.team, s.repo, s.folder, s.github.replace(/^\d+\+/, ''), ...this.mine.value.list.map((w) => w.name), ...(org ? [org.name, ...org.people.flatMap((p) => [p.name, p.login])] : [])].filter(Boolean) }
  private care(): CareView | null { const c = this.o.care; return c ? { launcher: c.launcher.view(), version: c.version, update: c.updates.view(), ...c.reports.view(), reset: c.again.asked } : null }
  stop() { this.team.stop(); this.timers.forEach(clearInterval); this.phone.off() }

  async refresh(): Promise<SyncState> {
    if (!this.settings.value.folder) return this.sync
    const last = this.sync.at
    void this.open_().then(() => this.emit({ type: 'state' }))
    try { this.sync = await exclusive(() => syncNow(this.root())) } catch (e) { this.sync = { ...this.sync, ok: false, message: (e as Error).message } }
    if (!this.sync.ok) this.sync.at = last
    this.emit({ type: 'state' }); void this.readAll()
    return this.sync
  }

  /** Reads every file in the repository that is new or changed, of any kind, so search and answers cover all of it. */
  private readAll(): Promise<void> {
    return this.reading ??= (async () => learn(this.root(), join(this.o.dataDir, 'library.json')))().then((r) => { this.library = { files: r.files, read: r.read, empty: r.empty.length }; this.emit({ type: 'state' }) }).catch(() => {}).finally(() => { this.reading = null })
  }
  /** Drafts that were held up get another look when the app opens, in case the reason is gone. */
  private async again() { for (const p of this.proposals.raw().filter((x) => ['ready', 'stuck'].includes(x.status) && x.problems.length && !x.url)) await this.proposals.recheck(p.id).catch(() => {}) }
  /** Drafts what this repository still needs to be a full Knowledge Base. By itself only once, so a person who said no is not asked again. Returns how many files that is. */
  private async equip(asked = false): Promise<number> {
    const v = this.settings.value, root = this.root(), done = this.foundation.value.done
    if ((!asked && done.includes(v.repo)) || this.proposals.raw().some((p) => p.title === FOUNDATION && !['discarded', 'saved'].includes(p.status))) return 0
    const files = missing(root, { owner: v.name, company: v.team || v.company, repo: v.repo }), bare = files.some((f) => f.path === 'AGENTS.md')
    if (files.length) {
      const p = await this.proposals.draft({ title: FOUNDATION, summary: 'These come with the app and were not here yet: the rulebook, the guides and the helpers that every Knowledge Base starts with. Nothing that was already here is changed.', files }, null, null)
      if (bare) this.proposals.update(this.proposals.get(p.id), { first: true })
    }
    if (!done.includes(v.repo)) { done.push(v.repo); this.foundation.save() }
    return files.length
  }
  /** The last part of setup: read the whole repository, then draft whatever it lacks. */
  private async complete() {
    const line = (id: string, label: string, state: StepLine['state'], detail?: string) => this.emit({ type: 'step', line: { id, label, state, detail } })
    line('read', 'Reading every file', 'working'); await this.reading; await this.readAll()
    const l = this.library; line('read', l ? `Read ${l.read} file${l.read === 1 ? '' : 's'}` : 'The files are read in the background', 'done')
    line('first', 'Checking the first files and the six helpers', 'working')
    try { const n = await this.equip(); line('first', n ? 'Drafted what was missing' : 'The first files and the six helpers are in place', n ? 'note' : 'done', n ? `${n} file${n === 1 ? '' : 's'} every Knowledge Base needs ${n === 1 ? 'was' : 'were'} missing. ${n === 1 ? 'It is' : 'They are'} drafted, and wait${n === 1 ? 's' : ''} for your yes under Commit.` : undefined) }
    catch (e) { line('first', 'The missing files could not be drafted', 'note', `${(e as Error).message} You can try again in Settings, under Knowledge Base.`) }
  }

  /** All day: ask GitHub whether anything is new, and fetch only when there is. One missed check is a blip; two in a row means offline. */
  private checking = false; private missed = 0; private handled = ''; private resent = 0
  async check() {
    const s = this.settings.value
    if (this.checking || this.pacing || !s.live || !s.setupDone || !s.folder) return
    this.checking = true
    try {
      const now = await latest(this.root()).catch(() => null)
      if (!now) { if (++this.missed === 2) await this.refresh(); return }
      const back = this.missed > 0 || !this.sync.ok
      this.missed = 0
      if (!this.sync.ok || (now.remote !== now.head && now.remote !== this.handled)) { if (!(await this.refresh()).ok) return; this.handled = now.remote }
      else { this.sync.at = new Date().toISOString(); this.emit({ type: 'state' }) }
      if (back || Date.now() - this.resent > 5 * 60_000) { this.resent = Date.now(); await this.approvals.retry() }
    } finally { this.checking = false }
  }

  /** The computer was asleep. Everything that keeps time is looked at now, not when its turn comes round. */
  woke() { void this.check(); void this.team.look().catch(() => {}); void this.rhythm(new Date()).catch(() => {}); void this.approvals.follow().catch(() => {}) }

  /** Twice a day, a full sync in any case: pull, and send anything approved while offline. Each morning: the brief. Missed times are caught up once. */
  private pacing = false
  async rhythm(now: Date, opening = false) {
    const s = this.settings.value
    if (this.pacing || !s.folder) return
    this.pacing = true
    try {
      const slot = lastSlot(s.syncAt, now) ?? '', due = s.lastSync !== slot, brief = s.setupDone && this.o.secrets.has('claude-key') && !this.briefing && now.getTime() >= this.briefAfter && briefDue(s.brief, s.lastBrief, now) && !this.holding(now)
      if (opening || ((due || brief) && now.getTime() - this.tried > 5 * 60_000)) {
        this.tried = now.getTime()
        // The brief is written even when GitHub cannot be reached, and says so itself
        if ((await this.refresh()).ok) { await this.approvals.retry(); if (due) this.set({ lastSync: slot }) }
      } else return
      if (brief) await this.brief(now).catch((e: Error) => this.unwritten(now.getTime(), e.message))
    } finally { this.pacing = false }
  }
  private tried = 0

  /** Workspaces pulling now, by the chat it happens in, with the moment each began. */
  private pulling = new Map<string, { workspaces: string[]; from: string; round?: true }>(); private heldSince = 0
  /** Starts the pulls that are due. Several go in one round, so each service is read once and nothing is told twice. True while any are still to finish. Each ends in a report and a draft, never a save. */
  private pulls(now: Date): boolean {
    const s = this.settings.value
    if (!s.setupDone || !s.folder || !this.o.secrets.has('claude-key')) return false
    if (this.chats.spent() >= s.monthlyLimit) return false // Said once, where the brief would be
    this.feed()
    const busy = new Set([...this.pulling.values()].flatMap((x) => x.workspaces))
    let due: Workspace[] = []; try { due = this.workspaces().filter((w) => !busy.has(w.id) && (this.again_.get(w.id)?.after ?? 0) <= now.getTime() && pullDue(this.settings.value.pulls[w.id], s.brief.at, now) && this.connections.placed(w.id).length) } catch { return false }
    // One after the other, so the next one knows what has been said
    if (due.length && !this.pulling.size) { const now_ = due.slice(0, 8); try { if (now_.length > 1) this.round(now_, now); else this.pull(now_[0]!, now) } catch { for (const w of now_) this.unpulled(w.id, now) } }
    return this.pulling.size > 0 || due.length > 8
  }
  /** A service put into a workspace by hand brings its news there each morning, unless the person said no. Only where the Knowledge Base is known to be private. */
  private feed() {
    if (this.isPublic !== false) return
    const have = this.settings.value.pulls, fresh = this.workspaces().filter((w) => !have[w.id] && this.connections.list().some((c) => c.workspaces?.includes(w.id)))
    if (fresh.length) this.set({ pulls: { ...have, ...Object.fromEntries(fresh.map((w) => [w.id, newPull(LOOK)])) } })
  }
  /** One that failed is tried again a little later, three times in a day. */
  private again_ = new Map<string, { n: number; after: number }>()
  private unpulled(id: string, now: Date) {
    const n = (this.again_.get(id)?.n ?? 0) + 1, p = this.settings.value.pulls[id]; if (n < 3) { this.again_.set(id, { n, after: now.getTime() + n * 10 * 60_000 }); return }
    this.again_.delete(id); if (p) this.set({ pulls: { ...this.settings.value.pulls, [id]: { ...p, day: dayKey(now) } } })
  }
  private pull(w: Workspace, now: Date): ChatView {
    const p = this.settings.value.pulls[w.id] ?? newPull(''), services = this.connections.placed(w.id)
    if (!services.length) throw new Error('Connect a service to this workspace first')
    if ([...this.pulling.values()].some((x) => x.workspaces.includes(w.id))) throw new Error('This workspace is already being brought up to date')
    const c = this.chats.send(null, w.id, pullRequest(w, p, services, now, this.updates(now, [w.id])), { title: `${PULLED}, ${now.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}`, note: `Reading what is new in ${services.map((x) => x.name).join(', ')}`, light: true })
    this.pulling.set(c.id, { workspaces: [w.id], from: now.toISOString() }); this.emit({ type: 'state' })
    return c
  }
  private round(due: Workspace[], now: Date) {
    const stops = due.map((workspace) => ({ workspace, pull: this.settings.value.pulls[workspace.id]!, services: this.connections.placed(workspace.id) })), names = [...new Set(stops.flatMap((x) => x.services.map((y) => y.name)))]
    const c = this.chats.send(null, null, roundRequest(stops, this.updates(now, due.map((w) => w.id)), now), { title: `${PULLED} everywhere, ${now.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}`, note: `Reading what is new in ${names.join(', ')}`, light: true })
    this.pulling.set(c.id, { workspaces: due.map((w) => w.id), from: now.toISOString(), round: true }); this.emit({ type: 'state' })
  }
  /** A pull counts only once it has finished. Until then the last one stays on the workspace's screen. */
  private pulled(c: ChatView) {
    const at = this.pulling.get(c.id); if (!at || c.busy) return
    this.pulling.delete(c.id); const end = c.items.at(-1), from = new Date(at.from), have = this.settings.value.pulls, here = this.workspaces().filter((w) => at.workspaces.includes(w.id) && have[w.id]), got = new Map<string, string>()
    if (end?.type === 'assistant') {
      if (!at.round) { if (here[0]) got.set(here[0].id, c.id) }
      else for (const [id, text] of shareOut(end.text, here, this.updates(from, at.workspaces).map((u) => u.text))) got.set(id, this.chats.opened(id, text, { title: c.title.replace(' everywhere', ''), note: `From ${this.connections.placed(id).map((x) => x.name).join(', ')}` }))
    }
    for (const w of here) if (got.has(w.id)) this.again_.delete(w.id); else this.unpulled(w.id, from)
    if (got.size) this.set({ pulls: { ...this.settings.value.pulls, ...Object.fromEntries([...got].map(([id, chat]) => [id, { ...this.settings.value.pulls[id]!, day: dayKey(from), since: at.from, chat }])) } })
    // The round has been passed on in full. It stays only where a draft came out of it, which needs the chat it was written in
    if (!got.size || (at.round && !this.proposals.raw().some((p) => p.chatId === c.id))) setImmediate(() => this.chats.forget(c.id, at.round && got.size > 0))
  }
  /** The brief waits for the pulls it draws on, though never more than 25 minutes. */
  private holding(now: Date): boolean {
    if (!this.pulls(now)) { this.heldSince = 0; return false }
    this.heldSince ||= now.getTime(); return now.getTime() - this.heldSince < 25 * 60_000
  }
  /** What an update said, before anybody asked about it. A later answer in the same chat does not take its place. */
  private firstWord(chat: string): string | undefined { const { items } = this.chats.view(chat), asked = items.findIndex((i) => i.type === 'user'), said = (x: typeof items) => x.flatMap((i) => (i.type === 'assistant' ? [i.text] : [])).at(-1); return (asked < 0 ? undefined : said(items.slice(0, asked))) ?? said(items) }
  private updates(now: Date, not: string[] = []) {
    return Object.entries(this.settings.value.pulls).flatMap(([id, p]) => { if (not.includes(id)) return []; const w = this.workspaces().find((x) => x.id === id); if (!w || !p.chat || p.day !== dayKey(now)) return []; try { const said = this.firstWord(p.chat); return said ? [{ name: w.name, text: said }] : [] } catch { return [] } })
  }
  /** The newest update of every workspace, for its own screen. */
  private news(): AppState['updates'] {
    return Object.entries(this.settings.value.pulls).flatMap(([workspace, p]) => { if (!p.chat) return []; try { const text = this.firstWord(p.chat); return text ? [{ workspace, chat: p.chat, at: p.since, text }] : [] } catch { return [] } })
  }
  private asked(only?: string): Asked {
    const s = this.settings.value, chats = this.chats.list(this.earlier.resting()).filter((c) => !c.workspace && !/^(Daily brief|Commit|Weekly check|Meeting notes)\b/.test(c.title) && Date.now() - Date.parse(c.updatedAt) < 30 * 86_400_000).slice(0, 30).map((c) => c.title)
    return { situation: situation(s.path), company: s.about.company, work: s.about.work, title: s.title, workspaces: this.workspaces(), connections: this.connections.list().filter((c) => !only || c.id === only), chats, about: aboutIn, tools: toolsIn }
  }
  /** Once a week, looks at whether recent chats with the Chief of Staff have outgrown the workspaces there are. */
  private async notice(now: Date) {
    const v = this.idea.value, s = this.settings.value
    if (!s.setupDone || !s.folder || !this.o.secrets.has('claude-key')) return
    if (!v.at) { v.at = now.toISOString(); this.idea.save(); return }
    if (now.getTime() - Date.parse(v.at) < 7 * 86_400_000) return
    const a = this.asked(); v.at = now.toISOString(); this.idea.save(); if (a.chats.length < 6) return
    const fresh = (await this.chats.advise(a)).fresh[0]; if (fresh) { v.fresh = fresh; this.idea.save(); this.emit({ type: 'state' }) }
  }
  private mayPublish(ok: boolean) { if (this.isPublic !== false && !ok) throw new Error(this.isPublic ? 'Anyone on the internet can read this Knowledge Base. Confirm before connected information is drafted for it.' : 'I could not confirm this Knowledge Base is private. Confirm before connected information is drafted for it.') }
  /** Today's brief while it is being written. It counts as done only when the words are there. */
  private briefing: { chat: string | null; at: number } | null = null; private briefAfter = 0; private briefTries = 0; private briefNote = ''
  private async brief(now: Date) {
    if (this.briefing) { if (this.briefing.chat) return this.chats.view(this.briefing.chat); throw new Error('Your brief is being written now') }
    this.briefing = { chat: null, at: now.getTime() }; this.briefNote = ''; this.emit({ type: 'state' })
    try { const c = await this.compose(now); this.briefing = { chat: c.id, at: now.getTime() }; return c } catch (e) { this.briefing = null; this.emit({ type: 'state' }); throw e }
  }
  private briefed(c: ChatView) {
    const b = this.briefing; if (!b || b.chat !== c.id || c.busy) return
    this.briefing = null; const end = c.items.at(-1), s = this.settings.value, now = new Date(b.at), stopped = this.stopped.delete(c.id)
    if (end?.type !== 'assistant' && !stopped) { this.unwritten(b.at, end?.type === 'notice' ? end.text : ''); setImmediate(() => this.chats.forget(c.id)); return }
    const gone = daysMissed(s.lastBrief, now); this.briefTries = 0; this.briefAfter = 0; this.briefNote = ''
    this.set({ lastBrief: dayKey(now), briefChat: c.id, ...(gone ? { missed: Math.min(7, gone) } : {}) })
  }
  /** Says why there is no brief yet, and waits longer each time before trying again by itself. */
  private unwritten(at: number, why: string) { this.briefNote = why.slice(0, 300) || 'It was not finished.'; this.briefAfter = at + Math.min(60, 5 * 2 ** this.briefTries++) * 60_000; this.emit({ type: 'state' }) }
  private async catchUp(now: Date) {
    const days = this.settings.value.missed; if (!days) return null
    const to = new Date(now), from = new Date(now); to.setDate(now.getDate() - 1); from.setDate(now.getDate() - days); from.setHours(0, 0, 0, 0); const end = new Date(now); end.setHours(0, 0, 0, 0)
    const changes = await run('git', ['log', `--since=${from.toISOString()}`, `--until=${end.toISOString()}`, '--date=short', '--name-only', '--format=%n%ad, %an: %s', '-n', '120'], { cwd: this.root() }).catch(() => '')
    const c = this.chats.send(null, null, catchUpRequest({ from, to, days, changes, workspaces: this.workspaces().map((w) => w.name) }), { title: `While you were away, ${days === 1 ? '1 day' : `${days} days`}`, note: 'Looking back over the days you missed', light: true })
    this.set({ missed: 0 }); return c
  }
  private async compose(now: Date) {
    if (this.chats.spent() >= this.settings.value.monthlyLimit) throw new Error(`This month's spending limit of $${this.settings.value.monthlyLimit} has been reached. You can change it in Settings, under Advanced.`)
    const root = this.root(), from = new Date(now); from.setDate(now.getDate() - 1); from.setHours(0, 0, 0, 0)
    const changes = await run('git', ['log', `--since=${from.toISOString()}`, '--name-only', '--format=%n%an: %s', '-n', '60'], { cwd: root }).catch(() => '')
    const chats = this.chats.list(this.earlier.resting()).filter((c) => new Date(c.updatedAt) >= from && !c.title.startsWith('Daily brief') && !c.title.startsWith(PULLED)).slice(0, 30).map((c) => c.title)
    const waiting = this.proposals.list().filter((p) => !['saved', 'discarded'].includes(p.status))
    const rules = (await run('git', ['log', `--since=${from.toISOString()}`, '--format=%an: %s', '--', 'AGENTS.md', '.github/CODEOWNERS', 'governance/policies', 'docs/schema'], { cwd: root }).catch(() => '')).split('\n').filter(Boolean).slice(0, 10)
    const day = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
    const today = await readToday(this.connections.list(), async (connection, path) => (await this.connections.read(null, { connection, path })).text, now)
    const c = this.chats.send(null, null, briefRequest({ now, changes, chats, waiting, workspaces: this.workspaces(), syncOk: this.sync.ok, open: openItems(root, this.settings.value.name), rules, updates: this.updates(now), path: this.settings.value.path, today }), { title: `Daily brief, ${day}`, note: `Preparing your brief for ${day}` })
    return c
  }

  /** One press on Commit all: exactly the drafts that were on the screen, each in the form it was shown. Anything that changed since, or that changes a rule, is left for its own look. */
  private sending: Sending | null = null
  private commitAll(drafts: { id: string; hash: string }[]) {
    if (this.sending && !this.sending.done) throw new Error('Your commits are already on their way')
    const go: Sending = { n: 0, of: drafts.length, went: 0, done: false, left: [] }, said = () => this.emit({ type: 'state' }); this.sending = go
    void (async () => {
      for (const d of drafts) {
        go.n++; said()
        try { await this.approvals.approve({ ...d, rulesConfirmed: false }); const p = this.proposals.get(d.id); if (p.status === 'stuck' && !p.queued) go.left.push({ id: d.id, why: p.note ?? '' }); else go.went++ }
        catch (e) { go.left.push({ id: d.id, why: (e as Error).message }) }
      }
      go.done = true; said(); setTimeout(() => { if (this.sending === go && !go.left.length) { this.sending = null; said() } }, 4000).unref()
    })()
  }

  private addOwn(w: Omit<Workspace, 'id'>): string {
    const taken = new Set(this.workspaces().map((k) => k.id.replace(/^my-/, ''))), base = slug(w.name) || 'workspace'; let name = base
    for (let n = 2; taken.has(name); n++) name = `${base}-${n}`
    this.mine.value.list.push({ ...w, id: `my-${name}`, mine: true }); return `my-${name}`
  }
  private work(current: string | null) {
    const team = this.team.view()
    return newWork({ chats: this.chats.list(this.earlier.resting()).filter((c) => Date.now() - Date.parse(c.updatedAt) < 15 * 86_400_000).map((c) => this.chats.view(c.id)), current, spaces: this.workspaces(), team, people: (login) => (login === team.me ? this.settings.value.name || login : team.people.find((p) => p.login === login)?.card.name ?? login), marks: this.commits.value.marks, skip: this.commits.value.runs.map((r) => r.chat), now: new Date() })
  }
  private async commitView(chat: string | null, arrived: CommitView['arrived'] = []): Promise<CommitView> {
    const last = this.commits.value.runs.at(-1); let run: CommitView['run'] = null
    if (last) try {
      const c = this.chats.view(last.chat), text = (t: string) => c.items.flatMap((i) => (i.type === t && 'text' in i ? [i.text] : []))
      const drafts = this.proposals.list().filter((p) => p.chatId === last.chat && p.status !== 'discarded').map((p) => p.id)
      // An earlier commit stays on show until everything in it has been decided.
      if (c.busy || last.failed || Date.now() - Date.parse(c.updatedAt) < 30 * 60_000 || this.proposals.list().some((p) => p.chatId === last.chat && ['ready', 'stuck'].includes(p.status))) run = { chat: last.chat, busy: c.busy, failed: last.failed, doing: text('activity').at(-1) ?? '', said: c.busy ? '' : (last.failed ? text('notice') : text('assistant')).at(-1) ?? '', drafts, left: last.left }
    } catch { /* that chat is gone */ }
    return { sync: this.sync, arrived, sources: this.work(chat).map(({ parts: _, ...s }) => s), run }
  }
  /** A real check, made now: everyone's latest first, then this person's work beside it. */
  private async commitCheck(chat: string | null): Promise<CommitView> {
    const root = this.root(), head = () => run('git', ['rev-parse', 'HEAD'], { cwd: root }).then((t) => t.trim(), () => ''), before = await head()
    await Promise.all([this.refresh(), this.team.look().catch(() => {}), this.isPublic === null ? this.open_() : null])
    const after = await head(), log = before && after && before !== after ? await run('git', ['log', `${before}..${after}`, '--first-parent', '--format=%s%x09%an', '-n', '20'], { cwd: root }).catch(() => '') : ''
    return this.commitView(chat, log.split('\n').filter(Boolean).map((l) => { const [title = '', by = ''] = l.split('\t'); return { title, by } }))
  }
  private async commitBuild(chat: string | null, sources: string[], publicOk: boolean): Promise<CommitView> {
    if (this.building) throw new Error('The last commit is still being built')
    const chosen = this.work(chat).filter((f) => sources.includes(f.id))
    if (!chosen.length) throw new Error('There is nothing new there')
    // Other people's words need more care than this person's own.
    if (chosen.some((f) => f.kind === 'team' || f.kind === 'private')) { const open = await this.open_(); this.emit({ type: 'state' }); if (open !== false && !publicOk) throw new Error(open ? 'Anyone on the internet can read this Knowledge Base. Confirm before using team messages.' : 'I could not check whether this Knowledge Base is private. Try again when you are online.') }
    await this.compile(chosen); return this.commitView(chat)
  }
  /** Starts drafting from the chosen work, against everyone's latest files. */
  private async compile(chosen: Found[], session?: ChatView) {
    if (!(await this.refresh()).ok) throw new Error('I could not get the latest files to compare with. Try again when you are online.')
    if (this.building) throw new Error('The last commit is still being built')
    const { text: work, marks, left } = gather(chosen), now = new Date()
    const c = this.chats.send(null, null, commitRequest(work, this.settings.value.name, session?.workspace ? this.workspaces().find((w) => w.id === session.workspace) : undefined), { title: session ? `Commit: ${session.title}`.slice(0, 70) : `Commit, ${now.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}`, note: 'Reading your new work' })
    this.building = { chat: c.id, marks, from: session?.id }
    this.commits.value.runs = [...this.commits.value.runs, { chat: c.id, left, failed: false, ...(session ? { quiet: true as const } : {}) }].slice(-200); this.commits.save()
    this.emit({ type: 'state' })
  }
  /** Chats the person has asked to commit, in the order they asked. Each waits for its own answer, and for the one before it. */
  private queue: string[] = []; private starting: string | null = null; private came: Record<string, string> = {}
  private commitSession(chat: string) {
    if (this.queue.includes(chat) || this.building?.from === chat) return
    if (!this.chats.view(chat).busy && !this.work(chat).some((f) => f.id === 'session')) throw new Error('There is nothing new in this chat yet')
    delete this.came[chat]; this.queue.push(chat); this.emit({ type: 'state' }); void this.next()
  }
  private async next(): Promise<void> {
    if (this.building || this.starting) return
    const chat = this.queue.find((c) => { try { return !this.chats.view(c).busy } catch { return true } }); if (!chat) return
    this.starting = chat
    try {
      const chosen = this.work(chat).filter((f) => f.id === 'session')
      if (chosen.length) await this.compile(chosen, this.chats.view(chat))
    } catch (e) { if (!this.building) this.came[chat] = (e as Error).message } // Otherwise another commit began first, and this one keeps its place
    this.starting = null
    if (!this.building || (this.building as { from?: string }).from === chat) this.queue = this.queue.filter((c) => c !== chat)
    this.emit({ type: 'state' }); if (!this.building && this.queue.length) void this.next()
  }
  /** Which chats to ask about, and what came of the last time. */
  private sessions(): AppState['sessions'] {
    const out: AppState['sessions'] = {}
    try {
      const sent = new Set([...this.queue, this.building?.from]), skip = new Set(this.commits.value.runs.map((r) => r.chat)), fresh = new Set(this.work(null).flatMap((f) => (f.kind === 'chief' || f.kind === 'space' ? f.parts.map((p) => p.key) : [])))
      for (const { id } of this.chats.list(this.earlier.resting())) {
        if (skip.has(id) || sent.has(id)) continue
        const c = fresh.has(id) ? null : this.chats.view(id), ask = !c || (c.busy && c.items.some((i) => i.type === 'user')), said = this.came[id]
        if (ask || said) out[id] = { ask, ...(said ? { said } : {}) }
      }
    } catch { /* the folder is missing, and the app says so elsewhere */ }
    return out
  }
  private lining(): Drafting[] { return this.queue.filter((c) => this.building?.from !== c).map((c) => { const v = this.chats.view(c); return { chat: `wait-${c}`, title: v.title, doing: this.starting === c ? 'Getting the latest files' : v.busy ? 'Starts when this answer is finished' : 'Next in line', share: 0.04, pieces: [], waiting: true } }) }
  /** Work counts as committed only once its drafts are ready. If anything went wrong, all of it is still new. */
  private built(c: ChatView) {
    if (this.building?.chat !== c.id || c.busy) return
    const { marks, from } = this.building, last = this.commits.value.runs.find((r) => r.chat === c.id), stopped = this.stopped.delete(c.id), end = c.items.at(-1); this.building = null
    if (end?.type === 'assistant' && !stopped) {
      this.commits.value.marks = advance(this.commits.value.marks, marks)
      if (from) { if (this.proposals.raw().some((p) => p.chatId === c.id)) this.chats.drafted(from, marks.chats[from] ?? 0, c.id); else this.came[from] = 'Nothing here needed a file of its own. Commit says why.' }
    } else { if (last) last.failed = true; if (from) this.came[from] = stopped ? 'You stopped the last draft. Nothing was lost.' : end?.type === 'notice' ? end.text.slice(0, 300) : 'The last draft did not finish. Nothing was lost.' }
    this.commits.save()
  }
  private stopped = new Set<string>()
  private counted() { try { return this.work(null).filter((f) => f.kind !== 'private').reduce((n, f) => n + f.count, 0) } catch { return 0 } }

  /** Where this company's meeting notes are, the most particular place first. */
  private keepsNotes() { const all = this.connections.list(); return NOTES.flatMap((k) => all.filter((c) => c.kind === k))[0] }
  private runRoutine(r: Routine, now: Date): ChatView {
    const g = r === 'meetings' ? this.keepsNotes() : undefined, was = this.settings.value.routines[r]
    if (r === 'meetings' && !g) throw new Error('Connect your meeting notes first, under Connections')
    const c = this.chats.send(null, null, routineRequest(r, now, was.last, g?.id), { title: `${ROUTINES[r].title}, ${now.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}`, note: r === 'meetings' ? 'Looking for new meeting notes' : 'Checking for files that disagree or need a review' })
    this.set({ routines: { ...this.settings.value.routines, [r]: { ...was, last: dayKey(now) } } })
    return c
  }

  /** Recurring work starts a chat and leaves the result waiting. It never saves. */
  private tick(now: Date) {
    if (!this.settings.value.setupDone) return
    this.pulls(now); void this.notice(now).catch(() => {})
    for (const r of ['meetings', 'sweep'] as const) if (routineDue(r, this.settings.value, now) && this.o.secrets.has('claude-key')) try { this.runRoutine(r, now) } catch { /* tried again on the next tick */ }
    try {
      for (const w of this.workspaces()) for (const r of w.recurring) {
        const once = `${w.id}/${r.name}/${now.toDateString()}/${r.at}`
        if (!this.settings.value.runHere.includes(w.id) || this.ran.has(once) || !isDue(r, now)) continue
        this.ran.add(once)
        this.chats.send(null, w.id, r.ask)
      }
    } catch { /* tried again on the next tick */ }
  }

  /** A new person's own words, and the workspaces their administrator suggested for them. Pressed twice, it adds nothing twice. */
  private joinDone(x: { name: string; title: string; area: Settings['path']['seat'] }) {
    const { org } = this.orgs.view(), s = this.settings.value, initials = x.name.split(/\s+/).map((w) => w[0]).join('').replace(/[^A-Za-z]/g, '').slice(0, 3).toLowerCase() || 'me'
    if (org) { const have = new Set(this.workspaces().map((w) => w.name.toLowerCase())); for (const w of forArea(org, x.area)) if (!have.has(w.name.toLowerCase())) { have.add(w.name.toLowerCase()); this.addOwn(w) } this.mine.save() }
    this.set({ name: x.name, initials, title: x.title, team: org?.name ?? s.team ?? s.company, path: { ...s.path, kind: 'team', seat: x.area }, about: { company: org?.about || s.about.company, work: s.about.work || x.title } })
  }
  private state(where: 'mac' | 'phone'): AppState {
    const s = this.settings.value
    let problem: string | null = null, workspaces: AppState['workspaces'] = []
    if (s.folder) try { loadChief(this.root()); workspaces = this.workspaces() } catch (e) { problem = (e as Error).message }
    void this.orgId(); return { care: where === 'mac' ? this.care() : null, org: where === 'mac' ? this.orgs.view() : { org: null, trouble: null, draft: null, admin: null, owned: null, left: [] }, orgId: this.org.repo === s.repo && !alone(s.path) ? this.chosenId(this.org.id) : '', settings: where === 'phone' ? { ...s, folder: '', github: '' } : s, hasKey: this.o.secrets.has('claude-key'), sync: this.sync, workspaces, ready: s.setupDone && !!s.folder && !problem, problem, proposals: this.proposals.list(), past: this.past.view(), googleReady: this.google.ready(), chats: this.chats.list(new Set([...this.earlier.resting(), ...this.commits.value.runs.flatMap((r) => (r.quiet ? [r.chat] : []))])), earlier: where === 'mac' ? this.earlier.list().length : 0, drafting: [...this.chats.drafting(this.building?.chat), ...this.lining()], sessions: this.sessions(), idea: this.idea.value.fresh, pulling: [...this.pulling.values()].flatMap((x) => x.workspaces), updates: this.news(), brief: { writing: !!this.briefing, note: this.briefNote }, sending: this.sending, spent: this.chats.spent(), where, connections: where === 'mac' ? this.connections.list() : [], shared: where === 'mac' ? this.shared.view() : NOTHING, books: where === 'mac' ? this.books.list() : [], crew: s.folder ? crewHere(s.folder) : [], library: this.library, lacks: s.folder && !problem ? short(s.folder) : 0, isPublic: this.isPublic, uncommitted: where === 'mac' && s.setupDone && !problem ? this.counted() : 0 }
  }

  /** The chats of the setup in use. */
  private current() { const resting = this.earlier.resting(); return this.chats.ids().filter((c) => !resting.has(c)) }
  private summaries(ids: string[]) { return ids.flatMap((c) => { try { const { id, title, updatedAt, workspace } = this.chats.view(c); return [{ id, title, updatedAt, workspace }] } catch { return [] } }).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) }
  /** Archives the setup in use. `rest` names the chats that stay behind with it, or null when they all come along. `not` belong to another setup. */
  private setAside(was: NonNullable<Settings['before']>, rest: Set<string> | null, not: string[] = []) {
    const s = this.settings.value, list = this.mine.value.list, ids = list.map((w) => w.id), all = this.current().filter((c) => !not.includes(c)), looks = (keep: boolean) => Object.fromEntries(Object.entries(s.looks).filter(([k]) => ids.includes(k) === keep))
    if (list.length || all.length) {
      this.earlier.add({ ...was, about: s.about, path: s.path, workspaces: list, looks: looks(true), runHere: s.runHere, scopes: Object.fromEntries(this.connections.list().map((c) => [c.id, c.workspaces])), chats: rest ? all.filter((c) => rest.has(c)) : [], all })
      this.mine.value.list = []; this.mine.save(); for (const w of ids) this.connections.forget(w)
    }
    this.set({ before: null, looks: looks(false), runHere: s.runHere.filter((w) => !ids.includes(w)) })
  }
  /** After setup is run again, chats that came along go on in the new workspace closest to their old one. When none is close, they are with the Chief of Staff. */
  private rehome(before: Workspace[]) {
    const now = this.workspaces(), old = new Map([...this.earlier.list().flatMap((k) => k.workspaces), ...before].reverse().map((w) => [w.id, w])), dull = new Set(['and', 'the', 'for', 'your', 'you', 'with', 'from', 'that', 'this', 'one', 'part', 'week', 'prepare', 'prepares', 'keep', 'keeps', 'track'])
    const words = (t: string) => new Set(t.toLowerCase().split(/[^a-z0-9]+/).filter((x) => x.length > 2 && !dull.has(x))), both = (a: Iterable<string>, b: Set<string>) => [...a].filter((x) => b.has(x)).length
    for (const c of this.summaries(this.current())) {
      if (!c.workspace || now.some((w) => w.id === c.workspace)) continue
      const was = old.get(c.workspace), best = was && now.map((w) => ({ id: w.id, near: (w.mine ? 0.5 : 0) + 3 * both(words(was.name), words(w.name)) + both(words(was.purpose), words(w.purpose)) + both(new Set(was.reads), new Set(w.reads)) })).sort((a, b) => b.near - a.near)[0]
      this.chats.move(c.id, best && best.near >= 3 ? best.id : null)
    }
  }
  /** Chats from another company come along to be read, but what they hold is never offered for this company's Knowledge Base. */
  private join(k: Kept, chats: string[]) { if (k.repo !== this.settings.value.repo) this.settle(chats); this.earlier.release(chats) }
  private settle(chats: string[]) { for (const c of chats) this.commits.value.marks.chats[c] = this.chats.view(c).items.length; this.commits.save() }
  private async connect(to: string | (() => Promise<void>)) {
    const was = this.settings.value.repo; await (typeof to === 'string' ? this.setup.connect(to) : to())
    if (was && was !== this.settings.value.repo) { this.proposals.belong(was); this.settle(this.current()); this.isPublic = null; this.emit({ type: 'state' }) }
  }

  async handle(method: Method, params: unknown, where: 'mac' | 'phone'): Promise<unknown> {
    const schema = inputs[method]
    const parsed = schema ? schema.safeParse(params) : null
    if (parsed && !parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'That does not look right')
    const p = parsed?.data as never, care = () => { if (!this.o.care) throw new Error('Not available here'); return this.o.care }
    const s_ = () => this.settings.value
    const api: { [M in Method]: (p: Parameters<Api[M]>[0]) => unknown } = {
      state: () => this.state(where),
      // Someone who has just finished setup and has connected nothing gets a first brief tomorrow, not one about an empty day. Anyone else gets it the same day.
      update: (x) => {
        const s = this.settings.value, again = x!.setupDone === false && s.setupDone && !!s.repo
        this.set({ ...x!, ...(x!.setupDone && !s.lastBrief && !this.connections.list().length ? { lastBrief: dayKey(new Date()) } : {}), ...(x!.brief?.on && !s.brief.on && s.lastBrief ? { lastBrief: daysMissed(s.lastBrief, new Date()) ? dayKey(new Date(Date.now() - 86_400_000)) : s.lastBrief, missed: 0 } : {}), ...(x!.setupDone && x!.introSeen && !s.lastSync ? { lastSync: 'updated' } : {}), ...(again ? { before: { repo: s.repo, company: s.company, team: s.team } } : x!.setupDone ? { before: null } : {}) })
      },
      setAside: (x) => { const was = this.settings.value.before; if (was) this.setAside(was, x!.bring ? null : new Set(this.current())) },
      setups: () => this.earlier.list().map((k): EarlierSetup => ({ id: k.id, at: k.at, company: k.team || k.company, repo: k.repo, here: k.repo === this.settings.value.repo, came: k.all.length - k.chats.length, workspaces: k.workspaces.map(({ id, name, purpose, symbol, stone }) => ({ id, name, purpose, symbol, stone, ...k.looks[id] })), chats: this.summaries(k.chats) })),
      setupJoin: (x) => { const k = this.earlier.get(x!.id); this.join(k, k.chats); this.emit({ type: 'state' }) },
      setupReturn: async (x) => {
        const back = this.earlier.get(x!.id), s = this.settings.value, was = { repo: s.repo, company: s.company, team: s.team }
        if (this.chats.list().some((c) => this.chats.view(c.id).busy)) throw new Error('A chat is still working. Try again when it has finished.')
        // First the part that can fail. Until it has worked, nothing changes.
        if (back.repo !== s.repo) await this.connect(back.repo)
        const own = new Set(back.all); this.setAside(was, new Set(this.current().filter((c) => !own.has(c))), back.all)
        this.mine.value.list = back.workspaces; this.mine.save(); this.earlier.release(back.all); this.earlier.drop(back.id)
        for (const [id, only] of Object.entries(back.scopes)) if (this.connections.list().some((c) => c.id === id)) this.connections.assign(id, only)
        this.set({ team: back.team, about: back.about, path: back.path ?? UNASKED, runHere: back.runHere, looks: { ...this.settings.value.looks, ...back.looks } }); await this.refresh()
      },
      workspaceReturn: (x) => {
        const w = this.earlier.takeWorkspace(x!.id, x!.workspace), k = this.earlier.get(x!.id), taken = this.workspaces().map((y) => y.id), its = this.summaries(k.all).filter((c) => c.workspace === w.id).map((c) => c.id)
        let id = w.id; for (let n = 2; taken.includes(id); n++) id = `${w.id}-${n}`
        this.mine.value.list.push({ ...w, id, name: id === w.id ? w.name : `${w.name.slice(0, 30)} (earlier)` }); this.mine.save()
        for (const c of its) this.chats.move(c, id)
        this.join(k, k.chats.filter((c) => its.includes(c))); this.set({ looks: { ...this.settings.value.looks, ...(k.looks[w.id] ? { [id]: k.looks[w.id]! } : {}) } })
      },
      briefNow: () => this.brief(new Date()),
      catchUp: (x) => { if (x!.yes) return this.catchUp(new Date()); this.set({ missed: 0, briefRead: s_().briefChat }); return null },
      commitAll: (x) => this.commitAll(x!.drafts),
      dictate: (x) => (WINDOWS ? undefined : this.o.dictate?.(x!.on)),
      setLook: (x) => this.set({ looks: { ...this.settings.value.looks, [x!.workspace]: x!.look } }),
      suggest: (x) => this.chats.suggest(x!),
      describe: (x) => this.chats.describe(x!),
      addMine: (x) => {
        const before = x!.replace ? this.mine.value.list : []; if (x!.replace) this.mine.value.list = []
        for (const w of x!.workspaces) this.addOwn(w)
        if (before.length) this.set({ pulls: Object.fromEntries(Object.entries(this.settings.value.pulls).filter(([k]) => !before.some((w) => w.id === k))) })
        const gone = before.filter((w) => !this.mine.value.list.some((n) => n.id === w.id)).map((w) => w.id)
        if (gone.length) { for (const g of gone) this.connections.forget(g); this.set({ looks: Object.fromEntries(Object.entries(this.settings.value.looks).filter(([k]) => !gone.includes(k))) }) }
        this.mine.save(); if (x!.replace) this.rehome(before); this.emit({ type: 'state' })
      },
      saveMine: (x) => {
        const at = this.mine.value.list.findIndex((w) => w.id === x!.id)
        if (at < 0) throw new Error('That workspace is no longer here')
        this.mine.value.list[at] = { ...x!.workspace, id: x!.id, mine: true }; this.mine.save(); this.emit({ type: 'state' })
      },
      removeMine: (x) => { this.mine.value.list = this.mine.value.list.filter((w) => w.id !== x!.id); this.mine.save(); this.connections.forget(x!.id); this.set({ pulls: Object.fromEntries(Object.entries(this.settings.value.pulls).filter(([k]) => k !== x!.id)) }); this.emit({ type: 'state' }) },
      advise: (x) => this.chats.advise(this.asked(x?.connection)),
      arrange: async (x) => {
        if (x!.pulls.length) { if (this.isPublic === null) await this.open_(); this.mayPublish(x!.publicOk) }
        const here = new Set(this.workspaces().map((w) => w.id)); for (const p of x!.places) this.connections.assign(p.connection, p.workspaces.filter((w) => here.has(w)))
        const now = { ...this.settings.value.pulls }; for (const p of x!.pulls) if (here.has(p.workspace)) now[p.workspace] = { ...(now[p.workspace] ?? newPull(p.look)), look: p.look, on: true }
        // Placed without the morning update: that is a no, and it is kept as one
        for (const w of new Set(x!.places.flatMap((p) => p.workspaces))) if (here.has(w)) now[w] ??= { ...newPull(LOOK), on: false }
        this.set({ pulls: now }); this.tick(new Date())
      },
      grow: async (x) => {
        const { workspace: w, connections, look, pull } = x!; if (pull && connections.length) { if (this.isPublic === null) await this.open_(); this.mayPublish(x!.publicOk) }
        const id = this.addOwn(w); this.mine.save()
        for (const c of connections) { const at = this.connections.get(c).workspaces; if (at) this.connections.assign(c, [...at, id]) }
        if (this.idea.value.fresh?.workspace.name === w.name) { this.idea.value.fresh = null; this.idea.save() }
        if (pull && connections.length) this.set({ pulls: { ...this.settings.value.pulls, [id]: newPull(look) } }); this.emit({ type: 'state' }); this.tick(new Date()); return { id }
      },
      ideaLater: () => { this.idea.value = { at: new Date().toISOString(), fresh: null }; this.idea.save(); this.emit({ type: 'state' }) },
      pullSet: async (x) => {
        const { workspace, publicOk, ...p } = x!; if (p.on) { if (this.isPublic === null) await this.open_(); this.mayPublish(publicOk || !!this.settings.value.pulls[workspace]?.on) }
        this.set({ pulls: { ...this.settings.value.pulls, [workspace]: { ...(this.settings.value.pulls[workspace] ?? newPull('')), ...p } } })
      },
      pullNow: (x) => { const w = this.workspaces().find((k) => k.id === x!.workspace); if (!w) throw new Error('That workspace is no longer here'); if (!this.settings.value.pulls[w.id]?.on) throw new Error('Switch on the morning update first'); return this.pull(w, new Date()) },
      sync: () => this.refresh(),
      commitCheck: (x) => this.commitCheck(x!.chat), commitSession: (x) => this.commitSession(x!.chat), commitBuild: (x) => this.commitBuild(x!.chat, x!.sources, x!.publicOk),
      chatOpen: (x) => { if (x!.id === s_().briefChat && s_().briefRead !== x!.id) this.set({ briefRead: x!.id }); const k = this.earlier.holding(x!.id); return { ...this.chats.view(x!.id), ...(k ? { earlier: k.team || k.company } : {}) } },
      chatSend: (x) => {
        const files = (where === 'mac' ? x!.files ?? [] : []).map((f) => { const b = this.brought.get(f); if (!b) throw new Error('Add that file again'); return b })
        if (x!.id) {
          // Writing in a chat from an earlier setup brings it into this one. If its workspace is gone, the Chief of Staff carries on.
          const k = this.earlier.holding(x!.id), at = this.chats.view(x!.id).workspace; if (k) this.join(k, [x!.id])
          if (at && !this.workspaces().some((w) => w.id === at)) this.chats.move(x!.id, null)
        }
        const c = this.chats.send(x!.id, x!.workspace, x!.text, undefined, files); delete this.came[c.id]
        for (const f of files) this.brought.delete(f.id)
        return c
      },
      attach: async (x) => { const b = await readFileWords(x!.name, x!.data); this.brought.set(b.id, b); if (this.brought.size > 20) this.brought.delete(this.brought.keys().next().value!); return { id: b.id, name: b.name, ...aboutFile(b) } },
      bookAdd: (x) => this.books.add(x!.name, x!.data), bookPick: (x) => this.books.pick(x!.id, x!.offer), bookRemove: (x) => this.books.remove(x!.id),
      bookStart: (x) => { const { ask, file } = this.books.open(x!.id, x!.offer), c = this.chats.send(null, null, ask, undefined, [file]); this.books.remove(x!.id); return c },
      routine: (x) => { const all = this.settings.value.routines; this.set({ routines: { ...all, [x!.id]: { ...all[x!.id], on: x!.on } } }); return x!.now ? this.runRoutine(x!.id, new Date()) : null },
      chatStop: (x) => { if (this.building?.chat === x!.id || this.briefing?.chat === x!.id) this.stopped.add(x!.id); this.chats.stop(x!.id) },
      licenses: () => this.o.licenses?.(),
      madeOpen: (x) => this.o.openFile?.(this.chats.made(x!.chat, x!.id).path),
      madeSave: (x) => { const f = this.chats.made(x!.chat, x!.id); return this.o.saveFile?.(f.path, f.name) ?? null },
      deliverable: (x) => this.chats.decide(x!.chat, x!.id, x!.keep),
      place: (x) => this.chats.place(x!.chat, x!.id, x!.workspace),
      fileSession: (x) => this.chats.fileWork(x!.chat, x!.picks),
      connectionAdd: (x) => this.connections.add(x!), connectionGoogle: (x) => this.connections.addGoogle(x!.kinds, x!.workspaces),
      googleClient: async (x) => { this.google.introduce(x!.file); this.shared.ownFile(); this.emit({ type: 'state' }); if (this.shared.gives('google-file')) await this.shared.file() },
      connectionAssign: (x) => this.connections.assign(x!.id, x!.workspaces),
      connectionRemove: async (x) => { if (this.shared.gives(x!.id)) await this.shared.stop({ id: x!.id }); this.connections.remove(x!.id) },
      shareSet: (x) => this.shared.set(x!), shareGoogle: () => this.shared.file(), shareApprove: (x) => this.shared.approve(x!), shareStop: (x) => this.shared.stop(x!), shareReplace: (x) => this.shared.replace(x!), orgHandover: () => this.orgs.handover(),
      orgSwap: () => this.swaps.now(), orgSwapStart: (x) => this.swaps.start(x!), orgSwapGive: (x) => this.swaps.give(x!), orgSwapTake: (x) => this.swaps.take(x!), orgSwapFinish: () => this.swaps.finish(), orgSwapStop: () => this.swaps.stop(),
      connectionCheck: (x) => this.connections.again(x!.id),
      bringHistory: async (x) => {
        const open = await this.open_(); this.emit({ type: 'state' })
        if (open !== false && !x!.publicOk) throw new Error(open ? 'Anyone on the internet can read this Knowledge Base. Confirm before bringing in company history.' : 'I could not check whether this Knowledge Base is private. Try again when you are online.')
        this.past.start(x!.ids, x!.months)
      },
      pastStop: () => this.past.stop(), pastAgain: () => this.past.again(), pastClear: (x) => this.past.clear(x!.drop),
      pastKeep: async (x) => { const p = await this.past.trim(x!.hash, x!.keep); await this.approvals.approve({ id: p.id, hash: p.hash, rulesConfirmed: false }); return this.proposals.list().find((q) => q.id === p.id) },
      team: async (x) => { this.team.pace(x!.near); return this.team.view() },
      teamStart: () => this.team.start(), teamMissing: () => this.team.missing(), teamInvite: (x) => this.team.invite(x!.login), teamChannel: async (x) => ({ channel: await this.team.channel(x!.name, x!.sign ?? signFor(x!.name) ?? await this.chats.sign(x!.name)) }), teamSign: (x) => this.team.sign(x!.channel, x!.sign), teamDelete: (x) => this.team.remove(x!.channel),
      teamPerson: (x) => this.team.person(x!.login),
      teamPost: (x) => this.team.post(x!.channel, x!.text), teamAgain: (x) => this.team.again(x!.id), teamTake: (x) => this.team.take(x!.id), teamCheer: (x) => this.team.cheer(x!.id, x!.kind), teamRead: (x) => this.team.read(x!.channel),
      search: (x) => searchPages(this.root(), x!.text, null),
      page: (x) => { const { raw: _, ...page } = readPage(this.root(), x!.path, null); return page },
      approve: async (x) => { await this.approvals.approve(x!); return this.proposals.list().find((q) => q.id === x!.id) },
      discard: (x) => this.approvals.drop(x!.id),
      freshen: async (x) => { await this.past.freshen(x!.id); return this.proposals.list().find((q) => q.id === x!.id) },
      mend: async (x) => { await this.past.mend(x!.id); return this.proposals.list().find((q) => q.id === x!.id) },
      equip: async () => { await this.equip(true) },
      revise: (x) => { const p = this.proposals.get(x!.id); if (!p.chatId || !['ready', 'stuck'].includes(p.status)) throw new Error('That draft can no longer be changed'); this.chats.revise(p.chatId, p.title, p.id, x!.text) },
      saveWorkspace: async (x) => {
        const { notes, ...meta } = x!.workspace
        // A Knowledge Base may allow fewer symbols than this app draws. Teammates then see the closest it knows.
        try { const known = (JSON.parse(readFileSync(join(this.root(), 'docs/schema/workspace.schema.json'), 'utf8')) as { properties?: { symbol?: { enum?: string[] } } }).properties?.symbol?.enum; if (known && !known.includes(meta.symbol)) meta.symbol = NEAR.find(([, of]) => of.includes(meta.symbol))?.[0] ?? 'compass' } catch { /* the check that follows says what is wrong */ }
        const file = x!.id ?? slug(meta.name)
        if (!file) throw new Error('Give the workspace a name')
        const path = `.claude/workspaces/${file}.md`
        if (!x!.id && existsSync(join(this.root(), path))) throw new Error('There is already a workspace with that name')
        const body = notes.trim() || `# ${meta.name}\n\nSet up by ${this.settings.value.name}.`
        const content = `---\n${stringify(meta, { lineWidth: 0 })}---\n\n${body}\n`
        if (x!.id && readFileSync(join(this.root(), path), 'utf8') === content) throw new Error('Nothing has changed yet')
        const d = await this.proposals.draft({ title: `${x!.id ? 'Update' : 'Add'} the ${meta.name} workspace`, summary: `${this.settings.value.name} ${x!.id ? 'changed' : 'set up'} this workspace in the desktop app.`, files: [{ path, content }] }, null, null)
        return this.proposals.list().find((q) => q.id === d.id)
      },
      whole: () => this.setup.whole(),
      github: async () => { const login = await this.setup.who(); return { login, company: login ? await this.setup.employer() : '' } },
      githubSignIn: async () => ({ login: await this.setup.signIn() }),
      checkRepo: (x) => this.setup.checkRepo(x!.link), checkId: (x) => this.setup.checkId(x!.id),
      connect: async (x) => { await this.connect(x!.repo); await this.refresh(); await this.complete() },
      visibility: (x) => this.show(x!.isPublic, x!.sure, x!.named),
      orgSave: (x) => this.orgs.save(x ?? {}), orgDrop: () => this.orgs.drop(), orgFinish: () => this.orgs.finish(), orgHomes: () => this.orgs.homes(), orgPerson: (x) => this.orgs.person(x!.login), orgLaunch: () => this.orgs.launch(),
      orgSuggest: (x) => forAreas(x!.areas), orgPeople: () => this.orgs.people(), orgInvite: (x) => this.orgs.invite(x!.login, x!.admin), orgShut: (x) => this.leave(x!.login), orgGoogleDone: async () => { this.orgs.googleDone(); if (this.orgs.view().org && this.orgs.view().owned) await this.shared.file() }, orgCheck: async () => { await this.orgs.rightsNow() },
      orgChange: async (x) => { const d = await this.orgs.change(x!.edit, x!.named); return this.proposals.list().find((q) => q.id === d.id) },
      joinLook: (x) => this.orgs.look(x!.id), joinAccept: (x) => this.orgs.accept(x!.id), joinEnter: async (x) => { const r = await this.orgs.enter(x!.id); void this.readAll(); return r }, joinDone: (x) => this.joinDone(x!),
      createCompany: async (x) => { await this.connect(() => this.setup.create(x!)); await this.refresh(); await this.complete() },
      setKey: async (x) => {
        const space = x!.space || null
        if (space && !WORKSPACE_ID.test(space)) throw new Error('That is not a valid workspace ID. It starts with wrkspc_.')
        const r = await testKey(x!.key, this.o.baseURL, space)
        if (r.needsWorkspace) return r
        if (space) this.o.secrets.set('claude-workspace', space); else this.o.secrets.remove('claude-workspace')
        this.o.secrets.set('claude-key', x!.key); if (x!.owner) this.settings.value.keyOwner = x!.owner; this.settings.save(); this.emit({ type: 'state' }); return r
      },
      removeKey: () => { this.o.secrets.remove('claude-key'); this.o.secrets.remove('claude-workspace'); this.emit({ type: 'state' }) },
      phone: async (x) => {
        if (WINDOWS && x!.action !== 'status') throw new Error('The iPhone goes with a Mac for now')
        const setOn = (on: boolean) => { this.devices.value.on = on; this.devices.save() }
        if (x!.action === 'on') { await this.phone.on(); setOn(true) }
        if (x!.action === 'off') { this.phone.off(); setOn(false) }
        if (x!.action === 'remove' && x!.id) this.phone.remove(x!.id)
        if (x!.action === 'pair') { const info = await this.phone.pair(x!.useAddress); setOn(true); return info }
        if (x!.action === 'firewall') this.phone.firewall()
        if (x!.action === 'check') { const reach = this.phone.status().on ? await this.phone.reach() : undefined; return { ...this.phone.status(), reach } }
        return this.phone.status()
      },
      openExternal: (x) => { if (!/^https:\/\//.test(x!.url)) throw new Error('Only secure web links can be opened'); this.o.openExternal(x!.url) },
      updateLook: () => care().updates.look(), updateRestart: () => care().updates.restart(), launcherLeave: () => { care().launcher.leave(); this.emit({ type: 'state' }) }, launcherShow: (x) => { care().launcher.show(x!.show); this.emit({ type: 'state' }) }, updateAuto: (x) => { care().auto.set(x!.on); this.emit({ type: 'state' }) },
      tell: (x) => care().reports.tell(x!), tellPicture: async () => ({ picture: await care().picture() }), tellAsk: (x) => care().reports.ask(x!), crashAnswer: (x) => care().reports.answer(x!.yes), crashTold: () => care().reports.told(), crashed: (x) => care().reports.fault(x!, 'window'),
      kept: () => care().reports.list(), keptDrop: (x) => care().reports.drop(x!.id),
      resetLook: () => resetLook(this.o.dataDir, kbHome(), this.unfinished()), resetAsk: (x) => { care().again.asked = x!.on; this.emit({ type: 'state' }) },
      resetSave: async (x) => ({ name: care().again.save(await backup(this.o.dataDir, x!.words)) }),
      resetNow: async (x) => {
        const v = await resetLook(this.o.dataDir, kbHome(), this.unfinished()); if (v.busy) throw new Error(v.busy)
        if (x!.word !== RESET_WORD) throw new Error(`Type ${RESET_WORD} first`)
        if (x!.copy) { if (!v.copy) throw new Error('There is no copy here to remove'); if (v.copy.why) throw new Error(`The Knowledge Base on this ${PC} has to stay. ${v.copy.why}`); await care().again.trash(v.copy.path) }
        agree(this.o.dataDir, x!.word); care().again.restart()
      }
    }
    if (!Object.hasOwn(api, method)) throw new Error('Unknown request')
    return (await api[method](p)) ?? null
  }
}
