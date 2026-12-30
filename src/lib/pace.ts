import type { DueState } from './schedule'
import { minutesOf } from './subtasks'
import type { Feeling, Task } from './types'

// The day's pace: how much of the list fits the energy you have. The rest isn't
// late or failed, it's just not today's pace.

export interface PaceItem {
  t: Task
  d: DueState
}
export interface Pace {
  plan: PaceItem[]
  rest: PaceItem[] // over today's pace
  breakAfter: Set<string> // task ids to take a breather after
  minutes: number // left in the plan
}

/** Work this long, then a breather. */
const STRETCH: Record<Feeling, number> = { low: 10, okay: 30, good: 50 }
export const BREATHER: Record<Feeling, number> = { low: 10, okay: 5, good: 5 }
const EASE = { easy: 0, meh: 1, dread: 2 }

/**
 * Fits what's due into `budget` minutes, minus what you've already done today.
 * Things you planned for today come first. On low energy, easy and short wins;
 * otherwise the most overdue. At least one thing stays until you've done something.
 */
export function pace(due: PaceItem[], energy: Feeling, budget: number, doneMinutes: number, today: string): Pace {
  const over = (x: PaceItem) => (x.d.state === 'due' ? x.d.overdueDays : 0)
  const planned = (x: PaceItem) => Number(x.t.snoozeUntil === today)
  const ranked = [...due].sort(
    (a, b) =>
      planned(b) - planned(a) ||
      (energy === 'low'
        ? EASE[a.t.friction] - EASE[b.t.friction] || minutesOf(a.t) - minutesOf(b.t)
        : over(b) - over(a) || EASE[a.t.friction] - EASE[b.t.friction] || minutesOf(a.t) - minutesOf(b.t)),
  )
  let left = budget - doneMinutes
  const chosen = new Set<string>()
  for (const x of ranked) {
    const m = minutesOf(x.t)
    if (m > left && !planned(x)) continue
    chosen.add(x.t.id)
    left -= m
  }
  if (!chosen.size && !doneMinutes && ranked.length) chosen.add([...ranked].sort((a, b) => minutesOf(a.t) - minutesOf(b.t))[0].t.id)
  const plan = ranked.filter((x) => chosen.has(x.t.id))
  const breakAfter = new Set<string>()
  let run = 0
  plan.forEach((x, i) => {
    run += minutesOf(x.t)
    if (run >= STRETCH[energy] && i < plan.length - 1) {
      breakAfter.add(x.t.id)
      run = 0
    }
  })
  return { plan, rest: due.filter((x) => !chosen.has(x.t.id)), breakAfter, minutes: plan.reduce((s, x) => s + minutesOf(x.t), 0) }
}
