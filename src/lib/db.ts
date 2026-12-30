import Dexie, { type EntityTable } from 'dexie'
import type { CalEvent, Chain, ChainLog, Checkin, Completion, Jar, Rating, Settings, Task } from './types'

// Local IndexedDB database. This is the app's source of truth: everything
// works offline, and sync.ts copies changes to/from Supabase when possible.

export interface MetaRow {
  key: string
  value: unknown
}

export const db = new Dexie('bovines-day') as Dexie & {
  tasks: EntityTable<Task, 'id'>
  completions: EntityTable<Completion, 'id'>
  settings: EntityTable<Settings, 'id'>
  checkins: EntityTable<Checkin, 'id'>
  chains: EntityTable<Chain, 'id'>
  chainlogs: EntityTable<ChainLog, 'id'>
  jars: EntityTable<Jar, 'id'>
  ratings: EntityTable<Rating, 'id'>
  events: EntityTable<CalEvent, 'id'>
  meta: EntityTable<MetaRow, 'key'>
}

db.version(1).stores({
  tasks: 'id, dirty, type, category, parentId',
  completions: 'id, dirty, taskId, day',
  settings: 'id, dirty',
  meta: 'key',
})
db.version(2).stores({
  checkins: 'id, dirty, day',
})
db.version(3).stores({
  chains: 'id, dirty',
  chainlogs: 'id, dirty, day, nodeId',
})

db.version(4).stores({
  jars: 'id, dirty',
})
db.version(5).stores({
  ratings: 'id, dirty, day',
})

db.version(6).stores({
  events: 'id, dirty, day',
})

/** Synced tables, keyed by the `kind` they use on the server. */
export const SYNCED = {
  task: db.tasks,
  completion: db.completions,
  settings: db.settings,
  checkin: db.checkins,
  chain: db.chains,
  chainlog: db.chainlogs,
  jar: db.jars,
  rating: db.ratings,
  event: db.events,
} as const
export type Kind = keyof typeof SYNCED

export async function getMeta<T>(key: string): Promise<T | undefined> {
  return (await db.meta.get(key))?.value as T | undefined
}

export async function setMeta(key: string, value: unknown) {
  await db.meta.put({ key, value })
}

export function newId(): string {
  return crypto.randomUUID()
}
