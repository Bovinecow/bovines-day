import { useLiveQuery } from 'dexie-react-hooks'
import { db, newId } from './db'
import { dayKey } from './schedule'
import { requestSync } from './sync'
import { DEFAULT_SETTINGS, type Completion, type Settings, type Task } from './types'

// All writes go through here: stamp updatedAt, mark dirty, then ask for a sync.

function stamp<T extends object>(rec: T): T & { updatedAt: number; dirty: 1 } {
  return { ...rec, updatedAt: Date.now(), dirty: 1 }
}

export async function getSettings(): Promise<Settings> {
  const s = await db.settings.get('settings')
  return { ...DEFAULT_SETTINGS, ...s }
}

export function useSettings(): Settings {
  return useLiveQuery(getSettings, [], DEFAULT_SETTINGS)
}

export async function saveSettings(patch: Partial<Settings>) {
  const cur = await getSettings()
  await db.settings.put(stamp({ ...cur, ...patch, id: 'settings' }))
  requestSync()
}

export function blankTask(): Task {
  return {
    id: newId(),
    updatedAt: 0,
    title: '',
    category: 'chore',
    area: 'home',
    type: 'recurring',
    schedule: { kind: 'interval', every: 1 },
    dayPref: 'any',
    minutes: 10,
    friction: 'meh',
    firstStep: '',
    completionMode: 'all_or_nothing',
    pushCount: 0,
    createdAt: Date.now(),
  }
}

export async function saveTask(task: Task) {
  await db.tasks.put(stamp(task))
  requestSync()
}

export async function deleteTask(id: string) {
  const t = await db.tasks.get(id)
  if (!t) return
  await db.tasks.put(stamp({ ...t, deleted: true }))
  requestSync()
}

/** Marks a task done (or "did some" when partial). Returns the completion id for undo. */
export async function completeTask(taskId: string, opts: { partial?: boolean } = {}): Promise<string | undefined> {
  const { dayStartHour } = await getSettings()
  const now = Date.now()
  const id = newId()
  await db.transaction('rw', db.tasks, db.completions, async () => {
    const t = await db.tasks.get(taskId)
    if (!t) return
    const c: Completion = {
      id,
      updatedAt: 0,
      taskId,
      at: now,
      day: dayKey(now, dayStartHour),
      partial: !!opts.partial,
      prevLastDone: t.lastDone,
      prevSkipStreak: t.skipStreak,
    }
    await db.completions.put(stamp(c))
    if (opts.partial) {
      if (t.projectTarget) await db.tasks.put(stamp({ ...t, projectDone: Math.min(t.projectTarget, (t.projectDone ?? 0) + 1) }))
    } else {
      const patch: Partial<Task> = { lastDone: now, snoozeUntil: undefined, skipStreak: 0 }
      if (t.type === 'one_time') patch.completedAt = now
      await db.tasks.put(stamp({ ...t, ...patch }))
    }
  })
  requestSync()
  return id
}

export async function undoCompletion(completionId: string) {
  await db.transaction('rw', db.tasks, db.completions, async () => {
    const c = await db.completions.get(completionId)
    if (!c || c.deleted) return
    await db.completions.put(stamp({ ...c, deleted: true }))
    const t = await db.tasks.get(c.taskId)
    if (!t) return
    if (c.skipped) {
      await db.tasks.put(stamp({ ...t, lastSkipped: c.prevLastSkipped, skipStreak: c.prevSkipStreak ?? 0 }))
      return
    }
    if (c.partial) {
      if (t.projectTarget) await db.tasks.put(stamp({ ...t, projectDone: Math.max(0, (t.projectDone ?? 0) - 1) }))
      return
    }
    await db.tasks.put(stamp({ ...t, lastDone: c.prevLastDone, completedAt: undefined, skipStreak: c.prevSkipStreak ?? t.skipStreak }))
  })
  requestSync()
}

/** "Doesn't need doing": restarts the schedule without earning credit. Returns the record id for undo. */
export async function skipTask(taskId: string): Promise<string | undefined> {
  const { dayStartHour } = await getSettings()
  const now = Date.now()
  const id = newId()
  await db.transaction('rw', db.tasks, db.completions, async () => {
    const t = await db.tasks.get(taskId)
    if (!t) return
    const c: Completion = {
      id,
      updatedAt: 0,
      taskId,
      at: now,
      day: dayKey(now, dayStartHour),
      partial: false,
      skipped: true,
      prevLastSkipped: t.lastSkipped,
      prevSkipStreak: t.skipStreak,
    }
    await db.completions.put(stamp(c))
    await db.tasks.put(stamp({ ...t, lastSkipped: now, skipStreak: (t.skipStreak ?? 0) + 1, snoozeUntil: undefined }))
  })
  requestSync()
  return id
}

/** Undo today's (most recent) full completion of a task, e.g. when tapping a checked item. */
export async function uncompleteTask(taskId: string) {
  const cs = await db.completions.where('taskId').equals(taskId).toArray()
  const last = cs.filter((c) => !c.deleted && !c.partial).sort((a, b) => b.at - a.at)[0]
  if (last) await undoCompletion(last.id)
}

export function useTasks(): Task[] | undefined {
  return useLiveQuery(() => db.tasks.filter((t) => !t.deleted).toArray(), [])
}

export function usePartialCounts(day: string): Map<string, number> {
  return useLiveQuery(
    async () => {
      const m = new Map<string, number>()
      const cs = await db.completions.where('day').equals(day).toArray()
      for (const c of cs) if (!c.deleted && c.partial) m.set(c.taskId, (m.get(c.taskId) ?? 0) + 1)
      return m
    },
    [day],
    new Map(),
  )
}
