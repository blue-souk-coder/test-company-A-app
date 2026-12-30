import { execFile, spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { delimiter, dirname, join } from 'node:path'
import { promisify } from 'node:util'
import { PC } from '../shared/computer'

const run_ = promisify(execFile), WIN = process.platform === 'win32'
/** Git, Git LFS and GitHub's command travel inside the app. Nothing on the person's computer is looked for, used or changed. */
type Kit = { git: string; gh: string; path: string[]; env: Record<string, string>; lfs: boolean }
let kit: Kit | null = null, signed: { token: () => Promise<string>; dir: string } | null = null
export function equip(dir: string): boolean {
  const git = join(dir, 'git'), gh = join(dir, 'gh', WIN ? 'gh.exe' : 'gh'), core = join(git, 'libexec/git-core'), sub = join(git, existsSync(join(git, 'clangarm64')) ? 'clangarm64' : 'ucrt64'), system = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32')
  kit = WIN ? { git: join(git, 'cmd/git.exe'), gh, lfs: true, path: [join(sub, 'bin'), join(git, 'usr/bin'), join(sub, 'libexec/git-core'), dirname(gh), system], env: { GIT_EXEC_PATH: join(sub, 'libexec/git-core') } }
    : { git: join(core, 'git'), gh, lfs: true, path: [core, dirname(gh), '/usr/bin', '/bin', '/usr/sbin', '/sbin'], env: { GIT_EXEC_PATH: core, GIT_CONFIG_NOSYSTEM: '1' } }
  if (![kit.git, kit.gh].every((f) => existsSync(f))) kit = null
  return !!kit
}
/** Whose GitHub sign-in the two programs use. It is handed over for one command at a time, and never written into a folder. */
export const signIn = (s: typeof signed) => { signed = s }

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
  if (/no space left/i.test(t)) return `This ${PC} is out of storage. Free up some space, then try again.`
  if (/auth(entication|orization)|not logged|401|bad credentials|could not read username/i.test(t)) return 'GitHub needs you to sign in again. Go back a step and sign in, then try again.'
  if (/permission|403|404|not found|denied/i.test(t)) return 'Your GitHub account cannot open this. Ask whoever set up your Knowledge Base to invite you.'
  return 'Something did not finish. Nothing was lost. Try again in a minute, and if it keeps happening, ask whoever set this up for you.'
}

/** A file that is not there, so Git reads no settings saved on this computer. Windows has no empty file that Git accepts. */
const NONE = join(dirname(process.execPath), 'no-settings')
/** Settings Git gets from the app, over anything saved on this computer or in the folder. A Knowledge Base is files: nothing it holds is ever run. */
const RULES: [string, string][] = [
  ['core.hooksPath', join(dirname(process.execPath), 'no-hooks')], ['core.fsmonitor', 'false'], ['commit.gpgSign', 'false'], ['core.autocrlf', 'false'], ['core.longpaths', 'true'], ['maintenance.strategy', 'gc'],
  ['credential.helper', ''], ['url.https://github.com/.insteadOf', 'git@github.com:'], ['url.https://github.com/.insteadOf', 'ssh://git@github.com/']
]
const LFS: [string, string][] = [['filter.lfs.clean', 'git-lfs clean -- %f'], ['filter.lfs.smudge', 'git-lfs smudge -- %f'], ['filter.lfs.process', 'git-lfs filter-process'], ['filter.lfs.required', 'false']]
export type Opts = { cwd?: string; timeout?: number; /** Replaces what the app would set. */ env?: Record<string, string>; /** Runs without the GitHub sign-in. */ plain?: boolean; /** Handed to the program where someone would type. */ stdin?: string }

async function env(command: string, opts: Opts) {
  const e: Record<string, string> = {}
  for (const [k, v] of Object.entries(process.env)) if (v !== undefined && !/^(GIT_|GH_|GITHUB_|ELECTRON_RUN_AS_NODE$|PATH$)/i.test(k)) e[k] = v
  e.PATH = process.env.TCA_TEST_PATH ?? (kit ? kit.path : [...(process.env.PATH ?? process.env.Path ?? '').split(delimiter), ...(WIN ? [] : ['/opt/homebrew/bin', '/usr/local/bin'])]).join(delimiter)
  if (command !== 'git' && command !== 'gh') return { ...e, ...opts.env }
  Object.assign(e, process.env.TCA_TEST_PATH ? {} : kit?.env, { GIT_TERMINAL_PROMPT: '0', GIT_CONFIG_GLOBAL: NONE, GIT_TEMPLATE_DIR: '', GH_PROMPT_DISABLED: '1', GH_TELEMETRY: 'false', GH_NO_UPDATE_NOTIFIER: '1', NO_COLOR: '1' })
  const rules = [...RULES, ...(kit?.lfs && !process.env.TCA_TEST_PATH ? LFS : [])], token = signed && !opts.plain ? await signed.token() : ''
  if (signed && !opts.plain) e.GH_CONFIG_DIR = signed.dir
  if (token) { e.GH_TOKEN = token; rules.push(['http.https://github.com/.extraHeader', `Authorization: Basic ${Buffer.from(`x-access-token:${token}`).toString('base64')}`]) }
  e.GIT_CONFIG_COUNT = String(rules.length); rules.forEach(([k, v], i) => { e[`GIT_CONFIG_KEY_${i}`] = k; e[`GIT_CONFIG_VALUE_${i}`] = v })
  return { ...e, ...opts.env }
}
/** Where a program is. In a test, GitHub's command is a stand-in written in JavaScript. */
function at(command: string, args: string[]): [string, string[]] {
  const pretend = process.env.TCA_TEST_PATH
  if (pretend) return command === 'gh' && WIN ? [process.env.TCA_TEST_NODE || process.execPath, [join(pretend.split(delimiter)[0]!, 'gh'), ...args]] : [command, args]
  return [command === 'git' ? kit?.git ?? 'git' : command === 'gh' ? kit?.gh ?? 'gh' : command, args]
}

/** Another program, such as a virus scanner, had one of Git's own files open. Git changed nothing, and a moment later it can. */
export const locked = (output: string) => /(unable to|cannot|could not|failed to) (create|lock|unlink|write|open|rename)[^\n]*(\.lock|\.git[\\/]|ref)[^\n]*(file exists|permission denied|resource busy|being used)|unable to (append to|write) [^\n]*(\.git[\\/]|file)[^\n]*permission denied/i.test(output.replace(/\r?\n(?=\S)/g, ' '))
/** Runs a program directly. There is never a shell, so arguments are only ever arguments. */
export async function run(command: string, args: string[], opts: Opts = {}): Promise<string> {
  for (const wait of command === 'git' && !args.includes('clone') /* A half-made copy cannot simply be asked for again */ ? [200, 600, 1500] : []) try { return await once(command, args, opts) } catch (e) { if (!locked((e as CommandError).output)) throw e; await new Promise((r) => setTimeout(r, wait)) }
  return once(command, args, opts)
}
async function once(command: string, args: string[], opts: Opts): Promise<string> {
  try {
    const job = run_(...at(command, args), { cwd: opts.cwd, env: await env(command, opts), timeout: opts.timeout ?? 60_000, maxBuffer: 32 * 1024 * 1024, windowsHide: true })
    if (opts.stdin !== undefined) { job.child.stdin?.on('error', () => {}); job.child.stdin?.end(opts.stdin) }
    return (await job).stdout
  } catch (err) {
    const e = err as { stdout?: string; stderr?: string; code?: number | string; message: string }
    throw new CommandError(`${command} ${args[0] ?? ''}`, `${e.stdout ?? ''}${e.stderr ?? ''}` || e.message, typeof e.code === 'number' ? e.code : null)
  }
}

export async function watch(command: string, args: string[], onText: (t: string) => void, opts: Opts = {}): Promise<void> {
  const child = spawn(...at(command, args), { env: await env(command, opts), stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
  child.stdin.on('error', () => {}); child.stdin.end(opts.stdin ?? '')
  let all = ''
  const take = (d: Buffer) => { all += d; onText(String(d)) }
  child.stdout.on('data', take); child.stderr.on('data', take)
  await new Promise<void>((ok, no) => {
    child.on('error', no)
    child.on('close', (code) => (code === 0 ? ok() : no(new CommandError(command, all, code))))
  })
}
