import { dueState, isWorkDay } from './schedule'
import type { Feeling, Task } from './types'

// Picks three options for "What should I do?": easiest to start, most overdue,
// quickest. Feeling shifts the mix; weekends allow bigger chores, weekdays
// lean lighter. No AI: just plain, predictable rules.

export type PickKind = 'chain' | 'easiest' | 'overdue' | 'quickest' | 'idea' | 'another'
export interface Pick {
  task: Task
  kind: PickKind
  overdueDays: number
}

export const PICK_LABEL: Record<PickKind, string> = {
  chain: 'Next in your routine',
  easiest: 'Easiest to start',
  overdue: 'Most overdue',
  quickest: 'Quickest',
  idea: 'Something good for you',
  another: 'Another option',
}

const FR = { easy: 0, meh: 1, dread: 2 } as const

interface Candidate {
  task: Task
  overdue: number
  idea: boolean
}

export function candidates(tasks: Task[], today: string, dayStartHour: number): Candidate[] {
  const live = new Map(tasks.filter((t) => !t.deleted).map((t) => [t.id, t]))
  const out: Candidate[] = []
  for (const t of tasks) {
    if (t.deleted) continue
    // Pieces from "shrink it" stand in for their parent.
    if (t.parentId && !live.has(t.parentId)) continue
    const d = dueState(t, today, dayStartHour)
    if (d.state === 'due') out.push({ task: t, overdue: d.overdueDays, idea: false })
    else if (d.state === 'someday' && t.category !== 'chore') out.push({ task: t, overdue: 0, idea: true })
  }
  // A parent with open pieces: offer the pieces, not the whole thing.
  const parentsWithPieces = new Set(out.filter((c) => c.task.parentId).map((c) => c.task.parentId))
  return out.filter((c) => !parentsWithPieces.has(c.task.id))
}

/**
 * `chainNext`: tasks that come next in a routine already going today. The first
 * one takes the "quickest" slot: momentum beats minutes.
 */
export function pickThree(
  all: Candidate[],
  feeling: Feeling | undefined,
  today: string,
  exclude: Set<string>,
  chainNext: Task[] = [],
): Pick[] {
  let pool = all.filter((c) => !exclude.has(c.task.id))
  const weekend = !isWorkDay(today) // days without work: more time, bigger chores

  // Feeling and day of the week shape what's allowed.
  const light = (c: Candidate) => c.task.friction !== 'dread' && c.task.minutes <= 20
  if (feeling === 'low') {
    const gentle = pool.filter(light)
    if (gentle.length) pool = gentle
  } else if (!weekend && feeling !== 'good') {
    const notHuge = pool.filter((c) => c.task.minutes <= 45 || c.overdue > 2)
    if (notHuge.length) pool = notHuge
  }

  const chores = pool.filter((c) => !c.idea)
  const ideas = pool.filter((c) => c.idea).sort((a, b) => (a.task.lastDone ?? 0) - (b.task.lastDone ?? 0))
  const picks: Pick[] = []
  const used = new Set<string>()
  const take = (list: Candidate[], kind: PickKind) => {
    const c = list.find((x) => !used.has(x.task.id))
    if (!c) return
    used.add(c.task.id)
    picks.push({ task: c.task, kind, overdueDays: c.overdue })
  }

  const byEase = [...chores].sort((a, b) => FR[a.task.friction] - FR[b.task.friction] || a.task.minutes - b.task.minutes)
  const byOverdue = [...chores]
    .filter((c) => c.overdue > 0 || c.task.pushCount > 0)
    .sort(
      (a, b) =>
        b.overdue + b.task.pushCount - (a.overdue + a.task.pushCount) ||
        // weekends: bigger first; weekdays: smaller first
        (weekend || feeling === 'good' ? b.task.minutes - a.task.minutes : a.task.minutes - b.task.minutes),
    )
  const byQuick = [...chores].sort((a, b) => a.task.minutes - b.task.minutes || FR[a.task.friction] - FR[b.task.friction])

  const overdueOf = new Map(all.map((c) => [c.task.id, c.overdue]))
  take(
    chainNext.filter((t) => !exclude.has(t.id)).map((t) => ({ task: t, overdue: overdueOf.get(t.id) ?? 0, idea: false })),
    'chain',
  )
  // Overdue first so a lone overdue chore is labelled as such; shown in a fixed order below.
  take(byOverdue, 'overdue')
  take(byEase, 'easiest')
  if (picks.length < 3) take(byQuick, 'quickest')
  const ORDER: PickKind[] = ['chain', 'easiest', 'overdue', 'quickest']
  picks.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind))
  // Fewer than three chores? Fill with fun/growth ideas, so it's never a dead end.
  while (picks.length < 3 && ideas.some((c) => !used.has(c.task.id))) take(ideas, 'idea')
  // Still short (e.g. nothing overdue): any remaining chore.
  while (picks.length < 3 && byEase.some((c) => !used.has(c.task.id))) take(byEase, 'another')
  return picks
}

/** The single smallest thing (for "Overwhelmed"). */
export function smallest(all: Candidate[]): Task | undefined {
  return [...all].sort(
    (a, b) => a.task.minutes - b.task.minutes || FR[a.task.friction] - FR[b.task.friction] || Number(a.idea) - Number(b.idea),
  )[0]?.task
}

/** Built-in tiny actions for when there is truly nothing. Not saved as tasks. */
export const TINY_STEPS = [
  'Stand up and drink a glass of water',
  'Put one thing back where it belongs',
  'Open a window and take three slow breaths',
]
