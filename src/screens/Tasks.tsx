import { useMemo, useState } from 'react'
import { IconPlus } from '../components/Icons'
import { TaskRow } from '../components/TaskRow'
import { useUI } from '../components/ui'
import { dayKey, dueState, type DueState } from '../lib/schedule'
import { piecesByParent, useSettings, useTasks } from '../lib/store'
import type { Task } from '../lib/types'

type Filter = 'all' | 'chore' | 'fun' | 'growth' | 'due'
const FILTERS: { v: Filter; label: string }[] = [
  { v: 'all', label: 'All' },
  { v: 'due', label: 'Due' },
  { v: 'chore', label: 'Chores' },
  { v: 'fun', label: 'Fun' },
  { v: 'growth', label: 'Growth' },
]

type Row = { t: Task; d: DueState }

export function Tasks(props: { now: number }) {
  const settings = useSettings()
  const tasks = useTasks()
  const ui = useUI()
  const [filter, setFilter] = useState<Filter>('all')
  const [showFinished, setShowFinished] = useState(false)
  const today = dayKey(props.now, settings.dayStartHour)
  const pieces = useMemo(() => piecesByParent(tasks ?? []), [tasks])

  const groups = useMemo(() => {
    const g = { due: [] as Row[], later: [] as Row[], someday: [] as Row[], finished: [] as Row[] }
    for (const t of tasks ?? []) {
      if (t.parentId) continue
      if (filter !== 'all' && filter !== 'due' && t.category !== filter) continue
      const d = dueState(t, today, settings.dayStartHour)
      if (d.state === 'due' || d.state === 'waiting') g.due.push({ t, d })
      else if (d.state === 'later') g.later.push({ t, d })
      else if (d.state === 'someday') g.someday.push({ t, d })
      else if (d.state === 'skippedToday') g.later.push({ t, d })
      else if (d.state === 'doneToday') (t.type === 'someday' ? g.someday : t.type === 'one_time' ? g.finished : g.later).push({ t, d })
      else g.finished.push({ t, d })
    }
    const od = (r: Row) => (r.d.state === 'due' || r.d.state === 'waiting' ? r.d.overdueDays + (r.d.state === 'due' ? 1000 : 0) : 0)
    g.due.sort((a, b) => od(b) - od(a))
    g.later.sort((a, b) => nextOf(a.d).localeCompare(nextOf(b.d)))
    g.someday.sort((a, b) => a.t.title.localeCompare(b.t.title))
    g.finished.sort((a, b) => (b.t.completedAt ?? 0) - (a.t.completedAt ?? 0))
    return g
  }, [tasks, filter, today, settings.dayStartHour])

  if (!tasks) return <div className="screen" />
  const empty = !groups.due.length && !groups.later.length && !groups.someday.length && !groups.finished.length

  return (
    <div className="screen">
      <header className="screen-head">
        <h1>Tasks</h1>
      </header>
      <div className="chips" role="tablist" aria-label="Filter tasks">
        {FILTERS.map((f) => (
          <button key={f.v} role="tab" aria-selected={filter === f.v} className={`chip chip-${f.v}`} onClick={() => setFilter(f.v)}>
            {f.label}
          </button>
        ))}
      </div>

      {empty && <p className="muted center pad">Nothing here yet. Tap + to add one.</p>}

      <Group title="Due now" rows={groups.due} today={today} pieces={pieces} />
      {filter !== 'due' && (
        <>
          <Group title="Coming up" rows={groups.later} today={today} pieces={pieces} />
          <Group title="Someday" rows={groups.someday} today={today} pieces={pieces} />
          {groups.finished.length > 0 && (
            <section>
              <button className="section-title section-toggle" onClick={() => setShowFinished((s) => !s)} aria-expanded={showFinished}>
                Finished ({groups.finished.length}) {showFinished ? '▾' : '▸'}
              </button>
              {showFinished && (
                <ul className="task-list">
                  {groups.finished.map(({ t, d }) => (
                    <TaskRow key={t.id} task={t} due={d} today={today} pieces={pieces.get(t.id)} showSchedule />
                  ))}
                </ul>
              )}
            </section>
          )}
        </>
      )}

      <button className="fab" onClick={() => ui.editTask('new')} aria-label="Add task">
        <IconPlus />
      </button>
    </div>
  )
}

function nextOf(d: DueState) {
  return d.state === 'later' ? d.next : ''
}

function Group(props: { title: string; rows: Row[]; today: string; pieces: Map<string, Task[]> }) {
  if (!props.rows.length) return null
  return (
    <section>
      <h2 className="section-title">{props.title}</h2>
      <ul className="task-list">
        {props.rows.map(({ t, d }) => (
          <TaskRow key={t.id} task={t} due={d} today={props.today} pieces={props.pieces.get(t.id)} showSchedule />
        ))}
      </ul>
    </section>
  )
}
