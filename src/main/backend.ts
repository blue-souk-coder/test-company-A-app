import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { stringify } from 'yaml'
import { z } from 'zod'
import { STONES, SYMBOLS, type Api, type AppEvent, type AppState, type Method, type Settings, type SyncState, type Workspace } from '../shared/types'
import { Approvals } from './approvals'
import { Chats, testKey } from './chats'
import { readPage, searchPages } from './kb/pages'
import { Proposals } from './kb/proposals'
import { exclusive, loadChief, loadWorkspaces, syncNow, WorkspaceSchema } from './kb/repo'
import { Phone, type Device } from './phone'
import { isDue } from './schedule'
import type { Secrets } from './secrets'
import { Setup } from './setup'
import { JsonFile } from './store'

const FRESH: Settings = { setupDone: false, introSeen: false, theme: 'dark', repo: '', folder: '', company: '', name: '', initials: '', github: '', looks: {}, monthlyLimit: 25, fallback: true, runHere: [], tourSeen: false }
const id = z.string().min(1).max(80), text = z.string().max(60_000)
const workspace = WorkspaceSchema.extend({ notes: z.string().max(20_000) }), task = z.string().trim().min(3).max(300)
const inputs: Partial<Record<Method, z.ZodType>> = {
  setLook: z.object({ workspace: id, look: z.object({ stone: z.enum(STONES), symbol: z.enum(SYMBOLS) }) }),
  update: z.object({ theme: z.enum(['dark', 'light']), introSeen: z.boolean(), tourSeen: z.boolean(), setupDone: z.boolean(), name: z.string().trim().min(1).max(60).regex(/^[^<>\n"]+$/), initials: z.string().trim().regex(/^[A-Za-z]{1,4}$/), monthlyLimit: z.number().min(1).max(10_000), fallback: z.boolean(), runHere: z.array(id).max(50) }).partial().strict(),
  chatOpen: z.object({ id }), chatSend: z.object({ id: id.nullable(), workspace: id.nullable(), text }), chatStop: z.object({ id }),
  deliverable: z.object({ chat: id, id, keep: z.boolean() }), search: z.object({ text: z.string().max(200) }), page: z.object({ path: z.string().max(300) }),
  approve: z.object({ id, hash: z.string().length(64), rulesConfirmed: z.boolean() }), discard: z.object({ id }),
  saveWorkspace: z.object({ id: z.string().regex(/^[a-z0-9-]{1,60}$/).nullable(), workspace }),
  suggest: z.object({ role: z.string().trim().max(120), tasks: z.array(task).min(1).max(3) }), addMine: z.object({ workspaces: z.array(workspace).min(1).max(3) }), saveMine: z.object({ id, workspace }), removeMine: z.object({ id }),
  checkRepo: z.object({ link: z.string().max(300) }), connect: z.object({ repo: z.string().max(200) }),
  createCompany: z.object({ company: z.string().trim().min(2).max(60), repoName: z.string().max(80), founder: z.string().trim().min(2).max(60), second: z.string().trim().max(60).optional(), isPublic: z.boolean() }),
  setKey: z.object({ key: z.string().trim().min(20).max(300) }),
  phone: z.object({ action: z.enum(['status', 'on', 'off', 'pair', 'remove']), id: id.optional(), useAddress: z.boolean().optional() }),
  openExternal: z.object({ url: z.string().max(2000) })
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export class Backend {
  settings: JsonFile<Settings>
  private mine: JsonFile<{ list: Workspace[] }>
  private devices: JsonFile<{ on: boolean; list: Device[] }>
  private sync: SyncState = { ok: true, at: null, head: '', behind: 0, message: '' }
  private proposals: Proposals
  private approvals: Approvals
  private chats: Chats
  private setup: Setup
  private phone: Phone
  private timers: NodeJS.Timeout[] = []
  private ran = new Set<string>()

  constructor(private o: { dataDir: string; phoneDir: string; secrets: Pick<Secrets, 'has' | 'get' | 'set' | 'remove'>; emit: (e: AppEvent) => void; openExternal: (url: string) => void; baseURL?: string }) {
    this.settings = new JsonFile(join(o.dataDir, 'settings.json'), FRESH)
    this.devices = new JsonFile(join(o.dataDir, 'phones.json'), { on: false, list: [] as Device[] })
    this.mine = new JsonFile(join(o.dataDir, 'workspaces.json'), { list: [] as Workspace[] })
    const changed = () => this.emit({ type: 'state' })
    this.proposals = new Proposals(o.dataDir, () => this.root(), () => this.settings.value.initials, changed)
    this.approvals = new Approvals(this.proposals, () => ({ name: this.settings.value.name || 'Someone', email: `${this.settings.value.github || 'app'}@users.noreply.github.com` }), () => void this.refresh())
    this.chats = new Chats({ dir: o.dataDir, root: () => this.root(), settings: () => this.settings.value, sync: () => this.sync, key: () => o.secrets.get('claude-key'), workspaces: () => this.workspaces(), proposals: this.proposals, emit: (e) => this.emit(e), baseURL: o.baseURL })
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
    if (this.settings.value.folder) void this.refresh()
    this.timers = [setInterval(() => void this.refresh(), 10 * 60_000), setInterval(() => void this.approvals.follow().catch(() => {}), 15_000), setInterval(() => this.tick(new Date()), 20_000)]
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
      update: (x) => this.set(x!),
      setLook: (x) => this.set({ looks: { ...this.settings.value.looks, [x!.workspace]: x!.look } }),
      suggest: (x) => this.chats.suggest(x!),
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
      setKey: async (x) => { await testKey(x!.key, this.o.baseURL); this.o.secrets.set('claude-key', x!.key); this.emit({ type: 'state' }) },
      removeKey: () => { this.o.secrets.remove('claude-key'); this.emit({ type: 'state' }) },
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
