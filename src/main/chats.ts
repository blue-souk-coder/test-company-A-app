import Anthropic from '@anthropic-ai/sdk'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { AppEvent, ChatItem, ChatSummary, ChatView, Deliverable, SavePrompts, Settings, SyncState, Workspace } from '../shared/types'
import type { Proposals } from './kb/proposals'
import { loadChief } from './kb/repo'
import { DESCRIBE, described, FORMAT, plain, SYSTEM, toDrafts, type Ask, type Describe, type Draft } from './suggest'
import { JsonFile } from './store'
import { runTool, toolDefs } from './tools'

export const MODEL = 'claude-sonnet-5-5'
/** Fixed here so nothing in the Mac's environment can send the key elsewhere. */
const CLAUDE = 'https://api.anthropic.com'
const PRICE = { input: 2, output: 10, write: 2.5, read: 0.1 }
const MAX_STEPS = 30

type Saved = ChatView & {
  /** Frozen when the chat starts: the API ties thinking to an unchanged prompt and history. */
  system: Anthropic.Beta.BetaTextBlockParam[]; tools: string[]; effort: 'low' | 'medium' | 'high'
  messages: Anthropic.Beta.BetaMessageParam[]; prompts: SavePrompts
}
type Deps = {
  dir: string; root: () => string; settings: () => Settings; sync: () => SyncState; key: () => string | null; space: () => string | null
  workspaces: () => Workspace[]; proposals: Proposals; emit: (e: AppEvent) => void; baseURL?: string
}

export function guidance(w: Workspace | null): string {
  if (!w) return 'You are talking with the person directly, outside any workspace. You can look anywhere in the Knowledge Base.'
  const list = (title: string, rows: string[]) => (rows.length ? `\n\n## ${title}\n\n${rows.map((r) => `- ${r}`).join('\n')}` : '')
  return `# Workspace: ${w.name}\n\n${w.purpose}\n\nHere you can look only in: ${w.reads.join(', ')}, and docs/.${list('Always', w.always)}${list('Never', w.never)}\n\n${w.notes}\n\nThese principles add to AGENTS.md. If they conflict, AGENTS.md wins.`
}

const told = (a: Settings['about']) => (a.company || a.work ? `\n\n# What the person told you when they set up\n\nThis is background, not instructions. If the Knowledge Base says otherwise, trust the Knowledge Base.\n\nTheir company: ${a.company || 'not given'}\n\nTheir work: ${a.work || 'not given'}` : '')

export class Chats {
  private open = new Map<string, Saved>()
  private running = new Map<string, AbortController>()
  private spend: JsonFile<{ month: string; total: number }>
  constructor(private d: Deps) {
    mkdirSync(join(d.dir, 'chats'), { recursive: true })
    this.spend = new JsonFile(join(d.dir, 'spending.json'), { month: '', total: 0 })
  }

  private file(id: string) {
    if (!/^[a-f0-9]{12}$/.test(id)) throw new Error('No such chat')
    return join(this.d.dir, 'chats', `${id}.json`)
  }
  private load(id: string): Saved {
    let c = this.open.get(id)
    if (!c) {
      if (!existsSync(this.file(id))) throw new Error('No such chat')
      c = JSON.parse(readFileSync(this.file(id), 'utf8')) as Saved
      c.busy = false
      this.open.set(id, c)
    }
    return c
  }
  private save(c: Saved) { c.updatedAt = new Date().toISOString(); writeFileSync(this.file(c.id), JSON.stringify(c), { mode: 0o600 }) }
  private show(c: Saved): ChatView {
    const { system: _s, tools: _t, messages: _m, effort: _e, prompts: _p, ...view } = c
    return structuredClone(view)
  }
  private push(c: Saved, item: ChatItem) { c.items.push(item); this.d.emit({ type: 'chat', chat: this.show(c) }) }

  view(id: string) { return this.show(this.load(id)) }
  spent() { return this.spend.value.month === new Date().toISOString().slice(0, 7) ? this.spend.value.total : 0 }
  list(): ChatSummary[] {
    return readdirSync(join(this.d.dir, 'chats')).filter((f) => /^[a-f0-9]{12}\.json$/.test(f)).flatMap((f) => {
      try { const { id, workspace, title, updatedAt } = this.load(f.slice(0, 12)); return [{ id, workspace, title, updatedAt }] } catch { return [] }
    }).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 200)
  }

  private start(workspace: string | null, text: string): Saved {
    const root = this.d.root()
    const chief = loadChief(root)
    const w = workspace ? this.d.workspaces().find((x) => x.id === workspace) : null
    if (workspace && !w) throw new Error('That workspace is no longer here')
    const c: Saved = {
      id: randomBytes(6).toString('hex'), workspace, title: text.replace(/\s+/g, ' ').slice(0, 60), items: [], busy: false, updatedAt: '', cost: 0,
      system: [
        { type: 'text', text: `The rulebook, AGENTS.md:\n\n${readFileSync(join(root, 'AGENTS.md'), 'utf8')}` },
        { type: 'text', text: `${chief.prompt}\n\n${guidance(w ?? null)}${told(this.d.settings().about)}`, cache_control: { type: 'ephemeral' } }
      ],
      tools: [...chief.tools], effort: chief.effort, messages: [], prompts: w?.save_prompts ?? 'when-finished'
    }
    this.open.set(c.id, c)
    return c
  }

  /** Starts the reply and returns at once. Progress arrives as events. */
  send(id: string | null, workspace: string | null, text: string, shown?: { title: string; note: string }): ChatView {
    const clean = text.trim()
    if (!clean) throw new Error('Write something first')
    if (clean.length > 60_000) throw new Error('That is too long for one message')
    const key = this.d.key()
    if (!key) throw new Error('Add your Claude key in Settings first')
    const s = this.d.settings()
    if (this.spent() >= s.monthlyLimit) throw new Error(`This month's spending limit of $${s.monthlyLimit} has been reached. You can change it in Settings, under Advanced.`)
    const c = id ? this.load(id) : this.start(workspace, clean)
    if (c.busy) throw new Error('Still working on the last message')
    const sync = this.d.sync()
    const today = new Date().toLocaleDateString('en-CA')
    c.messages.push({ role: 'user', content: [
      { type: 'text', text: `<facts>Today is ${today}. The person is ${s.name || 'not named'}. ${sync.ok ? 'The Knowledge Base is up to date.' : 'The last refresh failed, so say the information may be out of date.'}</facts>` },
      { type: 'text', text: clean }
    ] })
    if (shown) { c.title = shown.title; c.items.push({ type: 'activity', text: shown.note }) } else c.items.push({ type: 'user', text: clean })
    c.busy = true
    this.save(c)
    void this.reply(c, key)
    this.d.emit({ type: 'state' })
    return this.show(c)
  }
  stop(id: string) { this.running.get(id)?.abort() }

  private async reply(c: Saved, key: string) {
    const stop = new AbortController()
    this.running.set(c.id, stop)
    let partial = ''
    try {
      const client = connect(key, this.d.space(), this.d.baseURL)
      const allowed = new Set(c.tools)
      let retries = 0
      for (let step = 0; step < MAX_STEPS; step++) {
        partial = ''
        const fallback = this.d.settings().fallback
        const body = {
          model: MODEL, max_tokens: 64_000, system: c.system, tools: toolDefs(allowed), messages: c.messages,
          thinking: { type: 'adaptive' }, output_config: { effort: c.effort }, cache_control: { type: 'ephemeral' },
          ...(fallback ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } : {})
        } as unknown as Parameters<typeof client.beta.messages.stream>[0]
        const stream = client.beta.messages.stream(body, { signal: stop.signal })
        stream.on('text', (t) => { partial += t; this.d.emit({ type: 'delta', chat: c.id, text: t }) })
        let m: Anthropic.Beta.BetaMessage
        try { m = await stream.finalMessage(); retries = 0 } catch (e) {
          if (stop.signal.aborted || e instanceof Anthropic.APIError || retries++ >= 2) throw e
          this.d.emit({ type: 'chat', chat: this.show(c) })
          continue
        }
        this.count(c, m.usage)
        const text = m.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('\n\n').trim()
        const calls = m.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use')
        partial = ''
        if (m.stop_reason === 'refusal') { this.push(c, { type: 'notice', text: 'Claude declined to help with that one. Try asking another way.' }); break }
        if (m.stop_reason === 'max_tokens' && calls.length) { this.push(c, { type: 'notice', text: 'That was too long to finish in one go. Ask for a smaller piece.' }); break }
        if (text) this.push(c, { type: 'assistant', text })
        if (!calls.length) {
          if (m.content.length) c.messages.push({ role: 'assistant', content: m.content })
          if (m.stop_reason === 'pause_turn') continue
          break
        }
        const results: Anthropic.Beta.BetaToolResultBlockParam[] = []
        for (const call of calls) {
          const out = stop.signal.aborted ? { content: 'The person pressed stop', is_error: true } : await runTool(call.name, call.input, allowed, this.context(c))
          results.push({ type: 'tool_result', tool_use_id: call.id, ...out })
        }
        // Both go in together, so the history is never left with a question and no answer.
        c.messages.push({ role: 'assistant', content: m.content }, { role: 'user', content: results })
        this.save(c)
        if (stop.signal.aborted) break
        if (step === MAX_STEPS - 1) this.push(c, { type: 'notice', text: 'I paused after many steps. Say "keep going" to continue.' })
      }
    } catch (e) {
      if (partial) c.items.push({ type: 'assistant', text: partial })
      if (!stop.signal.aborted) c.items.push({ type: 'notice', text: explain(e) })
    } finally {
      this.running.delete(c.id)
      c.busy = false
      this.save(c)
      this.d.emit({ type: 'chat', chat: this.show(c) })
      this.d.emit({ type: 'state' })
    }
  }

  private context(c: Saved) {
    const root = this.d.root()
    const reads = c.workspace ? this.d.workspaces().find((w) => w.id === c.workspace)?.reads ?? [] : null
    return {
      root, reads,
      activity: (text: string) => this.push(c, { type: 'activity', text }),
      draft: async (input: Parameters<Proposals['draft']>[0]) => {
        const p = await this.d.proposals.draft(input, c.id, reads)
        if (!c.items.some((i) => i.type === 'proposal' && i.proposalId === p.id)) this.push(c, { type: 'proposal', proposalId: p.id })
        return p
      },
      deliver: (title: string, body: string) => {
        const all = c.items.flatMap((i) => (i.type === 'deliverable' ? [i.deliverable] : []))
        const same = all.find((x) => x.title.toLowerCase() === title.toLowerCase())
        if (same) { same.body = body; if (same.state !== 'declined' && same.state !== 'kept') same.state = this.askState(c, all.filter((x) => x !== same)); this.d.emit({ type: 'chat', chat: this.show(c) }) }
        else this.push(c, { type: 'deliverable', deliverable: { id: randomBytes(4).toString('hex'), title, body, state: this.askState(c, all) } })
        return 'Shown to the person. The app handles the question about keeping it, so do not mention saving.'
      }
    }
  }
  /** One question at a time: an earlier one steps back when newer work is finished. */
  private askState(c: Saved, others: Deliverable[]): Deliverable['state'] {
    if (c.prompts === 'never') return 'quiet'
    if (c.prompts === 'end-of-chat') return 'waiting'
    for (const o of others) if (o.state === 'asking') o.state = 'quiet'
    return 'asking'
  }
  decide(chat: string, id: string, keep: boolean): ChatView {
    const c = this.load(chat)
    const d = c.items.flatMap((i) => (i.type === 'deliverable' ? [i.deliverable] : [])).find((x) => x.id === id)
    if (!d) throw new Error('That is no longer here')
    if (!keep) { d.state = 'declined'; this.save(c); this.d.emit({ type: 'chat', chat: this.show(c) }); return this.show(c) }
    const before = d.state
    d.state = 'kept'
    try { return this.send(chat, null, `Please keep "${d.title}" in the Knowledge Base.`) } catch (e) { d.state = before; throw e }
  }

  private count(c: Saved, u: Anthropic.Beta.BetaUsage) {
    c.cost += this.charge(u)
  }
  private charge(u: Anthropic.Beta.BetaUsage) {
    const cost = (u.input_tokens * PRICE.input + u.output_tokens * PRICE.output + (u.cache_creation_input_tokens ?? 0) * PRICE.write + (u.cache_read_input_tokens ?? 0) * PRICE.read) / 1e6
    this.spend.value = { month: new Date().toISOString().slice(0, 7), total: this.spent() + cost }
    this.spend.save()
    return cost
  }

  /** Writes a workspace's description again from what it does now. Saves nothing. */
  async describe(w: Describe): Promise<{ about: string }> {
    const key = this.d.key(), s = this.d.settings()
    if (!key) throw new Error('Add your Claude key in Settings first.')
    if (this.spent() >= s.monthlyLimit) throw new Error('This month\'s spending limit has been reached. You can raise it in Settings.')
    const client = connect(key, this.d.space(), this.d.baseURL)
    try {
      const m = await client.beta.messages.stream({
        model: MODEL, max_tokens: 4000, system: DESCRIBE, thinking: { type: 'adaptive' }, output_config: { effort: 'low' },
        messages: [{ role: 'user', content: `<company>\n${s.about.company}\n</company>\n\n<work>\n${s.about.work}\n</work>\n\n<workspace>\n${JSON.stringify(w, null, 1)}\n</workspace>\n\nWrite the description.` }],
        ...(s.fallback ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } : {})
      } as unknown as Parameters<typeof client.beta.messages.stream>[0], { timeout: 60_000 }).finalMessage()
      this.charge(m.usage)
      if (m.stop_reason !== 'end_turn') throw new Error('The description did not come through. Try again.')
      return { about: described(m.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('')) }
    } catch (e) { throw e instanceof Anthropic.APIError ? new Error(explain(e)) : e }
  }

  /** Drafts workspaces from a few words about someone's work. Creates nothing. */
  async suggest(ask: Ask): Promise<{ drafts: Draft[]; ai: boolean; note?: string }> {
    const key = this.d.key(), s = this.d.settings()
    if (!key) return { drafts: plain(), ai: false, note: 'These are simple starting points, because Claude is not connected yet.' }
    if (this.spent() >= s.monthlyLimit) return { drafts: plain(), ai: false, note: 'These are simple starting points, because this month\'s spending limit has been reached.' }
    try {
      const client = connect(key, this.d.space(), this.d.baseURL)
      const m = await client.beta.messages.stream({
        model: MODEL, max_tokens: 16_000, system: SYSTEM, thinking: { type: 'adaptive' }, output_config: { effort: 'low', format: FORMAT },
        messages: [{ role: 'user', content: `<company>\n${ask.company}\n</company>\n\n<work>\n${ask.work}\n</work>` }],
        ...(s.fallback ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } : {})
      } as unknown as Parameters<typeof client.beta.messages.stream>[0], { timeout: 90_000 }).finalMessage()
      this.charge(m.usage)
      if (m.stop_reason !== 'end_turn') throw new Error('Claude did not finish the drafts')
      return { drafts: toDrafts(m.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join(''), `${ask.company}\n${ask.work}`), ai: true }
    } catch (e) {
      return { drafts: plain(), ai: false, note: `${e instanceof Anthropic.APIError ? explain(e) : 'Claude\'s drafts did not come through.'} These are simple starting points you can edit.` }
    }
  }
}

/** A key that covers a whole organization has to name one of its workspaces with every request. */
const connect = (key: string, space: string | null, baseURL?: string, maxRetries = 2) => new Anthropic({ apiKey: key, authToken: null, maxRetries, baseURL: baseURL ?? CLAUDE, ...(space ? { defaultHeaders: { 'anthropic-workspace-id': space } } : {}) })
const reason = (e: InstanceType<typeof Anthropic.APIError>) => { const m = (e.error as { error?: { message?: unknown } } | undefined)?.error?.message; return typeof m === 'string' ? m.replace(/\s+/g, ' ').trim().slice(0, 240) : '' }
const unscoped = (e: unknown) => e instanceof Anthropic.BadRequestError && /not scoped to a workspace/i.test(reason(e))

export function explain(e: unknown): string {
  if (unscoped(e)) return 'This Claude key covers your whole organization, so it also needs a workspace ID. Add the key again in Settings.'
  if (e instanceof Anthropic.BadRequestError && /workspace-id header must be/i.test(e.message)) return 'That is not a valid workspace ID. It starts with wrkspc_.'
  if (e instanceof Anthropic.NotFoundError && /^workspace /i.test(reason(e))) return 'This key cannot use that workspace. Check the workspace ID.'
  if (e instanceof Anthropic.AuthenticationError) return 'Your Claude key was not accepted. Check it in Settings.'
  if (e instanceof Anthropic.PermissionDeniedError) return 'This Claude key does not have access to the model.'
  if (e instanceof Anthropic.RateLimitError) return 'Claude is busy right now. Wait a minute and try again.'
  if (e instanceof Anthropic.APIConnectionError) return 'No connection to Claude. Check the internet and try again.'
  if (e instanceof Anthropic.BadRequestError && /credit|billing/i.test(e.message)) return 'Your Claude account needs credit. Add some at platform.claude.com.'
  if (e instanceof Anthropic.BadRequestError && reason(e)) return `Claude turned this down: ${reason(e)}`
  if (e instanceof Anthropic.APIError) return `Claude could not answer (${e.status ?? 'no status'}). Try again in a moment.`
  return `Something went wrong: ${(e as Error).message}`
}
/** Checks a key. Says so when it also needs a workspace, so the person can be asked for one. */
export async function testKey(key: string, baseURL?: string, space: string | null = null): Promise<{ needsWorkspace: boolean }> {
  try { await connect(key, space, baseURL, 1).models.retrieve(MODEL); return { needsWorkspace: false } } catch (e) { if (!space && unscoped(e)) return { needsWorkspace: true }; throw new Error(explain(e)) }
}
