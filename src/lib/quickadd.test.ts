import { describe, expect, it } from 'vitest'
import { parseQuick } from './quickadd'

const MON = '2026-12-21'
const areas = ['home', 'friends']

describe('parseQuick', () => {
  it('plain title', () => {
    expect(parseQuick('buy cat litter', MON, areas)).toMatchObject({ title: 'Buy cat litter', tags: [] })
  })
  it('day, minutes and category words', () => {
    const p = parseQuick('call mom tomorrow 15m fun', MON, areas)
    expect(p).toMatchObject({ title: 'Call mom', day: '2026-12-22', minutes: 15, category: 'fun' })
    expect(p.tags.map((t) => t.kind)).toEqual(['day', 'minutes', 'category'])
  })
  it('weekday names go to the next one, dropping "on"', () => {
    expect(parseQuick('pay rent on friday', MON, areas)).toMatchObject({ title: 'Pay rent', day: '2026-12-25' })
    expect(parseQuick('gym monday', MON, areas).day).toBe('2026-12-28') // next Monday, not today
  })
  it('someday, hours, #area and #friction', () => {
    expect(parseQuick('learn guitar someday 1.5h #friends #dread', MON, areas)).toMatchObject({
      title: 'Learn guitar', someday: true, minutes: 90, area: 'friends', friction: 'dread',
    })
  })
  it('an ignored word stays in the title', () => {
    const p = parseQuick('fun run', MON, areas, new Set(['fun']))
    expect(p).toMatchObject({ title: 'Fun run', tags: [] })
    expect(p.category).toBeUndefined()
  })
  it('unknown #words stay in the title', () => {
    expect(parseQuick('fix #bike', MON, areas).title).toBe('Fix #bike')
  })
  it('reads "20 min" and "1 hour" written as two words', () => {
    expect(parseQuick('practiced guitar 20 min', '2026-12-22', ['home'])).toMatchObject({ title: 'Practiced guitar', minutes: 20 })
    expect(parseQuick('long walk 1 hour', '2026-12-22', ['home'])).toMatchObject({ title: 'Long walk', minutes: 60 })
    expect(parseQuick('read 5 chapters', '2026-12-22', ['home']).minutes).toBeUndefined()
  })
})
