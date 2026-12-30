import { useState } from 'react'
import { deleteEvent, saveEvent, useTasks } from '../lib/store'
import type { CalEvent, Task } from '../lib/types'
import { diffDays } from '../lib/schedule'
import { newId } from '../lib/db'
import { Field, Sheet, useUI } from './ui'

const BEFORE = [0, 1, 2, 3, 5, 7, 10, 14, 21, 30]
const beforeLabel = (n: number) =>
  n === 0 ? 'same day' : n === 1 ? 'the day before' : n % 7 === 0 ? `${n / 7} week${n === 7 ? '' : 's'} before` : `${n} days before`

interface Prep {
  key: string
  id?: string
  title: string
  before: number
  done?: boolean
}

export const blankEvent = (day: string): CalEvent => ({ id: newId(), updatedAt: 0, title: '', day, createdAt: Date.now() })

export function EventEditor(props: { event: CalEvent; isNew: boolean; today: string; onClose: () => void }) {
  const tasks = useTasks()
  // The prep list needs the tasks once; after that this form owns it.
  if (!tasks) return null
  return <Form {...props} tasks={tasks.filter((t) => t.eventId === props.event.id)} />
}

function Form(props: { event: CalEvent; isNew: boolean; today: string; tasks: Task[]; onClose: () => void }) {
  const ui = useUI()
  const [e, setE] = useState(props.event)
  const [prep, setPrep] = useState<Prep[]>(() =>
    props.tasks
      .map((t) => ({
        key: t.id,
        id: t.id,
        title: t.title,
        before: Math.max(0, t.snoozeUntil ? diffDays(t.snoozeUntil, props.event.day) : 0),
        done: !!t.completedAt,
      }))
      .sort((a, b) => b.before - a.before),
  )
  const setP = (key: string, patch: Partial<Prep>) => setPrep((ps) => ps.map((p) => (p.key === key ? { ...p, ...patch } : p)))
  const badEnd = !!e.endDay && e.endDay < e.day
  const ok = !!e.title.trim() && !!e.day && !badEnd

  async function save() {
    if (!ok) return
    await saveEvent(
      {
        ...e,
        title: e.title.trim(),
        endDay: e.endDay && e.endDay > e.day ? e.endDay : undefined,
        time: e.time || undefined,
        note: e.note?.trim() || undefined,
      },
      prep.filter((p) => p.title.trim()).map((p) => ({ id: p.id, title: p.title.trim(), before: p.before })),
      props.today,
    )
    ui.toast(props.isNew ? `On the calendar: ${e.title.trim()}` : 'Saved')
    props.onClose()
  }

  return (
    <Sheet
      title={props.isNew ? 'New event' : 'Edit event'}
      onClose={props.onClose}
      footer={
        <>
          {!props.isNew && (
            <button
              className="btn btn-ghost danger-text"
              onClick={async () => {
                const undo = await deleteEvent(e.id)
                ui.toast(`Deleted: ${e.title}`, () => void undo())
                props.onClose()
              }}
            >
              Delete
            </button>
          )}
          <span className="spacer" />
          <button className="btn btn-primary" disabled={!ok} onClick={save}>
            {props.isNew ? 'Add event' : 'Save'}
          </button>
        </>
      }
    >
      <input
        className="input input-title"
        placeholder="What’s happening?"
        aria-label="Event title"
        autoFocus={props.isNew}
        value={e.title}
        onChange={(x) => setE({ ...e, title: x.target.value })}
      />
      <div className="event-when">
        <Field label="Day">
          <input className="input" type="date" aria-label="Day" value={e.day} onChange={(x) => setE({ ...e, day: x.target.value })} />
        </Field>
        <Field label="Time" hint="optional">
          <input
            className="input"
            type="time"
            aria-label="Time"
            value={e.time ?? ''}
            onChange={(x) => setE({ ...e, time: x.target.value })}
          />
        </Field>
        <Field label="Until" hint={badEnd ? 'must be after the start' : 'if it lasts days'}>
          <input
            className="input"
            type="date"
            aria-label="Last day"
            min={e.day}
            value={e.endDay ?? ''}
            onChange={(x) => setE({ ...e, endDay: x.target.value || undefined })}
          />
        </Field>
      </div>
      <Field label="Get ready" hint="small to-dos that show up on their day">
        <ul className="prep-list">
          {prep.map((p) => (
            <li key={p.key} className={p.done ? 'is-done' : ''}>
              <input
                className="input"
                aria-label="Prep to-do"
                placeholder="e.g. wash the towels"
                disabled={p.done}
                value={p.title}
                onChange={(x) => setP(p.key, { title: x.target.value })}
              />
              <select
                className="input"
                aria-label="When"
                disabled={p.done}
                value={p.before}
                onChange={(x) => setP(p.key, { before: Number(x.target.value) })}
              >
                {[...new Set([...BEFORE, p.before])]
                  .sort((a, b) => a - b)
                  .map((n) => (
                    <option key={n} value={n}>
                      {beforeLabel(n)}
                    </option>
                  ))}
              </select>
              <button
                className="icon-btn"
                aria-label={`Remove ${p.title || 'prep'}`}
                disabled={p.done}
                onClick={() => setPrep((ps) => ps.filter((q) => q.key !== p.key))}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
        <button className="btn btn-soft btn-sm" onClick={() => setPrep((ps) => [...ps, { key: newId(), title: '', before: 1 }])}>
          + Add a prep to-do
        </button>
      </Field>
      <Field label="Note" hint="optional">
        <textarea
          className="input"
          rows={2}
          aria-label="Note"
          value={e.note ?? ''}
          onChange={(x) => setE({ ...e, note: x.target.value })}
        />
      </Field>
    </Sheet>
  )
}
