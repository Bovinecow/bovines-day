import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { blankEvent, EventEditor } from '../components/EventEditor'
import { addMonths, monthGrid, onDay, timeLabel } from '../lib/calendar'
import { db } from '../lib/db'
import { quickTask } from '../components/QuickAdd'
import { useUI } from '../components/ui'
import { parseQuick } from '../lib/quickadd'
import { diffDays, isWorkDay, occurrences, relativeDay } from '../lib/schedule'
import { deleteTask, saveTask, useEvents, useSettings, useTasks } from '../lib/store'
import { minutesOf } from '../lib/subtasks'
import type { CalEvent, Task } from '../lib/types'

/** Plan ahead: a month of events and what's due, with one day open underneath. */
export function Month(props: { today: string; onMove: (task: Task, from: string) => void }) {
  const { today } = props
  const ui = useUI()
  const settings = useSettings()
  const tasks = useTasks()
  const events = useEvents()
  const [month, setMonth] = useState(today.slice(0, 7))
  const [picked, setPicked] = useState(today)
  const [editing, setEditing] = useState<{ event: CalEvent; isNew: boolean } | null>(null)
  const [text, setText] = useState('')
  const grid = useMemo(() => monthGrid(month), [month])
  const end = grid[grid.length - 1]
  const horizon = Math.max(1, diffDays(today, end) + 1)

  const byDay = useMemo(() => {
    const m = new Map<string, { task: Task; first: boolean }[]>()
    for (const t of tasks ?? []) {
      if (t.parentId) continue
      for (const o of occurrences(t, today, settings.dayStartHour, horizon))
        m.set(o.day, [...(m.get(o.day) ?? []), { task: t, first: o.first }])
    }
    return m
  }, [tasks, today, settings.dayStartHour, horizon])
  const doneByDay = useLiveQuery(
    async () => {
      const m = new Map<string, string[]>()
      for (const c of await db.completions.where('day').between(grid[0], end, true, true).toArray())
        if (!c.deleted && !c.partial && !c.skipped) m.set(c.day, [...(m.get(c.day) ?? []), c.taskId])
      return m
    },
    [grid[0], end],
    new Map<string, string[]>(),
  )
  const titles = useLiveQuery(
    async () => new Map((await db.tasks.bulkGet(doneByDay.get(picked) ?? [])).flatMap((t) => (t ? [[t.id, t.title]] : []))),
    [doneByDay, picked],
  )

  if (!tasks || !events) return null
  const monthName = new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  })
  const dayName = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
  const dayEvents = events.filter((e) => onDay(e, picked))
  const items = byDay.get(picked) ?? []
  const done = doneByDay.get(picked) ?? []
  const past = picked < today
  const mins = items.reduce((n, i) => n + minutesOf(i.task), 0)
  const go = (n: number) => {
    const m = addMonths(month, n)
    setMonth(m)
    setPicked(m === today.slice(0, 7) ? today : `${m}-01`)
  }

  async function addTodo() {
    const p = parseQuick(text, today, settings.areas)
    if (!p.title) return
    const t = quickTask({ ...p, someday: false, day: p.day ?? picked }, settings.areas)
    await saveTask(t)
    ui.toast(`Added for ${relativeDay(t.snoozeUntil!, today)}: ${t.title}`, () => void deleteTask(t.id))
    setText('')
  }

  return (
    <>
      <div className="month-head">
        <button className="icon-btn" aria-label="Previous month" onClick={() => go(-1)}>
          ‹
        </button>
        <h2>{monthName}</h2>
        <button className="icon-btn" aria-label="Next month" onClick={() => go(1)}>
          ›
        </button>
        {month !== today.slice(0, 7) && (
          <button className="btn btn-soft btn-sm" onClick={() => go(diffMonths(month, today.slice(0, 7)))}>
            Today
          </button>
        )}
      </div>
      <div className="month" role="grid" aria-label={monthName}>
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
          <span key={d} className="month-wd">
            {d}
          </span>
        ))}
        {grid.map((d) => {
          const evs = events.filter((e) => onDay(e, d))
          const n = d < today ? 0 : (byDay.get(d)?.length ?? 0)
          const did = doneByDay.get(d)?.length ?? 0
          return (
            <button
              key={d}
              className={`month-day ${d.slice(0, 7) !== month ? 'is-out' : ''} ${d === today ? 'is-today' : ''} ${d === picked ? 'is-picked' : ''} ${isWorkDay(d) ? '' : 'is-free'} ${d < today ? 'is-past' : ''}`}
              aria-pressed={d === picked}
              aria-label={`${dayName(d)}${evs.length ? `, ${evs.map((e) => e.title).join(', ')}` : ''}${n ? `, ${n} to do` : ''}${did ? `, ${did} done` : ''}`}
              onClick={() => setPicked(d)}
            >
              <span className="month-n">{Number(d.slice(8))}</span>
              {evs.slice(0, 2).map((e) => (
                <span key={e.id} className="month-ev">
                  {e.title}
                </span>
              ))}
              {evs.length > 2 && <span className="month-more">+{evs.length - 2}</span>}
              <span className="month-count">{d < today ? (did ? `✓${did}` : '') : n ? `${n}` : ''}</span>
            </button>
          )
        })}
      </div>
      <p className="muted small month-key">The number is how many to-dos land that day; ✓ is how many you did. Shaded days have no work.</p>

      <section className="week-day month-open">
        <div className="week-day-head">
          <h2>{dayName(picked)}</h2>
          {mins > 0 && !past && <span className="week-mins">{mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`}</span>}
        </div>
        {dayEvents.map((e) => (
          <button key={e.id} className="event-row" onClick={() => setEditing({ event: e, isNew: false })}>
            <span className="event-time">{e.time ? timeLabel(e.time) : e.endDay ? 'All days' : 'All day'}</span>
            <span className="event-main">
              <b>{e.title}</b>
              {e.note && <span className="muted small">{e.note}</span>}
              <PrepLine event={e} tasks={tasks} />
            </span>
          </button>
        ))}
        {past ? (
          done.length ? (
            <ul className="month-done">
              {done.map((id, i) => (
                <li key={id + i}>✓ {titles?.get(id) ?? 'Something'}</li>
              ))}
            </ul>
          ) : (
            !dayEvents.length && <p className="week-empty">Nothing noted.</p>
          )
        ) : (
          <>
            {items.length > 0 ? (
              <ul className="week-list">
                {items.map(({ task: t, first }) => (
                  <li key={t.id} className={`week-item cat-${t.category} ${first ? '' : 'is-ghost'}`}>
                    <button
                      className="week-item-body"
                      disabled={!first}
                      onClick={() => props.onMove(t, picked)}
                      aria-label={first ? `Move ${t.title}` : `${t.title} (repeat)`}
                    >
                      <span className="week-item-title">{t.title}</span>
                      <span className="week-item-meta">
                        {minutesOf(t)}m{first ? '' : ' · repeat'}
                        {t.eventId && ` · for ${events.find((e) => e.id === t.eventId)?.title ?? 'an event'}`}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              !dayEvents.length && <p className="week-empty">Free</p>
            )}
            <form
              className="inline-form"
              onSubmit={(e) => {
                e.preventDefault()
                void addTodo()
              }}
            >
              <input
                className="input"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Add a to-do for this day…"
                aria-label="Add a to-do for this day"
              />
              <button className="btn btn-soft" disabled={!text.trim()}>
                Add
              </button>
            </form>
          </>
        )}
        <button className="btn btn-primary btn-sm month-add" onClick={() => setEditing({ event: blankEvent(picked), isNew: true })}>
          + Event
        </button>
      </section>
      {editing && <EventEditor key={editing.event.id} {...editing} today={today} onClose={() => setEditing(null)} />}
    </>
  )
}

const diffMonths = (a: string, b: string) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5)) - Number(a.slice(5))

export function PrepLine({ event, tasks }: { event: CalEvent; tasks: Task[] }) {
  const prep = tasks.filter((t) => t.eventId === event.id)
  if (!prep.length) return null
  return (
    <span className="muted small">
      Get ready: {prep.filter((t) => t.completedAt).length} of {prep.length} done
    </span>
  )
}
