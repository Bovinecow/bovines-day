import { describe, expect, it } from 'vitest'
import { addMonths, monthGrid, onDay } from './calendar'

describe('calendar', () => {
  it('covers each month in whole weeks from Monday', () => {
    for (let i = 0; i < 24; i++) {
      const m = addMonths('2026-01', i)
      const g = monthGrid(m)
      expect(g.length % 7).toBe(0)
      expect(g).toContain(`${m}-01`)
      expect(g.filter((d) => d.startsWith(m)).length).toBe(new Date(Number(m.slice(0, 4)), Number(m.slice(5)), 0).getDate())
      expect(g.length).toBeLessThanOrEqual(42)
    }
    expect(monthGrid('2027-02')[0]).toBe('2027-02-01')
  })
  it('steps over the year end', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01')
    expect(addMonths('2027-01', -1)).toBe('2026-12')
  })
  it('knows events that last several days', () => {
    const e = { id: 'e', updatedAt: 0, title: 'Trip', day: '2026-12-30', endDay: '2027-01-02', createdAt: 0 }
    expect(onDay(e, '2027-01-01')).toBe(true)
    expect(onDay(e, '2027-01-03')).toBe(false)
  })
})
