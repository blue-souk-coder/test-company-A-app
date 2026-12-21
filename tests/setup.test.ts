import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { Setup } from '../src/main/setup'
import type { Settings, StepLine } from '../src/shared/types'
import { git, makeWorld } from './world'

let w: ReturnType<typeof makeWorld>
beforeAll(() => { w = makeWorld() })
afterAll(() => w.done())

it('stands up a new company in one go', async () => {
  const lines = new Map<string, StepLine>(), settings = { github: '' } as Settings
  const setup = new Setup((e) => { if (e.type === 'step') lines.set(e.line.id, e.line) }, () => settings, (p) => void Object.assign(settings, p))
  await setup.create({ company: 'Harbor & Pine', repoName: 'harbor-pine-knowledge-base', founder: 'Casey Lane', second: 'Robin Vale', isPublic: false })
  const folder = join(w.home, 'harbor-pine-knowledge-base')
  expect([...lines.values()].map((l) => l.state).every((s) => s === 'done')).toBe(true)
  expect(settings).toMatchObject({ repo: 'test-user/harbor-pine-knowledge-base', folder, company: 'Harbor & Pine' })
  expect(git(folder, 'branch', '--show-current')).toBe('main')
  expect(existsSync(join(folder, '.claude/agents/kb-chief-of-staff.md'))).toBe(true)
  expect(readFileSync(join(folder, 'AGENTS.md'), 'utf8')).toContain('Harbor & Pine')
  const calls = readFileSync(w.log(), 'utf8')
  expect(calls).toContain('"--private"'); expect(calls).toContain('/branches/main/protection')
  await expect(setup.create({ company: 'Harbor', repoName: 'harbor-pine-knowledge-base', founder: 'Casey Lane', isPublic: false })).rejects.toThrow(/already a folder/)
}, 120_000)
