import { useMemo, type ReactNode } from 'react'
import { TaskRow } from '../components/TaskRow'
import { IconPlus } from '../components/Icons'
import { useUI } from '../components/ui'
import { dayKey, dueState, type DueState } from '../lib/schedule'
import { usePartialCounts, useSettings, useTasks } from '../lib/store'
import type { Task } from '../lib/types'

const FRICTION_ORDER = { easy: 0, meh: 1, dread: 2 }

export function Today(props: { now: number; syncBadge: ReactNode }) {
  const settings = useSettings()
  const tasks = useTasks()
  const ui = useUI()
  const today = dayKey(props.now, settings.dayStartHour)
  const partials = usePartialCounts(today)

  const { due, done, ideas } = useMemo(() => {
    const due: { t: Task; d: DueState }[] = []
    const done: { t: Task; d: DueState }[] = []
    const ideas: Task[] = []
    for (const t of tasks ?? []) {
      if (t.parentId) continue
      const d = dueState(t, today, settings.dayStartHour)
      if (d.state === 'due') due.push({ t, d })
      else if (d.state === 'doneToday') done.push({ t, d })
      else if (d.state === 'someday' && t.category !== 'chore') ideas.push(t)
    }
    due.sort((a, b) => {
      const oa = a.d.state === 'due' ? a.d.overdueDays : 0
      const ob = b.d.state === 'due' ? b.d.overdueDays : 0
      return ob - oa || FRICTION_ORDER[a.t.friction] - FRICTION_ORDER[b.t.friction] || a.t.minutes - b.t.minutes
    })
    // least recently done first
    ideas.sort((a, b) => (a.lastDone ?? 0) - (b.lastDone ?? 0))
    return { due, done, ideas: ideas.slice(0, 3) }
  }, [tasks, today, settings.dayStartHour])

  const date = new Date(props.now - settings.dayStartHour * 3600_000)
  const weekday = date.toLocaleDateString(undefined, { weekday: 'long' })
  const monthDay = date.toLocaleDateString(undefined, { month: 'long', day: 'numeric' })
  const totalMin = due.reduce((s, x) => s + x.t.minutes, 0)

  if (!tasks) return <div className="screen" />

  return (
    <div className="screen">
      <header className="today-head">
        <div>
          <p className="eyebrow">{monthDay}</p>
          <h1 className="today-title">{weekday}</h1>
        </div>
        {props.syncBadge}
      </header>

      <section className="summary">
        <div className="summary-stat">
          <span className="summary-n">{due.length}</span>
          <span className="summary-l">to do</span>
        </div>
        <div className="summary-stat">
          <span className="summary-n">{totalMin >= 60 ? `${Math.floor(totalMin / 60)}h${totalMin % 60 ? ` ${totalMin % 60}m` : ''}` : `${totalMin}m`}</span>
          <span className="summary-l">estimated</span>
        </div>
        <div className="summary-stat">
          <span className="summary-n">{done.length}</span>
          <span className="summary-l">done</span>
        </div>
      </section>

      {due.length > 0 ? (
        <section>
          <h2 className="section-title">Today</h2>
          <ul className="task-list">
            {due.map(({ t, d }) => (
              <TaskRow key={t.id} task={t} due={d} today={today} partialToday={partials.get(t.id)} />
            ))}
          </ul>
        </section>
      ) : (
        <section className="all-clear">
          <p className="all-clear-title">Chores are clear for today.</p>
          <p className="muted">Want something fun or meaningful instead?</p>
        </section>
      )}

      {ideas.length > 0 && (
        <section>
          <h2 className="section-title">{due.length ? 'Something nice, too' : 'Ideas'}</h2>
          <ul className="task-list">
            {ideas.map((t) => (
              <TaskRow key={t.id} task={t} due={{ state: 'someday' }} today={today} />
            ))}
          </ul>
        </section>
      )}

      {done.length > 0 && (
        <section>
          <h2 className="section-title">Done today</h2>
          <ul className="task-list">
            {done.map(({ t, d }) => (
              <TaskRow key={t.id} task={t} due={d} today={today} />
            ))}
          </ul>
        </section>
      )}

      <button className="fab" onClick={() => ui.editTask('new')} aria-label="Add task">
        <IconPlus />
      </button>
    </div>
  )
}
