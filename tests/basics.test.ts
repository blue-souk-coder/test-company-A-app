import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { safePath, writablePath, isRules, inScope } from '../src/main/kb/paths'
import { warnings } from '../src/main/kb/pages'
import { isNear } from '../src/main/phone'
import { isDue } from '../src/main/schedule'
import { parseRepo } from '../src/main/setup'
import { newKey, seal, toBytes, toText, unseal } from '../src/shared/seal'

describe('paths', () => {
  const root = mkdtempSync(join(tmpdir(), 'paths-')), out = mkdtempSync(join(tmpdir(), 'out-'))
  mkdirSync(join(root, 'operations')); mkdirSync(join(root, 'restricted')); writeFileSync(join(out, 'secret.md'), 'x'); symlinkSync(out, join(root, 'operations/link'))
  it.each(['../x.md', '/etc/passwd', 'operations/../../x.md', 'operations/link/secret.md', 'operations/link/new.md', '.git/config', '.GIT/hooks/x.md', '.githooks/x.md', 'restricted/pay.md', 'Restricted/pay.md', 'node_modules/a.md', '', 'a\0b'])('refuses to read %j', (p) => { expect(() => safePath(root, p)).toThrow() })
  it.each(['docs/scripts/validate_frontmatter.py', 'docs/scripts/x.md', '.github/x.md', '.markdownlint-cli2.jsonc', 'operations/.markdownlint-cli2.mjs', '.claude/settings.json', 'package.json'])('refuses to write %j', (p) => { expect(() => writablePath(root, p)).toThrow() })
  it('allows a page', () => { expect(writablePath(root, 'operations/new/a.md').rel).toBe('operations/new/a.md') })
  it('knows the rules files', () => { expect(['AGENTS.md', 'agents.md', '.claude/workspaces/a.md', 'governance/policies/x.md', 'operations/a.md'].map(isRules)).toEqual([true, true, true, true, false]) })
  it('keeps a workspace to its folders', () => { expect([inScope('finance/a.md', ['finance/']), inScope('people/a.md', ['finance/']), inScope('docs/glossary.md', ['finance/']), inScope('AGENTS.md', ['finance/'])]).toEqual([true, false, true, true]) })
})
describe('small things', () => {
  it('reads GitHub links however people paste them', () => {
    for (const l of ['https://github.com/acme/kb', 'github.com/acme/kb/', 'https://github.com/acme/kb.git', 'git@github.com:acme/kb.git', 'acme/kb', ' https://www.github.com/acme/kb/tree/main ']) expect(parseRepo(l)).toBe('acme/kb')
    for (const l of ['hello', 'https://example.com/acme/kb', '--upload-pack=x/y', 'acme/..']) expect(parseRepo(l)).toBeNull()
  })
  it('flags old and replaced pages', () => { expect(warnings({ status: 'superseded', superseded_by: 'tca-b', next_review: '2026-01-01' }, '2026-12-21')).toHaveLength(2) })
  it('runs recurring work at the right time', () => {
    const base = { name: 'x', at: '09:00', enabled: true, ask: 'x' }
    const fri = new Date(2026, 11, 25, 9, 0), feb = new Date(2027, 1, 28, 9, 0)
    expect(isDue({ ...base, every: 'weekly', on_day: 'friday' }, fri)).toBe(true)
    expect(isDue({ ...base, every: 'weekly', on_day: 'monday' }, fri)).toBe(false)
    expect(isDue({ ...base, every: 'monthly', on_day: '31' }, feb)).toBe(true)
    expect(isDue({ ...base, every: 'weekday' }, feb)).toBe(false)
    expect(isDue({ ...base, every: 'day', enabled: false }, fri)).toBe(false)
  })
  it('only lets nearby devices in', () => { expect(['192.168.1.9', '::ffff:10.0.0.2', '172.20.1.1', '100.90.1.1', '127.0.0.1'].every(isNear)).toBe(true); expect(['8.8.8.8', '172.32.0.1', '100.128.0.1', '', '1.2.3'].some(isNear)).toBe(false) })
  it('seals messages', () => {
    const k = newKey(), box = seal({ a: 'é' }, k)
    expect(unseal(box, toBytes(toText(k)))).toEqual({ a: 'é' }); expect(unseal(box, newKey())).toBeNull()
    box[30]! ^= 1; expect(unseal(box, k)).toBeNull()
  })
})
