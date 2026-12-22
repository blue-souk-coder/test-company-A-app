import { app, BrowserWindow } from 'electron'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Studio } from './make'

/** Opens one laid-out page out of sight, with no scripts and no way online, and closes it again. One at a time. */
async function page<T>(html: string, width: number, zoom: number, use: (w: BrowserWindow) => Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), 'kb-print-')), file = join(dir, 'page.html'); writeFileSync(file, html, { mode: 0o600 })
  const win = new BrowserWindow({ show: false, width: width * zoom, height: 900 * zoom, useContentSize: true, frame: false, enableLargerThanScreen: true, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, offscreen: true, partition: 'studio', zoomFactor: zoom } })
  try {
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); win.webContents.session.setPermissionRequestHandler((_w, _p, done) => done(false))
    await win.loadFile(file); win.webContents.setZoomFactor(zoom)
    return await use(win)
  } finally { win.destroy(); rmSync(dir, { recursive: true, force: true }) }
}
let turn: Promise<unknown> = Promise.resolve()
const inTurn = <T>(f: () => Promise<T>): Promise<T> => { const next = turn.then(f, f); turn = next.catch(() => {}); return next }

export const studio: Studio = {
  pdf: (html) => inTurn(() => page(html, 816, 1, (w) => w.webContents.printToPDF({ pageSize: ['US', 'CA', 'MX', 'PH'].includes(app.getLocaleCountryCode()) ? 'Letter' : 'A4', printBackground: true, generateTaggedPDF: true, margins: { top: 0.85, bottom: 0.85, left: 0.9, right: 0.9 }, displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: '<div style="width:100%;padding:0 0.9in;text-align:right;font:9px Helvetica,Arial,sans-serif;color:#5A667A"><span class="pageNumber"></span></div>' }))),
  picture: (html, width) => inTurn(() => page(html, width, 2, async (w) => {
    const height = Math.ceil(await w.webContents.executeJavaScript('document.getElementById("plate").getBoundingClientRect().height') as number)
    w.setContentSize(width * 2, height * 2); await w.webContents.executeJavaScript('new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))'); await new Promise((r) => setTimeout(r, 120))
    const shot = await w.webContents.capturePage({ x: 0, y: 0, width: width * 2, height: height * 2 }); if (shot.isEmpty()) throw new Error('The chart could not be drawn. Try again.')
    return { png: shot.toPNG(), width, height }
  }))
}
