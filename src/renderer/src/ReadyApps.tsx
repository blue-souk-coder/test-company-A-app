import { useState } from 'react'
import type { Listed } from '../../shared/org'
import { calledKind } from '../../shared/orgwords'
import { isGoogle, type GoogleKind } from '../../shared/services'
import { Icon } from './Icon'
import { SERVICES } from './Connections'
import { useStore } from './store'

/** The apps an administrator put on everyone's list. One click each, and every person signs in as themselves. */
export function ReadyApps({ kinds, by, workspaces = null }: { kinds: Listed[]; by: string; workspaces?: string[] | null }) {
  const { s, api, act } = useStore(), [busy, setBusy] = useState(''), has = (k: Listed) => s.connections.some((c) => c.kind === k && c.ok), google = kinds.filter(isGoogle) as GoogleKind[], coming = s.shared.waiting.find((w) => w.id === 'google-file'), rest = kinds.filter((k) => !isGoogle(k)), left = google.filter((k) => !has(k))
  const go = (id: string, job: () => Promise<unknown>) => { setBusy(id); void act(job).finally(() => setBusy('')) }
  const Tile = ({ id, name, line, icon, on, wait, press }: { id: string; name: string; line: string; icon: Parameters<typeof Icon>[0]['name']; on: boolean; wait?: string; press: () => void }) => <div className="set"><Icon name={icon} size={20} /><span><strong>{name}</strong><small>{line}</small></span><div className="set-do">{on ? <span className="light">Connected</span> : wait ? <span className="light off">{wait}</span> : <button type="button" className="secondary" aria-label={`Sign in to ${name}`} disabled={!!busy} onClick={press}>{busy === id ? 'Waiting' : 'Sign in'}</button>}</div></div>
  return <div className="rows"><div>
    {google.length > 0 && <Tile id="google" name="Google" icon="globe" on={!left.length} line={s.googleReady ? `${google.map((k) => calledKind(k as Listed).replace('Google ', '')).join(', ')}. One sign-in for all of it.` : coming ? `Waiting for ${coming.by} to share this. It arrives by itself.` : `Nothing is missing on your side. Once ${by} shares it, it is ready in Settings, under Connections.`} {...(s.googleReady ? {} : { wait: 'Not ready yet' })} press={() => go('google', () => api.connectionGoogle({ kinds: left, workspaces }))} />}
    {rest.map((k) => <Tile key={k} id={k} name={calledKind(k)} icon={SERVICES[k].icon} line={SERVICES[k].line} on={has(k)} press={() => go(k, () => api.connectionAdd({ kind: k, name: SERVICES[k].name, workspaces }))} />)}</div></div>
}
