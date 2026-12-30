import { useState } from 'react'
import { onDay, timeLabel } from '../lib/calendar'
import { addDays, relativeDay } from '../lib/schedule'
import { useEvents } from '../lib/store'
import { PrepLine } from '../screens/Month'
import type { CalEvent, Task } from '../lib/types'
import { EventEditor } from './EventEditor'

/** Events today and in the next week, so they don't sneak up. */
export function ComingUp({ today, tasks }: { today: string; tasks: Task[] }) {
  const events = useEvents()
  const [open, setOpen] = useState<CalEvent | null>(null)
  const soon = (events ?? []).filter((e) => onDay(e, today) || (e.day > today && e.day <= addDays(today, 7)))
  if (!soon.length && !open) return null
  return (
    <section className="coming-up">
      <h2 className="section-title">Coming up</h2>
      {soon.slice(0, 4).map((e) => (
        <button key={e.id} className={`event-row ${onDay(e, today) ? 'is-now' : ''}`} onClick={() => setOpen(e)}>
          <span className="event-time">{e.day <= today ? 'today' : relativeDay(e.day, today)}</span>
          <span className="event-main">
            <b>{e.title}</b>
            {e.time && <span className="muted small">{timeLabel(e.time)}</span>}
            <PrepLine event={e} tasks={tasks} />
          </span>
        </button>
      ))}
      {open && <EventEditor key={open.id} event={open} isNew={false} today={today} onClose={() => setOpen(null)} />}
    </section>
  )
}
