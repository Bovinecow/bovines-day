// Core data model. Every synced record carries id, updatedAt (ms, used for
// last-write-wins), deleted (tombstone) and dirty (1 = not yet pushed).

export type Category = 'chore' | 'fun' | 'growth'
export type Friction = 'easy' | 'meh' | 'dread'
export type DayPref = 'any' | 'weekdays' | 'weekends'
export type CompletionMode = 'all_or_nothing' | 'partial_ok'

/** `someday` = unscheduled idea (mostly fun/growth); never becomes "due". */
export type TaskType = 'one_time' | 'recurring' | 'someday'

export type Schedule =
  | { kind: 'days'; days: number[] } // 0 = Sunday … 6 = Saturday
  | { kind: 'interval'; every: number } // every N days after last done

export interface SyncMeta {
  id: string
  updatedAt: number
  deleted?: boolean
  dirty?: 0 | 1
}

export interface Task extends SyncMeta {
  title: string
  category: Category
  area: string // life area tag: home, health, friends, …
  type: TaskType
  schedule?: Schedule // recurring only
  dayPref: DayPref
  minutes: number
  friction: Friction
  firstStep: string
  completionMode: CompletionMode
  parentId?: string // subtasks (Phase 3)
  projectDone?: number // big-project progress (Phase 3)
  projectTarget?: number
  pushCount: number // Phase 2
  snoozeUntil?: string // day key; hidden until then (Phase 2 push-to-tomorrow)
  lastDone?: number // ms timestamp of last full completion
  lastSkipped?: number // last time marked "not needed" (restarts the schedule, no credit)
  skipStreak?: number // "not needed" in a row; a hint that the schedule is too frequent
  completedAt?: number // one-time tasks: when finished
  createdAt: number
}

export interface Completion extends SyncMeta {
  taskId: string
  at: number
  day: string // day key the completion counts for
  partial: boolean
  skipped?: boolean // "not needed": resets the schedule, earns nothing
  prevLastSkipped?: number
  prevSkipStreak?: number
  oneMoreRound?: boolean // Phase 2
  prevLastDone?: number // to restore on undo
}

export type ThemeMode = 'system' | 'light' | 'dark'

export interface Settings extends SyncMeta {
  theme: ThemeMode
  eveningDark: boolean
  eveningDarkHour: number // 0-23
  dayStartHour: number // a "day" starts at this hour (late nights count as the previous day)
  areas: string[]
  // Used from Phase 2 on; editable now so nothing is hard-coded later.
  timerMinutes: number
  rerollLimit: number
  pushLimit: number
  sound: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  id: 'settings',
  updatedAt: 0,
  theme: 'system',
  eveningDark: false,
  eveningDarkHour: 20,
  dayStartHour: 4,
  areas: ['home', 'health', 'friends', 'creativity', 'learning', 'self-care', 'errands'],
  timerMinutes: 2,
  rerollLimit: 3,
  pushLimit: 3,
  sound: true,
}
