import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Book } from '../shared/types'
import { readFileWords, type Brought } from './bring'
import { JsonFile } from './store'
import { look, papers } from './tables'

export const about = (f: Brought) => (f.table ? look(f.table, f.name) : { about: 'Ready to work on.', offers: papers(f.name) })
const MOST = 8
/** Files someone added before there was a chat to put them in. They wait on this Mac, and nothing reads them until the person starts on one. */
export class Books {
  private file: JsonFile<{ list: Book[] }>
  constructor(private dir: string, private changed: () => void) { this.file = new JsonFile(join(dir, 'books.json'), { list: [] as Book[] }) }
  private at = (id: string) => join(this.dir, 'books', `${id}.json`)
  private get(id: string) { const b = this.file.value.list.find((x) => x.id === id); if (!b || !existsSync(this.at(id))) throw new Error('That file is no longer here. Add it again.'); return b }
  private keep() { this.file.save(); this.changed() }
  list() { return this.file.value.list }
  async add(name: string, data: string): Promise<Book> {
    if (this.list().length >= MOST) throw new Error(`There is room for ${MOST} files here. Start on one, or let one go.`)
    const f = await readFileWords(name, data), b: Book = { id: f.id, name: f.name, ...about(f), picked: null }
    mkdirSync(join(this.dir, 'books'), { recursive: true, mode: 0o700 }); writeFileSync(this.at(f.id), JSON.stringify(f), { mode: 0o600 })
    this.file.value.list = [...this.list().filter((x) => x.name !== b.name || (rmSync(this.at(x.id), { force: true }), false)), b]; this.keep(); return b
  }
  pick(id: string, offer: number | null) { const b = this.get(id); if (offer !== null && !b.offers[offer]) throw new Error('That is no longer here'); b.picked = offer; this.keep() }
  /** What a chat needs to begin the chosen work. */
  open(id: string, offer: number): { ask: string; file: Brought } { const b = this.get(id), o = b.offers[offer]; if (!o) throw new Error('That is no longer here'); return { ask: o.ask, file: JSON.parse(readFileSync(this.at(id), 'utf8')) as Brought } }
  remove(id: string) { rmSync(this.at(this.list().find((x) => x.id === id)?.id ?? 'none'), { force: true }); this.file.value.list = this.list().filter((x) => x.id !== id); this.keep() }
}
