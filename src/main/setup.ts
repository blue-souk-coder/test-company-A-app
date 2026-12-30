import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import type { AppEvent, RepoCheck, Settings, StepLine } from '../shared/types'
import { CommandError, run, say } from './exec'
import { lacks } from './kb/foundation'
import { loadChief, loadWorkspaces, trunk } from './kb/repo'
import { found, unpack } from './kb/found'
import { exact, forward } from './kb/refresh'
import { passOver } from './kb/names'
import { PC } from '../shared/computer'
import { checkFolder } from './kb/checks'
import { companyName, type Owner } from './company'
import { ORG_FILE } from '../shared/org'
import { fromId, toId } from '../shared/orgid'
import { owns } from '../shared/path'
import { starterFile } from './starters'

/** The starter files travel inside the app, so a new company never depends on anyone else's repository. */
const STARTER = resolve('resources/starter.tar.gz')
const RULES = { required_status_checks: { strict: true, contexts: ['frontmatter', 'markdownlint', 'links'] }, enforce_admins: true,
  required_pull_request_reviews: { required_approving_review_count: 0 }, restrictions: null, allow_force_pushes: false, allow_deletions: false }
const OFFLINE = /resolve host|error connecting|network|timed out/i
/** Why GitHub gave no answer, when it is not about who may see what. */
const unheard = (e: unknown) => { const m = (e as Error).message; return OFFLINE.test(m) ? 'No connection to GitHub.' : /auth login|GH_TOKEN|HTTP 401/i.test(m) ? 'Sign in to GitHub first, then look again.' : '' }
export const kbHome = () => process.env.TCA_TEST_HOME ?? join(homedir(), 'kb')
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

export function parseRepo(link: string): string | null {
  const m = /^(?:https?:\/\/)?(?:www\.)?(?:github\.com[/:]|git@github\.com:)?([A-Za-z0-9][A-Za-z0-9-]{0,38})\/([A-Za-z0-9._-]{1,100}?)(?:\.git)?(?:\/.*)?$/.exec(link.trim())
  return m && m[2] !== '.' && m[2] !== '..' ? `${m[1]}/${m[2]}` : null
}

export class Setup {
  constructor(private emit: (e: AppEvent) => void, private settings: () => Settings, private update: (p: Partial<Settings>) => void, private starter = STARTER, private begin?: (onCode: (code: string) => void) => Promise<void>) {}
  private line(id: string, label: string, state: StepLine['state'], detail?: string) { this.emit({ type: 'step', line: { id, label, state, detail } }) }
  private async step<T>(id: string, label: string, job: () => Promise<T>): Promise<T> {
    this.line(id, label, 'working')
    try { const r = await job(); this.line(id, label, 'done'); return r } catch (e) { this.line(id, label, 'failed', say(e)); throw e }
  }

  /** Whether the programs inside the app start. When they do not, the app itself is damaged. */
  async whole(): Promise<boolean> { return Promise.all(['git', 'gh'].map((c) => run(c, ['--version'], { timeout: 30_000, plain: true }))).then(() => true, (e) => { say(e); return false }) }

  async who(): Promise<string | null> {
    try {
      const u = JSON.parse(await run('gh', ['api', 'user'], { timeout: 20_000 })) as { login: string; id: number }
      if (this.settings().github !== `${u.id}+${u.login}`) this.update({ github: `${u.id}+${u.login}` })
      return u.login
    } catch { return null }
  }
  async signIn(): Promise<string> {
    await this.begin?.((code) => this.emit({ type: 'code', code }))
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
      const r = JSON.parse(await run('gh', ['repo', 'view', repo, '--json', 'nameWithOwner,viewerPermission,isPrivate,isEmpty,defaultBranchRef'], { timeout: 20_000 })) as { nameWithOwner: string; viewerPermission: string; isPrivate?: boolean; isEmpty?: boolean; defaultBranchRef?: { name?: string } | null }
      const canSave = ['ADMIN', 'MAINTAIN', 'WRITE'].includes(r.viewerPermission), empty = r.isEmpty === true
      const seen = empty ? null : await run('gh', ['api', `repos/${r.nameWithOwner}/git/trees/${encodeURIComponent(r.defaultBranchRef?.name || 'main')}?recursive=1`, '--jq', '{whole: (.truncated | not), paths: [.tree[] | select(.type == "blob") | .path]}'], { timeout: 30_000 }).then((t) => JSON.parse(t) as { whole: boolean; paths: string[] }, () => null)
      const gone = seen?.whole ? lacks(seen.paths) : [], has = empty ? 'It is empty, so we fill it with the starter files.' : gone.length ? `${gone.length} file${gone.length === 1 ? '' : 's'} every Knowledge Base needs ${gone.length === 1 ? 'is' : 'are'} missing, so we draft ${gone.length === 1 ? 'it' : 'them'} for you.` : seen?.whole ? `It holds ${seen.paths.length} files.` : ''
      if (empty && !canSave) return { ok: false, repo: r.nameWithOwner, folder, canSave, company: '', isPublic: null, empty, message: 'It is empty, and this account may not save to it. Ask an admin for access to save.' }
      return { ok: true, repo: r.nameWithOwner, company: await this.company(r.nameWithOwner.split('/')[0]!, r.nameWithOwner), folder: folder.replace(homedir(), '~'), canSave, isPublic: r.isPrivate === undefined ? null : !r.isPrivate, empty, lacks: gone, ...(seen?.paths.includes(ORG_FILE) ? { set: true as const } : {}), message: canSave ? `Found it. You can read and save.${has ? ` ${has}` : ''}` : 'Found it. You can read, but an admin needs to give you access to save.' }
    } catch (e) {
      return { ok: false, repo, folder, canSave: false, company: '', isPublic: null, message: unheard(e) || 'GitHub cannot find it for this account. Check the link, or ask your admin to invite you.' }
    }
  }

  /** An ID holds the number of a repository. GitHub answers the same way for one that does not exist and one this account may not see. */
  async checkId(id: string): Promise<RepoCheck> {
    const number = fromId(id), no = (message: string): RepoCheck => ({ ok: false, repo: '', message, folder: '', canSave: false, company: '', isPublic: null })
    if (!number) return no('That ID is not quite right. Check each letter and number with the person who gave it to you.')
    try { return await this.checkRepo((JSON.parse(await run('gh', ['api', `repositories/${number}`], { timeout: 20_000 })) as { full_name: string }).full_name) }
    catch (e) { return no(unheard(e) || 'GitHub has not let this account in yet. Open the invitation it emailed you, accept it, then look again. If there is none, ask the person who gave you the ID to invite you.') }
  }
  /** The ID other people can use to find this one. */
  async idOf(repo: string, name: string): Promise<string> { return toId(Number((await run('gh', ['api', `repos/${repo}`, '--jq', '.id'], { timeout: 20_000 })).trim()), name) }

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
    let files = 0, left: string[] = []
    await this.step('copy', 'Copying your Knowledge Base', async () => {
      if (!existsSync(folder)) await run('gh', ['repo', 'clone', repo, folder, '--', '--no-checkout'], { timeout: 900_000 })
      if (process.platform === 'win32') for (const [k, v] of [['core.autocrlf', 'false'], ['core.longpaths', 'true']] as const) await run('git', ['config', k, v], { cwd: folder }) // For anyone who opens the folder with another program
      if (!existsSync(join(folder, '.git/index')) && await run('git', ['rev-parse', '--verify', '--quiet', 'HEAD'], { cwd: folder }).then(() => true, () => false)) { await passOver(folder, 'HEAD'); await run('git', ['checkout', '--quiet'], { cwd: folder, timeout: 900_000 }) }
      await run('git', ['fetch', '--quiet', 'origin'], { cwd: folder, timeout: 300_000 }); await run('git', ['remote', 'set-head', 'origin', '--auto'], { cwd: folder, timeout: 60_000 }).catch(() => {})
      const main = await trunk(folder), branch = (await run('git', ['branch', '--show-current'], { cwd: folder })).trim()
      if (branch !== main) {
        if ((await run('git', ['status', '--porcelain'], { cwd: folder })).trim()) throw new Error(`Your folder has unfinished work on "${branch}". Save it first, then try again.`)
        await run('git', ['switch', main], { cwd: folder })
      }
      left = (await forward(folder, `origin/${main}`).catch((e: Error) => { if (/open in another program/.test(e.message)) throw e; return { left: [] as string[] } })).left // Anything else in the way is said by the next line
      files = await exact(folder); loadChief(folder)
    })
    this.line('copy', `An exact copy of GitHub, ${files} file${files === 1 ? '' : 's'}`, 'done')
    if (left.length) this.line('names', `${left.length === 1 ? 'One file has a name' : `${left.length} files have names`} this ${PC} cannot hold`, 'note', `${left.slice(0, 3).join(', ')}${left.length > 3 ? ` and ${left.length - 3} more` : ''}. Safe on GitHub, and left out here. Rename ${left.length === 1 ? 'it' : 'them'} there to bring ${left.length === 1 ? 'it' : 'them'} in.`)
    await this.step('checks', 'Turning on the safety checks', () => checkFolder(folder, folder)) // What is wrong already is shown where it matters, and never stands in the way of opening it
    const found = await this.step('spaces', 'Looking for shared workspaces', async () => loadWorkspaces(folder))
    this.line('spaces', found.length ? `Found ${found.length} shared workspace${found.length === 1 ? '' : 's'}` : 'Ready for your own workspaces', 'done')
    const readme = await run('git', ['show', 'HEAD:README.md'], { cwd: folder }).catch(() => '')
    this.update({ repo, folder, company: /^# (.+?)(?::? Knowledge Base)?\s*$/m.exec(readme)?.[1] ?? repo.split('/')[1]! })
  }

  private async protection(repo: string) {
    const label = 'Making sure nothing saves without approval'
    this.line('protect', label, 'working')
    const main = await run('gh', ['repo', 'view', repo, '--json', 'defaultBranchRef'], { timeout: 20_000 }).then((t) => (JSON.parse(t) as { defaultBranchRef?: { name?: string } }).defaultBranchRef?.name || 'main', () => 'main')
    const got = await run('gh', ['api', `repos/${repo}/branches/${encodeURIComponent(main)}`, '--jq', '.protected'], { timeout: 20_000 }).then((s) => s.trim(), () => '')
    if (got === 'true') this.line('protect', label, 'done')
    else this.line('protect', 'This app always asks before saving', 'note', 'GitHub itself is not protecting the main copy. An admin can turn that on in the repository settings.')
  }

  /** Stands up a new company's back end. One click, by one person, once. */
  async create(p: { company: string; repoName: string; founder: string; second?: string; isPublic: boolean; repo?: string; /** A GitHub organization to make it in, in place of this person's own account. */ owner?: string
    /** Carries on with one this same setup began and did not finish. */ resume?: boolean; /** One more file for the first version. */ add?: () => Promise<{ path: string; text: string }> }): Promise<void> {
    if (p.repo && parseRepo(p.repo) !== p.repo) throw new Error('That is not a GitHub repository')
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{1,80}$/.test(p.repoName)) throw new Error('Use letters, numbers and dashes for the name')
    const login = await this.who()
    if (!login) throw new Error('Sign in to GitHub first')
    if (p.owner && !/^[A-Za-z0-9-]{1,39}$/.test(p.owner)) throw new Error('That is not a GitHub organization')
    const repo = p.repo ?? `${p.owner || login}/${p.repoName}`, folder = join(kbHome(), repo.split('/')[1]!)
    const yes = (job: Promise<string>) => job.then((t) => t.trim(), () => ''), began = !!p.resume && existsSync(folder)
    if (existsSync(folder) && !(began && parseRepo(await yes(run('git', ['remote', 'get-url', 'origin'], { cwd: folder })))?.toLowerCase() === repo.toLowerCase())) if (!(began && process.env.TCA_TEST_PATH)) throw new Error(`There is already a folder at ${folder}. Choose another name.`)
    const git = (...a: string[]) => run('git', a, { cwd: folder, timeout: 180_000 })
    const gh = (...a: string[]) => run('gh', a, { cwd: folder, timeout: 60_000 })

    await this.step('repo', p.repo ? 'Opening it on GitHub' : 'Creating it on GitHub', async () => p.repo ? this.bare(p.repo) : p.resume && await yes(run('gh', ['repo', 'view', repo, '--json', 'nameWithOwner'], { timeout: 20_000 })) ? undefined : run('gh', ['repo', 'create', repo, p.isPublic ? '--public' : '--private'], { timeout: 60_000 }))
    const me = ['-c', `user.name=${p.founder}`, '-c', `user.email=${this.settings().github}@users.noreply.github.com`]
    await this.step('folder', 'Creating your folder', async () => {
      mkdirSync(kbHome(), { recursive: true }); if (!began) await run('gh', ['repo', 'clone', repo, folder], { timeout: 180_000 }); else await git('fetch', '--quiet', 'origin')
      if (await yes(git('rev-parse', '--verify', '--quiet', 'origin/main'))) return
      if (await yes(git('rev-parse', '--verify', '--quiet', 'HEAD'))) { await git('push', '--quiet', '-u', 'origin', 'main'); return }
      await git('symbolic-ref', 'HEAD', 'refs/heads/main'); const programs = unpack(this.starter, folder); await git('add', '-A', '-f'); if (programs.length) await git('update-index', '--chmod=+x', ...programs) // Windows keeps no note of which files are programs
      await git(...me, 'commit', '--quiet', '--allow-empty', '-m', 'Starter files'); await git('push', '--quiet', '-u', 'origin', 'main')
    })
    // What an earlier try finished is looked up, never done twice
    const sent = async () => JSON.parse(await yes(gh('pr', 'list', '--head', 'kb/setup/company', '--state', 'all', '--json', 'url,state')) || '[]') as { url: string; state: string }[], before = p.resume ? (await sent())[0] : undefined
    if (before?.state === 'MERGED') { for (const [id, label] of [['name', 'Making it yours'], ['checks', 'Turning on the safety checks'], ['save', 'Saving the first version']] as const) this.line(id, label, 'done'); return this.connect(repo) }
    let kept = false
    await this.step('name', `Making it yours`, async () => {
      const branch = async (at: string) => !!p.resume && !!await yes(git('rev-parse', '--verify', '--quiet', at))
      if (began && await yes(git('status', '--porcelain'))) await git(...me, 'stash', 'push', '--include-untracked', '--quiet') // Half of a first try, set aside rather than built on
      if (await branch('refs/heads/kb/setup/company') || await branch('refs/remotes/origin/kb/setup/company')) await git('switch', 'kb/setup/company'); else await git('switch', '-c', 'kb/setup/company')
      kept = Number(await yes(git('rev-list', '--count', 'origin/main..HEAD'))) > 0; if (kept) return
      const first = starterFile(this.settings().path); if (first) writeFileSync(join(folder, first.path), first.text) // The next line puts the company's own names in it
      await found(folder, { name: p.company, repo, github: login, founder: p.founder, second: p.second, owner: owns(this.settings().path) })
      const more = await p.add?.(); if (more) { mkdirSync(dirname(join(folder, more.path)), { recursive: true }); writeFileSync(join(folder, more.path), more.text) }
    })
    await this.step('checks', 'Turning on the safety checks', async () => { const wrong = await checkFolder(folder, folder); if (wrong.length) { console.error(wrong.join('\n')); throw new Error('The starter files did not pass the checks. Nothing was sent.') } })
    let guarded = true
    await this.step('save', 'Saving the first version', async () => {
      if (!kept) await git('add', '-A')
      if (!kept) await git(...me, 'commit', '--quiet', '-m', `Set up the ${p.company} Knowledge Base`, '-m', 'Why: first version, made from the template in the desktop app. Source: setup. Downstream: none.')
      await git('push', '--quiet', '-u', 'origin', 'HEAD')
      const url = before?.url ?? (await gh('pr', 'create', '--base', 'main', '--head', 'kb/setup/company', '--title', `Set up the ${p.company} Knowledge Base`, '--body', `First version, made during setup by ${p.founder}.`)).trim().split('\n').pop()!
      try {
        await gh('repo', 'edit', repo, '--enable-auto-merge', '--enable-squash-merge', '--delete-branch-on-merge')
        await this.protect(repo)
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
    // For one that was there already, who can read it was not chosen here, so the app still asks
    this.update({ publicFor: p.isPublic && !p.repo ? repo : '' })
  }
  /** The starter files only ever go into a repository that holds nothing at all. */
  private async bare(repo: string) {
    const r = JSON.parse(await run('gh', ['repo', 'view', repo, '--json', 'isEmpty'], { timeout: 20_000 })) as { isEmpty?: boolean }
    if (r.isEmpty !== true) throw new Error('That repository is not empty any more. Go back and look it up again.')
  }

  /** Changes who can read it, at a person's click. GitHub drops its own protection from a private one on a free plan, so the app remembers it and puts it back. */
  async show(repo: string, isPublic: boolean): Promise<void> {
    const guarded = () => run('gh', ['api', `repos/${repo}/branches/main/protection`, '--jq', '.required_status_checks.contexts | sort | join(",")'], { timeout: 20_000 }).then((t) => t.trim() === [...RULES.required_status_checks.contexts].sort().join(','), () => false)
    const before = !isPublic && await guarded()
    try { await run('gh', ['repo', 'edit', repo, '--visibility', isPublic ? 'public' : 'private', '--accept-visibility-change-consequences'], { timeout: 60_000 }) } catch (e) {
      if (/403|404|not found|admin|permission|not allowed|disabled|must have/i.test((e as Error).message)) throw new Error('Only an owner or admin of the Knowledge Base on GitHub can change who reads it. Ask them to do it in their app.')
      throw e
    }
    if (before && !(await guarded())) this.update({ guardFor: repo })
    if (isPublic && this.settings().guardFor === repo) { await this.protect(repo).then(() => run('gh', ['repo', 'edit', repo, '--enable-auto-merge'])).catch(() => {}); this.update({ guardFor: '' }) }
  }
  private async protect(repo: string) {
    const { rmSync } = await import('node:fs')
    const file = join(kbHome(), `.protection-${process.pid}.json`)
    writeFileSync(file, JSON.stringify(RULES))
    try { await run('gh', ['api', '-X', 'PUT', `repos/${repo}/branches/main/protection`, '--input', file]) } finally { rmSync(file, { force: true }) }
  }
}
export { CommandError }
