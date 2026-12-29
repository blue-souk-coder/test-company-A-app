// Fetches the programs that travel inside the app: Git, Git LFS and GitHub's own command. Every download is a fixed version, and is refused unless its fingerprint matches.
// node scripts/tools.mjs [mac|win] [arm64|x64]   With nothing said, it is for this computer.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const GIT = 'https://github.com/desktop/dugite-native/releases/download/v2.56.1-1/dugite-native-v2.56.1-43cd244-', GH = 'https://github.com/cli/cli/releases/download/v2.108.0/gh_2.108.0_'
const FILES = {
  'mac-arm64': [`${GIT}macOS-arm64.tar.gz`, '50d3cc0c2370304a137f52083912607b458fd05b2e1fed323379a8d264b5582a', `${GH}macOS_arm64.zip`, '1d64e18a3b08c9c22109179b4c7e71efee59851afdcf36a67f0dbedbb77dc509'],
  'mac-x64': [`${GIT}macOS-x64.tar.gz`, '4522e2bdcc52c8f205f5fe561d337a24fa0a16d190ac47eb85fcc09a5fdb9da4', `${GH}macOS_amd64.zip`, '6cbee34b495083414c5d24539741b1cd0628ac96f8ee1007ca205f1a4a3f50c4'],
  'win-arm64': [`${GIT}windows-arm64.tar.gz`, '81ca7b488dd09fa1a6d034130ed567f9ab59f3bfbf3006a0f383f43d37641a09', `${GH}windows_arm64.zip`, 'b5c83ab9c836e89ebbe779902495565903b9eddf98688c7bf4af8898693c087e'],
  'win-x64': [`${GIT}windows-x64.tar.gz`, '1f5d4b9bea63233fdf76edd66b5b9555da12e5ca6769fc5bed2937a7d9bd4725', `${GH}windows_amd64.zip`, 'fbf16c540c4c167fd0b55da15e52cd62ee47a36bdb54e3092583699eff301ef7']
}
const root = join(import.meta.dirname, '..'), store = join(root, 'native/downloads')
export const target = (os = process.platform === 'win32' ? 'win' : 'mac', arch = process.arch) => `${os}-${arch}`

async function fetched(url, sum) {
  const at = join(store, url.split('/').pop()), right = (b) => createHash('sha256').update(b).digest('hex') === sum
  if (existsSync(at) && right(readFileSync(at))) return at
  const r = await fetch(url); if (!r.ok) throw new Error(`${url} answered ${r.status}`)
  const bytes = Buffer.from(await r.arrayBuffer()); if (!right(bytes)) throw new Error(`${url} is not the file it should be, so it was not used`)
  mkdirSync(store, { recursive: true }); writeFileSync(at, bytes); return at
}
const open = (file, to) => { mkdirSync(to, { recursive: true }); execFileSync(process.platform === 'win32' ? join(process.env.SystemRoot, 'System32/tar.exe') : '/usr/bin/tar', ['-xf', file, '-C', to]) }

export async function tools(name) {
  const f = FILES[name]; if (!f) throw new Error(`There is nothing for ${name}`)
  const out = join(root, 'native/tools', name), stamp = join(out, 'made-from.txt'), made = `${f.join('\n')}\n2\n`
  if (existsSync(stamp) && readFileSync(stamp, 'utf8') === made) return out
  const [git, gh] = await Promise.all([fetched(f[0], f[1]), fetched(f[2], f[3])]), raw = `${out}-raw`, next = `${out}-next`
  for (const d of [raw, next]) rmSync(d, { recursive: true, force: true })
  open(git, join(raw, 'git')); open(gh, join(raw, 'gh')); mkdirSync(join(next, 'git'), { recursive: true }); mkdirSync(join(next, 'gh'))
  if (name.startsWith('mac')) { // Only what the app uses. The sign-in window that comes with it would be a second one
    const core = 'git/libexec/git-core'; for (const p of ['git', 'git-remote-http', 'git-lfs']) cpSync(join(raw, core, p), join(next, core, p))
    cpSync(join(raw, core, 'git-remote-http'), join(next, core, 'git-remote-https'))
    cpSync(join(raw, 'gh', readdirSync(join(raw, 'gh'))[0], 'bin/gh'), join(next, 'gh/gh'))
  } else {
    const all = join(raw, 'git'), sub = existsSync(join(all, 'clangarm64')) ? 'clangarm64' : 'ucrt64', bin = join(all, sub, 'bin')
    // The bigger half is the sign-in window of another program and its drawing libraries
    for (const p of readdirSync(bin)) if (/^(git-credential|gcm|scalar|git-(http-push|http-fetch|daemon|imap-send|sh-i18n)|Avalonia|SkiaSharp|HarfBuzz|MicroCom|Microsoft|System|Atlassian|GitHub|GitLab|Tmds|mscor|netstandard|Newtonsoft|msalruntime|av_libglesv2|libSkiaSharp|libHarfBuzz)/i.test(p)) rmSync(join(bin, p), { recursive: true, force: true })
    for (const p of ['doc', 'share/doc']) rmSync(join(all, sub, p), { recursive: true, force: true })
    cpSync(all, join(next, 'git'), { recursive: true })
    const at = join(raw, 'gh'), exe = [join(at, 'bin/gh.exe'), ...readdirSync(at).map((d) => join(at, d, 'bin/gh.exe'))].find((p) => existsSync(p)); cpSync(exe, join(next, 'gh/gh.exe'))
  }
  writeFileSync(join(next, 'made-from.txt'), made); rmSync(raw, { recursive: true, force: true }); rmSync(out, { recursive: true, force: true }); renameSync(next, out); return out
}
if (process.argv[1] === import.meta.filename) console.log(await tools(target(process.argv[2], process.argv[3])))
