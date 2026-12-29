// Writes native/licenses.txt: every program and library that travels inside the app, with the license it comes under. It stops when one has none.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const root = join(import.meta.dirname, '..'), read = (...p) => readFileSync(join(root, ...p), 'utf8').replace(/\r/g, '').trim()
const PROGRAMS = [
  ['Git 2.56.1', 'https://github.com/git/git/tree/v2.56.1', 'git.txt', 'GNU General Public License, version 2. It runs as a program of its own, unchanged. The complete source is at the address above, and the way it was built is at https://github.com/desktop/dugite-native/tree/v2.56.1-1'],
  ['Git LFS', 'https://github.com/git-lfs/git-lfs', 'git-lfs.txt', 'MIT License. It runs as a program of its own, unchanged.'],
  ['GitHub CLI 2.108.0', 'https://github.com/cli/cli/tree/v2.108.0', 'github-cli.txt', 'MIT License. It runs as a program of its own, unchanged.']
].map(([name, url, file, note]) => ({ name, url, note, text: read('resources/licenses', file) }))
// Two are only needed while building, and yet part of them ends up in the app
const lock = JSON.parse(read('package-lock.json')).packages, KEPT = ['node_modules/lucide-react', 'node_modules/electron'], NONE = []
const libraries = Object.entries(lock).filter(([at, p]) => at && (!p.dev || KEPT.includes(at)) && !p.optional && !/@types\//.test(at) && existsSync(join(root, at))).map(([at, p]) => {
  const file = readdirSync(join(root, at)).find((f) => /^(licen[cs]e|copying)/i.test(f)), pkg = JSON.parse(read(at, 'package.json')), kind = p.license ?? (typeof pkg.license === 'string' ? pkg.license : pkg.license?.type) ?? ''
  if (!file && !kind) NONE.push(at)
  return { name: `${pkg.name} ${pkg.version}`, url: (typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url ?? pkg.homepage ?? '').replace(/^git\+/, '').replace(/\.git$/, ''), note: kind, text: file ? read(at, file) : `${kind} License. ${pkg.author?.name ?? pkg.author ?? ''}`.trim() }
})
if (NONE.length) throw new Error(`No license was found for ${NONE.join(', ')}`)
const all = [...PROGRAMS, ...[...new Map(libraries.map((l) => [l.name, l])).values()].sort((a, b) => a.name.localeCompare(b.name))]
mkdirSync(join(root, 'native'), { recursive: true })
writeFileSync(join(root, 'native/licenses.txt'), `What travels inside this app, and the license each part comes under.\n\n${all.map((a) => a.name).join('\n')}\n\nThe browser engine lists its own parts in LICENSES.chromium.html, beside this file.\n${all.map((a) => `\n\n${'='.repeat(80)}\n${a.name}\n${a.url}\n${a.note}\n\n${a.text}\n`).join('')}`)
console.log(`${all.length} licenses written`)
