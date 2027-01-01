/** Looking after the app itself: its updates, what people tell us, and what went wrong. */
export const KINDS_TOLD = ['broken', 'idea', 'think', 'request', 'crash'] as const
export type Told = (typeof KINDS_TOLD)[number]
export const TOLD: Record<Told, { title: string; ask: string; hint: string }> = {
  broken: { title: 'Something broke', ask: 'What happened?', hint: 'I pressed Commit and nothing moved.' },
  idea: { title: 'I have an idea', ask: 'What would help?', hint: 'It would be good if I could\u2026' },
  think: { title: 'What do you think of this?', ask: 'Anything to add?', hint: 'What worked, and what did not.' },
  request: { title: 'Request a connection', ask: 'Which service, and what would you use it for?', hint: 'Its name, and what you would like to look up.' },
  crash: { title: 'What were you doing?', ask: 'What were you doing?', hint: 'I had just opened Settings.' }
}
export const RATINGS = ['I like it', 'It is all right', 'Not for me'] as const
export type Rating = (typeof RATINGS)[number]
/** The parts of the app somebody may be asked about, once each. */
export const PARTS_ASKED = { commit: 'committing your work', team: 'the team chat', connection: 'connections', files: 'the files it makes' } as const
export type PartAsked = keyof typeof PARTS_ASKED

/** Where the newest version stands. `on` is false in a copy that cannot update itself, such as a test copy. */
export type UpdateView = { on: boolean; state: 'idle' | 'looking' | 'getting' | 'ready'; version: string; /** How much of it is here, in percent. */ done: number; notes: string[]; looked: string; wrong: string; /** The last look did not get through. */ missed: boolean; auto: boolean }
/** Whether the launcher is on screen, and when it comes up: every time, or only when this version is new. */
export type LauncherView = { on: boolean; /** Opened for the first time since it was updated. */ fresh: boolean; show: 'always' | 'news' }
export type CareView = {
  launcher: LauncherView; version: string; update: UpdateView; /** Feedback goes straight to the people who make the app, or opens an email. */ way: 'here' | 'mail'
  /** The app stopped, and the person has not been told yet. `ask` is whether they were ever asked about crash reports. */
  crash: { last: boolean; ask: boolean } | null
  crashes: 'unasked' | 'yes' | 'no'; asks: boolean; asked: PartAsked[]; kept: number; /** Opened with less, after stopping twice in a row right at the start. */ careful: boolean
  /** Somebody used the reset command, so the question is on screen. */ reset: boolean
}
export type KeptReport = { id: string; title: string; at: string; text: string; story: boolean }
/** A version as people say it: 1.0.0-beta.1 is Version 1.00 Beta. */
export function versionName(v: string): string {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-beta\.(\d+))?$/.exec(v); if (!m) return `Version ${v}`
  const [, a, b, c, beta] = m, n = b === '0' ? `${a}.${(c ?? '0').padStart(2, '0')}` : `${a}.${b}.${c}`
  return `Version ${n}${beta ? ` Beta${beta === '1' ? '' : ` ${beta}`}` : ''}`
}
