import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { Proposals } from '../src/main/kb/proposals'
import { rulebook } from '../src/main/kb/agents'
import { loadChief } from '../src/main/kb/repo'
import { syncNow } from '../src/main/kb/refresh'
import { crewHere, loadSpecialist } from '../src/main/kb/specialists'
import { Setup } from '../src/main/setup'
import type { Settings, StepLine } from '../src/shared/types'
import { git, makeWorld, PAGE } from './world'

/** A Knowledge Base somebody made by hand, before this app: its own rulebook and checker, helpers under its own first letters, and none of the app's scripts. */
const CHECK = `import pathlib, sys
import yaml, jsonschema
ROOT = pathlib.Path(__file__).resolve().parents[2]
bad = [p for p in ROOT.rglob("*.md") if p.name != "README.md" and ".claude" not in p.parts and p.name != "AGENTS.md" and not p.read_text().startswith("---")]
for p in bad: print(f"{p.relative_to(ROOT)}: missing settings")
sys.exit(1 if bad else 0)
`
let w: ReturnType<typeof makeWorld>
beforeAll(() => {
  w = makeWorld(); const at = join(w.dir, 'byhand'); git(w.dir, 'clone', '--quiet', w.origin, at)
  for (const f of readdirSync(at)) if (f !== '.git') rmSync(join(at, f), { recursive: true, force: true })
  for (const f of ['.claude', '.githooks', '.github']) rmSync(join(at, f), { recursive: true, force: true })
  for (const d of ['.claude/agents', 'docs/scripts', 'operations']) mkdirSync(join(at, d), { recursive: true })
  writeFileSync(join(at, 'AGENTS.md'), '# Rules\n\nFiles live in operations.\n'); writeFileSync(join(at, 'README.md'), '# Birch Heating Knowledge Base\n\nHello.\n')
  writeFileSync(join(at, '.markdownlint.json'), '{ "default": true, "MD025": false }\n')
  writeFileSync(join(at, 'docs/scripts/validate_frontmatter.py'), CHECK); writeFileSync(join(at, 'operations/vans.md'), PAGE('vans', 'Vans', 'We have two.'))
  writeFileSync(join(at, '.claude/agents/bh-kb-curator.md'), '---\nname: bh-kb-curator\ntools: Read, Grep\n---\n\nFile things the Birch way.\n')
  git(at, 'add', '-A'); git(at, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '--quiet', '--no-verify', '-m', 'By hand'); git(at, 'push', '--quiet', 'origin', 'HEAD:main')
})
afterAll(() => w.done())

it('opens a Knowledge Base that was made without the app, and changes nothing in it', async () => {
  const lines = new Map<string, StepLine>(), settings = { github: '' } as Settings
  const setup = new Setup((e) => { if (e.type === 'step') lines.set(e.line.id, e.line) }, () => settings, (p) => void Object.assign(settings, p))
  const folder = join(w.home, 'birch'); git(w.dir, 'clone', '--quiet', w.origin, folder)
  await setup.connect('birch-heating/birch')
  expect([...lines.values()].filter((l) => l.state === 'failed')).toEqual([])
  expect(settings).toMatchObject({ repo: 'birch-heating/birch', folder, company: 'Birch Heating' })
  expect(git(folder, 'status', '--porcelain', '--ignored')).toBe('')
  // Its own helpers come first. The app fills in only what is missing.
  expect(loadChief(folder).prompt).toContain('AGENTS.md'); expect(loadChief(folder).tools.has('propose_change')).toBe(true)
  expect(loadSpecialist(folder, 'kb-curator').prompt).toContain('the Birch way'); expect(crewHere(folder).every((c) => c.ready)).toBe(true); expect(loadSpecialist(folder, 'kb-voice-check').prompt).toContain('Voice checker')

  w.colleague('operations/tools.md', PAGE('tools', 'Tools', 'One ladder.'), 'Tools'); await syncNow(folder)
  expect(existsSync(join(folder, 'operations/tools.md'))).toBe(true)
  writeFileSync(join(folder, 'operations/vans.md'), 'half finished'); w.colleague('operations/keys.md', PAGE('keys', 'Keys', 'On the hook.'), 'Keys')
  expect((await syncNow(folder)).behind).toBe(1); expect(readFileSync(join(folder, 'operations/vans.md'), 'utf8')).toBe('half finished'); git(folder, 'checkout', '--quiet', 'operations/vans.md')

  // Its own checker is never run here. What any checker would say is said, about the draft and not the copy beside it.
  const drafts = new Proposals(w.data, () => folder, () => 'AS', () => {}), ask = (content: string) => drafts.draft({ title: 'Add hours', summary: 'Opening hours.', files: [{ path: 'operations/hours.md', content }] }, null, null)
  expect((await ask('# Hours\n\nNine to five.\n')).problems.join()).toContain('operations/hours.md: no frontmatter')
  expect((await ask(PAGE('hours', 'Hours', 'Nine to five.'))).problems).toEqual([])
}, 180_000)

it('works by the plain rulebook in the app until a repository has its own', () => { expect(loadChief(w.dir).prompt).toContain('AGENTS.md'); expect(rulebook(w.dir)).toContain('It may not save, merge') })
