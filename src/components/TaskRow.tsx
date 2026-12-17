import { useState } from 'react'
import type { DueState } from '../lib/schedule'
import { relativeDay, scheduleLabel } from '../lib/schedule'
import { completeTask, uncompleteTask, undoCompletion } from '../lib/store'
import type { Task } from '../lib/types'
import { IconCheck, IconClock, IconFoot } from './Icons'
import { ProgressBar, useUI } from './ui'

const FRICTION_LABEL = { easy: 'easy start', meh: 'meh', dread: 'dread' } as const

export function TaskRow(props: { task: Task; due: DueState; today: string; partialToday?: number; showSchedule?: boolean }) {
  const { task: t, due } = props
  const ui = useUI()
  const [open, setOpen] = useState(false)
  const [pop, setPop] = useState(false)
  const done = due.state === 'doneToday' || due.state === 'finished'

  async function toggle() {
    if (done) {
      await uncompleteTask(t.id)
      return
    }
    setPop(true)
    setTimeout(() => setPop(false), 600)
    if (navigator.vibrate) navigator.vibrate(15)
    const cid = await completeTask(t.id)
    if (cid) ui.toast(`Done: ${t.title}`, () => void undoCompletion(cid))
  }

  async function didSome() {
    const cid = await completeTask(t.id, { partial: true })
    if (cid) ui.toast(`Progress logged: ${t.title}`, () => void undoCompletion(cid))
  }

  const meta: string[] = []
  if (props.showSchedule) meta.push(scheduleLabel(t))
  if (due.state === 'due' || due.state === 'waiting') {
    if (due.overdueDays > 0) meta.push(due.overdueDays === 1 ? '1 day overdue' : `${due.overdueDays} days overdue`)
    if (due.state === 'waiting') meta.push(t.dayPref === 'weekends' ? 'waiting for the weekend' : 'waiting for a weekday')
  }
  if (due.state === 'later') meta.push(`due ${relativeDay(due.next, props.today)}`)

  return (
    <li className={`task ${done ? 'is-done' : ''} cat-${t.category} ${open ? 'is-open' : ''}`}>
      <div className="task-main">
        <button
            className={`check ${pop ? 'pop' : ''}`}
            onClick={toggle}
            aria-label={done ? `Mark ${t.title} not done` : `Mark ${t.title} done`}
            aria-pressed={done}
          >
            <IconCheck />
          </button>
        <button className="task-body" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          <span className="task-title">{t.title}</span>
          <span className="task-meta">
            <span className="pill-min">
              <IconClock /> {t.minutes} min
            </span>
            <span className={`fr fr-${t.friction}`}>{FRICTION_LABEL[t.friction]}</span>
            {meta.map((m) => (
              <span key={m} className={m.includes('overdue') ? 'overdue' : ''}>
                {m}
              </span>
            ))}
            {!!props.partialToday && <span>did some ×{props.partialToday}</span>}
          </span>
          {t.projectTarget ? (
            <span className="task-project">
              <ProgressBar value={t.projectDone ?? 0} max={t.projectTarget} label={`${t.title} progress`} />
              <span className="task-project-n">
                {t.projectDone ?? 0} of {t.projectTarget}
              </span>
            </span>
          ) : null}
        </button>
      </div>
      {open && (
        <div className="task-more">
          {t.firstStep && (
            <p className="first-step">
              <IconFoot /> <span>First step: {t.firstStep}</span>
            </p>
          )}
          <div className="task-actions">
            {t.completionMode === 'partial_ok' && !done && (
              <button className="btn btn-soft" onClick={didSome}>
                Did some
              </button>
            )}
            <button className="btn btn-ghost" onClick={() => ui.editTask(t)}>
              Edit
            </button>
          </div>
        </div>
      )}
    </li>
  )
}
