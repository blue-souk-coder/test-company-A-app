import { useEffect, useState } from 'react'
import { CHIEF } from '../../shared/chief'
import type { Plan } from '../../shared/types'
import { Icon } from './Icon'
import { Plate } from './Pulse'
import { lookFor, Seal } from './Seal'
import { SERVICES } from './Connections'
import { useStore } from './store'

/** Asked before anything read from a service can be drafted for a Knowledge Base that strangers may be able to read. */
export const Open = ({ sure, set }: { sure: boolean; set: (on: boolean) => void }) => { const { s } = useStore(); return s.isPublic === false ? null : <label className="tick"><input type="checkbox" checked={sure} onChange={(e) => set(e.target.checked)} /><span>{s.isPublic ? 'Anyone on the internet can read this Knowledge Base. I understand that what I approve becomes public.' : 'I could not confirm this Knowledge Base is private. I understand that what I approve could be public.'}</span></label> }

/** Where each connected service belongs. Claude recommends, and the person has the last word. */
export function Places({ only, first, onDone }: { only?: string; first?: boolean; onDone: () => void }) {
  const { s, api, act } = useStore(), [plan, setPlan] = useState<Plan | null>(null), [at, setAt] = useState<Record<string, string[]>>({}), [grow, setGrow] = useState(true), [daily, setDaily] = useState(true), [sure, setSure] = useState(false), [busy, setBusy] = useState(false)
  const all = s.connections.filter((c) => !only || c.id === only), fresh = plan?.fresh[0]
  useEffect(() => { let live = true; void act(() => api.advise(only ? { connection: only } : {})).then((p) => { if (!live) return; if (!p) return onDone(); setPlan(p); /* What the person chose before stays chosen */ setAt(p.places.reduce<Record<string, string[]>>((o, x) => ({ ...o, [x.connection]: [...new Set([...(o[x.connection] ?? []), x.workspace])] }), Object.fromEntries(all.map((c) => [c.id, c.workspaces ?? []])))) }); return () => { live = false } }, [only])
  if (!plan) return <div className="builder drafting" role="status"><div className="heading"><h1>Finding where each tool belongs</h1><p className="lead">This usually takes a few seconds.</p></div><Plate size={first ? 220 : 160} grains={first ? 4200 : 2200} /></div>
  const flip = (c: string, w: string) => setAt({ ...at, [c]: at[c]?.includes(w) ? at[c]!.filter((x) => x !== w) : [...(at[c] ?? []), w] }), fed = [...new Set(Object.values(at).flat())], growing = !!fresh && grow, any = fed.length > 0 || (growing && fresh.connections.length > 0)
  const use = () => { setBusy(true); void act(async () => {
    const pulls = daily ? fed.map((w) => ({ workspace: w, look: plan.pulls.find((p) => p.workspace === w)?.look ?? 'Look for what is new, what is waiting on someone, and what is coming up.' })) : []
    await api.arrange({ places: all.map((c) => ({ connection: c.id, workspaces: at[c.id] ?? [] })), pulls, publicOk: sure })
    if (growing) await api.grow({ ...fresh, pull: daily, publicOk: sure }); return true
  }).then((ok) => { setBusy(false); if (ok) onDone() }) }
  return <div className="builder stack places"><div className="heading"><h1>{first ? 'Every tool in its place' : 'Where this belongs'}</h1><p className="lead">{plan.note ?? 'Our recommendation, from what you told us. Tap to change it.'} {CHIEF.name} can read {all.length === 1 ? 'it' : 'all of them'} either way.</p></div>
    {all.map((c) => { const said = plan.places.filter((p) => p.connection === c.id), rest = s.workspaces.filter((w) => !said.some((p) => p.workspace === w.id)); return <section key={c.id} aria-label={c.name}><h3><Icon name={SERVICES[c.kind].icon} size={17} />{c.name}</h3>
      {said.length > 0 && <div className="offers">{said.map((p) => { const w = s.workspaces.find((x) => x.id === p.workspace); return w && <button key={w.id} type="button" className="offer" aria-pressed={!!at[c.id]?.includes(w.id)} onClick={() => flip(c.id, w.id)}><Seal look={lookFor(s.settings.looks, w)} size={36} /><span className="grow"><strong>{w.name}</strong><small>{p.why}</small></span><span className="tickmark"><Icon name="check" size={14} /></span></button> })}</div>}
      {rest.length > 0 && <div className="chips" role="group" aria-label={`Other workspaces for ${c.name}`}><span className="help">{said.length ? 'Also add to' : 'Nothing fits by itself. Add it to'}</span>{rest.map((w) => <button key={w.id} type="button" aria-pressed={!!at[c.id]?.includes(w.id)} onClick={() => flip(c.id, w.id)}>{w.name}</button>)}</div>}</section> })}
    {fresh && <section aria-label="A new workspace"><h3><Icon name="plus" size={17} />Worth its own workspace</h3><div className="offers"><button type="button" className="offer" aria-pressed={grow} onClick={() => setGrow(!grow)}><Seal look={fresh.workspace} size={36} /><span className="grow"><strong>{fresh.workspace.name}</strong><small>{fresh.why}</small></span><span className="tickmark"><Icon name="check" size={14} /></span></button></div></section>}
    {plan.missing.length > 0 && <section aria-label="Would help too"><h3><Icon name="plug" size={17} />Would help too</h3>{plan.missing.map((m) => <p key={m.service + m.workspace} className="help"><strong>{m.service}</strong> for {s.workspaces.find((w) => w.id === m.workspace)?.name}. {m.why}</p>)}<p className="help">Connect more at any time in Settings, Connections.</p></section>}
    {any && <label className="tick"><input type="checkbox" checked={daily} onChange={(e) => setDaily(e.target.checked)} /><span>Bring in what is new every morning, before my daily brief. Each workspace gets the detail, and the brief gets the highlights. The first one starts {first ? 'when you open the app' : 'now'}.</span></label>}
    {any && daily && <Open sure={sure} set={setSure} />}
    <div className="actions"><button type="button" className="quiet" onClick={onDone}>Decide later</button><span className="grow" /><button type="button" className="primary big" disabled={busy || (any && daily && s.isPublic !== false && !sure)} onClick={use}>{busy ? 'Setting up' : 'Use this'}</button></div>
    {any && daily && <p className="help center">Nothing is saved without your approval. Each morning uses a little of your Claude budget.</p>}</div>
}

/** A workspace's own morning update: whether, how often, and what to look for. */
export function Morning({ id }: { id: string }) {
  const { s, api, act, open } = useStore(), was = s.settings.pulls[id], from = s.connections.filter((c) => !c.workspaces || c.workspaces.includes(id)), [look, setLook] = useState(was?.look ?? ''), [sure, setSure] = useState(false), on = !!was?.on, pulling = s.pulling.includes(id)
  const set = (p: { on?: boolean; days?: 'day' | 'weekday' | 'weekly'; look?: string }) => void act(() => api.pullSet({ workspace: id, on, days: was?.days ?? 'day', look, publicOk: sure, ...p }))
  return <div className="morning"><h3>Morning update</h3><p className="help">{from.length ? `Reads what is new in ${from.map((c) => c.name).join(', ')} before your daily brief at ${s.settings.brief.at}, and drafts any changes for you to approve.` : 'Connect a service to this workspace in Settings, Connections, and it can bring in what is new each morning.'}</p>
    {from.length > 0 && <>{!on && <Open sure={sure} set={setSure} />}<label className="tick"><input type="checkbox" checked={on} disabled={!on && s.isPublic !== false && !sure} onChange={(e) => set({ on: e.target.checked })} /><span>Bring in what is new</span></label>
      {on && <><select className="field" aria-label="How often to bring in what is new" value={was!.days} onChange={(e) => set({ days: e.target.value as 'day' })}><option value="day">Every day</option><option value="weekday">Weekdays</option><option value="weekly">Mondays</option></select><label>What to look for<textarea className="field" rows={3} maxLength={1000} value={look} onChange={(e) => setLook(e.target.value)} onBlur={() => { if (look !== was!.look) set({ look }) }} /></label><button type="button" className="secondary" disabled={pulling || !s.hasKey} onClick={() => void act(async () => open((await api.pullNow({ workspace: id })).id))}>{pulling ? 'Reading now' : 'Bring it in now'}</button></>}</>}</div>
}
