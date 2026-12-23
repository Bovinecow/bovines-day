import { addDays, diffDays, isWorkDay, weekday } from './schedule'
import type { Category, Recipe } from './types'

// Pure rules for streaks and unlocks (no storage): everything here is derived
// from the completion log, so it can't drift between devices.

export type DayCounts = Record<Category, number>
export const emptyCounts = (): DayCounts => ({ chore: 0, fun: 0, growth: 0 })

/** A recipe, or one that depends on the day (work days vs days without work). */
export type RecipeFor = Recipe | ((day: string) => Recipe)
export const recipeOn = (r: RecipeFor, day: string): Recipe => (typeof r === 'function' ? r(day) : r)
export const dayRecipe = (s: { recipe: Recipe; recipeFree: Recipe }) => (day: string) => (isWorkDay(day) ? s.recipe : s.recipeFree)

export function recipeMet(c: DayCounts | undefined, r: Recipe): boolean {
  if (!c) return r.chore + r.fun + r.growth === 0
  return c.chore >= r.chore && c.fun >= r.fun && c.growth >= r.growth
}

/** Monday of the week a day key falls in. */
export function weekOf(day: string): string {
  return addDays(day, -((weekday(day) + 6) % 7))
}

export interface StreakInfo {
  current: number
  best: number
  goodDays: number
  frozen: string[] // days saved by a freeze, within the current streak
  freezesLeftThisWeek: number
  todayMet: boolean
}

/**
 * Streak = good days in a row. Today never breaks it (it isn't over yet).
 * A missed day is covered by a freeze if the week still has one; freezes
 * spent on a run that breaks anyway are given back.
 */
export function streaks(byDay: Map<string, DayCounts>, today: string, recipe: RecipeFor, freezesPerWeek: number): StreakInfo {
  const days = [...byDay.keys()].filter((d) => d <= today).sort()
  const empty = { current: 0, best: 0, goodDays: 0, frozen: [], freezesLeftThisWeek: freezesPerWeek, todayMet: false }
  if (!days.length) return empty
  const used = new Map<string, number>() // week → freezes used
  let cur = 0
  let best = 0
  let goodDays = 0
  let pending: string[] = [] // frozen days since the last good day
  let frozen: string[] = [] // frozen days in the current run
  const span = diffDays(days[0], today)
  for (let i = 0; i <= span; i++) {
    const d = addDays(days[0], i)
    if (recipeMet(byDay.get(d), recipeOn(recipe, d))) {
      cur++
      goodDays++
      best = Math.max(best, cur)
      frozen = frozen.concat(pending)
      pending = []
    } else if (d === today) {
      // still time today
    } else {
      const w = weekOf(d)
      if (cur > 0 && (used.get(w) ?? 0) < freezesPerWeek) {
        used.set(w, (used.get(w) ?? 0) + 1)
        pending.push(d)
      } else {
        for (const p of pending) used.set(weekOf(p), (used.get(weekOf(p)) ?? 1) - 1)
        pending = []
        frozen = []
        cur = 0
      }
    }
  }
  return {
    current: cur,
    best,
    goodDays,
    frozen: frozen.concat(pending),
    freezesLeftThisWeek: Math.max(0, freezesPerWeek - (used.get(weekOf(today)) ?? 0)),
    todayMet: recipeMet(byDay.get(today), recipeOn(recipe, today)),
  }
}

// ---------- Unlockable themes and bursts ----------

export interface Stats {
  best: number
  goodDays: number
  totalDone: number
  jarsUnlocked: number
}

export interface Unlock {
  id: string
  kind: 'palette' | 'burst'
  value: string
  title: string
  need: string
  stat: keyof Stats
  at: number
}

export const PALETTES: Record<string, { title: string; swatch: string[] }> = {
  slate: { title: 'Slate', swatch: ['#4f5bd5', '#e1e4fa'] },
  sunrise: { title: 'Sunrise', swatch: ['#d0603a', '#f7e1d6'] },
  forest: { title: 'Forest', swatch: ['#3f7d4e', '#dcebdc'] },
  ocean: { title: 'Ocean', swatch: ['#2f6fa8', '#d9e8f5'] },
  berry: { title: 'Berry', swatch: ['#b23a6e', '#f5dbe6'] },
  lavender: { title: 'Lavender', swatch: ['#7457c2', '#e7e0f7'] },
  midnight: { title: 'Midnight gold', swatch: ['#b8891c', '#232033'] },
}
export const BURSTS: Record<string, string> = {
  confetti: 'Confetti',
  stars: 'Stars',
  hearts: 'Hearts',
  rainbow: 'Rainbow',
}

export const UNLOCKS: Unlock[] = [
  { id: 'palette-forest', kind: 'palette', value: 'forest', title: 'Forest theme', need: '3-day streak', stat: 'best', at: 3 },
  { id: 'burst-stars', kind: 'burst', value: 'stars', title: 'Star bursts', need: '25 things done', stat: 'totalDone', at: 25 },
  { id: 'palette-ocean', kind: 'palette', value: 'ocean', title: 'Ocean theme', need: '7-day streak', stat: 'best', at: 7 },
  { id: 'palette-lavender', kind: 'palette', value: 'lavender', title: 'Lavender theme', need: 'Unlock a reward jar', stat: 'jarsUnlocked', at: 1 },
  { id: 'burst-hearts', kind: 'burst', value: 'hearts', title: 'Heart bursts', need: '10 good days', stat: 'goodDays', at: 10 },
  { id: 'palette-berry', kind: 'palette', value: 'berry', title: 'Berry theme', need: '14-day streak', stat: 'best', at: 14 },
  { id: 'burst-rainbow', kind: 'burst', value: 'rainbow', title: 'Rainbow bursts', need: '100 things done', stat: 'totalDone', at: 100 },
  { id: 'palette-midnight', kind: 'palette', value: 'midnight', title: 'Midnight gold theme', need: '30-day streak', stat: 'best', at: 30 },
]

export const isUnlocked = (u: Unlock, s: Stats) => s[u.stat] >= u.at
export const unlockedIds = (s: Stats) => UNLOCKS.filter((u) => isUnlocked(u, s)).map((u) => u.id)

// ---------- Jar points ----------

export function creditFor(perDone: number, opts: { partial?: boolean; subId?: string; oneMoreRound?: boolean }): number {
  if (opts.subId) return 0
  const base = opts.partial ? Math.round(perDone / 2) : perDone
  return base + (opts.oneMoreRound ? Math.round(perDone / 2) : 0)
}
export const pushCost = (perDone: number) => Math.round(perDone / 2)

export function recipeText(r: Recipe) {
  const parts = (['chore', 'fun', 'growth'] as const).filter((c) => r[c] > 0).map((c) => `${r[c]} ${c}`)
  return parts.length ? parts.join(' + ') : 'anything at all'
}
