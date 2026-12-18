import { describe, expect, it } from 'vitest'
import { addDays, dayKey, diffDays, dueState, occurrences } from './schedule'
import type { Task } from './types'

const at = (key: string, hour = 12) => new Date(`${key}T${String(hour).padStart(2, '0')}:00:00`).getTime()

function task(p: Partial<Task>): Task {
  return {
    id: 't', updatedAt: 0, title: 'T', category: 'chore', area: 'home', type: 'recurring',
    dayPref: 'any', minutes: 5, friction: 'meh', firstStep: '', completionMode: 'all_or_nothing',
    pushCount: 0, createdAt: at('2026-12-01'), ...p,
  }
}

describe('day keys', () => {
  it('counts late nights as the previous day', () => {
    expect(dayKey(at('2026-12-17', 2), 4)).toBe('2026-12-16')
    expect(dayKey(at('2026-12-17', 5), 4)).toBe('2026-12-17')
  })
  it('does date math across months', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
    expect(diffDays('2026-12-30', '2027-01-02')).toBe(3)
  })
})

describe('interval schedules', () => {
  const t = task({ schedule: { kind: 'interval', every: 2 } })
  it('is due when never done', () => expect(dueState(t, '2026-12-17', 0).state).toBe('due'))
  it('waits N days after last done', () => {
    const done = { ...t, lastDone: at('2026-12-16') }
    expect(dueState(done, '2026-12-17', 0)).toEqual({ state: 'later', next: '2026-12-18' })
    expect(dueState(done, '2026-12-18', 0)).toEqual({ state: 'due', overdueDays: 0 })
    expect(dueState(done, '2026-12-20', 0)).toEqual({ state: 'due', overdueDays: 2 })
  })
  it('shows done today', () => {
    expect(dueState({ ...t, lastDone: at('2026-12-17') }, '2026-12-17', 0).state).toBe('doneToday')
  })
  it('respects weekend preference', () => {
    const w = { ...t, dayPref: 'weekends' as const }
    expect(dueState(w, '2026-12-17', 0).state).toBe('waiting') // Thursday
    expect(dueState(w, '2026-12-19', 0).state).toBe('due') // Saturday
  })
})

describe('fixed weekday schedules', () => {
  const t = task({ schedule: { kind: 'days', days: [1, 3, 5] } }) // Mon Wed Fri
  it('is due on a scheduled day', () => {
    expect(dueState(t, '2026-12-16', 0)).toEqual({ state: 'due', overdueDays: 0 }) // Wed
  })
  it('stays overdue until done', () => {
    expect(dueState(t, '2026-12-17', 0)).toEqual({ state: 'due', overdueDays: 1 }) // Thu, missed Wed
  })
  it('is not due once the last scheduled day was covered', () => {
    const done = { ...t, lastDone: at('2026-12-16') }
    expect(dueState(done, '2026-12-17', 0)).toEqual({ state: 'later', next: '2026-12-18' })
  })
  it('does not count days before the task existed', () => {
    const fresh = { ...t, createdAt: at('2026-12-17') }
    expect(dueState(fresh, '2026-12-17', 0)).toEqual({ state: 'later', next: '2026-12-18' })
  })
})

describe('one-time and someday', () => {
  it('one-time is due until completed', () => {
    const t = task({ type: 'one_time' })
    expect(dueState(t, '2026-12-17', 0).state).toBe('due')
    expect(dueState({ ...t, completedAt: at('2026-12-17') }, '2026-12-17', 0).state).toBe('doneToday')
    expect(dueState({ ...t, completedAt: at('2026-12-15') }, '2026-12-17', 0).state).toBe('finished')
  })
  it('snoozed tasks wait', () => {
    expect(dueState(task({ type: 'one_time', snoozeUntil: '2026-12-18' }), '2026-12-17', 0).state).toBe('later')
  })
  it('someday is never due', () => {
    expect(dueState(task({ type: 'someday' }), '2026-12-17', 0).state).toBe('someday')
  })
})

describe('not needed (skip)', () => {
  const t = task({ schedule: { kind: 'interval', every: 3 }, lastDone: at('2026-12-10') })
  it('shows as skipped today', () => {
    expect(dueState({ ...t, lastSkipped: at('2026-12-17') }, '2026-12-17', 0).state).toBe('skippedToday')
  })
  it('restarts an interval from the skip day', () => {
    expect(dueState({ ...t, lastSkipped: at('2026-12-17') }, '2026-12-19', 0)).toEqual({ state: 'later', next: '2026-12-20' })
    expect(dueState({ ...t, lastSkipped: at('2026-12-17') }, '2026-12-20', 0)).toEqual({ state: 'due', overdueDays: 0 })
  })
  it('covers a missed weekday', () => {
    const w = task({ schedule: { kind: 'days', days: [3] }, lastSkipped: at('2026-12-16') }) // skipped Wed
    expect(dueState(w, '2026-12-17', 0).state).toBe('later')
  })
  it('done today wins over skipped today', () => {
    expect(dueState({ ...t, lastSkipped: at('2026-12-17', 9), lastDone: at('2026-12-17', 10) }, '2026-12-17', 0).state).toBe('doneToday')
  })
})

describe('planned day (push / move)', () => {
  const t = task({ schedule: { kind: 'interval', every: 7 }, lastDone: at('2026-12-15') })
  it('moving earlier makes it due that day', () => {
    expect(dueState({ ...t, snoozeUntil: '2026-12-17' }, '2026-12-17', 0)).toEqual({ state: 'due', overdueDays: 0 })
  })
  it('pushed tasks wait, then become due', () => {
    const p = task({ snoozeUntil: '2026-12-18' })
    expect(dueState(p, '2026-12-17', 0)).toEqual({ state: 'later', next: '2026-12-18' })
    expect(dueState(p, '2026-12-19', 0)).toEqual({ state: 'due', overdueDays: 1 })
  })
})

describe('week occurrences', () => {
  it('projects an interval through the week', () => {
    const t = task({ schedule: { kind: 'interval', every: 2 }, lastDone: at('2026-12-16') })
    expect(occurrences(t, '2026-12-17', 0).map((o) => o.day)).toEqual(['2026-12-18', '2026-12-20', '2026-12-22'])
  })
  it('puts due tasks on today and respects weekend preference', () => {
    const t = task({ schedule: { kind: 'interval', every: 7 }, dayPref: 'weekends' })
    expect(occurrences(t, '2026-12-17', 0)[0].day).toBe('2026-12-19') // Thu → Sat
  })
  it('projects weekday schedules', () => {
    const t = task({ schedule: { kind: 'days', days: [1, 3, 5] }, lastDone: at('2026-12-16') })
    expect(occurrences(t, '2026-12-17', 0).map((o) => o.day)).toEqual(['2026-12-18', '2026-12-21', '2026-12-23'])
  })
  it('one-time tasks appear once; done-today recurring moves to the next', () => {
    expect(occurrences(task({ type: 'one_time' }), '2026-12-17', 0)).toHaveLength(1)
    const d = task({ schedule: { kind: 'interval', every: 1 }, lastDone: at('2026-12-17') })
    expect(occurrences(d, '2026-12-17', 0)[0].day).toBe('2026-12-18')
  })
})
