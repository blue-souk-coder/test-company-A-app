import type { Recurring } from '../shared/types'

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
/** Is this task due at this minute? Monthly tasks set past the end of a month run on its last day. */
export function isDue(r: Recurring, now: Date): boolean {
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
  if (!r.enabled || r.at !== time) return false
  const day = now.getDay()
  if (r.every === 'day') return true
  if (r.every === 'weekday') return day > 0 && day < 6
  if (r.every === 'weekly') return DAYS[day] === (r.on_day ?? 'monday').toLowerCase()
  const last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
  return now.getDate() === Math.min(Number(r.on_day) || 1, last)
}
