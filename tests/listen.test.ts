import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { Listener } from '../src/main/listen'
import type { Heard } from '../src/shared/types'

// The part that listens is a Mac program. Windows gets one of its own later
let dir: string, heard: Heard[], instead: number, l: Listener
const helper = (body: string) => { writeFileSync(join(dir, 'listen'), `#!/usr/bin/env node\nconst say = (x) => console.log(JSON.stringify(x))\n${body}`, { mode: 0o755 }); l = new Listener({ path: join(dir, 'listen'), emit: (h) => heard.push(h), instead: () => { instead++ } }) }
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'tca-listen-')); heard = []; instead = 0 })
afterEach(() => { l.quit(); rmSync(dir, { recursive: true, force: true }) })
const UNTIL_STOPPED = `process.stdin.resume().on('end', () => { say({ text: 'We sell rugs.' }); say({ state: 'off' }); process.exit(0) })`

it.skipIf(process.platform === 'win32')('passes on words as they come, and lets the last ones settle after stop', async () => {
  helper(`say({ state: 'asking' }); say({ state: 'on' }); say({ level: 0.4 }); say({ text: 'We sell' }); ${UNTIL_STOPPED}`)
  await l.start(); await expect.poll(() => heard.some((h) => h.text === 'We sell')).toBe(true)
  l.stop(); await expect.poll(() => heard.at(-1)).toEqual({ state: 'off' })
  expect(heard.at(-2)).toEqual({ text: 'We sell rugs.' }); expect(heard.filter((h) => h.state === 'off')).toHaveLength(1); expect(instead).toBe(0)
})
it.skipIf(process.platform === 'win32')('says what to do when the Mac refuses the microphone', async () => {
  helper(`say({ state: 'off', why: 'denied' })`)
  await expect(l.start()).rejects.toThrow(/Privacy & Security, then Microphone/); expect(heard).toEqual([{ state: 'off' }]); expect(instead).toBe(0)
})
it.skipIf(process.platform === 'win32')('hands over to the Mac when it cannot listen by itself', async () => {
  helper(`say({ state: 'off', why: 'unsupported' })`); await l.start(); expect(instead).toBe(1)
  helper(`process.exit(3)`); await l.start(); expect(instead).toBe(2)
  l = new Listener({ path: join(dir, 'nothing'), emit: (h) => heard.push(h), instead: () => { instead++ } }); await l.start(); expect(instead).toBe(3); expect(heard.at(-1)).toEqual({ state: 'off' })
})
it.skipIf(process.platform === 'win32')('listens to one box at a time, and is silent once it has quit', async () => {
  helper(`say({ state: 'on' }); let n = 0; setInterval(() => say({ text: process.pid + ' ' + ++n }), 15); ${UNTIL_STOPPED}`)
  await l.start(); await expect.poll(() => heard.some((h) => h.text)).toBe(true); const first = heard.find((h) => h.text)!.text!.split(' ')[0]!
  await l.start(); await expect.poll(() => heard.some((h) => h.text && !h.text.startsWith(first))).toBe(true)
  const from = heard.findIndex((h) => h.text && !h.text.startsWith(first)); await new Promise((r) => setTimeout(r, 120)); expect(heard.slice(from).some((h) => h.text?.startsWith(first))).toBe(false); expect(heard.some((h) => h.state === 'off')).toBe(false)
  l.quit(); const n = heard.length; await new Promise((r) => setTimeout(r, 120)); expect(heard.length).toBe(n)
})
