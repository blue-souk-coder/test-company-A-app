import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { BEHIND, Proposals } from '../src/main/kb/proposals'
import { weave } from '../src/main/kb/weave'
import { makeWorld } from './world'

const text = (a: string, b: string) => `# Cash\n\n${a}\n\nOne.\n\nTwo.\n\nThree.\n\nFour.\n\n${b}\n`
it('joins what fits by itself, and brings back only the places that do not', async () => {
  expect(await weave(text('Old', 'Old'), text('New', 'Old'), text('Old', 'Mine'))).toEqual([text('New', 'Mine')])
  const parts = await weave(text('Old', 'Old'), text('Theirs', 'Old'), text('Mine', 'Mine too')); expect(parts.filter((x) => typeof x !== 'string')).toEqual([{ was: 'Old\n', now: 'Theirs\n', mine: 'Mine\n' }]); expect(parts.at(-1)).toContain('Mine too')
})
it('takes lines that look like marks for what they are, and a Windows file as it is', async () => {
  const rule = `Title\n${'='.repeat(7)}\n\n<<<<<<< not a mark\n`; expect(await weave(rule, `${rule}\nA\n`, rule)).toEqual([`${rule}\nA\n`])
  expect(await weave('a\r\nb\r\n', 'a\r\nb\r\nc\r\n', 'a\r\nb\r\n')).toEqual(['a\nb\nc\n']); expect(await weave('', 'x\n', 'y\n')).toEqual([{ was: '', now: 'x\n', mine: 'y\n' }])
})
it('lets a draft that got stuck in an earlier version be brought up to date', () => {
  const w = makeWorld(); try {
    mkdirSync(w.data, { recursive: true }); const p = { id: 'a1', status: 'stuck', note: 'Someone else changed the same file. Have Sunday draft this again from the latest version.', files: [], hash: 'h', problems: [] }
    writeFileSync(join(w.data, 'proposals.json'), JSON.stringify([p])); const all = new Proposals(w.data, () => w.home, () => 'cl', () => {}); expect(all.get('a1')).toMatchObject({ behind: true, note: BEHIND, hash: 'h' }); expect(JSON.parse(readFileSync(join(w.data, 'proposals.json'), 'utf8'))).toHaveLength(1)
  } finally { w.done() }
})
