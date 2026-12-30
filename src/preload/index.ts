import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('bridge', {
  os: process.env.TCA_TEST_OS ?? process.platform,
  call: (method: string, params: unknown) => ipcRenderer.invoke('call', method, params),
  on: (fn: (e: unknown) => void) => {
    const listener = (_: unknown, e: unknown) => fn(e)
    ipcRenderer.on('event', listener)
    return () => ipcRenderer.off('event', listener)
  }
})
