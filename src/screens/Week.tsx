import { useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { Segmented, Sheet, useUI } from '../components/ui'
import { Lookback } from './Lookback'
import { Month } from './Month'
import { EventRow } from '../components/EventRow'
import { GoogleBar } from '../components/Google'
import { onDay } from '../lib/calendar'
import { minutesOf } from '../lib/subtasks'
import { addDays, dayKey, isWorkDay, occurrences, weekday } from '../lib/schedule'
import { moveTask, restoreTask, toggleNoWork, useAllEvents, useSettings, useTasks, lastPushCost } from '../lib/store'
import type { Task } from '../lib/types'

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

interface Item {
  task: Task
  first: boolean
  overdueDays: number
}

function dayTitle(key: string, today: string) {
  if (key === today) return 'Today'
  if (key === addDays(today, 1)) return 'Tomorrow'
  return DAY_NAMES[weekday(key)]
}
function dateLabel(key: string) {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export type PlanMode = 'ahead' | 'month' | 'back'

export function Week(props: { now: number; mode: PlanMode; onMode: (m: PlanMode) => void }) {
  const settings = useSettings()
  const tasks = useTasks()
  const events = useAllEvents() ?? []
  const ui = useUI()
  const today = dayKey(props.now, settings.dayStartHour)
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(today, i)), [today])

  const byDay = useMemo(() => {
    const m = new Map<string, Item[]>(days.map((d) => [d, []]))
    for (const t of tasks ?? []) {
      if (t.parentId) continue
      for (const o of occurrences(t, today, settings.dayStartHour, 7))
        m.get(o.day)?.push({ task: t, first: o.first, overdueDays: o.overdueDays })
    }
    for (const list of m.values())
      list.sort((a, b) => Number(b.first) - Number(a.first) || b.overdueDays - a.overdueDays || minutesOf(a.task) - minutesOf(b.task))
    return m
  }, [tasks, today, days, settings.dayStartHour])

  // ---- moving ----
  const [moving, setMoving] = useState<{ task: Task; from: string } | null>(null)
  const [drag, setDrag] = useState<{ task: Task; from: string; x: number; y: number; over: string | null } | null>(null)
  const scrollRaf = useRef(0)

  async function move(task: Task, from: string, to: string) {
    if (to === from) return
    const prev = await moveTask(task.id, to, from)
    if (!prev) return
    const later = to > from
    const count = (prev.pushCount ?? 0) + (later ? 1 : 0)
    const where = `${dayTitle(to, today)}${to === today || to === addDays(today, 1) ? '' : ` ${dateLabel(to)}`}`
    const cost = later ? await lastPushCost(task.id) : undefined
    const msg = later ? `${task.title} → ${where} (moved later ${count}×)${cost ? ` ${cost}` : ''}` : `${task.title} → ${where}`
    const shrinkAction =
      later && count >= settings.pushLimit ? { label: 'Shrink it', run: () => ui.shrink({ ...prev, pushCount: count }) } : undefined
    ui.toast(msg, () => void restoreTask(prev), shrinkAction)
  }

  function overDay(x: number, y: number): string | null {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-day]')
    return el?.dataset.day ?? null
  }

  function autoScroll(y: number) {
    cancelAnimationFrame(scrollRaf.current)
    const edge = 90
    const h = window.innerHeight
    const dy = y < edge ? -12 : y > h - edge - 70 ? 12 : 0
    if (!dy) return
    const step = () => {
      window.scrollBy(0, dy)
      scrollRaf.current = requestAnimationFrame(step)
    }
    scrollRaf.current = requestAnimationFrame(step)
  }

  function onHandleDown(e: RPointerEvent<HTMLElement>, task: Task, from: string) {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    navigator.vibrate?.(10)
    setDrag({ task, from, x: e.clientX, y: e.clientY, over: from })
  }
  function onHandleMove(e: RPointerEvent<HTMLElement>) {
    if (!drag) return
    autoScroll(e.clientY)
    setDrag({ ...drag, x: e.clientX, y: e.clientY, over: overDay(e.clientX, e.clientY) })
  }
  function onHandleUp() {
    cancelAnimationFrame(scrollRaf.current)
    if (drag?.over && drag.over !== drag.from) void move(drag.task, drag.from, drag.over)
    setDrag(null)
  }

  if (!tasks) return <div className="screen" />

  return (
    <div className="screen">
      <header className="screen-head">
        <h1>Plan</h1>
      </header>
      <div className="week-mode">
        <Segmented
          ariaLabel="Plan view"
          value={props.mode}
          onChange={props.onMode}
          options={[
            { value: 'ahead', label: 'Week' },
            { value: 'month', label: 'Month' },
            { value: 'back', label: 'Look back' },
          ]}
        />
      </div>
      {props.mode !== 'back' && <GoogleBar now={props.now} />}
      {props.mode === 'back' ? (
        <Lookback today={today} />
      ) : props.mode === 'month' ? (
        <Month today={today} onMove={(task, from) => setMoving({ task, from })} />
      ) : (
        <>
          <p className="muted small week-help">
            Drag the ⠿ handle to move a task to another day, or tap the task to pick a day. Moving later counts as a push.
          </p>

          {days.map((d) => {
            const items = byDay.get(d) ?? []
            const mins = items.reduce((s, i) => s + minutesOf(i.task), 0)
            return (
              <section
                key={d}
                data-day={d}
                className={`week-day ${drag?.over === d ? 'is-over' : ''} ${d === today ? 'is-today' : ''} ${[0, 6].includes(weekday(d)) ? 'is-weekend' : ''}`}
              >
                <div className="week-day-head">
                  <h2>
                    {dayTitle(d, today)} <span className="muted">{dateLabel(d)}</span>
                  </h2>
                  <span className="week-head-right">
                    {mins > 0 && <span className="week-mins">{mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`}</span>}
                    {settings.workDays.includes(weekday(d)) ? (
                      <button
                        className={`daytype daytype-sm ${isWorkDay(d) ? 'is-work' : 'is-free'}`}
                        aria-pressed={!isWorkDay(d)}
                        onClick={() => void toggleNoWork(d)}
                        title="Tap to switch between work day and no work"
                      >
                        {isWorkDay(d) ? '💼 Work' : '🌿 No work'}
                      </button>
                    ) : (
                      <span className="daytype daytype-sm is-free">🌿</span>
                    )}
                  </span>
                </div>
                {events
                  .filter((e) => onDay(e, d))
                  .map((e) => (
                    <EventRow key={e.id} event={e} tasks={tasks} today={today} day={d} />
                  ))}
                {items.length === 0 ? (
                  events.some((e) => onDay(e, d)) ? null : (
                    <p className="week-empty">Free</p>
                  )
                ) : (
                  <ul className="week-list">
                    {items.map((it) => (
                      <li
                        key={it.task.id + (it.first ? '' : d)}
                        className={`week-item cat-${it.task.category} ${it.first ? '' : 'is-ghost'} ${drag?.task.id === it.task.id && it.first ? 'is-dragging' : ''}`}
                      >
                        {it.first ? (
                          <span
                            className="drag-handle"
                            aria-hidden="true"
                            onPointerDown={(e) => onHandleDown(e, it.task, d)}
                            onPointerMove={onHandleMove}
                            onPointerUp={onHandleUp}
                            onPointerCancel={() => setDrag(null)}
                          >
                            ⠿
                          </span>
                        ) : (
                          <span className="drag-handle is-off" aria-hidden="true">
                            ↻
                          </span>
                        )}
                        <button
                          className="week-item-body"
                          disabled={!it.first}
                          onClick={() => setMoving({ task: it.task, from: d })}
                          aria-label={it.first ? `Move ${it.task.title}` : `${it.task.title} (repeat)`}
                        >
                          <span className="week-item-title">{it.task.title}</span>
                          <span className="week-item-meta">
                            {minutesOf(it.task)}m{it.overdueDays > 0 && <span className="overdue"> · {it.overdueDays}d overdue</span>}
                            {(it.task.pushCount ?? 0) > 0 && it.first && <span className="pushed"> · pushed {it.task.pushCount}×</span>}
                            {!it.first && ' · repeat'}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )
          })}
        </>
      )}

      {drag && (
        <div className={`drag-ghost cat-${drag.task.category}`} style={{ left: drag.x, top: drag.y }}>
          {drag.task.title}
        </div>
      )}

      {moving && (
        <Sheet title={`Move “${moving.task.title}”`} onClose={() => setMoving(null)}>
          <div className="move-days">
            {days.map((d) => (
              <button
                key={d}
                className={`move-day ${d === moving.from ? 'is-current' : ''}`}
                disabled={d === moving.from}
                onClick={() => {
                  void move(moving.task, moving.from, d)
                  setMoving(null)
                }}
              >
                <b>{dayTitle(d, today)}</b>
                <span>{dateLabel(d)}</span>
              </button>
            ))}
          </div>
          <label className="move-any">
            <span>Another day</span>
            <input
              className="input"
              type="date"
              min={today}
              onChange={(e) => {
                if (!e.target.value || e.target.value < today) return
                void move(moving.task, moving.from, e.target.value)
                setMoving(null)
              }}
            />
          </label>
          <button
            className="btn btn-ghost"
            onClick={() => {
              const t = moving.task
              setMoving(null)
              ui.editTask(t)
            }}
          >
            Edit task instead
          </button>
        </Sheet>
      )}
    </div>
  )
}
