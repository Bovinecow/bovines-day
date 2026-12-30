import { describe, expect, it } from 'vitest'
import { autoChainId, chainHasSequence, findRoutines, grewFrom, runsOf, type Done } from './autochain'

const t = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00Z`).getTime()
const d = (taskId: string, day: string, hhmm: string): Done => ({ taskId, day, at: t(day, hhmm) })
const opts = { gapMin: 30, minDays: 3 }

describe('runsOf', () => {
  it('splits on long gaps and on quick ticks (a list ticked off after the fact)', () => {
    const runs = runsOf(
      [
        d('a', '2026-12-01', '08:00'),
        d('b', '2026-12-01', '08:10'),
        d('c', '2026-12-01', '09:30'), // 80 min later: new run
        d('x', '2026-12-01', '20:00'),
        { taskId: 'y', day: '2026-12-01', at: t('2026-12-01', '20:00') + 10_000 }, // 10 s later: batch
      ],
      30,
    )
    expect(runs).toEqual([{ day: '2026-12-01', ids: ['a', 'b'] }])
  })
})

describe('findRoutines', () => {
  const days = ['2026-12-01', '2026-12-02', '2026-12-03']
  it('finds a sequence repeated on 3 days', () => {
    const done = days.flatMap((day) => [d('dishes', day, '19:00'), d('litter', day, '19:15'), d('trash', day, '19:25')])
    const r = findRoutines(done, opts)
    expect(r).toHaveLength(1)
    expect(r[0].taskIds).toEqual(['dishes', 'litter', 'trash'])
    expect(r[0].days).toEqual(days)
  })
  it('needs enough days', () => {
    const done = days.slice(0, 2).flatMap((day) => [d('a', day, '08:00'), d('b', day, '08:10')])
    expect(findRoutines(done, opts)).toEqual([])
  })
  it('keeps the common part when the tail differs', () => {
    const done = [
      ...days.flatMap((day) => [d('a', day, '08:00'), d('b', day, '08:10')]),
      d('c', days[0], '08:20'),
      d('e', days[1], '08:20'),
    ]
    expect(findRoutines(done, opts).map((r) => r.key)).toEqual(['a>b'])
  })
})

describe('same-day rule', () => {
  const days = ['2026-12-01', '2026-12-02', '2026-12-03']
  const same = { ...opts, sameDay: true }
  it('ignores the time and other things in between', () => {
    const done = days.flatMap((day, i) => [d('a', day, '08:00'), d(`other${i}`, day, '12:00'), d('b', day, '20:00')])
    expect(findRoutines(done, same).map((r) => r.key)).toEqual(['a>b'])
    expect(findRoutines(done, opts)).toEqual([])
  })
  it('needs the same order on enough days', () => {
    const done = days.flatMap((day, i) => [d('a', day, i ? '08:00' : '21:00'), d('b', day, '20:00')])
    expect(findRoutines(done, same)).toEqual([])
  })
  it('skips what you turned down but still finds the rest', () => {
    const done = days.flatMap((day) => [d('a', day, '08:00'), d('b', day, '12:00'), d('c', day, '20:00')])
    expect(findRoutines(done, { ...same, skip: (ids) => ids.includes('a') }).map((r) => r.key)).toEqual(['b>c'])
  })
  it('stays quick with a lot done every day', () => {
    const many = Array.from({ length: 14 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`).flatMap((day) =>
      Array.from({ length: 15 }, (_, i) => d(`t${i}`, day, `${String(i + 6).padStart(2, '0')}:00`)),
    )
    const t0 = Date.now()
    expect(findRoutines(many, same)[0].taskIds).toHaveLength(6)
    expect(Date.now() - t0).toBeLessThan(1500)
  })
})

describe('helpers', () => {
  it('knows when a chain already has the sequence', () => {
    const nodes = [
      { id: '1', taskId: 'a' },
      { id: '2', parentId: '1', taskId: 'b' },
    ]
    expect(chainHasSequence(nodes, ['a', 'b'])).toBe(true)
    expect(chainHasSequence(nodes, ['b', 'a'])).toBe(false)
  })
  it('spots a routine that grew longer', () => {
    expect(grewFrom('a>b', { key: 'a>b>c', taskIds: ['a', 'b', 'c'], days: [] })).toBe(true)
    expect(grewFrom('a>b', { key: 'a>b', taskIds: ['a', 'b'], days: [] })).toBe(false)
  })
  it('gives stable ids', () => {
    expect(autoChainId('a>b')).toBe(autoChainId('a>b'))
    expect(autoChainId('a>b')).not.toBe(autoChainId('b>a'))
  })
})
