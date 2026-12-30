import { describe, expect, it } from 'vitest'
import { taskIdFor, toEvent, toTask, unseen } from './googlemap'
import type { Task } from './types'

const blank = { id: 'x', type: 'recurring', category: 'chore' } as Task
const iso = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).toISOString()

describe('Google events', () => {
  it('reads all-day events, where Google counts one day too many', () => {
    expect(toEvent({ id: 'a', summary: 'Holiday', start: { date: '2027-01-01' }, end: { date: '2027-01-02' } })).toMatchObject({
      day: '2027-01-01',
      endDay: undefined,
    })
    expect(toEvent({ id: 'b', start: { date: '2026-12-30' }, end: { date: '2027-01-03' } })).toMatchObject({
      title: 'Busy',
      day: '2026-12-30',
      endDay: '2027-01-02',
    })
  })
  it('reads timed events in local time, ending at midnight or later', () => {
    const e = (end: string) => toEvent({ id: 'c', summary: 'Party', start: { dateTime: iso(2027, 1, 5, 20, 30) }, end: { dateTime: end } })
    expect(e(iso(2027, 1, 6))).toMatchObject({ day: '2027-01-05', endDay: undefined, time: '20:30' })
    expect(e(iso(2027, 1, 6, 2))).toMatchObject({ endDay: '2027-01-06' })
  })
  it('leaves out cancelled and declined ones, and links that are not web links', () => {
    expect(toEvent({ id: 'd', status: 'cancelled' })).toBeNull()
    expect(toEvent({ id: 'd', start: { date: '2027-01-01' }, attendees: [{ self: true, responseStatus: 'declined' }] })).toBeNull()
    expect(toEvent({ id: 'd', start: { date: '2027-01-01' }, htmlLink: 'javascript:alert(1)' })?.link).toBeUndefined()
  })
})

describe('Google tasks', () => {
  it('becomes a one-time to-do on its day', () => {
    expect(toTask({ id: '1', title: ' Buy milk ', notes: '2%', due: '2027-01-09T00:00:00.000Z' }, blank, '2027-01-02')).toMatchObject({
      id: 'gtask-1',
      title: 'Buy milk',
      note: '2%',
      type: 'one_time',
      snoozeUntil: '2027-01-09',
    })
    expect(toTask({ id: '1', title: 'x', due: '2026-12-01T00:00:00.000Z' }, blank, '2027-01-02').snoozeUntil).toBeUndefined()
  })
  it('only offers new, open ones', () => {
    const raw = [
      { id: '1', title: 'a' },
      { id: '2', title: 'b', status: 'completed' },
      { id: '3', title: ' ' },
      { id: '4', title: 'd' },
    ]
    expect(unseen(raw, new Set([taskIdFor('4')])).map((t) => t.id)).toEqual(['1'])
  })
})
