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
  whys?: string[] // task-specific reasons; undefined = use suggestions, [] = none
  completionMode: CompletionMode
  parentId?: string // pieces from "shrink it" (one-time tasks under a parent)
  subtasks?: Subtask[] // checklist; resets each occurrence. undefined = starter suggestions
  rotate?: boolean // parts take turns: one is enough for the day (undefined = the starter choice)
  eventId?: string // a prep task for a calendar event
  projectDone?: number // big-project progress (Phase 3)
  projectTarget?: number
  pushCount: number // times pushed/moved later since last done
  pushTotal?: number // all-time pushes / later moves (for insights)
  lastPushDebit?: Record<string, number> // jar points taken by the latest push (refunded on undo)
  laterOn?: string // "later today": set aside on this day (free, not a push)
  snoozeUntil?: string // planned day (push to tomorrow / moved in Week): due exactly then, overriding the schedule
  lastDone?: number // ms timestamp of last full completion
  lastSkipped?: number // last time marked "not needed" (restarts the schedule, no credit)
  skipStreak?: number // "not needed" in a row; a hint that the schedule is too frequent
  completedAt?: number // one-time tasks: when finished
  createdAt: number
}

export interface Subtask {
  id: string
  title: string
}

export interface Completion extends SyncMeta {
  taskId: string
  at: number
  day: string // day key the completion counts for
  partial: boolean
  skipped?: boolean // "not needed": resets the schedule, earns nothing
  subId?: string // a checklist item (partial completion of the parent)
  prevLastSkipped?: number
  prevSkipStreak?: number
  oneMoreRound?: boolean // said yes to "one more round" in Start Mode (extra reward credit later)
  started?: boolean // stopped after the timer: still a win
  prevLastDone?: number // to restore on undo
  prevPushCount?: number
  prevSnoozeUntil?: string
  jarCredits?: Record<string, number> // points this added to each jar (for undo)
  jarUnlocked?: string[] // jars this completion filled up
  logged?: boolean // noted afterwards with "I did…" (not used to spot routines)
}

// ---------- Chains (routines), drawn as skill trees ----------

/** anchor: something you already do reliably · trigger: a moment/mess ("after cooking")
 *  step: a small action that isn't a task · task: links to a task in the list */
export type NodeKind = 'anchor' | 'trigger' | 'step' | 'task'

export interface ChainNode {
  id: string
  parentId?: string // tree: one parent; several children = a branch
  kind: NodeKind
  title: string // for task nodes, a fallback if the task is gone
  taskId?: string
  note?: string // e.g. "while waiting for it to kick in"
  order: number // among siblings
  energy?: Feeling[] // at a fork: take this path when energy is one of these
}

export type DayType = 'any' | 'work' | 'free'

export interface Chain extends SyncMeta {
  title: string
  when?: DayType // work days, days without work, or any day (default)
  auto?: string // made automatically from this routine (task ids joined by ">"); kept on delete so it isn't made again
  autoNo?: string[] // longer routines you undid growing into (don't grow into them again)
  nodes: ChainNode[]
  order: number
  createdAt: number
}

/** A non-task node done on a day (task nodes use the task's completions). */
export interface ChainLog extends SyncMeta {
  chainId: string
  nodeId: string
  day: string
  at: number
}

export type Feeling = 'low' | 'okay' | 'good'

/** Something on the calendar that isn't a to-do: an appointment, a visit, a trip. */
export interface CalEvent extends SyncMeta {
  title: string
  day: string
  endDay?: string // several days
  time?: string // "14:30"; none = all day
  note?: string
  createdAt: number
}

/** One "What should I do?" request. */
export interface Checkin extends SyncMeta {
  at: number
  day: string
  feeling?: Feeling
  rerolls: number
  outcome?: 'started' | 'barrier' | 'closed'
  taskId?: string
  barrier?: string
  pickKind?: string // which pick was started: easiest / overdue / quickest / chain / idea / another
}

/** "How was today?" 1 (rough) – 5 (great). One per day; id = `rating-<day>`. */
export interface Rating extends SyncMeta {
  day: string
  score: number
  at: number
}

export interface Barrier {
  id: string
  label: string
  fix: string
  timers: number[] // minutes; offered as timer buttons
  action?: 'smallest' | 'task'
  taskId?: string // for action 'task'
}

// ---------- Motivation: reward jars, streaks, unlocks ----------

/** A reward you fill with points by doing things. Hitting the target unlocks it. */
export interface Jar extends SyncMeta {
  title: string
  emoji: string
  categories: Category[] // every task in these categories feeds it
  taskIds: string[] // plus these specific tasks
  perDone: number // points per full completion
  target: number
  progress: number
  unlocks: { at: number }[] // history of times it was unlocked
  order: number
  createdAt: number
}

export interface Recipe {
  chore: number
  fun: number
  growth: number
}

export type ThemeMode = 'system' | 'light' | 'dark'

export interface Settings extends SyncMeta {
  theme: ThemeMode
  eveningDark: boolean
  eveningDarkHour: number // 0-23
  dayStartHour: number // a "day" starts at this hour (late nights count as the previous day)
  areas: string[]
  areaWhys?: Record<string, string[]> // reasons per life area; undefined = suggestions
  // Used from Phase 2 on; editable now so nothing is hard-coded later.
  timerMinutes: number
  rerollLimit: number
  pushLimit: number
  sound: boolean
  barriers: Barrier[]
  // Phase 4
  recipe: Recipe // a "good day"
  freezesPerWeek: number
  palette: string // unlockable colour theme
  burstStyle: string // unlockable completion burst
  seenUnlocks?: string[] // unlocks already celebrated
  // Phase 5
  ratingOn: boolean
  ratingHour: number // "How was today?" shows from this hour
  lookbackDay: number // weekday the week-in-review card shows (0 = Sunday)
  // Work days vs days without work
  workDays: number[] // usual work weekdays (1 = Mon … 5 = Fri); weekends are never work days
  noWorkDays: string[] // day keys marked "no work" (holidays, PTO, sick days)
  recipeFree: Recipe // the good-day recipe on days without work
  // Phase 6
  nudgeOn: boolean // remind me of fun/growth ideas I haven't done in a while
  nudgeDays: number
  // Auto chains
  autoChainOn: boolean // turn things I do back to back into chains
  autoChainSameDay: boolean // same day, same order is enough; off = back to back within autoChainGap
  autoChainGap: number // minutes between one thing and the next
  // Today's pace
  paceOn: boolean
  paceMinutes: Record<Feeling, number> // how much fits a low / okay / good day
  dayEnergy?: { day: string; energy: Feeling } // what you said today
  autoChainDays: number // on this many different days (within two weeks)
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
  recipe: { chore: 1, fun: 1, growth: 1 },
  freezesPerWeek: 1,
  palette: 'slate',
  burstStyle: 'confetti',
  ratingOn: true,
  ratingHour: 19,
  lookbackDay: 0,
  workDays: [1, 2, 3, 4, 5],
  noWorkDays: [],
  recipeFree: { chore: 2, fun: 1, growth: 1 },
  nudgeOn: true,
  nudgeDays: 7,
  autoChainOn: true,
  autoChainSameDay: true,
  autoChainGap: 30,
  autoChainDays: 3,
  paceOn: true,
  paceMinutes: { low: 15, okay: 60, good: 120 },
  barriers: [
    { id: 'exhausted', label: 'Exhausted', fix: 'Take a nap. Pick a length, lie down, and the timer will wake you.', timers: [20, 90] },
    { id: 'energy', label: 'Pent-up emotion or energy', fix: 'Take your pre-workout, then head to the gym.', timers: [], action: 'task', taskId: 'seed-gym' },
    { id: 'hungry', label: 'Hungry', fix: 'Eat something first. Then come back for one small thing.', timers: [] },
    { id: 'overwhelmed', label: 'Overwhelmed', fix: 'Forget the list. Here is the single smallest thing:', timers: [], action: 'smallest' },
    { id: 'phone', label: 'Stuck on my phone', fix: 'Put your phone in another room for 10 minutes. It will buzz when time is up.', timers: [10] },
  ],
}
