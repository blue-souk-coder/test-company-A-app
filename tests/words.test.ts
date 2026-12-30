import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Document, Packer, Paragraph, Table, TableCell, TableRow, TextRun } from 'docx'
import { strToU8, zipSync } from 'fflate'
import { expect, it } from 'vitest'
import { rtf, wordsIn } from '../src/main/kb/words'

const read = (n: string) => readFileSync(join(import.meta.dirname, 'fixtures/words', n))
it('reads a Word file, with its tables and accents', async () => {
  const cell = (t: string) => new TableCell({ children: [new Paragraph(t)] })
  const b = await Packer.toBuffer(new Document({ sections: [{ children: [new Paragraph({ children: [new TextRun('Returns are accepted '), new TextRun({ text: 'for 45 days', bold: true }), new TextRun(' & no longer.')] }), new Table({ rows: [new TableRow({ children: [cell('Caf\u00e9'), cell('12')] })] }), new Paragraph('The end')] }] }))
  const t = await wordsIn('.docx', b); expect(t).toContain('Returns are accepted for 45 days & no longer.\n'); expect(t).toMatch(/Caf\u00e9\t12/); expect(t.trim().endsWith('The end')).toBe(true)
})
it('leaves out what was deleted while changes were tracked', async () => {
  const x = '<w:document><w:body><w:p><w:r><w:t>We ship on </w:t></w:r><w:del><w:r><w:delText>Monday</w:delText></w:r></w:del><w:ins><w:r><w:t>Tuesday</w:t></w:r></w:ins></w:p></w:body></w:document>'
  expect((await wordsIn('.docx', zipSync({ 'word/document.xml': strToU8(x) }))).trim()).toBe('We ship on Tuesday')
})
it('reads rich text, OpenDocument, older Word and PDF files', async () => {
  expect(rtf(String.raw`{\rtf1\ansi\ansicpg1252{\fonttbl{\f0 Arial;}}{\*\generator Riched20;}\f0 Caf\'e9 \u8364?20\par \b Two\b0  lines\{x\}\par}`)).toBe('Caf\u00e9 \u20ac20\nTwo lines{x}\n')
  expect((await wordsIn('.odt', zipSync({ 'content.xml': strToU8('<office:document-content><office:automatic-styles><style:style/>no</office:automatic-styles><office:body><text:h>Hours</text:h><text:p>Nine<text:s/>to<text:tab/>five &amp; later</text:p></office:body></office:document-content>') }))).trim()).toBe('Hours\nNine to\tfive & later')
  for (const f of ['returns.doc', 'returns.pdf', 'returns.rtf']) { const t = await wordsIn(f.slice(f.lastIndexOf('.')), read(f)); expect(t, f).toContain('Returns are accepted for 45 days.'); expect(t, f).toMatch(/Jos\u00e9 N\u00fa\u00f1ez/) }
  expect(await wordsIn('.doc', read('returns.rtf'))).toContain('45 days') // Called one thing, and really another
})
it('says so when a file is damaged, and never hangs', async () => {
  for (const [k, b] of [['.pdf', 'not a pdf'], ['.docx', 'PK\u0003\u0004 broken'], ['.doc', 'plain words'], ['.odt', '']] as const) await expect(wordsIn(k, Buffer.from(b, 'latin1')), k).rejects.toThrow()
  expect(rtf('{\\rtf1 }}}}} left {{{ open')).toContain('left')
})
it.runIf(process.platform === 'darwin')('finds the same words as the readers a Mac comes with', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'words-')), squash = (t: string) => t.normalize('NFC').replace(/\s+/g, ' ').trim()
  try {
    writeFileSync(join(dir, 'a.txt'), '\ufeffPrices \u201crise\u201d in 2027 \u2014 by 4%.\n\nAsk Jos\u00e9 N\u00fa\u00f1ez, or \u5f20\u4f1f.\nThe end.\n')
    for (const k of ['docx', 'doc', 'rtf', 'odt']) { const at = join(dir, `a.${k}`); execFileSync('textutil', ['-convert', k, '-inputencoding', 'UTF-8', '-output', at, join(dir, 'a.txt')]); expect(squash(await wordsIn(`.${k}`, readFileSync(at))), k).toBe(squash(execFileSync('textutil', ['-convert', 'txt', '-stdout', at], { encoding: 'utf8' }))) }
  } finally { rmSync(dir, { recursive: true, force: true }) }
})
