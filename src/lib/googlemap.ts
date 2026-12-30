import type { CalEvent, Task } from './types'

// Turns what Google sends into the app's own shapes. No network here, so it's easy to test.

/** A Google Calendar event as shown in the app: read only, kept on this device only. */
export interface GoogleEvent extends CalEvent {
  google: true
  calendar?: string
  link?: string
}
export const isGoogle = (e: CalEvent): e is GoogleEvent => 'google' in e

export interface RawEvent {
  id: string
  status?: string
  summary?: string
  description?: string
  location?: string
  htmlLink?: string
  eventType?: string
  start?: { date?: string; dateTime?: string }
  end?: { date?: string; dateTime?: string }
  attendees?: { self?: boolean; responseStatus?: string }[]
}
export interface RawTask {
  id: string
  title?: string
  notes?: string
  due?: string // only the date part means anything
  status?: string
  updated?: string
  deleted?: boolean
}

const pad = (n: number) => String(n).padStart(2, '0')
const localDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
function dayBefore(key: string) {
  const [y, m, d] = key.split('-').map(Number)
  return localDay(new Date(y, m - 1, d - 1))
}

export function toEvent(raw: RawEvent, calendar?: { id: string; name: string }): GoogleEvent | null {
  if (raw.status === 'cancelled' || raw.eventType === 'workingLocation') return null
  if (raw.attendees?.some((a) => a.self && a.responseStatus === 'declined')) return null
  const base = {
    id: `g:${calendar?.id ?? ''}:${raw.id}`,
    updatedAt: 0,
    createdAt: 0,
    google: true as const,
    title: raw.summary?.trim() || 'Busy',
    note: raw.location?.trim() || undefined,
    calendar: calendar?.name,
    link: raw.htmlLink?.startsWith('https://') ? raw.htmlLink : undefined,
  }
  if (raw.start?.date) {
    // Google's end date is the day after the last one.
    const last = raw.end?.date ? dayBefore(raw.end.date) : raw.start.date
    return { ...base, day: raw.start.date, endDay: last > raw.start.date ? last : undefined }
  }
  if (!raw.start?.dateTime) return null
  const from = new Date(raw.start.dateTime)
  // An event that ends at midnight doesn't reach into the next day.
  const to = raw.end?.dateTime ? new Date(new Date(raw.end.dateTime).getTime() - 1) : from
  const day = localDay(from)
  const last = localDay(to)
  return { ...base, day, endDay: last > day ? last : undefined, time: `${pad(from.getHours())}:${pad(from.getMinutes())}` }
}

/** The same Google task always becomes the same record, so two devices never add it twice. */
export const taskIdFor = (googleId: string) => `gtask-${googleId}`

export function toTask(raw: RawTask, blank: Task, today: string): Task {
  const due = raw.due?.slice(0, 10)
  return {
    ...blank,
    id: taskIdFor(raw.id),
    title: raw.title!.trim(),
    note: raw.notes?.trim() || undefined,
    type: 'one_time',
    schedule: undefined,
    snoozeUntil: due && due > today ? due : undefined,
  }
}

/** Google tasks this app hasn't seen yet (added, finished, deleted and skipped ones all count as seen). */
export function unseen(raw: RawTask[], known: Set<string>): RawTask[] {
  return raw.filter((t) => t.title?.trim() && t.status !== 'completed' && !t.deleted && !known.has(taskIdFor(t.id)))
}
