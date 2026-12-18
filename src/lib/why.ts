import type { Settings, Task } from './types'

// "Why am I doing this?" Reasons rotate, mixing the life area's reasons with
// the task's own. Starter suggestions below are used until you write your own.

export const SUGGESTED_AREA_WHYS: Record<string, string[]> = {
  home: [
    'A calm, clear space makes everything else easier.',
    'Future me walks in and exhales instead of sighing.',
    'I want my place ready if a friend wants to come over.',
  ],
  health: ['Every session is a vote for the strong, energetic version of me.', 'Moving my body is the most reliable mood fix I have.'],
  friends: ['The people I love matter more than any task.', 'Small reach-outs keep friendships alive.'],
  creativity: ['Making things is part of who I am, not a luxury.', 'Ten minutes of creating beats a day of only consuming.'],
  learning: ['A little every day adds up to a different person.', 'Curiosity is fun when I feed it.'],
  'self-care': ['Rest and joy are fuel, not a reward I have to earn.', 'Looking after myself is how I keep showing up.'],
  errands: ['Done now means not hanging over me later.', 'Each errand cleared frees up headspace.'],
}

export const SUGGESTED_TASK_WHYS: Record<string, string[]> = {
  'seed-litterbox': ['So the cat stays happy and the place doesn’t smell.'],
  'seed-dishwasher': ['A clear sink makes cooking (and the next meal) easy.'],
  'seed-handwash': ['No pile waiting for me tomorrow.'],
  'seed-vacuum': ['Clean floors make the whole place feel reset.'],
  'seed-bathroom': ['A polished bathroom feels like a hotel every morning.'],
  'seed-showerspray': ['Ten seconds now saves a big scrub later.'],
  'seed-groceries': ['Food in the fridge means good meals instead of whatever’s around.'],
  'seed-boxes': ['Every box gone is space I get back.'],
  'seed-gym': ['I always feel better after, never worse.'],
  'seed-friend': ['Someone will be glad I thought of them.'],
  'seed-writing': ['Writing helps me figure out what I think.'],
  'seed-reading': ['Reading takes me somewhere else for a while.'],
}

export interface Why {
  text: string
  source: 'task' | 'area'
}

export function taskWhys(t: Task): string[] {
  return t.whys ?? SUGGESTED_TASK_WHYS[t.id] ?? []
}

export function areaWhys(area: string, s: Settings): string[] {
  return s.areaWhys?.[area] ?? SUGGESTED_AREA_WHYS[area] ?? []
}

/** All reasons for a task: its own first, then its life area's. */
export function whysFor(t: Task, s: Settings, parent?: Task): Why[] {
  const own = taskWhys(t).length ? taskWhys(t) : parent ? taskWhys(parent) : []
  return [...own.map((text) => ({ text, source: 'task' as const })), ...areaWhys(t.area, s).map((text) => ({ text, source: 'area' as const }))]
}

function hash(str: string) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619)
  return h >>> 0
}

/** Pick one reason, rotating by day (and an optional nudge to see another). */
export function pickWhy(list: Why[], seed: string, offset = 0): Why | undefined {
  if (!list.length) return undefined
  return list[(hash(seed) + offset) % list.length]
}
