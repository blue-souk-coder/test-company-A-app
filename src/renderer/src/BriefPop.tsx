import { useStore } from './store'
import { IconButton } from './Icon'

const day = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
/** Whether there is something to say: today's brief has come and nobody has opened it, or days went by without one. */
export function useBriefPop(): boolean { const { s, phone } = useStore(), set = s.settings; return !phone && !s.brief.writing && set.lastBrief === day() && ((!!set.briefChat && set.briefRead !== set.briefChat) || set.missed > 0) }
/** One small card, wherever the person is. Today's brief first, and the days they missed if they want them. */
export function BriefPop() {
  const { s, api, act, open } = useStore(), set = s.settings, fresh = set.briefRead !== set.briefChat, n = set.missed, days = n === 1 ? '1 day' : `${n} days`
  if (!useBriefPop()) return null
  return <section className="care-card small brief-pop" role="dialog" aria-label="Daily brief"><header><h2>{fresh ? 'Your brief is ready' : `You missed ${days}`}</h2><IconButton name="close" label="Close" onClick={() => void act(() => api.catchUp({ yes: false }))} /></header>
    {n > 0 && <p>{fresh ? `You also missed ${days}.` : 'Want a short summary?'}</p>}
    <div className="actions">{n > 0 && <button className={fresh ? 'secondary' : 'primary'} onClick={() => void act(async () => { const c = await api.catchUp({ yes: true }); if (c) open(c.id) })}>{n === 1 ? 'Sum up that day' : `Sum up ${days}`}</button>}{fresh && <button className="primary" onClick={() => open(set.briefChat!)}>Open it</button>}</div></section>
}
