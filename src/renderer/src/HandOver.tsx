import { useState } from 'react'
import type { Person } from '../../shared/org'
import type { Handover } from '../../shared/shared'
import { Icon } from './Icon'
import { Line, Rows } from './Settings'
import { useStore } from './store'

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase(), Good = () => <span className="light">Checked with GitHub</span>, list = (all: string[]) => (all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`)
/** Who can still get in, for whoever takes an organization over. A check mark only ever follows GitHub's own answer. */
export function HandOver({ listed, onGone }: { listed: Person[]; onGone: () => void }) {
  const { s, api, act } = useStore(), [h, setH] = useState<Handover | null>(null), [busy, setBusy] = useState('')
  const look = () => { setBusy('look'); void act(async () => setH(await api.orgHandover())).finally(() => setBusy('')) }, web = (path: string) => void act(() => api.openExternal({ url: `https://github.com/${path}` }))
  if (!h) return <Rows title="Handing over"><Line title="See who can still get in" note="When somebody set this up for you, or an owner leaves. The app asks GitHub."><button type="button" className="secondary" disabled={!!busy} onClick={look}>{busy ? 'Asking GitHub' : 'Check'}</button></Line></Rows>
  const people = `orgs/${h.org}/people`, known = (l: string) => listed.some((p) => same(p.login, l)), second = h.owners?.filter((o) => !o.you && o.listed) ?? [], extra = h.owners?.filter((o) => !o.you && !o.listed) ?? [], pending = h.pending?.filter((p) => !known(p.login)) ?? []
  const silent = h.owner === null || !h.owners || !h.others || !h.pending || !h.machines, done = !silent && h.owner && second.length > 0 && !extra.length && !h.others!.length && !pending.length && !h.machines!.length
  const keys = s.shared.items.filter((i) => i.had.length && i.kind !== 'google-file').map((i) => i.name)
  const shut = (login: string) => { setBusy(login); void act(async () => { try { await api.orgShut({ login }) } finally { onGone(); setH(await api.orgHandover()) } }).finally(() => setBusy('')) }
  const Go = ({ to = people, children = 'Open GitHub' }: { to?: string; children?: string }) => <button type="button" className="secondary" onClick={() => web(to)}>{children}</button>
  return <Rows title="Handing over">
    <Line title={h.owner ? 'You own this organization' : h.owner === null ? 'GitHub did not say whether you own this' : 'You do not own this organization yet'} note={h.owner ? undefined : h.owner === null ? 'Try again in a minute.' : 'An owner can change that on GitHub, under People. Until then, GitHub does not tell you who else owns it.'}>{h.owner ? <Good /> : <Go />}</Line>
    {h.owners && <Line title="A second owner from your team" note={second.length ? list(second.map((o) => o.name)) : 'Nobody yet. With only one owner, a lost account could lock everyone out.'}>{second.length ? <Good /> : <Go />}</Line>}
    {extra.map((o) => <Line key={o.login} title={o.name} note={<span className="needs-text">Owns the organization, and is not on your list. Can see and change everything.</span>}><Go>Remove on GitHub</Go></Line>)}
    {h.others?.map((o) => <Line key={o.login} title={o.login} note={<span className="needs-text">{o.how === 'invited' ? 'Was invited, and is not on your list. Can still say yes.' : `Not on your list. Can still ${o.admin ? 'see and change' : 'see'} everything.`}</span>}>{o.how === 'member' ? <Go>Remove on GitHub</Go> : <button type="button" className="secondary" aria-label={`Remove ${o.login}`} disabled={!!busy} onClick={() => shut(o.login)}>{busy === o.login ? 'Removing' : 'Remove'}</button>}</Line>)}
    {pending.map((p) => <Line key={p.login} title={p.login} note={<span className="needs-text">Was invited to {p.admin ? 'own' : 'join'} the organization, and is not on your list.</span>}><Go to={`orgs/${h.org}/people/pending_invitations`}>Take it back on GitHub</Go></Line>)}
    {!!h.machines?.length && <Line title={h.machines.length === 1 ? 'A key that opens it for a computer' : `${h.machines.length} keys that open it for a computer`} note={<span className="needs-text">{list(h.machines)}. Remove any you do not know.</span>}><Go to={`${s.settings.repo}/settings/keys`} /></Line>}
    {silent && <Line title="GitHub did not answer everything" note="So nothing here is called finished. An owner sees the whole answer." />}
    <div className={done ? 'handed good' : 'handed'} role="status">{done && <Icon name="check" size={20} />}<span><strong>{done ? 'Only your people can get in' : 'Not finished yet'}</strong><small>{done ? `GitHub says so, as of now. ${h.inside} ${h.inside === 1 ? 'person' : 'people'} on your list can open it.` : 'Deal with what is above, then check again.'} Nobody can take back a file or key that was already copied.{keys.length > 0 && ` Replace ${keys.length === 1 ? 'this key' : 'these keys'}: ${list(keys)}.`}</small></span><button type="button" className="secondary" disabled={!!busy} onClick={look}>{busy === 'look' ? 'Asking GitHub' : 'Check again'}</button></div></Rows>
}
