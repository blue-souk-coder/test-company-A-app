import { app, clipboard, dialog, session, shell, type BrowserWindow } from 'electron'
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Care } from './backend'
import { lastTime, Reports } from './reports'
import { JsonFile } from './store'
import { engine } from './updater'
import { Updates, type Engine } from './updates'

declare const __REPORTS__: string
declare const __FEEDBACK__: string
const system = () => `${process.platform === 'darwin' ? 'macOS' : process.platform === 'win32' ? 'Windows' : 'Linux'} ${process.getSystemVersion()}, ${process.arch === 'arm64' ? 'ARM' : 'Intel or AMD'}`

/** After stopping twice in a row right at the start, the app opens without the graphics card, which is the usual reason. It has to be said before anything is drawn. */
export function gently(dir: string) { if (lastTime(dir).early >= 2) app.disableHardwareAcceleration() }

/** An update for the walkthroughs: a file says what is offered, and restarting only leaves a note. */
const pretend = (dir: string): Engine => { const at = join(dir, 'update.json'); return { look: async () => (existsSync(at) ? JSON.parse(readFileSync(at, 'utf8')) : null), fetch: async (done) => { const { slow = 0 } = JSON.parse(readFileSync(at, 'utf8')) as { slow?: number }; for (let p = 0; slow && p <= 100; p += 4) { done(p); await new Promise((r) => setTimeout(r, slow / 25)) } }, restart: () => writeFileSync(join(dir, 'restarted'), '') } }

/** The parts of the app that look after it: updates, feedback and crash reports. */
export async function caring(o: { reset: boolean; dir: string; testing: boolean; window: () => BrowserWindow | null; changed: () => void; working: () => string | null; /** From the launcher's small window to the size people work in. */ grow: () => void }): Promise<Care & { watch: (w: BrowserWindow) => void }> {
  if (!app.isPackaged && !o.testing) rmSync(join(o.dir, 'running.json'), { force: true }) // While it is being built it is stopped all day long
  const file = new JsonFile(join(o.dir, 'updates.json'), { auto: true, show: 'always' as 'always' | 'news', seen: '' })
  const fresh = file.value.seen !== app.getVersion()
  let front = !o.reset && (!o.testing || !!process.env.TCA_TEST_LAUNCHER) && (file.value.show === 'always' || file.value.seen !== app.getVersion()) // A test that is not about it starts behind it
  const root = join(import.meta.dirname, '../..'), reports = new Reports({
    code: (f) => { try { return readFileSync(join(root, f), 'utf8') } catch { return '' } },
    dir: o.dir, version: app.getVersion(), system: system(), changed: o.changed, address: o.testing ? process.env.TCA_TEST_REPORTS : __REPORTS__, email: o.testing ? '' : __FEEDBACK__,
    mail: (url) => { if (o.testing) writeFileSync(join(o.dir, 'mail.txt'), url); else void shell.openExternal(url) }, copy: (t) => { if (!o.testing) clipboard.writeText(t) },
    savePicture: (png) => { const name = `Knowledge Base picture ${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.png`; writeFileSync(join(o.testing ? o.dir : app.getPath('downloads'), name), png); return name }
  })
  const updates: Updates = new Updates({ engine: o.testing ? pretend(o.dir) : await engine((e) => updates.refused(e)).catch(() => null), auto: () => file.value.auto, working: o.working, changed: o.changed, before: () => session.defaultSession.flushStorageData() })
  updates.start(o.testing || front ? 1500 : undefined)
  // The app itself failed somewhere. It says so and carries on, because closing it would cut off whatever is being done
  process.on('uncaughtException', (e) => { console.error(e); session.defaultSession.flushStorageData(); reports.fault({ name: e?.name ?? 'Error', message: String(e?.message ?? ''), stack: e?.stack }, 'app') })
  app.on('before-quit', () => { updates.stop(); reports.end() })
  // Words not sent yet are written down at once instead of when it suits the browser, so a crash takes at most the last second
  setInterval(() => { if (o.window()?.isVisible()) session.defaultSession.flushStorageData() }, 1000).unref()
  const falls: number[] = []
  return {
    version: app.getVersion(), reports, updates, auto: { get: () => file.value.auto, set: (on) => { file.value.auto = on; file.save(); if (on) void updates.tick() } },
    launcher: { view: () => ({ on: front, fresh, show: file.value.show }), show: (show) => { file.value.show = show; file.save() }, leave: () => { if (front) { front = false; o.grow() } if (file.value.seen !== app.getVersion()) { file.value.seen = app.getVersion(); file.save() } } },
    again: {
      asked: o.reset,
      save: (d) => { const name = `Knowledge Base backup ${new Date().toISOString().slice(0, 19).replace('T', ' ').replace(/:/g, '-')}.zip`; writeFileSync(join(o.testing ? o.dir : app.getPath('downloads'), name), d, { mode: 0o600 }); return name },
      trash: async (folder) => { if (o.testing) renameSync(folder, `${folder} in the trash`); else await shell.trashItem(folder) },
      restart: () => { if (!o.testing) app.relaunch({ args: process.argv.slice(1).filter((a) => a !== '--reset') }); app.quit() }
    },
    picture: async () => { const shot = await o.window()!.webContents.capturePage(), { width } = shot.getSize(); return (width > 1500 ? shot.resize({ width: 1500, quality: 'best' }) : shot).toDataURL() },
    watch: (w) => {
      w.on('session-end', () => reports.end()) // Windows is shutting down
      w.webContents.on('render-process-gone', (_e, d) => {
        if (d.reason === 'clean-exit') return
        reports.gone(d.reason); falls.push(Date.now()); if (falls.length > 5) falls.shift()
        if (falls.filter((t) => Date.now() - t < 60_000).length < 3) return w.webContents.reload()
        void dialog.showMessageBox(w, { type: 'warning', message: 'Knowledge Base keeps stopping', detail: 'Your work is safe. Restart this computer, then open the app again.', buttons: ['Open again', 'Close'], defaultId: 0, cancelId: 1 }).then((r) => (r.response === 0 ? w.webContents.reload() : app.quit()))
      })
    }
  }
}
