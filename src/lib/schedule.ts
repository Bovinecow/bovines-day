import type { DayPref, Task } from './types'

// A "day key" is a local calendar date string, YYYY-MM-DD. The day starts at
// `dayStartHour`, so finishing something at 1am still counts for "yesterday".

export function dayKey(ts: number, dayStartHour = 0): string {
  const d = new Date(ts - dayStartHour * 3600_000)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function keyToUTC(key: string): number {
  const [y, m, d] = key.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

export function addDays(key: string, n: number): string {
  const d = new Date(keyToUTC(key) + n * 86400_000)
  return d.toISOString().slice(0, 10)
}

/** Whole days from a to b (b - a). */
export function diffDays(a: string, b: string): number {
  return Math.round((keyToUTC(b) - keyToUTC(a)) / 86400_000)
}

export function weekday(key: string): number {
  return new Date(keyToUTC(key)).getUTCDay()
}

export function isWeekend(key: string): boolean {
  const w = weekday(key)
  return w === 0 || w === 6
}

// ---- Work days ----
// A work day = one of your usual work weekdays (Mon–Fri by default) that you
// haven't marked "no work". Weekends are never work days. Set from settings.
let workWeekdays = [1, 2, 3, 4, 5]
let noWork = new Set<string>()
export function setWorkCalendar(days: number[], noWorkDays: string[]) {
  workWeekdays = days.filter((d) => d >= 1 && d <= 5)
  noWork = new Set(noWorkDays)
}
export function isWorkDay(key: string): boolean {
  return workWeekdays.includes(weekday(key)) && !noWork.has(key)
}

/** 'weekdays' means work days, 'weekends' means days without work (stored names kept for sync). */
export function prefMatches(pref: DayPref, key: string): boolean {
  if (pref === 'any') return true
  return pref === 'weekends' ? !isWorkDay(key) : isWorkDay(key)
}

export type DueState =
  | { state: 'due'; overdueDays: number } // show today
  | { state: 'waiting'; overdueDays: number } // due, but today doesn't match its day preference
  | { state: 'doneToday' }
  | { state: 'skippedToday' } // marked "not needed" today
  | { state: 'later'; next: string } // next due day key
  | { state: 'finished' } // one-time task completed
  | { state: 'someday' }

export function dueState(task: Task, today: string, dayStartHour: number): DueState {
  const lastKey = task.lastDone != null ? dayKey(task.lastDone, dayStartHour) : undefined
  const skipKey = task.lastSkipped != null ? dayKey(task.lastSkipped, dayStartHour) : undefined
  // The schedule restarts from whichever is later: done or "not needed".
  const baseKey = skipKey && (!lastKey || skipKey > lastKey) ? skipKey : lastKey
  if (task.type === 'someday') return lastKey === today ? { state: 'doneToday' } : { state: 'someday' }

  // A planned day (pushed, or moved in the Week view) overrides the schedule until done.
  if (task.snoozeUntil && !task.completedAt) {
    if (task.snoozeUntil > today) return { state: 'later', next: task.snoozeUntil }
    if (lastKey !== today && skipKey !== today) return { state: 'due', overdueDays: diffDays(task.snoozeUntil, today) }
  }

  if (task.type === 'one_time') {
    if (task.completedAt) {
      return dayKey(task.completedAt, dayStartHour) === today ? { state: 'doneToday' } : { state: 'finished' }
    }
    return withPref(task.dayPref, today, 0)
  }

  // recurring
  if (lastKey === today) return { state: 'doneToday' }
  if (skipKey === today) return { state: 'skippedToday' }
  const sched = task.schedule ?? { kind: 'interval', every: 1 }

  if (sched.kind === 'interval') {
    if (!baseKey) return withPref(task.dayPref, today, 0)
    const next = addDays(baseKey, Math.max(1, sched.every))
    if (next > today) return { state: 'later', next }
    return withPref(task.dayPref, today, diffDays(next, today))
  }

  // fixed days of the week
  const days = sched.days.length ? sched.days : [0, 1, 2, 3, 4, 5, 6]
  // most recent scheduled day on or before today
  let scheduled: string | undefined
  for (let i = 0; i < 7; i++) {
    const k = addDays(today, -i)
    if (days.includes(weekday(k))) {
      scheduled = k
      break
    }
  }
  const createdKey = dayKey(task.createdAt, dayStartHour)
  const coveredUntil = baseKey ?? addDays(createdKey, -1)
  if (scheduled && scheduled > coveredUntil && scheduled >= createdKey) {
    return withPref(task.dayPref, today, diffDays(scheduled, today))
  }
  for (let i = 1; i <= 7; i++) {
    const k = addDays(today, i)
    if (days.includes(weekday(k))) return { state: 'later', next: k }
  }
  return { state: 'later', next: addDays(today, 7) }
}

function withPref(pref: DayPref, today: string, overdueDays: number): DueState {
  return prefMatches(pref, today) ? { state: 'due', overdueDays } : { state: 'waiting', overdueDays }
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const WEEKDAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

export function relativeDay(key: string, today: string): string {
  const n = diffDays(today, key)
  if (n === 0) return 'today'
  if (n === 1) return 'tomorrow'
  if (n === -1) return 'yesterday'
  if (n > 1 && n < 7) return WEEKDAYS[weekday(key)]
  if (n > 0) return `in ${n} days`
  return `${-n} days ago`
}

export function scheduleLabel(task: Task): string {
  if (task.type === 'someday') return 'Someday'
  if (task.type === 'one_time') return 'One-time'
  const s = task.schedule
  if (!s) return 'Repeats'
  if (s.kind === 'interval') return s.every === 1 ? 'Daily' : `Every ${s.every} days`
  if (s.days.length === 7) return 'Every day'
  if (s.days.length === 0) return 'No days picked'
  const sorted = [...s.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
  return sorted.map((d) => WEEKDAYS[d]).join(', ')
}

export function sinceLabel(ts: number | undefined, today: string, dayStartHour: number): string {
  if (ts == null) return 'never done'
  const n = diffDays(dayKey(ts, dayStartHour), today)
  if (n <= 0) return 'done today'
  if (n === 1) return 'done yesterday'
  return `done ${n} days ago`
}

function nextPrefDay(pref: DayPref, from: string): string {
  let k = from
  for (let i = 0; i < 7 && !prefMatches(pref, k); i++) k = addDays(k, 1)
  return k
}

export interface Occurrence {
  day: string
  first: boolean // the next real occurrence (movable); later ones are projections
  overdueDays: number
}

/**
 * Days in [today, today+days) on which a task is expected, assuming each
 * occurrence gets done on its day. Used by the Week view.
 */
export function occurrences(task: Task, today: string, dayStartHour: number, days = 7): Occurrence[] {
  const end = addDays(today, days)
  const d = dueState(task, today, dayStartHour)
  let first: string | undefined
  let overdue = 0
  if (d.state === 'due') {
    first = today
    overdue = d.overdueDays
  } else if (d.state === 'waiting') {
    first = nextPrefDay(task.dayPref, today)
    overdue = d.overdueDays
  } else if (d.state === 'later') {
    first = task.snoozeUntil === d.next ? d.next : nextPrefDay(task.dayPref, d.next)
  } else if ((d.state === 'doneToday' || d.state === 'skippedToday') && task.type === 'recurring') {
    const after = dueState({ ...task, snoozeUntil: undefined }, addDays(today, 1), dayStartHour)
    if (after.state === 'later') first = nextPrefDay(task.dayPref, after.next)
    else if (after.state === 'due' || after.state === 'waiting') first = nextPrefDay(task.dayPref, addDays(today, 1))
  }
  const out: Occurrence[] = []
  if (!first || first >= end) return out
  out.push({ day: first, first: true, overdueDays: overdue })
  if (task.type !== 'recurring') return out
  const s = task.schedule ?? { kind: 'interval' as const, every: 1 }
  let cur = first
  for (let guard = 0; guard < days; guard++) {
    let next: string
    if (s.kind === 'interval') next = nextPrefDay(task.dayPref, addDays(cur, Math.max(1, s.every)))
    else {
      next = addDays(cur, 1)
      const set = s.days.length ? s.days : [0, 1, 2, 3, 4, 5, 6]
      while (!set.includes(weekday(next))) next = addDays(next, 1)
    }
    if (next >= end) break
    out.push({ day: next, first: false, overdueDays: 0 })
    cur = next
  }
  return out
}
