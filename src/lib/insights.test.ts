import { describe, expect, it } from 'vitest'
import { insights, lookback, type ReflectionData } from './insights'
import type { Completion, Task } from './types'

const R = { chore: 1, fun: 1, growth: 1 }
const task = (id: string, category: Task['category'], area = 'home', extra: Partial<Task> = {}): Task => ({
  id, updatedAt: 0, title: id, category, area, type: 'recurring', dayPref: 'any', minutes: 10, friction: 'meh', firstStep: '',
  completionMode: 'all_or_nothing', pushCount: 0, createdAt: 0, ...extra,
})
let n = 0
const done = (taskId: string, day: string, partial = false): Completion => ({ id: `c${n++}`, updatedAt: 0, taskId, day, at: Date.parse(`${day}T12:00:00`), partial })
const tasks = new Map([
  ['dishes', task('dishes', 'chore')],
  ['music', task('music', 'fun', 'creativity')],
  ['friend', task('friend', 'growth', 'friends', { pushTotal: 3 })],
])
function data(over: Partial<ReflectionData> = {}): ReflectionData {
  return { completions: [], tasks, ratings: new Map(), checkins: [], chains: [], chainlogs: [], jarUnlocks: [], ...over }
}

describe('lookback', () => {
  it('summarises 7 days by area, good days and ratings', () => {
    const completions = [done('dishes', '2026-12-14'), done('music', '2026-12-14'), done('friend', '2026-12-14'), done('dishes', '2026-12-16'), done('friend', '2026-12-20')]
    const lb = lookback(data({ completions, ratings: new Map([['2026-12-14', 5], ['2026-12-16', 3]]) }), '2026-12-20', R, 4)
    expect(lb.start).toBe('2026-12-14')
    expect(lb.goodDays).toBe(1)
    expect(lb.total).toBe(5)
    expect(lb.meaningful).toBe(3)
    expect(lb.avgRating).toBe(4)
    // friends/creativity (meaningful) come before home chores
    expect(lb.byArea.map((a) => a.area)).toEqual(['friends', 'creativity', 'home'])
    expect(lb.byArea[0].items[0]).toMatchObject({ title: 'friend', n: 2 })
  })
})

describe('insights', () => {
  it('waits for enough rated nights', () => {
    const ins = insights(data({ ratings: new Map([['2026-12-14', 5]]) }), '2026-12-20', R)
    expect(ins[0].waiting).toMatch(/4 more nights/)
  })
  it('compares good days with other days', () => {
    const days = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']
    const completions = days.slice(0, 3).flatMap((d) => [done('dishes', d), done('music', d), done('friend', d)]).concat(days.slice(3).map((d) => done('dishes', d)))
    const ratings = new Map(days.map((d, i) => [d, i < 3 ? 5 : 2]))
    const mix = insights(data({ completions, ratings }), '2026-12-20', R)[0]
    expect(mix.waiting).toBeUndefined()
    expect(mix.lines[0]).toBe('Good days average 😄 5.0, other days 😕 2.0.')
    expect(mix.lines.some((l) => l.startsWith('Best mix: all three'))).toBe(true)
  })
  it('lists the most pushed tasks', () => {
    const r = insights(data(), '2026-12-20', R)[3]
    expect(r.lines[0]).toMatch(/Pushed most: friend \(3×\)/)
  })
  it('start rate from check-ins', () => {
    const checkins = Array.from({ length: 6 }, (_, i) => ({
      id: `k${i}`, updatedAt: 0, at: 0, day: '2026-12-10', rerolls: 0, feeling: i < 3 ? ('low' as const) : ('good' as const),
      outcome: i % 3 === 0 ? ('closed' as const) : ('started' as const), pickKind: 'easiest',
    }))
    const s = insights(data({ checkins }), '2026-12-20', R)[2]
    expect(s.lines[0]).toBe('You started something 67% of the times you asked (6 times).')
    expect(s.lines).toContain('The pick you start most: easiest to start (4×).')
  })
})
