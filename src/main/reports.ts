import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { TOLD, type CareView, type KeptReport, type PartAsked, type Rating, type Told } from '../shared/care'
import { safeFrames, safeType, safeWords, withoutKeys, type Frame } from './scrub'
import { JsonFile } from './store'

export type Fault = { name: string; message: string; stack?: string }
/** One thing to send. This is all of it: `plainly` shows a person every part, and `envelope` packs the same parts. */
export type Report = {
  id: string; at: string; version: string; system: string; tries: number
  told?: { kind: Told; text: string; rating?: Rating; screen: string; name?: string; email?: string; picture?: boolean; about?: string }
  crash?: { type: string; words: string; frames: Frame[]; where: 'app' | 'window' | 'closed'; times: number }
}
type Written = { crashes: CareView['crashes']; asks: boolean; asked: PartAsked[]; list: Report[]; /** The app stopped, and nobody has been told. */ news: { last: boolean; id: string } | null }
type Running = { at: string; early: number; steady?: true }
const MARK = 'running.json', DAY = 86_400_000

/** The address a reporting service hands out. It can only take reports in, and never show any, so it may sit in public code. */
export function parts(address: string | undefined): { url: string; key: string } | null {
  const m = /^(https?):\/\/([0-9a-f]{32})@([\w.-]+(?::\d+)?)\/(\d+)$/.exec(address?.trim() ?? ''); if (!m) return null
  const [, by, key, host, project] = m
  if (by === 'https' ? !/^o\d+\.ingest(\.us|\.de)?\.sentry\.io$/.test(host!) : !/^127\.0\.0\.1:\d+$/.test(host!)) return null
  return { url: `${by}://${host}/api/${project}/envelope/`, key: key! }
}

/** Every word that would be sent, as a person can read it. */
export function plainly(r: Report): string {
  const t = r.told, c = r.crash
  return [
    `About: ${t ? TOLD[t.kind].title : 'The app stopped'}`, ...(t?.about ? [`Part: ${t.about}`] : []), ...(t?.rating ? [`Rating: ${t.rating}`] : []), ...(t?.text ? [`Your words: ${t.text}`] : []),
    ...(c ? [`What failed: ${c.type}${c.words ? `, ${c.words}` : ''}`, `Kind: ${c.where}`, `Times: ${c.times}`, ...(c.frames.length ? ['Where in the app\u2019s own code:', ...c.frames.map((f) => `  ${f.fn ? `${f.fn}, ` : ''}${f.file}, line ${f.line}, column ${f.col}`)] : [])] : []),
    `App: ${r.version}`, `System: ${r.system}`, ...(t ? [`Screen: ${t.screen}`] : []), `Time: ${r.at}`, `Report number: ${r.id}`, ...(t?.picture ? ['Picture: the one shown here'] : []), ...(t?.name ? [`Your name: ${t.name}`] : []), ...(t?.email ? [`Your email: ${t.email}`] : [])
  ].join('\n')
}

/** The same parts, packed the way Sentry takes them. Nothing about this computer is added on the way. */
export function envelope(r: Report, picture?: Buffer): Buffer {
  const t = r.told, c = r.crash, line = (x: object) => Buffer.from(`${JSON.stringify(x)}\n`)
  const event = {
    event_id: r.id, timestamp: r.at, platform: 'node', release: `knowledge-base@${r.version}`, environment: r.version.includes('-') ? 'beta' : 'production', sdk: { name: 'knowledge-base', version: r.version, settings: { infer_ip: 'never' } },
    tags: { system: r.system, ...(t ? { about: t.kind, screen: t.screen, ...(t.rating ? { rating: t.rating } : {}), ...(t.about ? { part: t.about } : {}) } : {}), ...(c ? { where: c.where, times: String(c.times) } : {}) },
    ...(t ? { level: 'info', contexts: { feedback: { message: t.text || t.rating || TOLD[t.kind].title, ...(t.name ? { name: t.name } : {}), ...(t.email ? { contact_email: t.email } : {}) } } } : {}),
    ...(c ? { level: 'fatal', exception: { values: [{ type: c.type, value: c.words, mechanism: { type: 'generic', handled: false }, ...(c.frames.length ? { stacktrace: { frames: [...c.frames].reverse().map((f) => ({ function: f.fn || '?', filename: f.file, lineno: f.line, colno: f.col, in_app: f.file.startsWith('out/') })) } } : {}) }] } } : {})
  }, body = Buffer.from(JSON.stringify(event))
  return Buffer.concat([line({ event_id: r.id, sent_at: new Date().toISOString() }), line({ type: t ? 'feedback' : 'event', length: body.length }), body, Buffer.from('\n'),
    ...(picture && t?.picture ? [line({ type: 'attachment', length: picture.length, filename: 'picture.png', content_type: 'image/png' }), picture, Buffer.from('\n')] : [])])
}

/** Whether the app was closed properly last time, read before anything else starts. */
export function lastTime(dir: string): { unclean: boolean; early: number } {
  try { const was = JSON.parse(readFileSync(join(dir, MARK), 'utf8')) as Running; return { unclean: true, early: was.steady ? 0 : (was.early || 0) + 1 } } catch { return { unclean: existsSync(join(dir, MARK)), early: 0 } }
}

type Deps = { dir: string; version: string; system: string; address?: string; email?: string; web?: typeof fetch; /** Opens the person's own email app. */ mail: (url: string) => void; copy?: (text: string) => void; savePicture?: (png: Buffer) => string; changed: () => void; /** One of the app's own files, to tell its words from somebody's data. */ code?: (file: string) => string }
/** Kept on this computer until there is somewhere private to send it, and a yes. Only this file sends anything to the people who make the app. */
export class Reports {
  private file: JsonFile<Written>; private to: ReturnType<typeof parts>; private timers: NodeJS.Timeout[] = []; private going: Promise<void> | null = null; private more = false
  readonly careful: boolean
  /** Names that belong to this person, as a second lock on top of the list of allowed words. */
  hide: () => string[] = () => []
  constructor(private d: Deps) {
    this.file = new JsonFile<Written>(join(d.dir, 'reports.json'), { crashes: 'unasked', asks: true, asked: [], list: [], news: null }); this.to = parts(d.address)
    const was = lastTime(d.dir); this.careful = was.early >= 2; mkdirSync(d.dir, { recursive: true })
    const v = this.file.value; v.list = v.list.filter((r) => r.told || Date.now() - Date.parse(r.at) < 30 * DAY)
    // A crash the app saw coming is on the list already. This is one it did not, such as a power cut or a fault below the app
    if (was.unclean && !v.news) this.note({ type: 'Closed', words: '', frames: [], where: 'closed', times: 1 })
    if (v.news) v.news.last = true
    this.file.save(); this.mark({ at: new Date().toISOString(), early: was.early })
    this.timers.push(setTimeout(() => this.steady(was.early), 45_000), setTimeout(() => void this.flush(), 20_000), setInterval(() => void this.flush(), 15 * 60_000)); this.timers.forEach((t) => t.unref?.())
  }
  private mark(m: Running) { try { writeFileSync(join(this.d.dir, MARK), JSON.stringify(m)) } catch { /* the next start then counts as a clean one */ } }
  private steady(early: number) { this.mark({ at: new Date().toISOString(), early, steady: true }) }
  /** The person closed the app, or the computer is shutting down. */
  end() { this.timers.forEach(clearInterval); rmSync(join(this.d.dir, MARK), { force: true }) }

  view(): Omit<CareView, 'version' | 'update' | 'reset' | 'launcher'> { const v = this.file.value; return { way: this.to ? 'here' : 'mail', crash: v.news && { last: v.news.last, ask: v.crashes === 'unasked' }, crashes: v.crashes, asks: v.asks, asked: v.asked, kept: v.list.length, careful: this.careful } }
  list(): KeptReport[] { return this.file.value.list.map((r) => ({ id: r.id, title: r.told ? TOLD[r.told.kind].title : 'The app stopped', at: r.at, text: plainly(r), story: !!r.told })) }
  private save() { this.file.save(); this.d.changed() }

  /** Something failed. What is written down is already safe to send, so the full story is never on the disk either. */
  fault(f: Fault, where: 'app' | 'window') { const hide = this.hide(); this.note({ type: safeType(f.name), words: safeWords(f.message, hide), frames: safeFrames(f.stack ?? '', hide, this.d.code), where, times: 1 }); this.save() }
  /** The window itself went away. `reason` comes from the system, and only its own few words are kept. */
  gone(reason: string) { this.note({ type: 'WindowGone', words: ['crashed', 'oom', 'killed', 'launch-failed', 'integrity-failure', 'abnormal-exit', 'memory-eviction'].includes(reason) ? reason : '', frames: [], where: 'window', times: 1 }); this.save() }
  private note(crash: NonNullable<Report['crash']>) {
    const v = this.file.value; let id = ''
    if (v.crashes !== 'no') {
      const same = v.list.find((r) => r.crash && r.version === this.d.version && Date.now() - Date.parse(r.at) < DAY && JSON.stringify({ ...r.crash, times: 1 }) === JSON.stringify(crash))
      if (same) { same.crash!.times++; id = same.id } else {
        const r = this.blank(); r.crash = crash; id = r.id; v.list.push(r)
        const all = v.list.filter((x) => x.crash); if (all.length > 20) v.list = v.list.filter((x) => x !== all[0])
      }
    }
    v.news = { last: false, id }
  }
  private blank(): Report { return { id: randomBytes(16).toString('hex'), at: new Date().toISOString(), version: this.d.version, system: this.d.system, tries: 0 } }

  /** Yes or no to crash reports. After a no, nothing about a crash is kept either. */
  answer(yes: boolean) { const v = this.file.value; v.crashes = yes ? 'yes' : 'no'; if (!yes) v.list = v.list.filter((r) => !r.crash); this.save(); if (yes) void this.flush() }
  told() { this.file.value.news = null; this.save() }
  ask(p: { on?: boolean; seen?: PartAsked }) { const v = this.file.value; if (p.on !== undefined) v.asks = p.on; if (p.seen && !v.asked.includes(p.seen)) v.asked.push(p.seen); this.save() }
  drop(id: string) { this.file.value.list = this.file.value.list.filter((r) => r.id !== id); rmSync(this.picture(id), { force: true }); this.save() }
  private picture(id: string) { return join(this.d.dir, 'reports', `${id.replace(/[^0-9a-f]/g, '')}.png`) }

  /** Shows what would go, or sends it. Both come from the same report, so what was shown is what is sent. */
  async tell(p: { kind: Told; text: string; rating?: Rating; screen: string; about?: PartAsked; name?: string; email?: string; picture?: string; send: boolean; id?: string; at?: string }): Promise<{ id: string; at: string; text: string; done?: 'sent' | 'kept' | 'mail' | 'copied'; picture?: string }> {
    const r = this.blank(), png = p.picture ? Buffer.from(p.picture.replace(/^data:image\/png;base64,/, ''), 'base64') : undefined
    if (png && png.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error('That picture could not be read. Take it again.')
    if (p.id && p.at) { r.id = p.id; r.at = p.at }
    const clean = (t?: string) => withoutKeys((t ?? '').trim())
    r.told = { kind: p.kind, text: clean(p.text), screen: p.screen, ...(p.rating ? { rating: p.rating } : {}), ...(p.about ? { about: p.about } : {}), ...(p.name?.trim() ? { name: clean(p.name) } : {}), ...(p.email?.trim() ? { email: p.email.trim() } : {}), ...(png ? { picture: true } : {}) }
    // By email there is one letter and not two, so it also says what failed. The person reads all of it before it goes
    const news = this.file.value.news, failed = p.kind === 'crash' && !this.to && news ? this.file.value.list.find((x) => x.id === news.id)?.crash : undefined; if (failed) r.crash = failed
    const shown = { id: r.id, at: r.at, text: plainly(r) }; if (!p.send) return shown
    if (!r.told.text && !r.told.rating) throw new Error('Write a few words first')
    if (!this.to) return { ...shown, ...this.byMail(r, png) }
    if (png) { mkdirSync(join(this.d.dir, 'reports'), { recursive: true }); writeFileSync(this.picture(r.id), png, { mode: 0o600 }) }
    if (!this.file.value.list.some((x) => x.id === r.id)) this.file.value.list.push(r)
    this.save(); await this.flush()
    return { ...shown, done: this.file.value.list.some((x) => x.id === r.id) ? 'kept' : 'sent' }
  }
  /** Until there is a private place to send it to, the person's own email app opens with everything filled in, and they send it. */
  private byMail(r: Report, png?: Buffer): { done: 'mail' | 'copied'; picture?: string } {
    const all = plainly(r).replace('Picture: the one shown here', 'Picture: attached by hand'), url = (body: string) => `mailto:${this.d.email ?? ''}?subject=${encodeURIComponent(`Knowledge Base: ${TOLD[r.told!.kind].title}`)}&body=${encodeURIComponent(body.replace(/\n/g, '\r\n'))}`
    const saved = png && this.d.savePicture?.(png), long = url(all).length > 1900 // Windows hands an email app no more than this
    if (long) this.d.copy?.(all)
    this.d.mail(url(long ? 'Paste here. Everything is copied already.' : all)); return { done: long ? 'copied' : 'mail', ...(saved ? { picture: saved } : {}) }
  }

  /** Sends what waits. Crash reports go only after a yes. One that cannot go now stays, and goes later. */
  flush(): Promise<void> {
    if (this.going) { this.more = true; return this.going }
    return (this.going = (async () => { do { this.more = false; await this.go() } while (this.more) })().finally(() => { this.going = null }))
  }
  private async go() {
    if (!this.to) return
    for (const r of this.file.value.list.filter((x) => x.told || this.file.value.crashes === 'yes')) {
      let answer: Response | null = null; const png = r.told?.picture && existsSync(this.picture(r.id)) ? readFileSync(this.picture(r.id)) : undefined
      try { answer = await (this.d.web ?? fetch)(this.to.url, { method: 'POST', headers: { 'Content-Type': 'application/x-sentry-envelope', 'X-Sentry-Auth': `Sentry sentry_version=7, sentry_client=knowledge-base/${this.d.version}, sentry_key=${this.to.key}` }, body: new Uint8Array(envelope(r, png)), signal: AbortSignal.timeout(20_000) }) } catch { return }
      if (answer.ok) this.drop(r.id); else { r.tries++; this.save(); return }
    }
  }
}
