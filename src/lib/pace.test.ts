import { describe, expect, it } from 'vitest'
import { howTo } from './howto'
import { pace, type PaceItem } from './pace'
import { byNeglect, minutesOf, rotates } from './subtasks'
import type { Task } from './types'

const T = '2026-12-30'
const task = (p: Partial<Task>): Task => ({
  id: p.title ?? 'x', updatedAt: 0, title: 'x', category: 'chore', area: 'home', type: 'recurring', schedule: { kind: 'interval', every: 7 },
  dayPref: 'any', minutes: 10, friction: 'meh', firstStep: '', completionMode: 'all_or_nothing', pushCount: 0, createdAt: 0, ...p,
})
const item = (p: Partial<Task>, overdueDays = 0): PaceItem => ({ t: task(p), d: { state: 'due', overdueDays } })
const ids = (xs: PaceItem[]) => xs.map((x) => x.t.id)

describe('pace', () => {
  const due = [item({ title: 'groceries', minutes: 45 }, 3), item({ title: 'spray', minutes: 1, friction: 'easy' }), item({ title: 'litter', minutes: 5 })]
  it('fits the list to the energy', () => {
    const low = pace(due, 'low', 15, 0, T)
    expect(ids(low.plan)).toEqual(['spray', 'litter'])
    expect(ids(low.rest)).toEqual(['groceries'])
    expect(pace(due, 'good', 120, 0, T).rest).toEqual([])
  })
  it('does not refill the list as you finish things', () => {
    expect(ids(pace(due.slice(0, 2), 'low', 6, 5, T).plan)).toEqual(['spray'])
    expect(pace([due[0]], 'low', 6, 6, T).plan).toEqual([])
  })
  it('keeps one small thing even when nothing fits, and anything planned for today', () => {
    expect(ids(pace([due[0]], 'low', 15, 0, T).plan)).toEqual(['groceries'])
    expect(ids(pace([...due, item({ title: 'dentist', minutes: 60, snoozeUntil: T })], 'low', 15, 0, T).plan)).toContain('dentist')
  })
  it('puts breathers between stretches, not at the end', () => {
    const p = pace([item({ title: 'a', minutes: 30 }), item({ title: 'b', minutes: 30 })], 'okay', 60, 0, T)
    expect([...p.breakAfter]).toEqual(['a'])
  })
})

describe('parts', () => {
  const vac = task({ id: 'seed-vacuum', minutes: 20 })
  it('takes turns: never noted first, then longest ago', () => {
    const subs = [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }, { id: 'c', title: 'C' }]
    expect(byNeglect(subs, new Map([['a', 50], ['b', 20]])).map((s) => s.id)).toEqual(['c', 'b', 'a'])
  })
  it('counts one part as the job, unless turned off', () => {
    expect(rotates(vac)).toBe(true)
    expect(minutesOf(vac)).toBe(4)
    expect(minutesOf({ ...vac, rotate: false })).toBe(20)
  })
  it('finds the right guide for the right sink', () => {
    expect(howTo('Sink', 'Clean bathroom')?.title).toBe('Bathroom sink')
    expect(howTo('Kitchen sink', 'Clean kitchen')?.title).toBe('Kitchen sink')
    expect(howTo('Kitchen', 'Vacuum')?.title).toBe('Vacuuming the kitchen')
    expect(howTo('Call mom')).toBeUndefined()
    expect(howTo('Shower')).toBeUndefined()
  })
})
