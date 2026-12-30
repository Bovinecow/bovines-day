import { describe, expect, it } from 'vitest'
import { howTo } from './howto'
import { byNeglect, minutesOf, rotates } from './subtasks'
import type { Task } from './types'

const task = (p: Partial<Task>): Task => ({
  id: p.title ?? 'x', updatedAt: 0, title: 'x', category: 'chore', area: 'home', type: 'recurring', schedule: { kind: 'interval', every: 7 },
  dayPref: 'any', minutes: 10, friction: 'meh', firstStep: '', completionMode: 'all_or_nothing', pushCount: 0, createdAt: 0, ...p,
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
