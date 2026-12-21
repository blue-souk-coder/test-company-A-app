import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { bringAlong } from '../src/main/moved'

it('brings settings and chats to the new name once, and never the old key', () => {
  const dir = mkdtempSync(join(tmpdir(), 'moved-')), from = join(dir, 'old'), to = join(dir, 'new')
  try {
    expect(bringAlong(from, to)).toBe(false)
    mkdirSync(join(from, 'chats'), { recursive: true }); writeFileSync(join(from, 'settings.json'), 'first'); writeFileSync(join(from, 'chats', 'a.json'), 'chat'); writeFileSync(join(from, 'claude.enc'), 'sealed')
    expect(bringAlong(from, to)).toBe(true); expect(readFileSync(join(to, 'chats', 'a.json'), 'utf8')).toBe('chat'); expect(existsSync(join(to, 'claude.enc'))).toBe(false)
    writeFileSync(join(to, 'settings.json'), 'changed'); expect(bringAlong(from, to)).toBe(false); expect(readFileSync(join(to, 'settings.json'), 'utf8')).toBe('changed'); expect(readFileSync(join(from, 'settings.json'), 'utf8')).toBe('first')
  } finally { rmSync(dir, { recursive: true }) }
})
