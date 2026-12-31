import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'yaml'
import { run, signIn, watch } from './exec'

type Vault = { has(n: string): boolean; get(n: string): string | null; set(n: string, v: string): void }
const NAME = 'github-sign-in', FRESH = 5 * 60_000
/**
 * The app's own GitHub sign-in, kept with its other secrets. GitHub's command would keep it in one place it shares with every other
 * program, and clears what is there each time somebody signs in. So it signs in with a home of its own, which is gone a moment later.
 */
export class SignIn {
  private lent = { at: 0, token: '' }
  constructor(private o: { vault: Vault; dir: string; /** Set up before the app had a sign-in of its own. It carries on with the one it was already using. */ earlier: () => boolean }) { signIn({ token: () => this.token(), dir: join(o.dir, 'github') }) }

  async token(): Promise<string> {
    const own = this.o.vault.get(NAME); if (own) return own
    if (!this.o.earlier()) return ''
    if (Date.now() - this.lent.at > FRESH) this.lent = { at: Date.now(), token: await run('gh', ['auth', 'token', '--hostname', 'github.com'], { plain: true, timeout: 20_000 }).then((t) => t.trim(), () => '') }
    const { token } = this.lent; if (!token) this.lent.at = 0 // Nothing came back, so the next one asks again
    return token
  }

  /** Signs in on GitHub's own page. `how` is only for the proof in tests, where nobody can press a button. */
  async begin(onCode: (code: string) => void, how: string[] = ['--web', '--scopes', 'repo,workflow'], stdin?: string): Promise<void> {
    mkdirSync(this.o.dir, { recursive: true }); const home = mkdtempSync(join(this.o.dir, 'sign-in-')), apart = { GH_CONFIG_DIR: home, ...(process.platform === 'win32' ? {} : { HOME: home }) }
    const theirs = process.platform === 'win32' ? await who() : null; let all = '', sent = false
    try {
      await watch('gh', ['auth', 'login', '--hostname', 'github.com', '--git-protocol', 'https', '--insecure-storage', ...how], (t) => {
        all += t; const code = /\b([A-Z0-9]{4}-[A-Z0-9]{4})\b/.exec(all)?.[1]
        if (code && !sent) { sent = true; onCode(code) }
      }, { plain: true, env: apart, stdin })
      const token = tokenIn(readFileSync(join(home, 'hosts.yml'), 'utf8')); if (!token) throw new Error('GitHub did not confirm the sign-in. Try again.')
      this.o.vault.set(NAME, token)
    } finally {
      rmSync(home, { recursive: true, force: true })
      if (theirs) await run('gh', ['auth', 'switch', '--hostname', 'github.com', '--user', theirs], { plain: true, timeout: 20_000 }).catch(() => {})
    }
  }
}
/** Who this computer's own copy of the command was signed in as. Windows has one shared place for it, so it is put back as it was. */
const who = () => run('gh', ['auth', 'status', '--hostname', 'github.com', '--active', '--json', 'hosts', '--jq', '.hosts["github.com"][0].login // ""'], { plain: true, timeout: 20_000 }).then((t) => t.trim() || null, () => null)
export function tokenIn(hosts: string): string {
  const h = (parse(hosts) as Record<string, { user?: string; oauth_token?: string; users?: Record<string, { oauth_token?: string } | null> }> | null)?.['github.com']
  return h?.users?.[h.user ?? '']?.oauth_token ?? h?.oauth_token ?? ''
}
