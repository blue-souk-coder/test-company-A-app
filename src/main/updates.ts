import type { UpdateView } from '../shared/care'

export type Offer = { version: string; notes: unknown }
/** The part that talks to GitHub and to the system. Tests bring their own. */
export type Engine = { look: () => Promise<Offer | null>; fetch: (done: (percent: number) => void) => Promise<void>; restart: () => void | Promise<void> }
const DAY = 86_400_000

/** Release notes as a few plain lines, however they were written. */
export function lines(notes: unknown): string[] {
  const text = Array.isArray(notes) ? notes.map((n) => (n as { note?: string }).note ?? '').join('\n') : typeof notes === 'string' ? notes : ''
  return text.replace(/<\/(li|p|h\d)>|<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&(lt|gt|quot|#39);/g, (_, k: string) => ({ lt: '<', gt: '>', quot: '"', '#39': '\u2019' })[k]!).split('\n').map((l) => l.replace(/^[\s#*>-]+/, '').replace(/[*`]/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').trim()).filter(Boolean).slice(0, 6).map((l) => (l.length > 160 ? `${l.slice(0, 157).trimEnd()}\u2026` : l))
}

/** Looks quietly, downloads quietly, and waits. Only a person's click restarts the app, and never while something is unfinished. */
export class Updates {
  private v: UpdateView; private timer?: NodeJS.Timeout; private job: Promise<void> | null = null; private tried = 0
  constructor(private d: { engine: Engine | null; auto: () => boolean; /** What must finish first, in words for the person. */ working: () => string | null; changed: () => void; now?: () => number; before?: () => void | Promise<void> }) { this.v = { on: !!d.engine, state: 'idle', version: '', done: 0, notes: [], looked: '', wrong: '', missed: false, auto: true } }
  view(): UpdateView { return { ...this.v, auto: this.d.auto() } }
  private now() { return this.d.now?.() ?? Date.now() }
  private set(p: Partial<UpdateView>) { Object.assign(this.v, p); this.d.changed() }
  start(first = 15_000) { if (!this.d.engine) return; setTimeout(() => void this.tick(), first).unref(); this.timer = setInterval(() => void this.tick(), 30 * 60_000); this.timer.unref() }
  stop() { clearInterval(this.timer) }
  /** Once a day, counted by the clock, so a computer that slept looks soon after it wakes. */
  async tick() { if (this.d.engine && this.d.auto() && this.v.state === 'idle' && (!this.tried || this.now() - this.tried >= DAY)) await this.look(true) }
  look(quiet = false): Promise<void> {
    const { engine } = this.d; if (!engine) throw new Error('This is a test copy, so it does not update itself.')
    if (this.v.state === 'ready') return Promise.resolve()
    return (this.job ??= (async () => {
      this.tried = this.now(); this.set({ state: 'looking', wrong: '', missed: false })
      try {
        const found = await engine.look(); if (!found) return this.set({ state: 'idle', looked: new Date(this.now()).toISOString() })
        this.set({ state: 'getting', version: found.version, done: 0, notes: lines(found.notes) }); await engine.fetch((p) => { const done = Math.min(100, Math.floor(p)); if (done > this.v.done && this.v.state === 'getting') this.set({ done }) }); this.set({ state: 'ready', looked: new Date(this.now()).toISOString() })
      } catch (e) { this.set({ state: 'idle', version: '', notes: [], missed: true, wrong: quiet && !/sign/i.test((e as Error).message) ? '' : why(e as Error) }) }
    })().finally(() => { this.job = null }))
  }
  async restart() {
    if (this.v.state !== 'ready') throw new Error('There is no update waiting')
    const busy = this.d.working(); if (busy) throw new Error(busy)
    await this.d.before?.(); await this.d.engine!.restart()
  }
  /** The system refused it at the last moment. */
  refused(e: Error) { this.set({ state: 'idle', version: '', notes: [], wrong: why(e) }) }
}
const why = (e: Error) => (/sign(ed|ature)|code object|requirement/i.test(e.message) ? 'The update could not be proven to come from us, so it was thrown away. Nothing changed.' : /ENOSPC|no space/i.test(e.message) ? 'There is not enough room for the update.' : 'I could not get the update just now. I will look again tomorrow.')
