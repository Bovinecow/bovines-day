// Spotting routines: tasks you keep doing back to back become a chain on their own.

/** One finished task. */
export interface Done {
  taskId: string
  at: number // ms
  day: string // day key
}

export interface Routine {
  taskIds: string[] // in the order you usually do them
  days: string[] // days it happened
  key: string // stable signature: task ids joined with ">"
}

export interface RoutineOpts {
  gapMin: number // the next thing started within this many minutes of the last
  minDays: number // on at least this many different days
  maxLen?: number
  sameDay?: boolean // anything done in the same order on the same day counts, however long in between
  skip?: (taskIds: string[]) => boolean // routines not to offer (already a chain, or turned down)
}

/** Quicker than this between two ticks = ticking off a list after the fact, not a sequence. */
export const BATCH_SECONDS = 45

/** Splits each day into runs of things done back to back. */
export function runsOf(done: Done[], gapMin: number): { day: string; ids: string[] }[] {
  const byDay = new Map<string, Done[]>()
  for (const d of done) {
    if (!byDay.has(d.day)) byDay.set(d.day, [])
    byDay.get(d.day)!.push(d)
  }
  const runs: { day: string; ids: string[] }[] = []
  for (const [day, list] of byDay) {
    list.sort((a, b) => a.at - b.at)
    let run: string[] = []
    let last = -Infinity
    const flush = () => {
      if (run.length >= 2) runs.push({ day, ids: run })
      run = []
    }
    for (const d of list) {
      const gap = d.at - last
      if (gap > gapMin * 60_000 || gap < BATCH_SECONDS * 1000) flush()
      // The same thing twice in a run (did some, then finished) only counts once.
      if (!run.includes(d.taskId)) run.push(d.taskId)
      last = d.at
    }
    flush()
  }
  return runs
}

/** Are `small`'s items in `big`, in the same order (other things may sit in between)? */
export const inOrder = (small: string[], big: string[]) => {
  let i = 0
  for (const id of big) if (id === small[i]) i++
  return i === small.length
}

/** What you did each day, in order; each task counts once, the first time you did it. */
export function dayOrders(done: Done[]): { day: string; ids: string[] }[] {
  const byDay = new Map<string, string[]>()
  for (const d of [...done].sort((a, b) => a.at - b.at)) {
    const ids = byDay.get(d.day) ?? []
    if (!ids.includes(d.taskId)) ids.push(d.taskId)
    byDay.set(d.day, ids)
  }
  return [...byDay].map(([day, ids]) => ({ day, ids }))
}

/** Same-day rule: grows sequences one task at a time, keeping those done in that order on enough days. */
function sameDaySequences(done: Done[], minDays: number, maxLen: number): Map<string, { ids: string[]; days: Set<string> }> {
  const orders = dayOrders(done)
  const out = new Map<string, { ids: string[]; days: Set<string> }>()
  // `at` = where the sequence has got to in each day that contains it.
  const grow = (ids: string[], at: { day: number; pos: number }[]) => {
    if (ids.length >= 2) out.set(ids.join('>'), { ids, days: new Set(at.map((a) => orders[a.day].day)) })
    if (ids.length >= maxLen) return
    const next = new Map<string, { day: number; pos: number }[]>()
    for (const a of at) {
      const list = orders[a.day].ids
      for (let p = a.pos + 1; p < list.length; p++) next.set(list[p], [...(next.get(list[p]) ?? []), { day: a.day, pos: p }])
    }
    for (const [id, where] of next) if (where.length >= minDays) grow([...ids, id], where)
  }
  grow([], orders.map((_, day) => ({ day, pos: -1 })))
  return out
}

function backToBack(done: Done[], gapMin: number, maxLen: number): Map<string, { ids: string[]; days: Set<string> }> {
  const seen = new Map<string, { ids: string[]; days: Set<string> }>()
  for (const r of runsOf(done, gapMin)) {
    for (let len = 2; len <= Math.min(maxLen, r.ids.length); len++) {
      for (let i = 0; i + len <= r.ids.length; i++) {
        const ids = r.ids.slice(i, i + len)
        const key = ids.join('>')
        if (!seen.has(key)) seen.set(key, { ids, days: new Set() })
        seen.get(key)!.days.add(r.day)
      }
    }
  }
  return seen
}

/** Sequences you did on enough different days. Longest first; no task in two routines. */
export function findRoutines(done: Done[], opts: RoutineOpts): Routine[] {
  const maxLen = opts.maxLen ?? 6
  const seen = opts.sameDay ? sameDaySequences(done, opts.minDays, maxLen) : backToBack(done, opts.gapMin, maxLen)
  const strong = [...seen.entries()]
    .filter(([, v]) => v.days.size >= opts.minDays && !opts.skip?.(v.ids))
    .sort(([, a], [, b]) => b.ids.length - a.ids.length || b.days.size - a.days.size)
  const out: Routine[] = []
  const used = new Set<string>()
  for (const [key, v] of strong) {
    if (v.ids.some((id) => used.has(id))) continue
    v.ids.forEach((id) => used.add(id))
    out.push({ key, taskIds: v.ids, days: [...v.days].sort() })
  }
  return out
}

/** Is `routine` already a straight line inside this chain (each task right after the one before)? */
export function chainHasSequence(nodes: { id: string; parentId?: string; taskId?: string }[], taskIds: string[]): boolean {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  return taskIds
    .slice(1)
    .every((tid, i) => nodes.some((n) => n.taskId === tid && n.parentId && byId.get(n.parentId)?.taskId === taskIds[i]))
}

/** An older auto-chain this routine grew out of (its tasks sit inside the new, longer one). */
export function grewFrom(oldKey: string, routine: Routine): boolean {
  const old = oldKey.split('>')
  return old.length < routine.taskIds.length && inOrder(old, routine.taskIds)
}

/** Short, stable id for a routine, so two devices spotting it make the same chain. */
export function autoChainId(key: string): string {
  let h1 = 0x811c9dc5
  let h2 = 0x1b873593
  for (let i = 0; i < key.length; i++) {
    const c = key.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 0x01000193)
    h2 = Math.imul(h2 ^ c, 0x5bd1e995)
  }
  return `auto-${(h1 >>> 0).toString(36)}${(h2 >>> 0).toString(36)}`
}
