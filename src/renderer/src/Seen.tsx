import { createContext, useContext, useEffect, useState } from 'react'
import { ago } from '../../shared/ago'
import type { TeamState } from '../../shared/types'

type Lately = Pick<TeamState['people'][number], 'online' | 'seen' | 'saved'>
/** Everyone in the team chat, for whoever shows a person. */
export const Crowd = createContext<TeamState['people']>([])
/** Whether somebody is here, or when they last were. Nothing at all for someone who hides it. */
export const here = (p: Lately) => (p.online ? 'Online' : p.seen ? `Last online ${ago(p.seen)}` : '')
/** A quiet line under a name: who is here, and when they last committed. */
export function Seen({ login, chat }: { login: string; /** In a conversation, only whether they are here. */ chat?: boolean }) {
  const crowd = useContext(Crowd), [, tick] = useState(0), p = crowd.find((x) => x.login.toLowerCase() === login.toLowerCase())
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 30_000); return () => clearInterval(t) }, [])
  if (!login || !p) return null
  const words = [here(p), chat || p.saved === undefined ? '' : p.saved ? `${here(p) ? 'committed' : 'Committed'} ${ago(p.saved)}` : 'No commits yet'].filter(Boolean)
  return words.length ? <small className={p.online ? 'lately on' : 'lately'}>{words.join(words[1]?.startsWith('No') ? '. ' : ', ')}</small> : null
}
