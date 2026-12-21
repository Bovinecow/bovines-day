import { isComplete, litSet, nodeKey, type ChainCtx } from './chains'
import { addDays, weekday } from './schedule'
import type { Category, Chain, ChainLog, Checkin, Completion, Task } from './types'
import { recipeMet, recipeOn, type DayCounts, type RecipeFor } from './motivation'

// Reflection: the weekly look-back and plain-counting insights. No AI.

export const FACES = ['', '😣', '😕', '😐', '🙂', '😄']
export const FACE_LABEL = ['', 'Rough', 'Meh', 'Okay', 'Good', 'Great']
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const CATS: Category[] = ['chore', 'fun', 'growth']

export interface ReflectionData {
  completions: Completion[] // live, not skipped
  tasks: Map<string, Task> // including deleted (history)
  ratings: Map<string, number>
  checkins: Checkin[]
  chains: Chain[]
  chainlogs: ChainLog[]
  jarUnlocks: { title: string; emoji: string; at: number }[]
}

export function countsByDay(d: ReflectionData): Map<string, DayCounts> {
  const m = new Map<string, DayCounts>()
  for (const c of d.completions) {
    const t = d.tasks.get(c.taskId)
    if (!t) continue
    if (!m.has(c.day)) m.set(c.day, { chore: 0, fun: 0, growth: 0 })
    m.get(c.day)![t.category]++
  }
  return m
}

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
const fmt = (x: number) => x.toFixed(1)
const pct = (a: number, b: number) => `${Math.round((a / b) * 100)}%`

/** Chain status per day, rebuilt from history. */
export function chainDays(d: ReflectionData, days: string[]): Map<string, { started: number; complete: number }> {
  const out = new Map(d.chains.map((c) => [c.id, { started: 0, complete: 0 }]))
  for (const day of days) {
    const tasksDoneToday = new Set(d.completions.filter((c) => c.day === day && !c.partial).map((c) => c.taskId))
    const logsToday = new Set(d.chainlogs.filter((l) => l.day === day).map((l) => nodeKey(l.chainId, l.nodeId)))
    const ctx: ChainCtx = { tasksDoneToday, logsToday, taskDays: new Map(), nodeDays: new Map() }
    for (const chain of d.chains) {
      const lit = litSet(chain, ctx)
      const s = out.get(chain.id)!
      if (lit.size) s.started++
      if (isComplete(chain, lit)) s.complete++
    }
  }
  return out
}

// ---------- Look-back ----------

export interface LookbackDay {
  day: string
  counts: DayCounts
  good: boolean
  rating?: number
  done: number
}
export interface Lookback {
  start: string
  end: string
  days: LookbackDay[]
  goodDays: number
  total: number
  meaningful: number // fun + growth
  avgRating?: number
  byArea: { area: string; items: { title: string; n: number; category: Category }[]; n: number }[]
  routines: { title: string; complete: number }[]
  unlocks: { title: string; emoji: string; at: number }[]
}

export function lookback(d: ReflectionData, end: string, recipe: RecipeFor, dayStartHour: number): Lookback {
  const start = addDays(end, -6)
  const span = Array.from({ length: 7 }, (_, i) => addDays(start, i))
  const counts = countsByDay(d)
  const inWeek = d.completions.filter((c) => c.day >= start && c.day <= end)
  const days = span.map((day) => {
    const c = counts.get(day) ?? { chore: 0, fun: 0, growth: 0 }
    return { day, counts: c, good: recipeMet(c, recipeOn(recipe, day)), rating: d.ratings.get(day), done: inWeek.filter((x) => x.day === day && !x.subId).length }
  })
  const areas = new Map<string, Map<string, { title: string; n: number; category: Category }>>()
  for (const c of inWeek) {
    if (c.subId) continue
    const t = d.tasks.get(c.taskId)
    if (!t) continue
    const parent = t.parentId ? d.tasks.get(t.parentId) : undefined
    const shown = parent ?? t
    if (!areas.has(shown.area)) areas.set(shown.area, new Map())
    const m = areas.get(shown.area)!
    const it = m.get(shown.id) ?? { title: shown.title, n: 0, category: shown.category }
    it.n++
    m.set(shown.id, it)
  }
  const byArea = [...areas]
    .map(([area, m]) => {
      const items = [...m.values()].sort((a, b) => b.n - a.n)
      return { area, items, n: items.reduce((s, i) => s + i.n, 0) }
    })
    // the meaningful stuff first: areas with fun/growth before pure chores
    .sort((a, b) => meaningfulShare(b.items) - meaningfulShare(a.items) || b.n - a.n)
  const cd = chainDays(d, span)
  const rated = days.filter((x) => x.rating).map((x) => x.rating!)
  const startMs = Date.parse(`${start}T00:00:00`) + dayStartHour * 3600_000
  const endMs = Date.parse(`${addDays(end, 1)}T00:00:00`) + dayStartHour * 3600_000
  return {
    start,
    end,
    days,
    goodDays: days.filter((x) => x.good).length,
    total: days.reduce((s, x) => s + x.done, 0),
    meaningful: inWeek.filter((c) => !c.subId && d.tasks.get(c.taskId)?.category !== 'chore').length,
    avgRating: rated.length ? avg(rated) : undefined,
    byArea,
    routines: d.chains
      .map((c) => ({ title: c.title, complete: cd.get(c.id)?.complete ?? 0 }))
      .filter((r) => r.complete > 0)
      .sort((a, b) => b.complete - a.complete),
    unlocks: d.jarUnlocks.filter((u) => u.at >= startMs && u.at < endMs),
  }
}
const meaningfulShare = (items: { n: number; category: Category }[]) =>
  items.reduce((s, i) => s + (i.category === 'chore' ? 0 : i.n), 0) / Math.max(1, items.reduce((s, i) => s + i.n, 0))

// ---------- Insights ----------

export interface Insight {
  id: string
  title: string
  lines: string[]
  waiting?: string // not enough data yet: what's needed
}

const MIN_RATED = 5

export function insights(d: ReflectionData, today: string, recipe: RecipeFor): Insight[] {
  return [mixes(d, today, recipe), weekdays(d, today), starting(d), routinesAndPushes(d, today)]
}

function signature(c: DayCounts | undefined) {
  const has = CATS.filter((k) => (c?.[k] ?? 0) > 0)
  if (!has.length) return 'nothing logged'
  if (has.length === 3) return 'all three'
  return has.length === 1 ? `${has[0]} only` : has.join(' + ')
}

function mixes(d: ReflectionData, today: string, recipe: RecipeFor): Insight {
  const counts = countsByDay(d)
  const rated = [...d.ratings].filter(([day]) => day <= today)
  const base = { id: 'mixes', title: 'What your best days have in them' }
  if (rated.length < MIN_RATED) return { ...base, lines: [], waiting: `Rate ${MIN_RATED - rated.length} more ${MIN_RATED - rated.length === 1 ? 'night' : 'nights'} to see this.` }
  const lines: string[] = []
  const good = rated.filter(([day]) => recipeMet(counts.get(day), recipeOn(recipe, day))).map(([, s]) => s)
  const other = rated.filter(([day]) => !recipeMet(counts.get(day), recipeOn(recipe, day))).map(([, s]) => s)
  if (good.length >= 2 && other.length >= 2)
    lines.push(`Good days average ${FACES[Math.round(avg(good))]} ${fmt(avg(good))}, other days ${FACES[Math.round(avg(other))]} ${fmt(avg(other))}.`)
  for (const k of CATS) {
    const w = rated.filter(([day]) => (counts.get(day)?.[k] ?? 0) > 0).map(([, s]) => s)
    const wo = rated.filter(([day]) => !(counts.get(day)?.[k] ?? 0)).map(([, s]) => s)
    if (w.length >= 2 && wo.length >= 2 && Math.abs(avg(w) - avg(wo)) >= 0.3)
      lines.push(`Days with ${k}: ${fmt(avg(w))} vs ${fmt(avg(wo))} without.`)
  }
  const groups = new Map<string, number[]>()
  for (const [day, s] of rated) {
    const sig = signature(counts.get(day))
    groups.set(sig, [...(groups.get(sig) ?? []), s])
  }
  const ranked = [...groups].filter(([, xs]) => xs.length >= 2).sort((a, b) => avg(b[1]) - avg(a[1]))
  if (ranked.length >= 2) {
    lines.push(`Best mix: ${ranked[0][0]} (${fmt(avg(ranked[0][1]))}, ${ranked[0][1].length} days).`)
    const last = ranked[ranked.length - 1]
    lines.push(`Lowest: ${last[0]} (${fmt(avg(last[1]))}, ${last[1].length} days).`)
  }
  if (!lines.length) lines.push('No clear pattern yet. Keep rating your nights.')
  return { ...base, lines }
}

function weekdays(d: ReflectionData, today: string): Insight {
  const base = { id: 'weekdays', title: 'Days of the week' }
  const lines: string[] = []
  const byW = new Map<number, number[]>()
  for (const [day, s] of d.ratings) if (day <= today) byW.set(weekday(day), [...(byW.get(weekday(day)) ?? []), s])
  const ranked = [...byW].filter(([, xs]) => xs.length >= 2).sort((a, b) => avg(b[1]) - avg(a[1]))
  if (ranked.length >= 2) {
    lines.push(`Best: ${DAY_NAMES[ranked[0][0]]}s (${FACES[Math.round(avg(ranked[0][1]))]} ${fmt(avg(ranked[0][1]))}).`)
    const w = ranked[ranked.length - 1]
    lines.push(`Hardest: ${DAY_NAMES[w[0]]}s (${FACES[Math.round(avg(w[1]))]} ${fmt(avg(w[1]))}).`)
  }
  const chores = d.completions.filter((c) => !c.subId && !c.partial && d.tasks.get(c.taskId)?.category === 'chore')
  if (chores.length >= 10) {
    const n = new Map<number, number>()
    for (const c of chores) n.set(weekday(c.day), (n.get(weekday(c.day)) ?? 0) + 1)
    const top = [...n].sort((a, b) => b[1] - a[1])
    lines.push(`Chores get done most on ${DAY_NAMES[top[0][0]]}s (${pct(top[0][1], chores.length)}).`)
    const quiet = DAY_NAMES.map((_, i) => i).filter((i) => !n.get(i))
    if (quiet.length && quiet.length < 4) lines.push(`Hardly any chores on ${quiet.map((i) => DAY_NAMES[i]).join(', ')}.`)
  }
  if (!lines.length) return { ...base, lines, waiting: 'Needs two rated nights per weekday, or 10 chores done.' }
  return { ...base, lines }
}

function starting(d: ReflectionData): Insight {
  const base = { id: 'starting', title: 'What helps you start' }
  const cs = d.checkins.filter((c) => c.outcome)
  if (cs.length < 5) return { ...base, lines: [], waiting: `Use “What should I do?” ${5 - cs.length} more times to see this.` }
  const lines: string[] = []
  const started = cs.filter((c) => c.outcome === 'started')
  lines.push(`You started something ${pct(started.length, cs.length)} of the times you asked (${cs.length} times).`)
  const byFeel: string[] = []
  for (const f of ['low', 'okay', 'good'] as const) {
    const g = cs.filter((c) => c.feeling === f)
    if (g.length >= 2) byFeel.push(`${f} ${pct(g.filter((c) => c.outcome === 'started').length, g.length)}`)
  }
  if (byFeel.length >= 2) lines.push(`Started, by feeling: ${byFeel.join(' · ')}.`)
  const rr = avg(cs.map((c) => c.rerolls))
  lines.push(rr < 0.5 ? 'You usually take one of the first three picks.' : `About ${fmt(rr)} “Nah”s before you start.`)
  const kinds = new Map<string, number>()
  for (const c of started) if (c.pickKind) kinds.set(c.pickKind, (kinds.get(c.pickKind) ?? 0) + 1)
  const topKind = [...kinds].sort((a, b) => b[1] - a[1])[0]
  if (topKind && topKind[1] >= 2) lines.push(`The pick you start most: ${KIND_LABEL[topKind[0]] ?? topKind[0]} (${topKind[1]}×).`)
  const bars = new Map<string, number>()
  for (const c of cs) if (c.barrier) bars.set(c.barrier, (bars.get(c.barrier) ?? 0) + 1)
  const topBar = [...bars].sort((a, b) => b[1] - a[1])[0]
  if (topBar) lines.push(`Most common thing in the way: ${topBar[0].toLowerCase()} (${topBar[1]}×).`)
  return { ...base, lines }
}
const KIND_LABEL: Record<string, string> = {
  easiest: 'easiest to start',
  overdue: 'most overdue',
  quickest: 'quickest',
  chain: 'next in your routine',
  idea: 'something good for you',
  another: 'another option',
}

function routinesAndPushes(d: ReflectionData, today: string): Insight {
  const base = { id: 'routines', title: 'Routines and pushes' }
  const lines: string[] = []
  const days = Array.from({ length: 30 }, (_, i) => addDays(today, -29 + i))
  const cd = chainDays(d, days)
  const rows = d.chains.map((c) => ({ c, ...cd.get(c.id)! })).filter((r) => r.started > 0)
  rows.sort((a, b) => b.complete - a.complete || b.started - a.started)
  for (const r of rows.slice(0, 4))
    lines.push(`${r.c.title}: finished ${r.complete} of ${r.started} days started (last 30 days).`)
  const pushed = [...d.tasks.values()].filter((t) => !t.deleted && (t.pushTotal ?? 0) >= 2).sort((a, b) => (b.pushTotal ?? 0) - (a.pushTotal ?? 0))
  if (pushed.length)
    lines.push(
      `Pushed most: ${pushed
        .slice(0, 3)
        .map((t) => `${t.title} (${t.pushTotal}×)`)
        .join(', ')}. Maybe shrink it, or give it a less frequent schedule.`,
    )
  if (!lines.length) return { ...base, lines, waiting: 'Finish a routine step or push a task to see this.' }
  return { ...base, lines }
}
