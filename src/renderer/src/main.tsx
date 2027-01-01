import { createRoot } from 'react-dom/client'
import { macClient } from './client'
import { Safe } from './Care'
import { Shell } from './Shell'
import { Provider } from './store'
import { Reset } from './Reset'
import { Music } from './SoundPart'
import { Papers } from './Papers'
import '../../shared/chart.css'
import './theme.css'
import { WINDOWS } from '../../shared/computer'

if (WINDOWS) document.documentElement.classList.add('windows')
const api = macClient()
addEventListener('error', (e) => { if (e.error instanceof Error) void api.crashed({ name: e.error.name, message: e.error.message.slice(0, 4000), stack: String(e.error.stack).slice(0, 20_000) }).catch(() => {}) })
createRoot(document.getElementById('root')!).render(<Safe api={api}><Provider api={api} phone={false} waiting={null}><Music /><Shell /><Reset /><Papers /></Provider></Safe>)
