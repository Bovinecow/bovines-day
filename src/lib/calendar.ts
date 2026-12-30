import { addDays, weekday } from './schedule'
import type { CalEvent } from './types'

/** Whole weeks (Monday first) that cover the month of `monthKey` (YYYY-MM). */
export function monthGrid(monthKey: string): string[] {
  const first = `${monthKey}-01`
  const start = addDays(first, -((weekday(first) + 6) % 7))
  const out: string[] = []
  for (let d = start; out.length < 28 || d.slice(0, 7) === monthKey || out.length % 7; d = addDays(d, 1)) out.push(d)
  return out
}
export function addMonths(monthKey: string, n: number): string {
  const [y, m] = monthKey.split('-').map(Number)
  const i = y * 12 + (m - 1) + n
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`
}
export const onDay = (e: CalEvent, day: string) => e.day <= day && day <= (e.endDay ?? e.day)

export function timeLabel(time: string): string {
  const [h, m] = time.split(':').map(Number)
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}
