import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, Notification, powerMonitor, session, shell, screen } from 'electron'
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { AppEvent, Method } from '../shared/types'
import { Backend } from './backend'
import { caring, gently } from './care'
import { equip, say } from './exec'
import { Listener } from './listen'
import { bringAlong } from './moved'
import { finish } from './reset'
import { Secrets } from './secrets'
import { studio } from './studio'
import { PC, WINDOWS } from '../shared/computer'

// The installed app ignores every test setting.
if (app.isPackaged) for (const k of ['TCA_TEST_PATH', 'TCA_TEST_HOME', 'TCA_TEST_DATA', 'TCA_TEST_CLAUDE', 'TCA_TEST_PORT', 'TCA_TEST_GITHUB', 'TCA_TEST_NO_GOOGLE', 'TCA_TEST_NODE', 'TCA_WORLD', 'TCA_BY_HAND', 'TCA_TEST_OS', 'TCA_TEST_REPORTS']) delete process.env[k]
equip(app.isPackaged ? join(process.resourcesPath, 'tools') : join(import.meta.dirname, `../../native/tools/${process.platform === 'darwin' ? 'mac' : 'win'}-${process.arch}`))
const testing = !app.isPackaged && !!process.env.TCA_TEST_DATA, alone = testing && !process.env.TCA_BY_HAND // A practice run is a test with a person at the keys
if (testing) app.setPath('userData', process.env.TCA_TEST_DATA!)
if (process.platform === 'win32') app.setAppUserModelId('com.papercamel.knowledgebase') // Without it, Windows shows no notifications
// Tests stay out of the way of the person at this Mac: no Dock icon, never in front, and on a second screen where there is one
if (alone) app.setActivationPolicy?.('accessory')
const aside = () => { const main = screen.getPrimaryDisplay(), other = alone ? screen.getAllDisplays().find((d) => d.id !== main.id)?.workArea : undefined; return other ? { x: other.x + Math.max(0, Math.round((other.width - 1320) / 2)), y: other.y + Math.max(0, Math.round((other.height - 860) / 2)) } : {} }
if (!app.requestSingleInstanceLock()) app.exit() // A second copy leaves at once, before it touches anything the first one uses
// Somebody said yes to starting again. It happens here, before anything has been read
if (finish(app.getPath('userData')) === 'stuck') { dialog.showErrorBox('Not finished yet', `Something on this ${PC} is holding on to a file, so the app could not start again. Restart the ${PC}, then open Knowledge Base once more.`); app.exit(1) }
gently(app.getPath('userData'))

let win: BrowserWindow | null = null
let backend: Backend
let care: Awaited<ReturnType<typeof caring>>
const dev = !app.isPackaged ? process.env.ELECTRON_RENDERER_URL : undefined
const page = dev ?? pathToFileURL(join(import.meta.dirname, '../renderer/index.html')).href
const ours = (url: string) => (dev ? url.startsWith(dev) : url.split(/[?#]/)[0] === page)

/** Windows draws its own three buttons over the top of the window, in colors that fit ours. */
const buttons = () => ({ color: '#00000000', symbolColor: backend.settings.value.theme === 'dark' ? '#C2CCDF' : '#3C485B', height: 36 })
/** A small screen, or a large one with everything drawn bigger, may have less room than the app likes. */
/** The launcher is a small window of its own size. It grows around its middle when the app is opened from it. */
const SMALL = { width: 920, height: 580, resizable: false, maximizable: false, fullscreenable: false }
const grow = () => {
  if (!win) return
  const b = win.getBounds(), a = screen.getDisplayMatching(b).workArea, width = Math.min(1320, a.width), height = Math.min(860, a.height), within = (at: number, from: number, size: number, all: number) => Math.round(Math.max(from, Math.min(from + all - size, at)))
  win.setResizable(true); win.setMaximizable(true); win.setFullScreenable(true); win.setMinimumSize(Math.min(860, a.width), Math.min(620, a.height))
  win.setBounds({ x: within(b.x + (b.width - width) / 2, a.x, width, a.width), y: within(b.y + (b.height - height) / 2, a.y, height, a.height), width, height }, process.platform === 'darwin' && !testing)
}
const room = () => { const { width: w, height: h } = screen.getPrimaryDisplay().workAreaSize; return { width: Math.min(1320, w), height: Math.min(860, h), minWidth: Math.min(860, w), minHeight: Math.min(620, h) } }

function open() {
  const dark = backend.settings.value.theme === 'dark'
  nativeTheme.themeSource = dark ? 'dark' : 'light'
  win = new BrowserWindow({
    ...aside(), ...(care?.launcher.view().on ? SMALL : alone ? { width: 1320, height: 860, minWidth: 860, minHeight: 620 } : room()), show: false, ...(process.platform === 'win32' ? { titleBarStyle: 'hidden' as const, titleBarOverlay: buttons(), autoHideMenuBar: true } : { titleBarStyle: 'hiddenInset' as const, trafficLightPosition: { x: 20, y: 20 } }),
    backgroundColor: dark ? '#040915' : '#E3E8F0',
    webPreferences: { preload: join(import.meta.dirname, '../preload/index.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true, spellcheck: true }
  })
  if (testing) win.webContents.setAudioMuted(true) // Nobody at this computer should hear a test
  if (alone) win.setIgnoreMouseEvents(true) // A click from the person at this Mac must not reach a test
  win.once('ready-to-show', () => (alone ? win?.showInactive() : win?.show()))
  win.on('focus', () => void backend.check())
  care.watch(win)
  win.on('closed', () => { win = null })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e, url) => { if (!ours(url)) e.preventDefault() })
  if (WINDOWS) win.webContents.on('context-menu', (_e, p) => { // Windows people expect one wherever there are words
    const can = p.editFlags, at = win!, items: Electron.MenuItemConstructorOptions[] = p.isEditable ? [...p.dictionarySuggestions.slice(0, 4).map((label) => ({ label, click: () => at.webContents.replaceMisspelling(label) })), ...(p.dictionarySuggestions.length ? [{ type: 'separator' as const }] : []), { role: 'cut', enabled: can.canCut }, { role: 'copy', enabled: can.canCopy }, { role: 'paste', enabled: can.canPaste }, { type: 'separator' }, { role: 'selectAll' }] : p.selectionText.trim() ? [{ role: 'copy' }] : []
    if (items.length && !alone) Menu.buildFromTemplate(items).popup({ window: at })
  })
  void win.loadURL(page)
}

app.whenReady().then(async () => {
  const dataDir = app.getPath('userData')
  mkdirSync(dataDir, { recursive: true })
  // Only for the real app in its usual place, never for a test or a separate profile
  if (app.isPackaged && dataDir === join(app.getPath('appData'), app.getName())) bringAlong(join(app.getPath('appData'), 'Test Company A'), dataDir)
  session.defaultSession.setPermissionRequestHandler((_w, _p, done) => done(false))
  const tell = (e: AppEvent) => { if (win && !win.isDestroyed()) win.webContents.send('event', e) }
  const listener = new Listener({ path: testing ? join(dataDir, 'listen') : app.isPackaged ? join(process.resourcesPath, 'listen') : join(import.meta.dirname, '../../native/bin', process.arch, 'listen'), emit: (heard) => tell({ type: 'heard', heard }), instead: () => { if (process.platform === 'darwin' && !testing) Menu.sendActionToFirstResponder('startDictation:') } })
  app.on('before-quit', () => listener.quit())
  care = await caring({ reset: process.argv.includes('--reset'), dir: dataDir, testing, window: () => win, changed: () => tell({ type: 'state' }), working: () => backend.working(), grow })
  backend = new Backend({
    care,
    // This Mac's own firewall would decide the outcome of a test, so a test says for itself.
    reach: testing ? async () => (existsSync(join(dataDir, 'firewall')) ? 'blocked' : 'ok') : undefined,
    dataDir, phoneDir: join(import.meta.dirname, '../phone'), secrets: new Secrets(dataDir), baseURL: testing ? process.env.TCA_TEST_CLAUDE : undefined, web: testing && process.env.TCA_TEST_GITHUB ? ((to: string | URL, init?: RequestInit) => fetch(String(to).replace(/^https:\/\/(api\.github\.com|[\w-]+\.example)(?=\/|$)/, (_, h: string) => process.env.TCA_TEST_GITHUB! + (h === 'api.github.com' ? '' : '/example')), init)) as typeof fetch : undefined,
    licenses: async () => { if (!testing) await shell.openPath(app.isPackaged ? join(process.resourcesPath, 'licenses.txt') : join(import.meta.dirname, '../../native/licenses.txt')) },
    studio, openFile: async (path) => { if (testing) return; const why = await shell.openPath(path); if (why) throw new Error(`This ${PC} has no app that opens this kind of file. Save a copy and open it elsewhere.`) },
    saveFile: async (path, name) => {
      let to = join(testing ? dataDir : app.getPath('downloads'), name)
      if (!testing) { const r = await dialog.showSaveDialog(win!, { defaultPath: to, buttonLabel: 'Save' }); if (r.canceled || !r.filePath) return null; to = r.filePath }
      copyFileSync(path, to); return basename(dirname(to))
    },
    starter: app.isPackaged ? join(process.resourcesPath, 'starter.tar.gz') : join(import.meta.dirname, '../../resources/starter.tar.gz'),
    awake: () => testing || powerMonitor.getSystemIdleTime() < 600,
    emit: tell, notify: (from, text, channel) => { if (!testing && !win?.isFocused() && Notification.isSupported()) { const n = new Notification({ title: from, body: text.slice(0, 200) }); n.on('click', () => { care.launcher.leave(); tell({ type: 'state' }); win?.show(); win?.focus(); tell({ type: 'talk', channel }) }); n.show() } }, dictate: (on) => (on ? listener.start() : listener.stop()), openExternal: (url) => { if (!testing) void shell.openExternal(url) }
  })
  ipcMain.handle('call', async (e, method: Method, params: unknown) => {
    if (e.senderFrame !== win?.webContents.mainFrame || !ours(e.senderFrame?.url ?? '')) return { error: 'Not allowed' }
    try {
      const value = await backend.handle(method, params, 'mac')
      if (method === 'update') { nativeTheme.themeSource = backend.settings.value.theme; if (process.platform === 'win32') win?.setTitleBarOverlay(buttons()) }
      return { value }
    } catch (err) { return { error: say(err) } }
  })
  Menu.setApplicationMenu(Menu.buildFromTemplate([process.platform === 'darwin' ? { role: 'appMenu' } : { role: 'fileMenu' }, { role: 'editMenu' }, { label: 'View', submenu: [{ role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'togglefullscreen' }, ...(app.isPackaged ? [] : [{ role: 'toggleDevTools' as const }])] }, { role: 'windowMenu' }]))
  if (!backend.settings.value.setupDone || !backend.settings.value.introSeen) care.launcher.leave() // The opening comes first, and it has its own way in
  open()
  await backend.start()
  powerMonitor.on('resume', () => { backend.woke(); setTimeout(() => backend.woke(), 8000) }) // The second time for a computer whose internet comes back a moment later
  app.on('activate', () => { if (!win) open() })
  app.on('second-instance', (_e, argv) => { if (argv.includes('--reset')) { care.again.asked = true; care.launcher.leave(); tell({ type: 'state' }) } if (win) { win.show(); win.focus() } else open() })
})
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
app.on('before-quit', () => backend?.stop())
