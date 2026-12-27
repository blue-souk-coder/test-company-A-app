import { randomBytes } from 'node:crypto'
import { join } from 'node:path'
import type { Path } from '../shared/path'
import type { Look, Workspace } from '../shared/types'
import { JsonFile } from './store'

/** A setup that was set aside. Nothing in it is ever deleted: `chats` are resting here, and `all` is every chat it had, wherever they are now. */
export type Kept = {
  id: string; at: string; repo: string; company: string; team: string; about: { company: string; work: string }; /** Missing in setups archived before it was asked. */ path?: Path
  workspaces: Workspace[]; looks: Record<string, Look>; runHere: string[]; scopes: Record<string, string[] | null>; chats: string[]; all: string[]
}
export class Earlier {
  private file: JsonFile<{ list: Kept[] }>
  constructor(dir: string) { this.file = new JsonFile(join(dir, 'earlier.json'), { list: [] as Kept[] }) }
  list() { return this.file.value.list }
  get(id: string) { const k = this.list().find((x) => x.id === id); if (!k) throw new Error('That setup is no longer here'); return k }
  holding(chat: string) { return this.list().find((k) => k.chats.includes(chat)) }
  resting() { return new Set(this.list().flatMap((k) => k.chats)) }
  add(k: Omit<Kept, 'id' | 'at'>) { this.list().unshift({ ...k, id: randomBytes(6).toString('hex'), at: new Date().toISOString() }); this.file.save() }
  /** These chats are in use again. */
  release(chats: string[]) { const go = new Set(chats); for (const k of this.list()) k.chats = k.chats.filter((c) => !go.has(c)); this.file.save() }
  drop(id: string) { this.file.value.list = this.list().filter((k) => k.id !== id); this.file.save() }
  takeWorkspace(id: string, workspace: string): Workspace { const k = this.get(id), w = k.workspaces.find((x) => x.id === workspace); if (!w) throw new Error('That workspace is no longer here'); k.workspaces = k.workspaces.filter((x) => x !== w); this.file.save(); return w }
}
