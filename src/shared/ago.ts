/** When something was, the way a person would say it. */
export function ago(at: string, now = new Date()): string {
  const d = new Date(at), minutes = Math.floor((now.getTime() - d.getTime()) / 60_000), days = Math.round((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86_400_000), some = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'} ago`
  if (Number.isNaN(minutes)) return 'some time ago'
  if (minutes < 2) return 'a moment ago'; if (minutes < 60) return some(minutes, 'minute'); if (days < 1 || minutes < 360) return some(Math.floor(minutes / 60), 'hour'); if (days === 1) return 'yesterday'
  if (days < 7) return `on ${d.toLocaleDateString('en-US', { weekday: 'long' })}`
  return `on ${d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) })}`
}
