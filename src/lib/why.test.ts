import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, type Task } from './types'
import { pickWhy, whysFor } from './why'

const t = (p: Partial<Task>): Task => ({
  id: 'x', updatedAt: 0, title: 'T', category: 'chore', area: 'home', type: 'recurring', dayPref: 'any', minutes: 5,
  friction: 'meh', firstStep: '', completionMode: 'all_or_nothing', pushCount: 0, createdAt: 0, ...p,
})

describe('why it matters', () => {
  it('mixes task reasons with the area’s', () => {
    const list = whysFor(t({ whys: ['mine'] }), { ...DEFAULT_SETTINGS, areaWhys: { home: ['calm', 'friends'] } })
    expect(list.map((w) => w.text)).toEqual(['mine', 'calm', 'friends'])
    expect(list[0].source).toBe('task')
  })
  it('uses suggestions until you write your own, and [] means none', () => {
    expect(whysFor(t({ id: 'seed-litterbox' }), DEFAULT_SETTINGS)[0].text).toMatch(/cat/)
    expect(whysFor(t({ id: 'seed-litterbox', whys: [] }), { ...DEFAULT_SETTINGS, areaWhys: { home: [] } })).toEqual([])
  })
  it('rotates predictably and can be nudged', () => {
    const list = whysFor(t({ whys: ['a', 'b', 'c'] }), { ...DEFAULT_SETTINGS, areaWhys: { home: [] } })
    const one = pickWhy(list, 'seed')
    expect(pickWhy(list, 'seed')).toEqual(one)
    expect(pickWhy(list, 'seed', 1)).not.toEqual(one)
  })
})
