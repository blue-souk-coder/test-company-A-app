import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { stringify } from 'yaml'
import { z } from 'zod'
import { FACE, STONES, SYMBOLS, type Api, type AppEvent, type AppState, type Method, type Settings, type SyncState, type Workspace } from '../shared/types'
import { Approvals } from './approvals'
import { Chats, testKey } from './chats'
import { readPage, searchPages } from './kb/pages'
import { Proposals } from './kb/proposals'
import { exclusive, latest, loadChief, loadWorkspaces, syncNow, WorkspaceSchema } from './kb/repo'
import { Phone, type Device } from './phone'
import { briefDue, briefRequest, dayKey, lastSlot } from './rhythm'
import { run } from './exec'
import { isDue } from './schedule'
import type { Secrets } from './secrets'
import { Setup } from './setup'
import { JsonFile } from './store'

const FRESH: Settings = { setupDone: false, introSeen: false, theme: 'dark', repo: '', folder: '', company: '', name: '', initials: '', github: '', looks: {}, monthlyLimit: 25, fallback: true, runHere: [], tourSeen: false, about: { company: '', work: '' }, syncAt: ['06:00', '18:00'], live: true, brief: { on: true, at: '07:00' }, lastSync: '', lastBrief: '', briefChat: null }
const id = z.string().min(1).max(80), text = z.string().max(60_000)
const workspace = WorkspaceSchema.extend({ notes: z.string().max(20_000) }), about = z.object({ company: z.string().trim().max(6000), work: z.string().trim().max(6000) }), time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
const face = z.object({ build: z.union([z.literal(1), z.literal(2)]), hair: z.enum(FACE.hair), skin: z.number().int().min(0).max(5), tone: z.number().int().min(0).max(5), beard: z.enum(FACE.beard), hat: z.enum(FACE.hat), wear: z.enum(FACE.wear), extras: z.array(z.enum(FACE.extras)).max(8) })
const inputs: Partial<Record<Method, z.ZodType>> = {
  setLook: z.object({ workspace: id, look: z.object({ stone: z.enum(STONES), symbol: z.enum(SYMBOLS), face: face.optional() }) }),
  update: z.object({ theme: z.enum(['dark', 'light']), introSeen: z.boolean(), tourSeen: z.boolean(), setupDone: z.boolean(), name: z.string().trim().min(1).max(60).regex(/^[^<>\n"]+$/), initials: z.string().trim().regex(/^[A-Za-z]{1,4}$/), monthlyLimit: z.number().min(1).max(10_000), fallback: z.boolean(), runHere: z.array(id).max(50), about, syncAt: z.array(time).min(1).max(6), live: z.boolean(), brief: z.object({ on: z.boolean(), at: time }) }).partial().strict(),
  chatOpen: z.object({ id }), chatSend: z.object({ id: id.nullable(), workspace: id.nullable(), text }), chatStop: z.object({ id }),
  deliverable: z.object({ chat: id, id, keep: z.boolean() }), search: z.object({ text: z.string().max(200) }), page: z.object({ path: z.string().max(300) }),
  approve: z.object({ id, hash: z.string().length(64), rulesConfirmed: z.boolean() }), discard: z.object({ id }),
  saveWorkspace: z.object({ id: z.string().regex(/^[a-z0-9-]{1,60}$/).nullable(), workspace }),
  describe: z.object({ name: z.string().max(80), purpose: z.string().max(400), about: z.string().max(2000), tools: z.array(z.string().max(80)).max(20), items: z.array(z.string().max(200)).max(20), watch: z.array(z.string().max(200)).max(20) }),
  suggest: z.object({ company: z.string().trim().min(10).max(6000), work: z.string().trim().min(10).max(6000) }), addMine: z.object({ workspaces: z.array(workspace).min(1).max(5) }), saveMine: z.object({ id, workspace }), removeMine: z.object({ id }),
  checkRepo: z.object({ link: z.string().max(300) }), connect: z.object({ repo: z.string().max(200) }),
  createCompany: z.object({ company: z.string().trim().min(2).max(60), repoName: z.string().max(80), founder: z.string().trim().min(2).max(60), second: z.string().trim().max(60).optional(), isPublic: z.boolean() }),
  setKey: z.object({ key: z.string().trim().min(20).max(300), space: z.string().trim().max(100).optional() }),
  phone: z.object({ action: z.enum(['status', 'on', 'off', 'pair', 'remove']), id: id.optional(), useAddress: z.boolean().optional() }),
  openExternal: z.object({ url: z.string().max(2000) })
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
  private setup: Setup
  private phone: Phone
  private timers: NodeJS.Timeout[] = []
  private ran = new Set<string>()

  constructor(private o: { dataDir: string; phoneDir: string; secrets: Pick<Secrets, 'has' | 'get' | 'set' | 'remove'>; emit: (e: AppEvent) => void; openExternal: (url: string) => void; dictate?: () => void; baseURL?: string; every?: number }) {
    this.settings = new JsonFile(join(o.dataDir, 'settings.json'), FRESH)
    // Someone updating from the first version sees the new opening once.
    if (this.settings.value.setupDone && !this.settings.value.lastSync) { this.settings.value.introSeen = false; this.settings.value.lastSync = 'updated'; this.settings.save() }
    this.devices = new JsonFile(join(o.dataDir, 'phones.json'), { on: false, list: [] as Device[] })
    this.mine = new JsonFile(join(o.dataDir, 'workspaces.json'), { list: [] as Workspace[] })
    const changed = () => this.emit({ type: 'state' })
    this.proposals = new Proposals(o.dataDir, () => this.root(), () => this.settings.value.initials, changed)
    this.approvals = new Approvals(this.proposals, () => ({ name: this.settings.value.name || 'Someone', email: `${this.settings.value.github || 'app'}@users.noreply.github.com` }), () => void this.refresh())
    this.chats = new Chats({ dir: o.dataDir, root: () => this.root(), settings: () => this.settings.value, sync: () => this.sync, key: () => o.secrets.get('claude-key'), space: () => { const id = o.secrets.get('claude-workspace'); return id && WORKSPACE_ID.test(id) ? id : null }, workspaces: () => this.workspaces(), proposals: this.proposals, emit: (e) => this.emit(e), baseURL: o.baseURL })
    this.setup = new Setup((e) => this.emit(e), () => this.settings.value, (p) => this.set(p))
    this.phone = new Phone({ dir: o.phoneDir, load: () => this.devices.value.list, save: (list) => { this.devices.value.list = list; this.devices.save() }, handle: (m, p) => this.handle(m, p, 'phone'), changed })
  }
  private emit(e: AppEvent) { this.o.emit(e); this.phone?.broadcast(e) }
  private set(p: Partial<Settings>) { Object.assign(this.settings.value, p); this.settings.save(); this.emit({ type: 'state' }) }
  private root() {
    const f = this.settings.value.folder
    if (!f || !existsSync(f)) throw new Error('The Knowledge Base folder is missing. Run setup again from Settings.')
    return f
  }

  /** The company's shared workspaces, then this person's own. An own one hides its shared twin. */
  private workspaces(): Workspace[] {
    const own = this.mine.value.list, ids = new Set(own.map((w) => w.id.replace(/^my-/, '')))
    return [...own, ...loadWorkspaces(this.root(), this.settings.value.name).filter((w) => !ids.has(w.id))]
  }

  async start() {
    if (this.devices.value.on) await this.phone.on().catch(() => {})
    if (this.settings.value.folder) void this.rhythm(new Date(), true)
    this.timers = [setInterval(() => void this.check(), this.o.every ?? 30_000), setInterval(() => void this.approvals.follow().catch(() => {}), 15_000), setInterval(() => this.tick(new Date()), 20_000), setInterval(() => void this.rhythm(new Date()), 30_000)]
  }
  stop() { this.timers.forEach(clearInterval); this.phone.off() }

  async refresh(): Promise<SyncState> {
    if (!this.settings.value.folder) return this.sync
    const last = this.sync.at
    try { this.sync = await exclusive(() => syncNow(this.root())) } catch (e) { this.sync = { ...this.sync, ok: false, message: (e as Error).message } }
    if (!this.sync.ok) this.sync.at = last
    this.emit({ type: 'state' })
    return this.sync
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

  /** Twice a day, a full sync in any case: pull, and send anything approved while offline. Each morning: the brief. Missed times are caught up once. */
  private pacing = false
  async rhythm(now: Date, opening = false) {
    const s = this.settings.value
    if (this.pacing || !s.folder) return
    this.pacing = true
    try {
      const slot = lastSlot(s.syncAt, now) ?? '', due = s.lastSync !== slot, brief = s.setupDone && this.o.secrets.has('claude-key') && briefDue(s.brief, s.lastBrief, now)
      if (opening || ((due || brief) && now.getTime() - this.tried > 5 * 60_000)) {
        this.tried = now.getTime()
        if ((await this.refresh()).ok) { await this.approvals.retry(); if (due) this.set({ lastSync: slot }) }
      } else return
      if (brief) await this.brief(now).catch(() => {})
    } finally { this.pacing = false }
  }
  private tried = 0
  private async brief(now: Date) {
    const root = this.root(), from = new Date(now); from.setDate(now.getDate() - 1); from.setHours(0, 0, 0, 0)
    const changes = await run('git', ['log', `--since=${from.toISOString()}`, '--name-only', '--format=%n%an: %s', '-n', '60'], { cwd: root }).catch(() => '')
    const chats = this.chats.list().filter((c) => new Date(c.updatedAt) >= from && !c.title.startsWith('Daily brief')).slice(0, 30).map((c) => c.title)
    const waiting = this.proposals.list().filter((p) => !['saved', 'discarded'].includes(p.status))
    const day = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
    const c = this.chats.send(null, null, briefRequest({ now, changes, chats, waiting, workspaces: this.workspaces(), syncOk: this.sync.ok }), { title: `Daily brief, ${day}`, note: `Preparing your brief for ${day}` })
    this.set({ lastBrief: dayKey(now), briefChat: c.id })
    return c
  }

  /** Recurring work starts a chat and leaves the result waiting. It never saves. */
  private tick(now: Date) {
    if (!this.settings.value.setupDone) return
    try {
      for (const w of this.workspaces()) for (const r of w.recurring) {
        const once = `${w.id}/${r.name}/${now.toDateString()}/${r.at}`
        if (!this.settings.value.runHere.includes(w.id) || this.ran.has(once) || !isDue(r, now)) continue
        this.ran.add(once)
        this.chats.send(null, w.id, r.ask)
      }
    } catch { /* tried again on the next tick */ }
  }

  private state(where: 'mac' | 'phone'): AppState {
    const s = this.settings.value
    let problem: string | null = null, workspaces: AppState['workspaces'] = []
    if (s.folder) try { loadChief(this.root()); workspaces = this.workspaces() } catch (e) { problem = (e as Error).message }
    return { settings: where === 'phone' ? { ...s, folder: '', github: '' } : s, hasKey: this.o.secrets.has('claude-key'), sync: this.sync, workspaces, ready: s.setupDone && !!s.folder && !problem, problem, proposals: this.proposals.list(), chats: this.chats.list(), spent: this.chats.spent(), where }
  }

  async handle(method: Method, params: unknown, where: 'mac' | 'phone'): Promise<unknown> {
    const schema = inputs[method]
    const parsed = schema ? schema.safeParse(params) : null
    if (parsed && !parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'That does not look right')
    const p = parsed?.data as never
    const api: { [M in Method]: (p: Parameters<Api[M]>[0]) => unknown } = {
      state: () => this.state(where),
      // Someone who has just finished setup gets a first brief tomorrow, not one about an empty day.
      update: (x) => this.set(x!.setupDone && !this.settings.value.lastBrief ? { ...x!, lastBrief: dayKey(new Date()) } : x!),
      briefNow: () => this.brief(new Date()),
      dictate: () => this.o.dictate?.(),
      setLook: (x) => this.set({ looks: { ...this.settings.value.looks, [x!.workspace]: x!.look } }),
      suggest: (x) => this.chats.suggest(x!),
      describe: (x) => this.chats.describe(x!),
      addMine: (x) => {
        const taken = new Set(this.workspaces().map((w) => w.id.replace(/^my-/, '')))
        for (const w of x!.workspaces) {
          const base = slug(w.name) || 'workspace'
          let name = base
          for (let n = 2; taken.has(name); n++) name = `${base}-${n}`
          taken.add(name); this.mine.value.list.push({ ...w, id: `my-${name}`, mine: true })
        }
        this.mine.save(); this.emit({ type: 'state' })
      },
      saveMine: (x) => {
        const at = this.mine.value.list.findIndex((w) => w.id === x!.id)
        if (at < 0) throw new Error('That workspace is no longer here')
        this.mine.value.list[at] = { ...x!.workspace, id: x!.id, mine: true }; this.mine.save(); this.emit({ type: 'state' })
      },
      removeMine: (x) => { this.mine.value.list = this.mine.value.list.filter((w) => w.id !== x!.id); this.mine.save(); this.emit({ type: 'state' }) },
      sync: () => this.refresh(),
      chatOpen: (x) => this.chats.view(x!.id),
      chatSend: (x) => this.chats.send(x!.id, x!.workspace, x!.text),
      chatStop: (x) => this.chats.stop(x!.id),
      deliverable: (x) => this.chats.decide(x!.chat, x!.id, x!.keep),
      search: (x) => searchPages(this.root(), x!.text, null),
      page: (x) => { const { raw: _, ...page } = readPage(this.root(), x!.path, null); return page },
      approve: async (x) => { await this.approvals.approve(x!); return this.proposals.list().find((q) => q.id === x!.id) },
      discard: (x) => this.proposals.discard(x!.id),
      saveWorkspace: async (x) => {
        const { notes, ...meta } = x!.workspace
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
      tools: () => this.setup.tools(),
      github: async () => ({ login: await this.setup.who() }),
      githubSignIn: async () => ({ login: await this.setup.signIn() }),
      checkRepo: (x) => this.setup.checkRepo(x!.link),
      connect: async (x) => { await this.setup.connect(x!.repo); await this.refresh() },
      createCompany: async (x) => { await this.setup.create(x!); await this.refresh() },
      setKey: async (x) => {
        const space = x!.space || null
        if (space && !WORKSPACE_ID.test(space)) throw new Error('That is not a valid workspace ID. It starts with wrkspc_.')
        const r = await testKey(x!.key, this.o.baseURL, space)
        if (r.needsWorkspace) return r
        if (space) this.o.secrets.set('claude-workspace', space); else this.o.secrets.remove('claude-workspace')
        this.o.secrets.set('claude-key', x!.key); this.emit({ type: 'state' }); return r
      },
      removeKey: () => { this.o.secrets.remove('claude-key'); this.o.secrets.remove('claude-workspace'); this.emit({ type: 'state' }) },
      phone: async (x) => {
        const setOn = (on: boolean) => { this.devices.value.on = on; this.devices.save() }
        if (x!.action === 'on') { await this.phone.on(); setOn(true) }
        if (x!.action === 'off') { this.phone.off(); setOn(false) }
        if (x!.action === 'remove' && x!.id) this.phone.remove(x!.id)
        if (x!.action === 'pair') { const info = await this.phone.pair(x!.useAddress); setOn(true); return info }
        return this.phone.status()
      },
      openExternal: (x) => { if (!/^https:\/\//.test(x!.url)) throw new Error('Only secure web links can be opened'); this.o.openExternal(x!.url) }
    }
    if (!Object.hasOwn(api, method)) throw new Error('Unknown request')
    return (await api[method](p)) ?? null
  }
}
