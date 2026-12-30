import { useState } from 'react'
import { createPortal } from 'react-dom'
import { timeLabel } from '../lib/calendar'
import { isGoogle, type GoogleEvent } from '../lib/googlemap'
import type { CalEvent, Task } from '../lib/types'
import { EventEditor } from './EventEditor'
import { Sheet } from './ui'

function PrepLine({ event, tasks }: { event: CalEvent; tasks: Task[] }) {
  const prep = tasks.filter((t) => t.eventId === event.id)
  if (!prep.length) return null
  return (
    <span className="muted small">
      Get ready: {prep.filter((t) => t.completedAt).length} of {prep.length} done
    </span>
  )
}

/** One event, yours or Google's. Tap to edit yours, or to see Google's. `lead` replaces the time on the left. */
export function EventRow(props: { event: CalEvent; tasks: Task[]; today: string; day: string; lead?: string }) {
  const { event: e, lead } = props
  const [open, setOpen] = useState(false)
  const time = e.time && e.day === props.day ? timeLabel(e.time) : 'All day'
  return (
    <>
      <button className={`event-row ${isGoogle(e) ? 'is-google' : ''}`} onClick={() => setOpen(true)}>
        <span className="event-time">{lead ?? time}</span>
        <span className="event-main">
          <b>{e.title}</b>
          {lead && e.time && <span className="muted small">{timeLabel(e.time)}</span>}
          {e.note && <span className="muted small">{e.note}</span>}
          <PrepLine event={e} tasks={props.tasks} />
        </span>
      </button>
      {open &&
        (isGoogle(e) ? (
          <GoogleSheet event={e} onClose={() => setOpen(false)} />
        ) : (
          <EventEditor event={e} isNew={false} today={props.today} onClose={() => setOpen(false)} />
        ))}
    </>
  )
}

function GoogleSheet({ event: e, onClose }: { event: GoogleEvent; onClose: () => void }) {
  const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
  return createPortal(
    <Sheet title={e.title} onClose={onClose}>
      <p>
        {day(e.day)}
        {e.endDay && ` to ${day(e.endDay)}`}
        {e.time && `, ${timeLabel(e.time)}`}
      </p>
      {e.note && <p>{e.note}</p>}
      <p className="muted small">From Google Calendar{e.calendar ? ` (${e.calendar})` : ''}. Changes are made there.</p>
      {e.link && (
        <a className="btn btn-soft" href={e.link} target="_blank" rel="noreferrer">
          Open in Google Calendar
        </a>
      )}
    </Sheet>,
    document.body,
  )
}
