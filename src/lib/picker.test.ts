import { describe, expect, it } from 'vitest'
import { candidates, pickThree, smallest } from './picker'
import type { Task } from './types'

const at = (key: string) => new Date(`${key}T12:00:00`).getTime()
let n = 0
function task(p: Partial<Task>): Task {
  return {
    id: `t${n++}`, updatedAt: 0, title: 'T', category: 'chore', area: 'home', type: 'one_time',
    dayPref: 'any', minutes: 10, friction: 'meh', firstStep: '', completionMode: 'all_or_nothing',
    pushCount: 0, createdAt: at('2026-12-01'), ...p,
  }
}
const THU = '2026-12-17'
const SAT = '2026-12-19'

const easy = task({ title: 'easy', friction: 'easy', minutes: 15 })
const quick = task({ title: 'quick', friction: 'meh', minutes: 2 })
const dread = task({ title: 'dread', friction: 'dread', minutes: 30, type: 'recurring', schedule: { kind: 'interval', every: 2 }, lastDone: at('2026-12-10') })
const big = task({ title: 'big', friction: 'meh', minutes: 90, type: 'recurring', schedule: { kind: 'interval', every: 2 }, lastDone: at('2026-12-12') })
const idea = task({ title: 'idea', category: 'fun', type: 'someday', minutes: 20, friction: 'easy' })
const all = [easy, quick, dread, big, idea]

const titles = (feel: Parameters<typeof pickThree>[1], day: string, ex = new Set<string>()) =>
  pickThree(candidates(all, day, 0), feel, day, ex).map((p) => `${p.kind}:${p.task.title}`)

describe('later today', () => {
  it('keeps set-aside tasks out of the picks while something else is due', () => {
    const later = { ...quick, laterOn: THU }
    const ids = candidates([easy, later, dread], THU, 0).map((c) => c.task.title)
    expect(ids).toEqual(['easy', 'dread'])
  })
  it('offers them again when nothing else is due', () => {
    expect(candidates([{ ...quick, laterOn: THU }], THU, 0).map((c) => c.task.title)).toEqual(['quick'])
  })
  it('only counts for the day it was set', () => {
    expect(candidates([easy, { ...quick, laterOn: '2026-12-16' }], THU, 0)).toHaveLength(2)
  })
})

describe('pickThree', () => {
  it('gives easiest, most overdue, quickest', () => {
    expect(titles(undefined, THU)).toEqual(['easiest:easy', 'overdue:dread', 'quickest:quick'])
  })
  it('low feeling avoids dread and long tasks', () => {
    const t = titles('low', THU)
    expect(t.join()).not.toContain('dread')
    expect(t.join()).not.toContain('big')
  })
  it('weekends put the bigger overdue chore forward when feeling good', () => {
    expect(titles('good', SAT)[1]).toBe('overdue:dread')
  })
  it('re-rolls exclude what was shown and fall back to ideas', () => {
    const shown = new Set([easy.id, dread.id, quick.id])
    expect(titles(undefined, THU, shown)).toEqual(['overdue:big', 'idea:idea'])
  })
  it('offers shrink pieces instead of their parent', () => {
    const parent = task({ title: 'parent' })
    const piece = task({ title: 'piece', parentId: parent.id, minutes: 1, friction: 'easy' })
    const c = candidates([parent, piece], THU, 0).map((x) => x.task.title)
    expect(c).toEqual(['piece'])
  })
  it('smallest finds the tiniest thing', () => {
    expect(smallest(candidates(all, THU, 0))?.title).toBe('quick')
  })
})

describe('chain picks', () => {
  it('puts the next routine step first, in place of quickest', () => {
    const gym = task({ title: 'gym', type: 'someday', category: 'growth', minutes: 60 })
    const picks = pickThree(candidates(all, THU, 0), undefined, THU, new Set(), [gym]).map((p) => `${p.kind}:${p.task.title}`)
    expect(picks).toEqual(['chain:gym', 'easiest:easy', 'overdue:dread'])
  })
})

describe('stale ideas', () => {
  it('an idea untouched for a week takes the quickest slot', () => {
    const old = task({ title: 'old idea', category: 'growth', type: 'someday', lastDone: at('2026-11-01') })
    const r = pickThree(candidates([...all, old], THU, 0), undefined, THU, new Set(), [], 7).map((p) => `${p.kind}:${p.task.title}`)
    expect(r).toEqual(['easiest:easy', 'overdue:dread', 'stale:old idea'])
  })
  it('nothing changes when no idea is stale', () => {
    expect(pickThree(candidates(all, THU, 0), undefined, THU, new Set(), [], 30).map((p) => p.kind)).toEqual(['easiest', 'overdue', 'quickest'])
  })
})
