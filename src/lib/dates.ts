export function dayKey(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function toDate(day: string): Date {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d, 12) // noon, so clock changes can't shift the day
}

export function shiftDay(day: string, by: number): string {
  const d = toDate(day)
  d.setDate(d.getDate() + by)
  return dayKey(d)
}

export function dayLabel(day: string, today: string = dayKey()): string {
  if (day === today) return 'Today'
  if (day === shiftDay(today, -1)) return 'Yesterday'
  if (day === shiftDay(today, 1)) return 'Tomorrow'
  return toDate(day).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
}

export function isDayKey(s: unknown): s is string {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && dayKey(toDate(s)) === s
}
