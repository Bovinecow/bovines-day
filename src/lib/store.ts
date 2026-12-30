import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { db, getMeta, newId } from './db'
import { taskIdFor, toTask, type RawTask } from './googlemap'
import { addDays, dayKey, isWorkDay } from './schedule'
import { requestSync } from './sync'
import { chainOn, chainStatus, litSet, nextAfterNode, nodeKey, type ChainCtx } from './chains'
import { rotates, subtasksOf } from './subtasks'
import { autoChainId, chainHasSequence, findRoutines, grewFrom, inOrder } from './autochain'
import { creditFor, dayRecipe, emptyCounts, pushCost, streaks, type DayCounts, type StreakInfo } from './motivation'
import {
  DEFAULT_SETTINGS,
  type Chain,
  type ChainLog,
  type ChainNode,
  type CalEvent,
  type Checkin,
  type Completion,
  type Feeling,
  type Jar,
  type Settings,
  type Task,
} from './types'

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

/** "Later today": set a task aside for this day, or bring it back (`day` undefined). Free, not a push. */
export async function setLater(id: string, day: string | undefined) {
  const t = await db.tasks.get(id)
  if (!t) return
  await db.tasks.put(stamp({ ...t, laterOn: day }))
  requestSync()
}

export async function deleteTask(id: string) {
  const t = await db.tasks.get(id)
  if (!t) return
  await db.tasks.put(stamp({ ...t, deleted: true }))
  requestSync()
}

/** Marks a task done (or "did some" when partial). Returns the completion id for undo. */
export async function completeTask(
  taskId: string,
  opts: { partial?: boolean; oneMoreRound?: boolean; started?: boolean; subId?: string; logged?: boolean } = {},
): Promise<string | undefined> {
  const { dayStartHour } = await getSettings()
  const now = Date.now()
  const id = newId()
  let filled: Jar[] = []
  await db.transaction('rw', db.tasks, db.completions, db.jars, async () => {
    const t = await db.tasks.get(taskId)
    if (!t) return
    const jar = await creditJars(t, opts)
    filled = jar.filled
    const c: Completion = {
      id,
      jarCredits: Object.keys(jar.credits).length ? jar.credits : undefined,
      jarUnlocked: jar.filled.length ? jar.filled.map((j) => j.id) : undefined,
      updatedAt: 0,
      taskId,
      at: now,
      day: dayKey(now, dayStartHour),
      partial: !!opts.partial,
      oneMoreRound: opts.oneMoreRound || undefined,
      started: opts.started || undefined,
      subId: opts.subId,
      logged: opts.logged || undefined,
      prevLastDone: t.lastDone,
      prevSkipStreak: t.skipStreak,
      prevPushCount: t.pushCount,
      prevSnoozeUntil: t.snoozeUntil,
    }
    await db.completions.put(stamp(c))
    if (opts.partial) {
      if (t.projectTarget && !opts.subId)
        await db.tasks.put(stamp({ ...t, projectDone: Math.min(t.projectTarget, (t.projectDone ?? 0) + 1) }))
    } else {
      const patch: Partial<Task> = { lastDone: now, snoozeUntil: undefined, skipStreak: 0, pushCount: 0 }
      if (t.type === 'one_time') patch.completedAt = now
      await db.tasks.put(stamp({ ...t, ...patch }))
      // Pieces from "shrink it" served their purpose once the whole task is done.
      const pieces = await db.tasks.where('parentId').equals(t.id).toArray()
      for (const p of pieces) if (!p.deleted && p.type === 'one_time') await db.tasks.put(stamp({ ...p, deleted: true }))
    }
  })
  requestSync()
  for (const j of filled) emitUnlock(j)
  return id
}

// ---------- Reward jars ----------

const feeds = (j: Jar, t: Task) =>
  !j.deleted && (j.taskIds.includes(t.id) || (t.parentId && j.taskIds.includes(t.parentId)) || j.categories.includes(t.category))

/** Adds points to every jar a task feeds. Returns what was added and which jars filled up. */
async function creditJars(t: Task, opts: { partial?: boolean; subId?: string; oneMoreRound?: boolean }) {
  const credits: Record<string, number> = {}
  const filled: Jar[] = []
  for (const j of await db.jars.toArray()) {
    if (!feeds(j, t)) continue
    const pts = creditFor(j.perDone, opts)
    if (!pts) continue
    credits[j.id] = pts
    let progress = j.progress + pts
    const unlocks = [...(j.unlocks ?? [])]
    if (j.target > 0 && progress >= j.target) {
      progress -= j.target
      unlocks.push({ at: Date.now() })
      filled.push({ ...j, progress, unlocks })
    }
    await db.jars.put(stamp({ ...j, progress, unlocks }))
  }
  return { credits, filled }
}

async function refundJars(credits: Record<string, number> | undefined, unlocked: string[] | undefined, sign = -1) {
  for (const [jarId, pts] of Object.entries(credits ?? {})) {
    const j = await db.jars.get(jarId)
    if (!j) continue
    let progress = j.progress + sign * pts
    let unlocks = j.unlocks ?? []
    if (unlocked?.includes(jarId) && unlocks.length) {
      progress += j.target
      unlocks = unlocks.slice(0, -1)
    }
    await db.jars.put(stamp({ ...j, progress: Math.max(0, progress), unlocks }))
  }
}

type UnlockListener = (j: Jar) => void
const unlockListeners = new Set<UnlockListener>()
export function onJarUnlock(fn: UnlockListener) {
  unlockListeners.add(fn)
  return () => void unlockListeners.delete(fn)
}
function emitUnlock(j: Jar) {
  for (const fn of unlockListeners) fn(j)
}

export function useJars(): Jar[] | undefined {
  return useLiveQuery(
    async () => (await db.jars.toArray()).filter((j) => !j.deleted).sort((a, b) => a.order - b.order || a.createdAt - b.createdAt),
    [],
  )
}
export async function saveJar(j: Jar) {
  await db.jars.put(stamp(j))
  requestSync()
}
export async function deleteJar(id: string) {
  const j = await db.jars.get(id)
  if (j) await db.jars.put(stamp({ ...j, deleted: true }))
  requestSync()
}
export function blankJar(order: number): Jar {
  return {
    id: newId(),
    updatedAt: 0,
    title: '',
    emoji: '🎁',
    categories: [],
    taskIds: [],
    perDone: 10,
    target: 100,
    progress: 0,
    unlocks: [],
    order,
    createdAt: Date.now(),
  }
}
/** Jars a task feeds, for showing "+10 Takeout night" hints. */
export function jarsFor(jars: Jar[], t: Task): Jar[] {
  return jars.filter((j) => feeds(j, t))
}

// ---------- Good days & streaks ----------

export interface Motivation extends StreakInfo {
  byDay: Map<string, DayCounts>
  todayCounts: DayCounts
  totalDone: number
  jarsUnlocked: number
}

export function useMotivation(today: string): Motivation | undefined {
  return useLiveQuery(async () => {
    const [s, cs, tasks, jars] = await Promise.all([getSettings(), db.completions.toArray(), db.tasks.toArray(), db.jars.toArray()])
    const cat = new Map(tasks.map((t) => [t.id, t.category]))
    const byDay = new Map<string, DayCounts>()
    let totalDone = 0
    for (const c of cs) {
      if (c.deleted || c.skipped) continue
      const k = cat.get(c.taskId)
      if (!k) continue
      if (!c.subId) totalDone++
      if (!byDay.has(c.day)) byDay.set(c.day, emptyCounts())
      byDay.get(c.day)![k]++
    }
    const info = streaks(byDay, today, dayRecipe(s), s.freezesPerWeek)
    const jarsUnlocked = jars.filter((j) => !j.deleted).reduce((n, j) => n + (j.unlocks?.length ?? 0), 0)
    return { ...info, byDay, todayCounts: byDay.get(today) ?? emptyCounts(), totalDone, jarsUnlocked }
  }, [today])
}

export async function undoCompletion(completionId: string) {
  await db.transaction('rw', db.tasks, db.completions, db.jars, async () => {
    const c = await db.completions.get(completionId)
    if (!c || c.deleted) return
    await db.completions.put(stamp({ ...c, deleted: true }))
    await refundJars(c.jarCredits, c.jarUnlocked)
    const t = await db.tasks.get(c.taskId)
    if (!t) return
    if (c.skipped) {
      await db.tasks.put(stamp({ ...t, lastSkipped: c.prevLastSkipped, skipStreak: c.prevSkipStreak ?? 0 }))
      return
    }
    if (c.partial) {
      if (t.projectTarget && !c.subId) await db.tasks.put(stamp({ ...t, projectDone: Math.max(0, (t.projectDone ?? 0) - 1) }))
      return
    }
    await db.tasks.put(
      stamp({
        ...t,
        lastDone: c.prevLastDone,
        completedAt: undefined,
        skipStreak: c.prevSkipStreak ?? t.skipStreak,
        pushCount: c.prevPushCount ?? t.pushCount,
        snoozeUntil: c.prevSnoozeUntil,
      }),
    )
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
      for (const c of cs) if (!c.deleted && c.partial && !c.subId) m.set(c.taskId, (m.get(c.taskId) ?? 0) + 1)
      return m
    },
    [day],
    new Map(),
  )
}

// ---------- Pushing & moving ----------

/** Push to tomorrow. Returns the task as it was, for undo. */
export async function pushTask(taskId: string): Promise<Task | undefined> {
  const { dayStartHour } = await getSettings()
  const t = await db.tasks.get(taskId)
  if (!t) return
  const tomorrow = addDays(dayKey(Date.now(), dayStartHour), 1)
  await db.transaction('rw', db.tasks, db.jars, async () => {
    const lastPushDebit = await debitJars(t)
    await db.tasks.put(
      stamp({ ...t, snoozeUntil: tomorrow, pushCount: (t.pushCount ?? 0) + 1, pushTotal: (t.pushTotal ?? 0) + 1, lastPushDebit }),
    )
  })
  requestSync()
  return t
}

/** Dodging costs a little: half a completion from each jar the task feeds (never below zero). */
async function debitJars(t: Task): Promise<Record<string, number> | undefined> {
  const out: Record<string, number> = {}
  for (const j of await db.jars.toArray()) {
    if (!feeds(j, t)) continue
    const pts = Math.min(j.progress, pushCost(j.perDone))
    if (!pts) continue
    out[j.id] = pts
    await db.jars.put(stamp({ ...j, progress: j.progress - pts }))
  }
  return Object.keys(out).length ? out : undefined
}

/** What a completion added to jars, e.g. "+10 New gym gear". */
export async function creditText(completionId: string | undefined): Promise<string> {
  const c = completionId ? await db.completions.get(completionId) : undefined
  const parts: string[] = []
  for (const [id, pts] of Object.entries(c?.jarCredits ?? {})) {
    const j = await db.jars.get(id)
    if (j) parts.push(`+${pts} ${j.emoji}`)
  }
  return parts.join(' ')
}

/** Points the latest push of this task cost, e.g. "−5 Takeout night". */
export async function lastPushCost(taskId: string): Promise<string | undefined> {
  const t = await db.tasks.get(taskId)
  if (!t?.lastPushDebit) return
  const parts: string[] = []
  for (const [id, pts] of Object.entries(t.lastPushDebit)) {
    const j = await db.jars.get(id)
    if (j) parts.push(`−${pts} ${j.title}`)
  }
  return parts.join(', ') || undefined
}

/** Move a task's next occurrence to a day (Week view). Moving later counts as a push. */
export async function moveTask(taskId: string, toDay: string, fromDay: string): Promise<Task | undefined> {
  const t = await db.tasks.get(taskId)
  if (!t) return
  const later = toDay > fromDay
  await db.transaction('rw', db.tasks, db.jars, async () => {
    const lastPushDebit = later ? await debitJars(t) : undefined
    await db.tasks.put(
      stamp({
        ...t,
        snoozeUntil: toDay,
        pushCount: (t.pushCount ?? 0) + (later ? 1 : 0),
        pushTotal: (t.pushTotal ?? 0) + (later ? 1 : 0),
        lastPushDebit,
      }),
    )
  })
  requestSync()
  return t
}

/** Put a task back exactly as it was (undo for push / move). */
export async function restoreTask(prev: Task) {
  await db.transaction('rw', db.tasks, db.jars, async () => {
    const cur = await db.tasks.get(prev.id)
    await refundJars(cur?.lastPushDebit, undefined, 1)
    await db.tasks.put(stamp({ ...prev }))
  })
  requestSync()
}

/** "Shrink it": split into small one-time pieces. Returns the new pieces, smallest first. */
export async function shrinkTask(taskId: string, pieceTitles: string[]): Promise<Task[]> {
  const t = await db.tasks.get(taskId)
  if (!t) return []
  const now = Date.now()
  const pieces: Task[] = pieceTitles
    .map((s) => s.trim())
    .filter(Boolean)
    .map((title, i) => ({
      ...blankTask(),
      title,
      category: t.category,
      area: t.area,
      type: 'one_time' as const,
      schedule: undefined,
      minutes: i === 0 ? 1 : Math.max(2, Math.round(t.minutes / pieceTitles.length)),
      friction: 'easy' as const,
      firstStep: title,
      parentId: t.id,
      createdAt: now + i, // keeps their order
    }))
  await db.transaction('rw', db.tasks, async () => {
    for (const p of pieces) await db.tasks.put(stamp(p))
    await db.tasks.put(stamp({ ...t, pushCount: 0, snoozeUntil: undefined }))
  })
  requestSync()
  return pieces
}

export function useAllTasksById(): Map<string, Task> {
  return useLiveQuery(async () => new Map((await db.tasks.toArray()).filter((t) => !t.deleted).map((t) => [t.id, t])), [], new Map())
}

// ---------- "What should I do?" check-ins ----------

export async function startCheckin(feeling: Feeling | undefined): Promise<string> {
  const { dayStartHour } = await getSettings()
  const now = Date.now()
  const c: Checkin = { id: newId(), updatedAt: 0, at: now, day: dayKey(now, dayStartHour), feeling, rerolls: 0 }
  await db.checkins.put(stamp(c))
  requestSync()
  return c.id
}

export async function updateCheckin(id: string, patch: Partial<Checkin>) {
  const c = await db.checkins.get(id)
  if (!c) return
  await db.checkins.put(stamp({ ...c, ...patch }))
  requestSync()
}

export function piecesByParent(tasks: Task[]): Map<string, Task[]> {
  const m = new Map<string, Task[]>()
  for (const t of tasks) if (t.parentId && !t.deleted) m.set(t.parentId, [...(m.get(t.parentId) ?? []), t])
  return m
}

// ---------- Subtasks (checklist, resets each occurrence) ----------

/** Checklist items done for the current occurrence (since last done / not needed). */
/** Parts ticked this round: since the task was last done, or just today when parts take turns. */
async function partsDone(task: Task): Promise<Completion[]> {
  const since = Math.max(task.lastDone ?? 0, task.lastSkipped ?? 0)
  const today = rotates(task) ? await todayKey() : null
  const cs = await db.completions.where('taskId').equals(task.id).toArray()
  return cs.filter((c) => !c.deleted && c.subId && c.at > since && (!today || c.day === today))
}

export function useSubDone(task: Task): Set<string> {
  return useLiveQuery(
    async () => new Set((await partsDone(task)).map((c) => c.subId!)),
    [task.id, task.lastDone, task.lastSkipped, rotates(task)],
    new Set<string>(),
  )
}

/** Tick or untick a checklist item. Returns 'all' when that finished the whole task. */
export async function toggleSub(task: Task, subId: string): Promise<'on' | 'off' | 'all'> {
  const cs = await partsDone(task)
  const existing = cs.find((c) => c.subId === subId)
  if (existing) {
    await db.completions.put(stamp({ ...existing, deleted: true }))
    requestSync()
    return 'off'
  }
  await completeTask(task.id, { partial: true, subId })
  const done = new Set([...cs.map((c) => c.subId), subId])
  const subs = subtasksOf(task)
  if (subs.length && subs.every((s) => done.has(s.id))) {
    await completeTask(task.id)
    return 'all'
  }
  return 'on'
}

/** Part id → when that part was last done, over all time. */
export function usePartTimes(task: Task): Map<string, number> | undefined {
  return useLiveQuery(async () => {
    const last = new Map<string, number>()
    for (const c of await db.completions.where('taskId').equals(task.id).toArray())
      if (!c.deleted && c.subId) last.set(c.subId, Math.max(last.get(c.subId) ?? 0, c.at))
    return last
  }, [task.id])
}

/** Marks these parts done, then the task: for tasks where parts take turns. Undo with `undoParts`. */
export async function finishParts(task: Task, subIds: string[], opts: { oneMoreRound?: boolean } = {}): Promise<string[]> {
  const ids: (string | undefined)[] = []
  for (const subId of subIds) ids.push(await completeTask(task.id, { partial: true, subId }))
  ids.push(await completeTask(task.id, opts))
  return ids.filter((x) => x !== undefined)
}
export async function undoParts(ids: string[]) {
  for (const id of [...ids].reverse()) await undoCompletion(id)
}

// ---------- Calendar events ----------

export function useEvents(): CalEvent[] | undefined {
  return useLiveQuery(
    async () =>
      (await db.events.toArray())
        .filter((e) => !e.deleted)
        .sort((a, b) => a.day.localeCompare(b.day) || (a.time ?? '').localeCompare(b.time ?? '')),
    [],
  )
}
/** Your events plus the cached Google ones, in order. */
export function useAllEvents(): CalEvent[] | undefined {
  const own = useEvents()
  const google = useLiveQuery(async () => (await getMeta<CalEvent[]>('googleEvents')) ?? [], [], [] as CalEvent[])
  return useMemo(
    () => own && [...own, ...google].sort((a, b) => a.day.localeCompare(b.day) || (a.time ?? '').localeCompare(b.time ?? '')),
    [own, google],
  )
}

/** Adds Google tasks as to-dos. Skipped ones leave a deleted record behind, so no device offers them again. */
export async function importGoogleTasks(add: RawTask[], skip: RawTask[]): Promise<string[]> {
  const today = await todayKey()
  const added: string[] = []
  await db.transaction('rw', db.tasks, async () => {
    for (const [list, deleted] of [
      [add, false],
      [skip, true],
    ] as const)
      for (const raw of list) {
        if (await db.tasks.get(taskIdFor(raw.id))) continue
        const t = toTask(raw, blankTask(), today)
        await db.tasks.put(stamp(deleted ? { ...t, deleted } : t))
        if (!deleted) added.push(t.id)
      }
  })
  if (!(await getSettings()).googleReviewed) await saveSettings({ googleReviewed: true })
  requestSync()
  return added
}

/** Saves an event with its prep to-dos. When the event moves, unfinished prep moves with it. */
export async function saveEvent(e: CalEvent, prep: { id?: string; title: string; before: number }[], today: string) {
  await db.transaction('rw', db.events, db.tasks, async () => {
    await db.events.put(stamp(e))
    const old = (await db.tasks.toArray()).filter((t) => t.eventId === e.id && !t.deleted)
    const keep = new Set(prep.map((p) => p.id))
    for (const t of old) if (!keep.has(t.id) && !t.completedAt) await db.tasks.put(stamp({ ...t, deleted: true }))
    for (const p of prep) {
      const was = old.find((t) => t.id === p.id)
      if (was?.completedAt) continue
      const day = addDays(e.day, -p.before)
      const base = was ?? { ...blankTask(), type: 'one_time' as const, schedule: undefined, eventId: e.id }
      await db.tasks.put(stamp({ ...base, title: p.title, snoozeUntil: day < today ? today : day }))
    }
  })
  requestSync()
}
export async function deleteEvent(id: string): Promise<() => Promise<void>> {
  const e = await db.events.get(id)
  const prep = (await db.tasks.toArray()).filter((t) => t.eventId === id && !t.deleted && !t.completedAt)
  if (e) await db.events.put(stamp({ ...e, deleted: true }))
  for (const t of prep) await db.tasks.put(stamp({ ...t, deleted: true }))
  requestSync()
  return async () => {
    if (e) await db.events.put(stamp(e))
    for (const t of prep) await db.tasks.put(stamp(t))
    requestSync()
  }
}

// ---------- Chains ----------

export function useChains(): Chain[] | undefined {
  return useLiveQuery(
    async () => (await db.chains.toArray()).filter((c) => !c.deleted).sort((a, b) => a.order - b.order || a.createdAt - b.createdAt),
    [],
  )
}

export async function saveChain(chain: Chain) {
  await db.chains.put(stamp(chain))
  requestSync()
}

export function useCompletionCount(): number | undefined {
  return useLiveQuery(() => db.completions.count(), [])
}

export interface SpottedChain {
  chain: Chain
  before?: Chain // the shorter auto chain it grew from (for undo)
}

/** Turns things you keep doing back to back into chains. Returns what it made or grew. */
export async function spotRoutines(): Promise<SpottedChain[]> {
  const s = await getSettings()
  if (!s.autoChainOn) return []
  const today = dayKey(Date.now(), s.dayStartHour)
  const [cs, tasks, chains] = await Promise.all([
    db.completions.where('day').aboveOrEqual(addDays(today, -14)).toArray(),
    db.tasks.toArray(),
    db.chains.toArray(),
  ])
  const live = new Map(tasks.filter((t) => !t.deleted && !t.parentId).map((t) => [t.id, t]))
  // Notes made afterwards ("I did…") say which day, not how close together: fine for the same-day rule only.
  const done = cs
    .filter((c) => !c.deleted && !c.partial && !c.skipped && !c.subId && (s.autoChainSameDay || !c.logged) && live.has(c.taskId))
    .map((c) => ({ taskId: c.taskId, at: c.at, day: c.day }))
  const current = chains.filter((c) => !c.deleted)
  // Turned down: an auto chain you deleted, or a longer version you undid. Close variations count too.
  const refused = chains.filter((c) => c.deleted && c.auto).map((c) => c.auto!.split('>'))
  const refusedGrowth = new Set(chains.flatMap((c) => c.autoNo ?? []))
  const untouched = (c: Chain) => {
    const ids = c.auto?.split('>') ?? []
    return ids.length > 0 && c.nodes.length === ids.length && chainHasSequence(c.nodes, ids)
  }
  const skip = (ids: string[]) => {
    const key = ids.join('>')
    if (refusedGrowth.has(key) || refused.some((r) => inOrder(r, ids) || inOrder(ids, r))) return true
    // Tasks already in a chain stay there, unless an auto chain you haven't edited can grow into this.
    const holders = current.filter(
      (c) =>
        ids.filter((id) => c.nodes.some((n) => n.taskId === id)).length >= 2 ||
        (c.auto && c.nodes.some((n) => n.taskId && ids.includes(n.taskId))),
    )
    return holders.some((c) => !(c.auto && untouched(c) && grewFrom(c.auto, { key, taskIds: ids, days: [] }))) || holders.length > 1
  }
  const out: SpottedChain[] = []
  for (const r of findRoutines(done, { gapMin: s.autoChainGap, minDays: s.autoChainDays, sameDay: s.autoChainSameDay, skip })) {
    const titles = r.taskIds.map((id) => live.get(id)!.title)
    const nodes: ChainNode[] = r.taskIds.map((taskId, i) => ({
      id: `n${i}`,
      parentId: i ? `n${i - 1}` : undefined,
      kind: 'task',
      title: titles[i],
      taskId,
      order: 0,
    }))
    const title = titles.length <= 3 ? titles.join(' → ') : `${titles[0]} → … → ${titles[titles.length - 1]}`
    // A shorter auto chain you haven't changed can simply grow.
    const old = current.find((c) => c.auto && untouched(c) && grewFrom(c.auto, r))
    const when = r.days.every((d) => isWorkDay(d)) ? 'work' : r.days.every((d) => !isWorkDay(d)) ? 'free' : 'any'
    const chain: Chain = old
      ? { ...old, auto: r.key, nodes, title: old.title === old.nodes.map((n) => n.title).join(' → ') ? title : old.title }
      : { id: autoChainId(r.key), updatedAt: 0, title, when, nodes, auto: r.key, order: chains.length + out.length, createdAt: Date.now() }
    await db.chains.put(stamp(chain))
    out.push({ chain, before: old })
  }
  if (out.length) requestSync()
  return out
}

export async function deleteChain(id: string) {
  const c = await db.chains.get(id)
  if (c) await db.chains.put(stamp({ ...c, deleted: true }))
  requestSync()
}

async function buildCtx(today: string): Promise<ChainCtx> {
  const [cs, logs] = await Promise.all([db.completions.toArray(), db.chainlogs.toArray()])
  const tasksDoneToday = new Set<string>()
  const taskDaySets = new Map<string, Set<string>>()
  for (const c of cs) {
    if (c.deleted || c.partial || c.skipped) continue
    if (c.day === today) tasksDoneToday.add(c.taskId)
    if (!taskDaySets.has(c.taskId)) taskDaySets.set(c.taskId, new Set())
    taskDaySets.get(c.taskId)!.add(c.day)
  }
  const logsToday = new Set<string>()
  const nodeDaySets = new Map<string, Set<string>>()
  for (const l of logs) {
    if (l.deleted) continue
    const k = nodeKey(l.chainId, l.nodeId)
    if (l.day === today) logsToday.add(k)
    if (!nodeDaySets.has(k)) nodeDaySets.set(k, new Set())
    nodeDaySets.get(k)!.add(l.day)
  }
  const count = (m: Map<string, Set<string>>) => new Map([...m].map(([k, v]) => [k, v.size]))
  return { tasksDoneToday, logsToday, taskDays: count(taskDaySets), nodeDays: count(nodeDaySets) }
}

export function useChainCtx(today: string): ChainCtx | undefined {
  return useLiveQuery(() => buildCtx(today), [today])
}

async function todayKey() {
  const { dayStartHour } = await getSettings()
  return dayKey(Date.now(), dayStartHour)
}

/** Mark a non-task node done today. */
export async function logNode(chainId: string, nodeId: string) {
  const day = await todayKey()
  const existing = (await db.chainlogs.where('day').equals(day).toArray()).find(
    (l) => !l.deleted && l.chainId === chainId && l.nodeId === nodeId,
  )
  if (existing) return
  const log: ChainLog = { id: newId(), updatedAt: 0, chainId, nodeId, day, at: Date.now() }
  await db.chainlogs.put(stamp(log))
  requestSync()
}

export async function unlogNode(chainId: string, nodeId: string) {
  const day = await todayKey()
  for (const l of await db.chainlogs.where('day').equals(day).toArray())
    if (!l.deleted && l.chainId === chainId && l.nodeId === nodeId) await db.chainlogs.put(stamp({ ...l, deleted: true }))
  requestSync()
}

export interface NextLink {
  chain: Chain
  node: ChainNode
  task?: Task
}

/**
 * What comes next after finishing something: a task (in any chain) or a chain node.
 * Returns the unlit children of the finished node(s), across all chains.
 */
export async function nextLinksAfter(done: { taskId?: string; chainId?: string; nodeId?: string }): Promise<NextLink[]> {
  const today = await todayKey()
  const [chains, ctx, tasks] = await Promise.all([db.chains.toArray(), buildCtx(today), db.tasks.toArray()])
  const byId = new Map(tasks.filter((t) => !t.deleted).map((t) => [t.id, t]))
  const out: NextLink[] = []
  for (const chain of chains) {
    if (chain.deleted || !chainOn(chain, today, isWorkDay)) continue
    const lit = litSet(chain, ctx)
    const finished = chain.nodes.filter(
      (n) => (done.taskId && n.kind === 'task' && n.taskId === done.taskId) || (done.chainId === chain.id && n.id === done.nodeId),
    )
    for (const f of finished) {
      if (!lit.has(f.id)) continue
      for (const node of nextAfterNode(chain, f.id, lit)) out.push({ chain, node, task: node.taskId ? byId.get(node.taskId) : undefined })
    }
  }
  return out
}

/** Next links for chains already in progress today (for Today and the picks). */
export function inProgressLinks(chains: Chain[], ctx: ChainCtx, tasksById: Map<string, Task>, today?: string): NextLink[] {
  const out: NextLink[] = []
  for (const chain of chains) {
    if (today && !chainOn(chain, today, isWorkDay)) continue
    const lit = litSet(chain, ctx)
    if (chainStatus(chain, lit) !== 'inProgress') continue
    for (const node of chain.nodes.filter((n) => !lit.has(n.id) && n.parentId && lit.has(n.parentId)))
      out.push({ chain, node, task: node.taskId ? tasksById.get(node.taskId) : undefined })
  }
  return out
}

// ---------- Reflection: nightly rating ----------

export function useRatings(): Map<string, number> | undefined {
  return useLiveQuery(async () => new Map((await db.ratings.toArray()).filter((r) => !r.deleted).map((r) => [r.day, r.score])), [])
}
export async function rateDay(day: string, score: number | null) {
  const id = `rating-${day}`
  const cur = await db.ratings.get(id)
  if (score == null) {
    if (cur) await db.ratings.put(stamp({ ...cur, deleted: true }))
  } else await db.ratings.put(stamp({ id, updatedAt: 0, day, score, at: Date.now() }))
  requestSync()
}

export function useReflection(): import('./insights').ReflectionData | undefined {
  return useLiveQuery(async () => {
    const [cs, tasks, ratings, checkins, chains, chainlogs, jars] = await Promise.all([
      db.completions.toArray(),
      db.tasks.toArray(),
      db.ratings.toArray(),
      db.checkins.toArray(),
      db.chains.toArray(),
      db.chainlogs.toArray(),
      db.jars.toArray(),
    ])
    return {
      completions: cs.filter((c) => !c.deleted && !c.skipped),
      tasks: new Map(tasks.map((t) => [t.id, t])),
      ratings: new Map(ratings.filter((r) => !r.deleted).map((r) => [r.day, r.score])),
      checkins: checkins.filter((c) => !c.deleted),
      chains: chains.filter((c) => !c.deleted),
      chainlogs: chainlogs.filter((l) => !l.deleted),
      jarUnlocks: jars
        .filter((j) => !j.deleted)
        .flatMap((j) => (j.unlocks ?? []).map((u) => ({ title: j.title, emoji: j.emoji, at: u.at }))),
    }
  }, [])
}

// ---------- Work days ----------

/** Mark a usual work day as "no work" (or back). Old marks are kept a year for streak history. */
export async function toggleNoWork(day: string) {
  const s = await getSettings()
  const cutoff = addDays(day, -400)
  const set = new Set(s.noWorkDays.filter((d) => d >= cutoff))
  if (set.has(day)) set.delete(day)
  else set.add(day)
  await saveSettings({ noWorkDays: [...set].sort() })
}
