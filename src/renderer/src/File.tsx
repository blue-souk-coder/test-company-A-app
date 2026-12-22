import { useState } from 'react'
import { Sheet } from './Panels'
import { useStore } from './store'

/** Everything finished in this session, and where each piece goes. Choosing drafts the pages; approving them is a separate step. */
export function FileSession() {
  const { s, chat, api, act, show, setChat } = useStore(), all = chat?.items.flatMap((i) => (i.type === 'deliverable' ? [i.deliverable] : [])) ?? []
  const [picks, setPicks] = useState(() => Object.fromEntries(all.map((d) => [d.id, { on: d.state !== 'kept', to: d.workspace ?? chat?.homes?.[0] ?? '' }]))), [busy, setBusy] = useState(false)
  if (!chat) return null
  const chosen = all.filter((d) => picks[d.id]?.on)
  const go = () => { setBusy(true); void act(async () => { setChat(await api.fileSession({ chat: chat.id, picks: chosen.map((d) => ({ id: d.id, workspace: picks[d.id]!.to || null })) })); show(null) }).finally(() => setBusy(false)) }
  return <Sheet title="File this session" foot={<button className="primary" disabled={!chosen.length || busy || chat.busy} onClick={go}>{chosen.length > 1 ? `Draft these ${chosen.length} for saving` : 'Draft it for saving'}</button>}>
    <p className="lead">Choose what to keep, and which workspace each piece belongs to.</p>
    {all.map((d) => { const p = picks[d.id] ?? { on: false, to: '' }, set = (x: Partial<typeof p>) => setPicks({ ...picks, [d.id]: { ...p, ...x } }); return <div key={d.id} className="tile file"><label className="tick"><input type="checkbox" checked={p.on} onChange={(e) => set({ on: e.target.checked })} /><span><strong>{d.title}</strong>{d.state === 'kept' && <small>Already sent to be drafted</small>}</span></label><select className="field" aria-label={`Workspace for ${d.title}`} value={p.to} onChange={(e) => { set({ to: e.target.value }); void act(async () => setChat(await api.place({ chat: chat.id, id: d.id, workspace: e.target.value || null }))) }}><option value="">Chief of Staff, decide later</option>{s.workspaces.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></div> })}
    <p className="help">Next you see the finished pages. They reach your team only when you approve them.</p></Sheet>
}
