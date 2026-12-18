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
    { id: 'spray', title: 'Spray everything' },
    { id: 'sink', title: 'Sink' },
    { id: 'toilet', title: 'Toilet' },
    { id: 'shower', title: 'Shower' },
    { id: 'hair', title: 'Remove hair from shower & drain (the polish)' },
  ],
}

export function subtasksOf(t: Task): Subtask[] {
  return t.subtasks ?? SUGGESTED_SUBTASKS[t.id] ?? []
}
