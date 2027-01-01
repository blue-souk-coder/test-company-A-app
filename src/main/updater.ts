import { app } from 'electron'
import { execFile } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { parse } from 'yaml'
import type { Engine } from './updates'

/**
 * Updates from GitHub, for a copy that is signed. Without a signature there is nothing to hold a new version against, so an unsigned
 * copy never looks. On Windows the updater skips its own check when no publisher is named, which is why that is asked for here first.
 */
export async function engine(refused: (e: Error) => void): Promise<Engine | null> {
  const file = join(process.resourcesPath, 'app-update.yml'); if (!app.isPackaged || !existsSync(file)) return null
  if (process.platform === 'win32') { const at = parse(readFileSync(file, 'utf8')) as { publisherName?: string | string[] } | null; if (![at?.publisherName].flat().some((n) => !!n)) return null }
  else if (process.platform === 'darwin') { const { stdout, stderr } = await promisify(execFile)('/usr/bin/codesign', ['-d', '-r-', resolve(process.execPath, '../../..')]).catch(() => ({ stdout: '', stderr: '' })); if (!/certificate/.test(stdout + stderr)) return null }
  else return null
  const { autoUpdater: up } = (await import('electron-updater')).default
  Object.assign(up, { autoDownload: false, autoInstallOnAppQuit: false, logger: null }) // Nothing is installed by closing the app. Somebody who went back a version stays there
  let ready = false; up.on('error', (e) => { if (ready) { ready = false; refused(e) } })
  return {
    look: async () => { try { const r = await up.checkForUpdates(); return r?.isUpdateAvailable ? { version: r.updateInfo.version, notes: r.updateInfo.releaseNotes } : null } catch (e) { if (/NO_PUBLISHED_VERSIONS|CHANNEL_FILE_NOT_FOUND|No published versions/.test(`${(e as { code?: string }).code} ${(e as Error).message}`)) return null; throw e } },
    fetch: async (done) => { const tell = (p: { percent: number }) => done(p.percent); up.on('download-progress', tell); try { await up.downloadUpdate(); ready = true } finally { up.off('download-progress', tell) } },
    restart: () => up.quitAndInstall(true, true)
  }
}
