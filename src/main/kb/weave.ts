import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { CommandError, run } from '../exec'

/** One place in a file that two people, or two drafts, changed in different ways. */
export type Clash = { was: string; now: string; mine: string }
const MARK = 60, line = (c: string) => c.repeat(MARK)

/** Puts a draft on top of what was saved meanwhile. Everything that fits is joined, and what does not comes back as places to settle. */
export async function weave(was: string, now: string, mine: string): Promise<(string | Clash)[]> {
  const dir = mkdtempSync(join(tmpdir(), 'kb-')), lf = (t: string) => t.replace(/\r\n/g, '\n'), at = (n: string, t: string) => { const f = join(dir, n); writeFileSync(f, lf(t)); return f }
  try {
    const out = at('mine', mine)
    // It answers with how many places did not fit, which is not a failure
    await run('git', ['merge-file', '--quiet', '--diff3', `--marker-size=${MARK}`, out, at('was', was), at('now', now)], { cwd: dir, plain: true }).catch((e) => { if (!(e instanceof CommandError) || e.code === null || e.code > 127) throw e })
    const parts: (string | Clash)[] = []; let text = '', clash: Clash | null = null, side: keyof Clash = 'mine'
    for (const l of readFileSync(out, 'utf8').split(/(?<=\n)/)) {
      if (l.startsWith(`${line('<')} `)) { if (text) parts.push(text); text = ''; clash = { was: '', now: '', mine: '' }; side = 'mine' }
      else if (clash && l.startsWith(`${line('|')} `)) side = 'was'
      else if (clash && l.trimEnd() === line('=')) side = 'now'
      else if (clash && l.startsWith(`${line('>')} `)) { parts.push(clash); clash = null }
      else if (clash) clash[side] += l
      else text += l
    }
    if (text) parts.push(text)
    return parts
  } finally { rmSync(dir, { recursive: true, force: true }) }
}
