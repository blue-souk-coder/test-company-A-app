import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { AppState, ChatView, Client, StepLine, Workspace } from '../../shared/types'
import { hang } from './sketches'

export type SettingsPart = 'you' | 'looks' | 'spaces' | 'connections' | 'rhythm' | 'phone' | 'claude' | 'kb' | 'org' | 'app'
export type Panel = { kind: 'past' | 'search' | 'waiting' | 'help' | 'builder' | 'commit' | 'history' | 'org' } | { kind: 'earlier'; id: string } | { kind: 'settings'; at?: SettingsPart } | { kind: 'review'; id: string; back?: 'commit' } | { kind: 'page'; path: string } | { kind: 'work'; id: string } | { kind: 'space'; id: string | null } | null
type Store = {
  api: Client; s: AppState; phone: boolean; workspace: Workspace | null; chat: ChatView | null; panel: Panel; toast: string | null; steps: StepLine[]; code: string | null
  tour: boolean; setTour(on: boolean): void; show(p: Panel): void; go(workspace: string | null): void; open(id: string): void; fresh(): void; send(text: string, files?: string[]): Promise<boolean>; act<T>(job: () => Promise<T>): Promise<T | undefined>; clearSteps(): void; setChat(c: ChatView): void
}
const Ctx = createContext<Store | null>(null)
export const useStore = () => useContext(Ctx)!
/** The answer being written. Kept apart from everything else, so new words wake the conversation and nothing around it. */
const Live = createContext('')
export const useLive = () => useContext(Live)

/** The conversation left open in each space, remembered on this device. */
type Left = Record<string, { chat: string; day: string }>
const day = () => new Date().toDateString(), left = (): Left => { try { return JSON.parse(localStorage.getItem('left') ?? '{}') as Left } catch { return {} } }

export function Provider({ api, phone, children, waiting }: { api: Client; phone: boolean; children: ReactNode; waiting: ReactNode }) {
  const [s, setS] = useState<AppState | null>(null), [space, setSpace] = useState<string | null>(null), [chat, setChatRaw] = useState<ChatView | null>(null)
  const [live, setLive] = useState(''), [panel, setPanel] = useState<Panel>(null), [toast, setToast] = useState<string | null>(null), [steps, setSteps] = useState<StepLine[]>([]), [code, setCode] = useState<string | null>(null)
  const [tour, setTour] = useState(false), current = useRef<string | null>(null), heard = useRef({ words: '', timer: 0 }), asking = useRef<'no' | 'yes' | 'again'>('no')
  // Words come in one at a time, and are handed on a few times a second. The page has its own steady pace for showing them.
  const quiet = useCallback(() => { clearTimeout(heard.current.timer); heard.current = { words: '', timer: 0 }; setLive('') }, [])
  const setChat = useCallback((c: ChatView | null) => { current.current = c?.id ?? null; quiet(); setChatRaw(c) }, [quiet])
  // Several changes in a row are read once, and once more at the end
  const load = useCallback(() => { if (asking.current !== 'no') { asking.current = 'again'; return } asking.current = 'yes'; void api.state().then(setS, () => {}).finally(() => { const more = asking.current === 'again'; asking.current = 'no'; if (more) load() }) }, [api])
  useEffect(() => {
    load()
    return api.on((e) => {
      if (e.type === 'state') load()
      else if (e.type === 'chat') { if (e.chat.id === current.current) { quiet(); setChatRaw(e.chat) } }
      else if (e.type === 'delta') { const h = heard.current; if (e.chat === current.current) { h.words += e.text; h.timer ||= window.setTimeout(() => { h.timer = 0; setLive(h.words) }, 60) } }
      else if (e.type === 'step') setSteps((all) => (all.some((x) => x.id === e.line.id) ? all.map((x) => (x.id === e.line.id ? e.line : x)) : [...all, e.line]))
      else if (e.type === 'code') setCode(e.code)
    })
  }, [api, load, quiet])
  useEffect(() => { if (s) document.documentElement.dataset.theme = s.settings.theme }, [s?.settings.theme])
  useEffect(() => { if (s) document.documentElement.dataset.icons = s.settings.orbs.tint }, [s?.settings.orbs.tint])
  useEffect(() => { if (s) { const { tint, finish, shape } = s.settings.bubbles; Object.assign(document.documentElement.dataset, { tint, finish, shape }) } }, [s?.settings.bubbles])
  useEffect(() => { if (s && !phone) hang(s.settings.backdrop, s.settings.theme === 'light') }, [s?.settings.backdrop, s?.settings.theme])
  useEffect(() => { if (s) Object.assign(document.documentElement.dataset, { ground: s.settings.ground, sand: s.settings.sand }) }, [s?.settings.ground, s?.settings.sand])
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 6000); return () => clearTimeout(t) }, [toast])

  // Each space keeps the conversation that was open in it. Only New chat clears it.
  const here = s ? s.workspaces.some((w) => w.id === space) ? space! : 'chief' : null, reopened = useRef(false)
  const remember = useCallback((at: string, id: string | null) => { const all = left(); if (id) all[at] = { chat: id, day: day() }; else delete all[at]; localStorage.setItem('left', JSON.stringify(all)) }, [])
  useEffect(() => { if (here && chat && !chat.earlier) remember(here, chat.id) }, [here, chat?.id, chat?.earlier, remember])
  // Opening the app again on the same day carries on where it was. A new day starts with the greeting and the brief.
  useEffect(() => {
    if (!s?.ready || reopened.current) return; reopened.current = true
    const was = left().chief; if (was?.day === day() && s.chats.some((c) => c.id === was.chat)) void api.chatOpen({ id: was.chat }).then((c) => { if (!current.current) setChat(c) }, () => {})
  }, [s?.ready, api, setChat])

  // A window leaves the way it came, instead of vanishing
  const showing = useRef<Panel>(null)
  const show = useCallback((p: Panel) => {
    const root = document.documentElement
    if (p) { delete root.dataset.leaving; showing.current = p; return setPanel(p) }
    if (!showing.current) return
    const was = showing.current; showing.current = null; root.dataset.leaving = ''
    setTimeout(() => { if (showing.current) return; delete root.dataset.leaving; setPanel((now) => (now === was ? null : now)) }, 170)
  }, [])
  const act = useCallback(async <T,>(job: () => Promise<T>) => { try { const r = await job(); setToast(null); return r } catch (e) { setToast((e as Error).message); return undefined } }, [])
  const store = useMemo<Store | null>(() => s && {
    api, s, phone, chat, panel, toast, steps, code, tour, setTour, show, act, setChat, clearSteps: () => { setSteps([]); setCode(null) },
    workspace: s.workspaces.find((w) => w.id === space) ?? null,
    go: (id) => {
      show(null); const to = id ?? 'chief'; if (to === here && (chat || !left()[to])) return
      const was = left()[to]?.chat
      if (!was || !s.chats.some((c) => c.id === was)) { setSpace(id); setChat(null); return }
      void api.chatOpen({ id: was }).then((c) => { setSpace(id); setChat(c) }, () => { setSpace(id); setChat(null) })
    },
    fresh: () => { remember(here!, null); setChat(null); show(null) },
    open: (id) => void act(async () => { const c = await api.chatOpen({ id }); setSpace(c.workspace); setChat(c); show(null) }),
    send: async (text, files) => !!(await act(async () => { const c = await api.chatSend({ id: chat?.id ?? null, workspace: space, text, ...(files?.length ? { files } : {}) }); setChat(c); return true }))
  }, [api, s, phone, chat, panel, toast, steps, code, tour, space, here, remember, act, setChat, show])
  return store ? <Ctx.Provider value={store}><Live.Provider value={live}>{children}</Live.Provider>{toast && <div className="toast" role="alert">{toast}</div>}</Ctx.Provider> : <>{waiting}</>
}
