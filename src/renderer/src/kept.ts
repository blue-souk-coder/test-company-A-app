import { useCallback, useState } from 'react'

const read = (key: string) => { try { return localStorage.getItem(key) ?? '' } catch { return '' } }
export const keep = (key: string, text: string) => { try { if (text) localStorage.setItem(key, text); else localStorage.removeItem(key) } catch { /* it still works while the app is open */ } }
/** Words somebody typed and has not sent. They are still there after a restart, an update or a crash. */
export function useKept(key: string): [string, (t: string) => void] {
  const [text, setText] = useState(() => read(key))
  return [text, useCallback((t: string) => { setText(t); keep(key, t) }, [key])]
}
/** The same, for many places at once. */
export function keptMap(key: string): Map<string, string> {
  let was: [string, string][] = []; try { was = JSON.parse(read(key) || '[]') as [string, string][] } catch { /* unreadable, so it starts empty */ }
  const map = new Map(Array.isArray(was) ? was : []), set = map.set.bind(map)
  map.set = (k, v) => { set(k, v); keep(key, JSON.stringify([...map].filter(([, t]) => t))); return map }
  return map
}
