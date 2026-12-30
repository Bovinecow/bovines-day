import { onDay } from '../lib/calendar'
import { addDays, relativeDay } from '../lib/schedule'
import { useAllEvents } from '../lib/store'
import type { Task } from '../lib/types'
import { EventRow } from './EventRow'

const MAX = 5

/** Events today and in the next week, so they don't sneak up. */
export function ComingUp({ today, tasks }: { today: string; tasks: Task[] }) {
  const events = useAllEvents()
  const soon = (events ?? []).filter((e) => onDay(e, today) || (e.day > today && e.day <= addDays(today, 7)))
  if (!soon.length) return null
  return (
    <section className="coming-up">
      <h2 className="section-title">Coming up</h2>
      {soon.slice(0, MAX).map((e) => (
        <EventRow
          key={e.id}
          event={e}
          tasks={tasks}
          today={today}
          day={today}
          lead={e.day <= today ? 'today' : relativeDay(e.day, today)}
        />
      ))}
      {soon.length > MAX && <p className="muted small">+{soon.length - MAX} more this week, in Plan</p>}
    </section>
  )
}
