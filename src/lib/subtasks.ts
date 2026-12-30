import type { Subtask, Task } from './types'

// Starter checklists, used until you edit a task's subtasks yourself
// (kept in code so sync never duplicates or resurrects them).
export const SUGGESTED_SUBTASKS: Record<string, Subtask[]> = {
  'seed-vacuum': [
    { id: 'living', title: 'Living room' },
    { id: 'bedroom', title: 'Bedroom' },
    { id: 'kitchen', title: 'Kitchen' },
    { id: 'hall', title: 'Hallway / entry' },
    { id: 'bath', title: 'Bathroom floor' },
  ],
  'seed-bathroom': [
    { id: 'sink', title: 'Sink' },
    { id: 'toilet', title: 'Toilet' },
    { id: 'shower', title: 'Shower' },
    { id: 'mirror', title: 'Mirror' },
    { id: 'floor', title: 'Floor' },
  ],
}
/** Tasks that take turns through their parts unless you say otherwise. */
const ROTATE_BY_DEFAULT = ['seed-vacuum', 'seed-bathroom']

export function subtasksOf(t: Task): Subtask[] {
  return t.subtasks ?? SUGGESTED_SUBTASKS[t.id] ?? []
}

/** One part is enough for the day; the most neglected part goes first. */
export function rotates(t: Task): boolean {
  return (t.rotate ?? ROTATE_BY_DEFAULT.includes(t.id)) && t.type === 'recurring' && subtasksOf(t).length > 1
}

/** Honest minutes for one go: a single part when the task takes turns. */
export function minutesOf(t: Task): number {
  return rotates(t) ? Math.max(2, Math.ceil(t.minutes / subtasksOf(t).length)) : t.minutes
}

/** Parts in the order they need you: never noted first, then longest ago. `last` = part id → when it was last done. */
export function byNeglect(subs: Subtask[], last: Map<string, number>): Subtask[] {
  return subs
    .map((s, i) => ({ s, i }))
    .sort((a, b) => (last.get(a.s.id) ?? 0) - (last.get(b.s.id) ?? 0) || a.i - b.i)
    .map((x) => x.s)
}

// ---------- Ready-made ways to split a task ----------

export interface PartSet {
  id: string
  label: string
  match: RegExp // suggested first when the title fits
  parts: string[]
}
export const PART_SETS: PartSet[] = [
  { id: 'bathroom', label: 'Bathroom', match: /bath|toilet|shower/i, parts: ['Sink', 'Toilet', 'Shower', 'Mirror', 'Floor', 'Empty the trash'] },
  { id: 'rooms', label: 'Rooms', match: /vacuum|sweep|mop|dust|floor|tidy|declutter/i, parts: ['Living room', 'Bedroom', 'Kitchen', 'Hallway / entry', 'Bathroom floor'] },
  { id: 'kitchen', label: 'Kitchen', match: /kitchen|counter|fridge|stove/i, parts: ['Counters', 'Kitchen sink', 'Stovetop', 'Microwave', 'Fridge', 'Floor'] },
  { id: 'bedroom', label: 'Bedroom', match: /bed|closet|clothes/i, parts: ['Make the bed', 'Clothes off the floor', 'Nightstand', 'Change the sheets', 'Dust', 'Floor'] },
  { id: 'laundry', label: 'Laundry', match: /laundry|wash/i, parts: ['Gather', 'Wash', 'Dry', 'Fold', 'Put away'] },
  { id: 'anything', label: 'Any task', match: /./, parts: ['Get everything out', 'First 5 minutes', 'The main part', 'Put everything away'] },
]
export const setsFor = (title: string) => [...PART_SETS].sort((a, b) => Number(b.match.test(title)) - Number(a.match.test(title)))
