import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { Setup } from '../src/main/setup'
import { fromId, tidy, toId } from '../src/shared/orgid'
import type { Settings } from '../src/shared/types'
import { makeWorld } from './world'

const A = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', N = 1234567890, ID = 'FERN-14SC-0PJ6'
it('writes a number as an ID and reads it back', () => {
  expect(toId(N, 'Fern Goods')).toBe(ID); expect(fromId(ID)).toBe(N)
  for (const n of [1, 31, 32, 999, 4_000_000, 1_300_000_001, 32 ** 7 - 1]) expect(fromId(toId(n, 'Birch'))).toBe(n)
  expect(() => toId(32 ** 7, 'Birch')).toThrow(); expect(() => toId(0, 'Birch')).toThrow()
})
it('starts with a word people know', () => {
  for (const [name, word] of [['Fernhill Trading', 'FERNHILL'], ['The Birch Company', 'BIRCH'], ['Caf\u00e9 Lumi\u00e8re', 'CAFE'], ['3 & 4', 'KB'], ['', 'KB'], ['\u6771\u4eac', 'KB']] as const) expect(toId(N, name)).toBe(`${word}-14SC-0PJ6`)
})
it('forgives how it is typed', () => {
  for (const t of ['fern-14sc-0pj6', ' FERN 14SC 0PJ6 ', '14SC0PJ6', '14SC-0PJ6', 'FERN-I4SC-OPJ6', 'FERN\u201314SC\u20130PJ6', 'fern-l4sc-opj6']) expect(fromId(t), t).toBe(N)
  expect(tidy(' fern 14sc opj6 ')).toBe(ID); expect(tidy('14sc0pj6')).toBe('14SC-0PJ6')
  for (const t of ['', 'FERN', '14SC-0PJ', 'FERN-14SC-0PJU', 'acme/birch', 'https://github.com/acme/kb', '0000-0000']) expect(fromId(t), t).toBeNull()
})
it('catches every single wrong letter, and every two neighbors swapped', () => {
  for (const n of [N, 7, 987_654_321, 1_111_111_111]) {
    const s = toId(n, 'Birch').slice(-9).replace('-', '')
    for (let i = 0; i < 8; i++) for (const c of A) if (c !== s[i]) expect(fromId(s.slice(0, i) + c + s.slice(i + 1)), `${s} ${i} ${c}`).toBeNull()
    for (let i = 0; i < 7; i++) if (s[i] !== s[i + 1]) expect(fromId(s.slice(0, i) + s[i + 1] + s[i] + s.slice(i + 2)), `${s} swap ${i}`).toBeNull()
  }
})

let w: ReturnType<typeof makeWorld>; beforeEach(() => { w = makeWorld() }); afterEach(() => { w.done() })
it('finds the Knowledge Base an ID stands for, and is honest when GitHub will not open it', async () => {
  const s = new Setup(() => {}, () => ({ github: '' }) as Settings, () => {})
  expect(await s.idOf('acme/kb', 'Fern')).toBe(ID); expect(await s.checkId(ID)).toMatchObject({ ok: true, repo: 'acme/kb' })
  // The same words for a Knowledge Base that is not there and one this person was not let into, because GitHub does not say which
  const no = await s.checkId(toId(42, 'Birch')); expect(no).toMatchObject({ ok: false, repo: '' }); expect(no.message).toContain('has not let this account in yet'); expect(no.message).not.toMatch(/404|HTTP/)
  expect((await s.checkId('FERN-14SC-0PJ7')).message).toContain('not quite right')
})
it('asks for the sign-in when that is what is missing, and does not blame an invitation', async () => {
  const s = new Setup(() => {}, () => ({ github: '' }) as Settings, () => {})
  writeFileSync(join(w.dir, 'bin/gh'), `#!/usr/bin/env node\nconsole.error('To get started with GitHub CLI, please run:  gh auth login'); process.exit(4)\n`, { mode: 0o755 })
  for (const r of [await s.checkId(ID), await s.checkRepo('acme/kb')]) expect(r).toMatchObject({ ok: false, message: 'Sign in to GitHub first, then look again.' })
})
