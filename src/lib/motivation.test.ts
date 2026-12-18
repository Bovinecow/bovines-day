import { describe, expect, it } from 'vitest'
import { creditFor, streaks, unlockedIds, weekOf, type DayCounts } from './motivation'

const R = { chore: 1, fun: 1, growth: 1 }
const good: DayCounts = { chore: 1, fun: 1, growth: 1 }
const meh: DayCounts = { chore: 2, fun: 0, growth: 1 }
const map = (o: Record<string, DayCounts>) => new Map(Object.entries(o))

// 2026-12-14 is a Monday
describe('streaks', () => {
  it('weekOf gives Monday', () => {
    expect(weekOf('2026-12-20')).toBe('2026-12-14')
    expect(weekOf('2026-12-14')).toBe('2026-12-14')
  })
  it('counts good days in a row; today unfinished does not break it', () => {
    const s = streaks(map({ '2026-12-15': good, '2026-12-16': good, '2026-12-17': good, '2026-12-18': meh }), '2026-12-18', R, 1)
    expect(s).toMatchObject({ current: 3, best: 3, goodDays: 3, todayMet: false })
  })
  it('one freeze per week covers a single miss', () => {
    const s = streaks(map({ '2026-12-14': good, '2026-12-15': meh, '2026-12-16': good, '2026-12-17': good }), '2026-12-17', R, 1)
    expect(s.current).toBe(3)
    expect(s.frozen).toEqual(['2026-12-15'])
    expect(s.freezesLeftThisWeek).toBe(0)
  })
  it('a second miss in the same week breaks it', () => {
    const s = streaks(map({ '2026-12-14': good, '2026-12-15': meh, '2026-12-16': good, '2026-12-17': meh, '2026-12-18': good }), '2026-12-18', R, 1)
    expect(s.current).toBe(1)
    expect(s.best).toBe(2)
  })
  it('gives back a freeze spent on a run that broke anyway', () => {
    // Mon good, Tue+Wed missed (freeze on Tue wasted, run breaks Wed), Thu good, Fri missed → freeze available again
    const s = streaks(map({ '2026-12-14': good, '2026-12-17': good, '2026-12-19': good }), '2026-12-19', R, 1)
    expect(s.current).toBe(2)
    expect(s.frozen).toEqual(['2026-12-18'])
  })
  it('no freeze before any good day', () => {
    const s = streaks(map({ '2026-12-14': meh }), '2026-12-16', R, 1)
    expect(s.current).toBe(0)
    expect(s.freezesLeftThisWeek).toBe(1)
  })
})

describe('jar points and unlocks', () => {
  it('credits', () => {
    expect(creditFor(10, {})).toBe(10)
    expect(creditFor(10, { partial: true })).toBe(5)
    expect(creditFor(10, { oneMoreRound: true })).toBe(15)
    expect(creditFor(10, { partial: true, subId: 'x' })).toBe(0)
  })
  it('unlocks by stats', () => {
    expect(unlockedIds({ best: 7, goodDays: 3, totalDone: 30, jarsUnlocked: 0 })).toEqual(['palette-forest', 'burst-stars', 'palette-ocean'])
  })
})
