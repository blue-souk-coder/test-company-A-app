import { safeStorage } from 'electron'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { KEEP } from '../shared/computer'

/** Keeps small secrets encrypted with a key held in the Mac's Keychain, or by Windows for this person's own account. Without that, nothing is saved, and never as plain text. Values never go to a screen or a log. */
export class Secrets {
  constructor(private dir: string) {}
  private file(name: string) { return join(this.dir, `${name}.enc`) }
  has(name: string) { return existsSync(this.file(name)) }
  get(name: string): string | null {
    try { return safeStorage.decryptString(readFileSync(this.file(name))) } catch { return null }
  }
  set(name: string, value: string) {
    if (!safeStorage.isEncryptionAvailable()) throw new Error(`${KEEP.replace('this Mac\u2019s', 'The Mac')} is not available, so nothing was stored`)
    writeFileSync(this.file(name), safeStorage.encryptString(value), { mode: 0o600 })
  }
  remove(name: string) { rmSync(this.file(name), { force: true }) }
}
