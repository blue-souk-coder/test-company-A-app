import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { phoneClient, type Link } from './client'
import { PhoneShell, PhoneWaiting } from './PhoneShell'
import { Provider } from './store'
import '../../shared/chart.css'
import './theme.css'

let tell: (l: Link) => void = () => {}, last: Link = 'connecting'
const api = phoneClient((l) => { last = l; tell(l) })
function Phone() {
  const [link, setLink] = useState<Link>(last), [round, setRound] = useState(0), [met, setMet] = useState(false)
  useEffect(() => { tell = (l) => { setLink(l); if (l === 'ready') { setMet(true); setRound((n) => n + 1) } }; tell(last) }, [])
  if (link === 'unpaired' || link === 'expired' || !met) return <PhoneWaiting link={link} />
  return <Provider key={met ? 'on' : 'off'} api={api} phone waiting={<PhoneWaiting link={link} />}><Again round={round} /><PhoneShell link={link} /></Provider>
}
/** After a dropped connection, ask for the current state again. */
function Again({ round }: { round: number }) { useEffect(() => { if (round > 1) void api.sync().catch(() => {}) }, [round]); return null }
createRoot(document.getElementById('root')!).render(<Phone />)
