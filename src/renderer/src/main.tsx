import { createRoot } from 'react-dom/client'
import { macClient } from './client'
import { Shell } from './Shell'
import { Provider } from './store'
import '../../shared/chart.css'
import './theme.css'
import { WINDOWS } from '../../shared/computer'

if (WINDOWS) document.documentElement.classList.add('windows')
createRoot(document.getElementById('root')!).render(<Provider api={macClient()} phone={false} waiting={null}><Shell /></Provider>)
