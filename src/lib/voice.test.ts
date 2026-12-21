import { describe, expect, it } from 'vitest'
import { bestMatches, parseCommand } from './voice'

const names = ['Dishes (dishwasher)', 'Hand-wash dishes', 'Vacuum', 'Clean bathroom', 'Litterbox', 'Listen to music', 'Reach out to a friend', 'Coffee', 'Start laundry']
const items = names.map((n) => ({ item: n, name: n }))
const top = (q: string) => bestMatches(q, items)

describe('parseCommand', () => {
  it('recognises the spec phrases', () => {
    expect(parseCommand("What's next?")).toEqual({ kind: 'whatnow' })
    expect(parseCommand('what should I do')).toEqual({ kind: 'whatnow' })
    expect(parseCommand('Done with laundry')).toEqual({ kind: 'done', query: 'laundry' })
    expect(parseCommand("I'm finished with the vacuum")).toEqual({ kind: 'done', query: 'the vacuum' })
    expect(parseCommand('Add vacuum to tomorrow')).toEqual({ kind: 'add', text: 'vacuum to tomorrow' })
    expect(parseCommand('Push dishes')).toEqual({ kind: 'push', query: 'dishes' })
    expect(parseCommand('Start timer')).toEqual({ kind: 'timer' })
    expect(parseCommand('start the bathroom')).toEqual({ kind: 'start', query: 'the bathroom' })
    expect(parseCommand('buy milk')).toEqual({ kind: 'unknown', text: 'buy milk' })
  })
})

describe('bestMatches', () => {
  it('is sure about a clear match', () => {
    expect(top('the vacuum')).toMatchObject({ sure: true, matches: [{ name: 'Vacuum' }] })
    expect(top('litter box').matches[0].name).toBe('Litterbox')
    expect(top('bathroom')).toMatchObject({ sure: true, matches: [{ name: 'Clean bathroom' }] })
    expect(top('coffee').sure).toBe(true)
  })
  it('asks when two names fit', () => {
    const r = top('dishes')
    expect(r.sure).toBe(false)
    expect(r.matches.map((m) => m.name)).toEqual(['Dishes (dishwasher)', 'Hand-wash dishes'])
  })
  it('finds nothing for unrelated words', () => {
    expect(top('taxes').matches).toEqual([])
  })
})
