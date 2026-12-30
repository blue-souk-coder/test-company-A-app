import { cpSync, existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { AGAIN } from './reset'

/** The app was first called Test Company A. Brings its settings along once, and leaves the originals alone. The Claude key cannot come along: the Keychain ties it to the old name. */
export function bringAlong(from: string, to: string) {
  if (existsSync(join(to, 'settings.json')) || existsSync(join(to, AGAIN)) || !existsSync(join(from, 'settings.json'))) return false
  mkdirSync(to, { recursive: true })
  for (const f of ['chats', 'phones.json', 'workspaces.json', 'settings.json']) if (existsSync(join(from, f))) cpSync(join(from, f), join(to, f), { recursive: true })
  return true
}
