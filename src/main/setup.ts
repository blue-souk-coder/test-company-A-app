import { existsSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { AppEvent, RepoCheck, Settings, StepLine, ToolCheck } from '../shared/types'
import { CommandError, run, say, watch } from './exec'
import { loadChief, loadWorkspaces } from './kb/repo'
import { companyName, type Owner } from './company'

export const TEMPLATE = 'blue-souk-coder/test-company-A-KB'
export const kbHome = () => process.env.TCA_TEST_HOME ?? join(homedir(), 'kb')
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

export function parseRepo(link: string): string | null {
  const m = /^(?:https?:\/\/)?(?:www\.)?(?:github\.com[/:]|git@github\.com:)?([A-Za-z0-9][A-Za-z0-9-]{0,38})\/([A-Za-z0-9._-]{1,100}?)(?:\.git)?(?:\/.*)?$/.exec(link.trim())
  return m && m[2] !== '.' && m[2] !== '..' ? `${m[1]}/${m[2]}` : null
}

export class Setup {
  constructor(private emit: (e: AppEvent) => void, private settings: () => Settings, private update: (p: Partial<Settings>) => void) {}
  private line(id: string, label: string, state: StepLine['state'], detail?: string) { this.emit({ type: 'step', line: { id, label, state, detail } }) }
  private async step<T>(id: string, label: string, job: () => Promise<T>): Promise<T> {
    this.line(id, label, 'working')
    try { const r = await job(); this.line(id, label, 'done'); return r } catch (e) { this.line(id, label, 'failed', say(e)); throw e }
  }

  async tools(): Promise<ToolCheck[]> {
    const want = [['git', 'Git', 'Keeps the history of every file', ''], ['gh', 'GitHub helper', 'Connects this Mac to GitHub', 'https://cli.github.com'],
      ['python3', 'Python', 'Checks each file before it is saved', 'https://www.python.org/downloads/macos/'], ['node', 'Node', 'Checks the formatting', 'https://nodejs.org/en/download']] as const
    return Promise.all(want.map(async ([cmd, label, why, get]) => {
      try { await run(cmd, ['--version'], { timeout: 15_000 }); return { id: cmd, label, ok: true, detail: why } }
      catch { return { id: cmd, label, ok: false, detail: why, ...(get ? { get } : {}) } }
    }))
  }

  async installGit(): Promise<void> { await run('xcode-select', ['--install']).catch((e: Error) => { if (!/already installed|requested/i.test(e.message)) throw e }) }

  async who(): Promise<string | null> {
    try {
      const u = JSON.parse(await run('gh', ['api', 'user'], { timeout: 20_000 })) as { login: string; id: number }
      if (this.settings().github !== `${u.id}+${u.login}`) this.update({ github: `${u.id}+${u.login}` })
      return u.login
    } catch { return null }
  }
  async signIn(): Promise<string> {
    let sent = false, all = ''
    await watch('gh', ['auth', 'login', '--hostname', 'github.com', '--git-protocol', 'https', '--web', '--scopes', 'repo,workflow'], (t) => {
      all += t
      const code = /\b([A-Z0-9]{4}-[A-Z0-9]{4})\b/.exec(all)?.[1]
      if (code && !sent) { sent = true; this.emit({ type: 'code', code }) }
    })
    await run('gh', ['auth', 'setup-git'])
    const login = await this.who()
    if (!login) throw new Error('GitHub did not confirm the sign-in. Try again.')
    return login
  }

  /** Who owns the repository on GitHub, and what they call themselves. */
  private async company(login: string, repo?: string): Promise<string> {
    const owner = await run('gh', ['api', `users/${login}`], { timeout: 15_000 }).then((t) => JSON.parse(t) as Owner, () => ({ login }) as Owner)
    const readme = repo ? await run('gh', ['api', `repos/${repo}/readme`, '-H', 'Accept: application/vnd.github.raw'], { timeout: 15_000 }).catch(() => '') : ''
    return companyName({ ...owner, login }, readme, this.settings().team)
  }
  /** Someone who belongs to one organization almost certainly works there. */
  async employer(): Promise<string> {
    try { const all = JSON.parse(await run('gh', ['api', 'user/orgs'], { timeout: 15_000 })) as { login: string }[]; return all.length === 1 ? await this.company(all[0]!.login) : '' } catch { return '' }
  }

  async checkRepo(link: string): Promise<RepoCheck> {
    const repo = parseRepo(link)
    if (!repo) return { ok: false, repo: '', message: 'That does not look like a GitHub link. It should look like github.com/company/knowledge-base', folder: '', canSave: false, company: '', isPublic: null }
    const folder = join(kbHome(), repo.split('/')[1]!)
    try {
      const r = JSON.parse(await run('gh', ['repo', 'view', repo, '--json', 'nameWithOwner,viewerPermission,isPrivate'], { timeout: 20_000 })) as { nameWithOwner: string; viewerPermission: string; isPrivate?: boolean }
      const canSave = ['ADMIN', 'MAINTAIN', 'WRITE'].includes(r.viewerPermission)
      return { ok: true, repo: r.nameWithOwner, company: await this.company(r.nameWithOwner.split('/')[0]!, r.nameWithOwner), folder: folder.replace(homedir(), '~'), canSave, isPublic: r.isPrivate === undefined ? null : !r.isPrivate, message: canSave ? 'Found it. You can read and save.' : 'Found it. You can read, but an admin needs to give you access to save.' }
    } catch (e) {
      const offline = /resolve host|error connecting|network|timed out/i.test((e as Error).message)
      return { ok: false, repo, folder, canSave: false, company: '', isPublic: null, message: offline ? 'No connection to GitHub.' : 'GitHub cannot find it for this account. Check the link, or ask your admin to invite you.' }
    }
  }

  async connect(repo: string): Promise<void> {
    if (parseRepo(repo) !== repo) throw new Error('That is not a GitHub repository')
    const folder = join(kbHome(), repo.split('/')[1]!)
    await this.protection(repo)
    await this.step('folder', 'Creating your folder', async () => {
      mkdirSync(kbHome(), { recursive: true })
      if (!existsSync(folder)) return
      const origin = await run('git', ['remote', 'get-url', 'origin'], { cwd: folder }).catch(() => '')
      if (parseRepo(origin.trim())?.toLowerCase() !== repo.toLowerCase() && !process.env.TCA_TEST_PATH) throw new Error(`There is already something else in ${folder}. Move it, then try again.`)
    })
    await this.step('copy', 'Copying your Knowledge Base', async () => {
      if (!existsSync(folder)) await run('gh', ['repo', 'clone', repo, folder], { timeout: 300_000 })
      const branch = (await run('git', ['branch', '--show-current'], { cwd: folder })).trim()
      if (branch !== 'main') {
        if ((await run('git', ['status', '--porcelain'], { cwd: folder })).trim()) throw new Error(`Your folder has unfinished work on "${branch}". Save it first, then try again.`)
        await run('git', ['switch', 'main'], { cwd: folder })
      }
      await run('git', ['pull', '--ff-only', '--quiet'], { cwd: folder, timeout: 120_000 })
      loadChief(folder)
    })
    await this.step('checks', 'Turning on the safety checks', () => run('/bin/bash', [join(folder, 'docs/scripts/bootstrap.sh')], { cwd: folder, timeout: 240_000 }))
    const found = await this.step('spaces', 'Looking for shared workspaces', async () => loadWorkspaces(folder))
    this.line('spaces', found.length ? `Found ${found.length} shared workspace${found.length === 1 ? '' : 's'}` : 'Ready for your own workspaces', 'done')
    const readme = await run('git', ['show', 'HEAD:README.md'], { cwd: folder }).catch(() => '')
    this.update({ repo, folder, company: /^# (.+?)(?:: Knowledge Base)?$/m.exec(readme)?.[1] ?? repo.split('/')[1]! })
  }

  private async protection(repo: string) {
    const label = 'Making sure nothing saves without approval'
    this.line('protect', label, 'working')
    const got = await run('gh', ['api', `repos/${repo}/branches/main`, '--jq', '.protected'], { timeout: 20_000 }).then((s) => s.trim(), () => '')
    if (got === 'true') this.line('protect', label, 'done')
    else this.line('protect', 'This app always asks before saving', 'note', 'GitHub itself is not protecting the main copy. An admin can turn that on in the repository settings.')
  }

  /** Stands up a new company's back end. One click, by one person, once. */
  async create(p: { company: string; repoName: string; founder: string; second?: string; isPublic: boolean }): Promise<void> {
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{1,80}$/.test(p.repoName)) throw new Error('Use letters, numbers and dashes for the name')
    const login = await this.who()
    if (!login) throw new Error('Sign in to GitHub first')
    const repo = `${login}/${p.repoName}`, folder = join(kbHome(), p.repoName)
    if (existsSync(folder)) throw new Error(`There is already a folder at ${folder}. Choose another name.`)
    const git = (...a: string[]) => run('git', a, { cwd: folder, timeout: 180_000 })
    const gh = (...a: string[]) => run('gh', a, { cwd: folder, timeout: 60_000 })

    await this.step('repo', 'Creating it on GitHub', async () => {
      await run('gh', ['repo', 'create', repo, '--template', TEMPLATE, p.isPublic ? '--public' : '--private'], { timeout: 60_000 })
      for (let i = 0; ; i++) {
        if (await run('gh', ['api', `repos/${repo}/contents/AGENTS.md`, '--jq', '.name']).then(() => true, () => false)) break
        if (i > 15) throw new Error('GitHub made the repository, but the starter files did not arrive. The template may not be finished yet.')
        await wait(2000)
      }
    })
    await this.step('folder', 'Creating your folder', async () => { mkdirSync(kbHome(), { recursive: true }); await run('gh', ['repo', 'clone', repo, folder], { timeout: 180_000 }) })
    await this.step('name', `Making it yours`, async () => {
      await git('switch', '-c', 'kb/setup/company')
      await run('python3', ['docs/scripts/init_company.py', '--name', p.company, '--repo', repo, '--github', login, '--founder', p.founder, ...(p.second ? ['--second', p.second] : [])], { cwd: folder })
    })
    await this.step('checks', 'Turning on the safety checks', () => run('/bin/bash', ['docs/scripts/bootstrap.sh'], { cwd: folder, timeout: 240_000 }))
    let guarded = true
    await this.step('save', 'Saving the first version', async () => {
      await git('add', '-A')
      await git('-c', `user.name=${p.founder}`, '-c', `user.email=${this.settings().github}@users.noreply.github.com`, 'commit', '--quiet', '-m', `Set up the ${p.company} Knowledge Base`, '-m', 'Why: first version, made from the template in the desktop app. Source: setup. Downstream: none.')
      await git('push', '--quiet', '-u', 'origin', 'HEAD')
      const url = (await gh('pr', 'create', '--base', 'main', '--head', 'kb/setup/company', '--title', `Set up the ${p.company} Knowledge Base`, '--body', `First version, made during setup by ${p.founder}.`)).trim().split('\n').pop()!
      const rules = { required_status_checks: { strict: true, contexts: ['frontmatter', 'markdownlint', 'links'] }, enforce_admins: true,
        required_pull_request_reviews: { required_approving_review_count: 0 }, restrictions: null, allow_force_pushes: false, allow_deletions: false }
      try {
        await gh('repo', 'edit', repo, '--enable-auto-merge', '--enable-squash-merge', '--delete-branch-on-merge')
        await this.protect(repo, rules)
      } catch { guarded = false }
      for (let i = 0; i < 20; i++) { // the checks need a moment to appear
        if (await gh('pr', 'checks', url, '--json', 'name', '--jq', 'length').then((n) => Number(n) >= 3, () => false)) break
        await wait(3000)
      }
      if (guarded) await gh('pr', 'merge', url, '--auto', '--squash')
      else { await run('gh', ['pr', 'checks', url, '--watch', '--fail-fast'], { cwd: folder, timeout: 300_000 }); await gh('pr', 'merge', url, '--squash') }
      for (let i = 0; ; i++) {
        if ((await gh('pr', 'view', url, '--json', 'state', '--jq', '.state')).trim() === 'MERGED') break
        if (i > 60) throw new Error(`GitHub is still checking the first version. Open ${url} to see it.`)
        await wait(4000)
      }
    })
    await this.connect(repo)
  }
  private async protect(repo: string, rules: object) {
    const { writeFileSync, rmSync } = await import('node:fs')
    const file = join(kbHome(), `.protection-${process.pid}.json`)
    writeFileSync(file, JSON.stringify(rules))
    try { await run('gh', ['api', '-X', 'PUT', `repos/${repo}/branches/main/protection`, '--input', file]) } finally { rmSync(file, { force: true }) }
  }
}
export { CommandError }
