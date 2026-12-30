import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

// The one-line commands for a Mac, run for real in a made-up home folder. GitHub's Windows computers run theirs in scripts/commands.ps1.
const MAC = process.platform === 'darwin', install = readFileSync('scripts/install.sh', 'utf8')
let top: string
const put = (at: string, body = 'x') => { mkdirSync(join(at, '..'), { recursive: true }); writeFileSync(at, body, { mode: 0o755 }) }
const app = (at: string, what: string) => { put(join(at, 'Contents/MacOS/Knowledge Base'), `#!/bin/sh\necho ${what}\n`); put(join(at, 'Contents/Info.plist'), `<?xml version="1.0"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>com.papercamel.knowledgebase</string><key>CFBundleExecutable</key><string>Knowledge Base</string><key>CFBundlePackageType</key><string>APPL</string></dict></plist>`) }
/** The script exactly as people get it, except for where it looks and where it puts things. */
const run = (changes: [string, string][], home = join(top, 'home')) => { let t = install; for (const [a, b] of [["to='/Applications'", `to='${join(home, 'Applications')}'`], ['open "$app"', ':'], ...changes] as [string, string][]) { expect(t.split(a).length, a).toBe(2); t = t.replace(a, () => b) } const r = spawnSync('/bin/sh', [], { input: t, encoding: 'utf8', env: { HOME: home, PATH: '/usr/bin:/bin:/usr/sbin:/sbin', TMPDIR: join(top, 'tmp') } }); return { code: r.status, said: r.stdout + r.stderr } }

describe.skipIf(!MAC)('the install command on a Mac', () => {
  let local: [string, string][]
  beforeAll(() => {
    top = realpathSync(mkdtempSync(join(tmpdir(), 'commands '))); for (const d of ['home/Applications', 'tmp', 'made']) mkdirSync(join(top, d), { recursive: true })
    app(join(top, 'made/Knowledge Base.app'), 'new'); execFileSync('codesign', ['--force', '--sign', '-', join(top, 'made/Knowledge Base.app')], { stdio: 'pipe' })
    const kind = process.arch === 'arm64' ? 'arm64' : 'x64', dmg = `Knowledge-Base-1.0.0-beta.2-${kind}.dmg`; mkdirSync(join(top, 'feed')); execFileSync('hdiutil', ['create', '-quiet', '-fs', 'HFS+', '-volname', 'Knowledge Base', '-srcfolder', join(top, 'made'), join(top, 'feed', dmg)])
    const at = (name: string) => ({ name, browser_download_url: `file://${encodeURI(join(top, 'feed', name))}` })
    writeFileSync(join(top, 'feed/list.json'), JSON.stringify([{ draft: true, assets: [at(`Knowledge-Base-9.9.9-${kind}.dmg`)] }, { draft: false, assets: [{ name: `Knowledge-Base-3.0.0-${kind}.dmg`, browser_download_url: 'https://elsewhere.example/x.dmg' }, at('Knowledge-Base-1.0.0-beta.2-other.dmg'), at(dmg)] }]))
    local = [["FEED='https://api.github.com/repos/blue-souk-coder/test-company-A-app/releases?per_page=20'", `FEED='file://${encodeURI(join(top, 'feed/list.json'))}'`], ["FROM='https://github.com/blue-souk-coder/test-company-A-app/releases/download/'", `FROM='file://${encodeURI(join(top, 'feed'))}/'`]]
  })
  afterAll(() => rmSync(top, { recursive: true, force: true }))
  const here = () => readdirSync(join(top, 'home/Applications')), tidy = () => expect(readdirSync(join(top, 'tmp'))).toEqual([])

  it('does nothing before there is a signed version', () => { const r = run([["TEAM=''", "TEAM=''"]]); expect(r.code).toBe(1); expect(r.said).toContain('no signed version yet'); expect(here()).toEqual([]); tidy() })
  it('throws away a copy that somebody else signed, and leaves the one already here', () => {
    app(join(top, 'home/Applications/Knowledge Base.app'), 'before'); const r = run([...local, ["TEAM=''", "TEAM='ABCDE12345'"]]); expect(r.said).toContain('Downloading Knowledge-Base-1.0.0-beta.2'); expect(r.said).toContain('was not signed by us'); expect(r.code).toBe(1)
    expect(here()).toEqual(['Knowledge Base.app']); expect(readFileSync(join(top, 'home/Applications/Knowledge Base.app/Contents/MacOS/Knowledge Base'), 'utf8')).toContain('before'); tidy()
  })
  it('refuses when there is no internet, and when nothing fits this Mac', () => {
    const team: [string, string] = ["TEAM=''", "TEAM='ABCDE12345'"]; expect(run([[local[0]![0], `FEED='file://${encodeURI(join(top, 'nothing.json'))}'`], team]).said).toContain('could not be reached')
    expect(run([local[0]!, [local[1]![0], "FROM='https://nowhere.example/'"], team]).said).toContain('No finished version was found'); tidy()
  })
  it('puts a good one in place of the one before', () => {
    // Signing needs an Apple account, so here the two checks are taken as passed. The rest is as it is
    const r = run([...local, ["TEAM=''", "TEAM='ABCDE12345'"], ['codesign --verify', 'true --verify'], ['spctl --assess', 'true --assess']]); expect(r.said).toContain('Opening it now'); expect(r.code).toBe(0); expect(here()).toEqual(['Knowledge Base.app']); expect(readFileSync(join(top, 'home/Applications/Knowledge Base.app/Contents/MacOS/Knowledge Base'), 'utf8')).toContain('new'); tidy()
  })
  it('does nothing when the download of the command itself is cut off', () => { for (const part of [0.3, 0.6, 0.9, 0.995]) { const r = spawnSync('/bin/sh', [], { input: install.slice(0, Math.floor(install.length * part)), encoding: 'utf8', env: { HOME: top, PATH: '/usr/bin:/bin' } }); expect(r.stdout).toBe('') } })
})

describe.skipIf(!MAC)('the uninstall command on a Mac', () => {
  const setup = () => {
    const home = realpathSync(mkdtempSync(join(tmpdir(), 'leaving '))), a = join(home, 'Applications/Knowledge Base.app'), data = join(home, 'Library/Application Support/Knowledge Base'), decoys = [join(home, 'kb/fernhill/README.md'), join(home, 'Library/Application Support/Knowledge Base Beta/settings.json'), join(home, 'Library/Application Support/Other/settings.json'), join(home, 'Applications/Other.app/x'), join(home, 'Documents/chats/a.json')]
    app(a, 'x'); put(join(a, 'Contents/Resources/uninstall.sh'), readFileSync('resources/uninstall.sh', 'utf8')); put(join(data, 'settings.json'), '{}'); put(join(data, 'chats/a.json')); put(join(data, 'chat-key.enc')); put(join(data, 'team.json'), '{"waiting":[{"id":"1"},{"id":"2"}]}'); for (const d of decoys) put(d, 'keep')
    const go = (input: string) => spawnSync('/bin/sh', [join(a, 'Contents/Resources/uninstall.sh')], { input, encoding: 'utf8', env: { HOME: home, PATH: '/usr/bin:/bin' } }).stdout
    return { home, a, data, go, trash: () => (existsSync(join(home, '.Trash')) ? readdirSync(join(home, '.Trash')).sort() : []), done: () => { for (const d of decoys) expect(readFileSync(d, 'utf8')).toBe('keep'); rmSync(home, { recursive: true, force: true }) } }
  }
  it('asks before each part, and keeps what it is not told to remove', () => {
    const t = setup(); expect(t.go('\n')).toContain('Nothing was removed'); expect(t.go('')).toContain('Nothing was removed'); expect(existsSync(t.a)).toBe(true)
    const said = t.go('yes\n\n'); for (const w of ['1 chats', '2 team messages not sent', 'private messages', 'They were kept']) expect(said).toContain(w); expect(existsSync(t.a)).toBe(false); expect(existsSync(join(t.data, 'settings.json'))).toBe(true); expect(t.trash()).toEqual(['Knowledge Base.app']); t.done()
  })
  it('puts what it kept in the Trash only for the whole word', () => { const t = setup(); t.go('yes\nremove\n'); expect(existsSync(t.data)).toBe(false); expect(t.trash()).toEqual(['Knowledge Base data', 'Knowledge Base.app']); t.done() })
})

it('names the same app, repository and folder everywhere', () => {
  const win = readFileSync('scripts/install.ps1', 'utf8'), builder = readFileSync('electron-builder.yml', 'utf8'), release = readFileSync('electron-builder.release.yml', 'utf8'), { name } = JSON.parse(readFileSync('package.json', 'utf8')) as { name: string }
  expect(install).toContain(/^appId: (.+)$/m.exec(builder)![1]!); expect(win).toContain(`Programs\\${name}\\Knowledge Base.exe`); for (const t of [install, win]) { expect(t).toContain(`repos/${/owner: ([\w-]+)/.exec(release)![1]}/${/repo: ([\w-]+)/.exec(release)![1]}/releases`); expect(t).toContain('releases/download/') }
  expect(builder).toMatch(/^artifactName: .*unsigned-test/m); expect(release).not.toMatch(/^artifactName:.*unsigned/m)
})
