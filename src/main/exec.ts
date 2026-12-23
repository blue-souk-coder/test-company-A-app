import { execFile, spawn } from 'node:child_process'
import { promisify } from 'node:util'

const run_ = promisify(execFile)
let pathCache: Promise<string> | null = null

/** Apps opened from Finder get a bare PATH, so ask the person's own shell for theirs. */
export function shellPath(): Promise<string> {
  if (process.env.TCA_TEST_PATH) return Promise.resolve(process.env.TCA_TEST_PATH)
  pathCache ??= run_('/bin/zsh', ['-lic', 'printf "\\n__PATH__%s" "$PATH"'], { timeout: 8000 })
    .then(({ stdout }) => stdout.split('__PATH__')[1]?.trim() ?? '')
    .catch(() => '')
    .then((p) => [...new Set([...p.split(':'), '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin', '/usr/sbin', '/sbin'])].filter(Boolean).join(':'))
  return pathCache
}

export class CommandError extends Error {
  constructor(public command: string, public output: string, public code: number | null) {
    super(output.trim().split('\n').slice(-3).join('\n') || `${command} did not finish`)
  }
}

/** What a person reads when something fails. The output of a program never reaches the screen as it is. */
export function say(e: unknown): string {
  if (!(e instanceof CommandError)) return (e as Error).message
  console.error(`${e.command}: ${e.output}`)
  const t = e.output
  if (/resolve host|error connecting|network|timed out|unable to access(?!.*returned error: 40)|connection (refused|reset)|offline/i.test(t)) return 'The internet dropped out. Check your connection, then try again.'
  if (/no space left/i.test(t)) return 'This Mac is out of storage. Free up some space, then try again.'
  if (/auth(entication|orization)|not logged|401|bad credentials|could not read username/i.test(t)) return 'GitHub needs you to sign in again. Go back a step and sign in, then try again.'
  if (/permission|403|404|not found|denied/i.test(t)) return 'Your GitHub account cannot open this. Ask whoever set up your Knowledge Base to invite you.'
  return 'Something did not finish. Nothing was lost. Try again in a minute, and if it keeps happening, ask whoever set this up for you.'
}

async function env() {
  const e = { ...process.env, PATH: await shellPath(), GIT_TERMINAL_PROMPT: '0', GH_PROMPT_DISABLED: '1', NO_COLOR: '1' }
  delete (e as Record<string, unknown>).ELECTRON_RUN_AS_NODE
  return e
}

/** Runs a program directly. There is never a shell, so arguments are only ever arguments. */
export async function run(command: string, args: string[], opts: { cwd?: string; timeout?: number } = {}): Promise<string> {
  try {
    const { stdout } = await run_(command, args, { cwd: opts.cwd, env: await env(), timeout: opts.timeout ?? 60_000, maxBuffer: 32 * 1024 * 1024 })
    return stdout
  } catch (err) {
    const e = err as { stdout?: string; stderr?: string; code?: number | string; message: string }
    throw new CommandError(`${command} ${args[0] ?? ''}`, `${e.stdout ?? ''}${e.stderr ?? ''}` || e.message, typeof e.code === 'number' ? e.code : null)
  }
}

export async function watch(command: string, args: string[], onText: (t: string) => void): Promise<void> {
  const child = spawn(command, args, { env: await env(), stdio: ['ignore', 'pipe', 'pipe'] })
  let all = ''
  const take = (d: Buffer) => { all += d; onText(String(d)) }
  child.stdout.on('data', take); child.stderr.on('data', take)
  await new Promise<void>((ok, no) => {
    child.on('error', no)
    child.on('close', (code) => (code === 0 ? ok() : no(new CommandError(command, all, code))))
  })
}
