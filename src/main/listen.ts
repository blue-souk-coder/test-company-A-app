import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createInterface } from 'node:readline'
import type { Heard } from '../shared/types'

const WHY: Record<string, string> = {
  denied: 'Your Mac is not letting Knowledge Base use the microphone. Open System Settings, then Privacy & Security, then Microphone, and turn on Knowledge Base.',
  nomic: 'I could not find a microphone. Connect one and try again.'
}
/** Runs the small helper that listens while someone dictates. One at a time, and it stops the moment this app does. */
export class Listener {
  private child: ChildProcess | null = null
  constructor(private o: { path: string; emit: (h: Heard) => void; /** The Mac's own dictation, for Macs that cannot show words as they come. */ instead: () => void }) {}

  start(): Promise<void> {
    this.quit()
    if (!existsSync(this.o.path)) { this.o.instead(); this.o.emit({ state: 'off' }); return Promise.resolve() }
    return new Promise((ok, no) => {
      const child = this.child = spawn(this.o.path, [], { stdio: ['pipe', 'pipe', 'ignore'] }); let on = false, over = false
      const end = (why?: string) => {
        if (over) return
        over = true
        const mine = this.child === child
        if (mine) { this.child = null; this.o.emit({ state: 'off' }) }
        if (on || !mine) return ok()
        if (why && WHY[why]) return no(new Error(WHY[why]))
        this.o.instead(); ok()
      }
      createInterface({ input: child.stdout! }).on('line', (line) => {
        let h: Heard & { why?: string }; try { h = JSON.parse(line) as typeof h } catch { return }
        if (this.child !== child) return
        if (h.state === 'off') return end(h.why)
        if (h.state === 'on') { on = true; ok() }
        this.o.emit(h)
      })
      child.stdin!.on('error', () => {}); child.on('error', () => end()); child.on('close', () => end())
    })
  }
  /** Lets the last words settle, then ends by itself. */
  stop() { const c = this.child; if (!c) return; c.stdin!.end(); setTimeout(() => { if (c.exitCode === null) c.kill() }, 4500).unref() }
  quit() { const c = this.child; this.child = null; c?.kill() }
}
