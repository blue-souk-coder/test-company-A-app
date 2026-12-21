import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

/** A small JSON file, written whole and swapped in so a crash cannot leave half a file. */
export class JsonFile<T extends object> {
  value: T
  constructor(private file: string, initial: T) {
    this.value = structuredClone(initial)
    if (existsSync(file)) {
      try { this.value = Array.isArray(initial) ? JSON.parse(readFileSync(file, 'utf8')) : { ...initial, ...JSON.parse(readFileSync(file, 'utf8')) } }
      catch { renameSync(file, `${file}.unreadable`) }
    }
  }
  save() {
    mkdirSync(dirname(this.file), { recursive: true })
    writeFileSync(`${this.file}.tmp`, JSON.stringify(this.value), { mode: 0o600 })
    renameSync(`${this.file}.tmp`, this.file)
  }
}
