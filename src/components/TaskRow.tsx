import { useRef, useState, type MouseEvent } from 'react'
import { acknowledgeSkip, celebrateDone, celebrateSome } from '../lib/celebrate'
import type { DueState } from '../lib/schedule'
import { relativeDay, scheduleLabel } from '../lib/schedule'
import {
  completeTask,
  creditText,
  lastPushCost,
  pushTask,
  restoreTask,
  saveTask,
  setLater,
  skipTask,
  uncompleteTask,
  undoCompletion,
  useSettings,
  useSubDone,
} from '../lib/store'
import { howTo } from '../lib/howto'
import { minutesOf, rotates, subtasksOf } from '../lib/subtasks'
import type { Task } from '../lib/types'
import { IconCheck, IconClock, IconFoot } from './Icons'
import { Checklist, HowToSheet, SplitSheet, TurnHint } from './Parts'
import { ProgressBar, useUI } from './ui'
import { WhyLine } from './WhyLine'

const FRICTION_LABEL = { easy: 'easy start', meh: 'meh', dread: 'dread' } as const
const COMBO_WORDS = ['', 'Nice!', 'On a roll!', 'Combo ×3!', 'Unstoppable ×4!', 'Machine ×5!', '×6!', '×7!', 'Legendary ×8!']

/** After this many "not needed" in a row, suggest a less frequent schedule. */
export const SKIP_HINT_AFTER = 3

export function TaskRow(props: {
  task: Task
  due: DueState
  today: string
  partialToday?: number
  showSchedule?: boolean
  pieces?: Task[]
}) {
  const { task: t, due } = props
  const ui = useUI()
  const { pushLimit } = useSettings()
  const [open, setOpen] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const [asking, setAsking] = useState(false)
  const [splitting, setSplitting] = useState(false)
  const [guideOpen, setGuideOpen] = useState(false)
  const subs = subtasksOf(t)
  const turns = rotates(t)
  const doneParts = useSubDone(t)
  const checkRef = useRef<HTMLButtonElement>(null)
  const done = due.state === 'doneToday' || due.state === 'finished'
  const skipped = due.state === 'skippedToday'
  const canSkip = t.type === 'recurring' && (due.state === 'due' || due.state === 'waiting')

  async function toggle() {
    if (finishing) return
    if (done || skipped) {
      await uncompleteTask(t.id)
      return
    }
    // Parts take turns: remember which one it was, so the others get their turn.
    if (turns && !doneParts.size) {
      setOpen(true)
      setAsking(true)
      return
    }
    // Play the moment first, then let the task move down to "Done".
    setFinishing(true)
    const level = celebrateDone(checkRef.current, t.category)
    await new Promise((r) => setTimeout(r, 520))
    const cid = await completeTask(t.id)
    setFinishing(false)
    const cheer = COMBO_WORDS[Math.min(level, COMBO_WORDS.length - 1)]
    const pts = await creditText(cid)
    if (cid) ui.toast(`${cheer ? cheer + ' ' : ''}Done: ${t.title}${pts ? `  ${pts}` : ''}`, () => void undoCompletion(cid))
    ui.afterDone({ taskId: t.id })
  }

  async function didSome(e: MouseEvent<HTMLButtonElement>) {
    celebrateSome(e.currentTarget, t.category)
    const cid = await completeTask(t.id, { partial: true })
    if (cid) ui.toast(`Progress logged: ${t.title}`, () => void undoCompletion(cid))
  }

  const canPush = t.type !== 'someday' && (due.state === 'due' || due.state === 'waiting')
  const pushBlocked = (t.pushCount ?? 0) >= pushLimit

  async function push() {
    if (pushBlocked) return ui.shrink(t)
    const prev = await pushTask(t.id)
    if (!prev) return
    const n = (prev.pushCount ?? 0) + 1
    const left = pushLimit - n
    const msg =
      left > 1
        ? `Pushed to tomorrow (${n} of ${pushLimit}).`
        : left === 1
          ? `Pushed again (${n} of ${pushLimit}). One more and it has to shrink.`
          : `Pushed ${n} of ${pushLimit}. Next time: shrink it or let it go.`
    const cost = await lastPushCost(t.id)
    ui.toast(cost ? `${msg} ${cost}` : msg, () => void restoreTask(prev))
  }

  const isLater = t.laterOn === props.today && due.state === 'due'
  async function later() {
    await setLater(t.id, props.today)
    setOpen(false)
    ui.toast(`Later today: ${t.title}`, () => void setLater(t.id, t.laterOn))
  }

  async function notNeeded() {
    acknowledgeSkip()
    const cid = await skipTask(t.id)
    if (cid) ui.toast(`Not needed today: ${t.title}`, () => void undoCompletion(cid))
  }

  const meta: string[] = []
  if (props.showSchedule) meta.push(scheduleLabel(t))
  if (due.state === 'due' || due.state === 'waiting') {
    if (due.overdueDays > 0) meta.push(due.overdueDays === 1 ? '1 day overdue' : `${due.overdueDays} days overdue`)
    if (due.state === 'waiting') meta.push(t.dayPref === 'weekends' ? 'waiting for a day without work' : 'waiting for a work day')
  }
  if (due.state === 'later') meta.push(`due ${relativeDay(due.next, props.today)}`)
  if (skipped) meta.push('not needed today')

  const showHint = t.type === 'recurring' && (t.skipStreak ?? 0) >= SKIP_HINT_AFTER
  const guide = subs.length ? undefined : howTo(t.title)

  return (
    <li
      className={`task ${done ? 'is-done' : ''} ${skipped ? 'is-skipped' : ''} ${finishing ? 'is-finishing' : ''} cat-${t.category} ${open ? 'is-open' : ''}`}
    >
      <div className="task-main">
        <button
          ref={checkRef}
          className={`check ${finishing ? 'pop' : ''}`}
          onClick={toggle}
          aria-label={done || skipped ? `Undo ${t.title}` : `Mark ${t.title} done`}
          aria-pressed={done}
        >
          <IconCheck />
        </button>
        <button className="task-body" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          <span className="task-title">{t.title}</span>
          <span className="task-meta">
            <span className="pill-min">
              <IconClock /> {minutesOf(t)} min{turns ? ' a part' : ''}
            </span>
            <span className={`fr fr-${t.friction}`}>{FRICTION_LABEL[t.friction]}</span>
            {meta.map((m) => (
              <span key={m} className={m.includes('overdue') ? 'overdue' : ''}>
                {m}
              </span>
            ))}
            {!!props.partialToday && <span>did some ×{props.partialToday}</span>}
            {(t.pushCount ?? 0) > 0 && !done && <span className={`pushed ${pushBlocked ? 'is-max' : ''}`}>pushed {t.pushCount}×</span>}
          </span>
          {t.projectTarget ? (
            <span className="task-project">
              <ProgressBar value={t.projectDone ?? 0} max={t.projectTarget} label={`${t.title} progress`} />
              <span className="task-project-n">
                {t.projectDone ?? 0} of {t.projectTarget}
              </span>
            </span>
          ) : null}
          {turns && !done && !skipped && !open && <TurnHint task={t} today={props.today} />}
          {subs.length > 0 && !turns && !done && !skipped && <SubProgress task={t} total={subs.length} />}
        </button>
      </div>

      {showHint && <ScheduleHint task={t} />}

      {!!props.pieces?.length && !done && <Pieces pieces={props.pieces} />}

      {open && (
        <div className="task-more">
          {t.firstStep && (
            <p className="first-step">
              <IconFoot /> <span>First step: {t.firstStep}</span>
            </p>
          )}
          {t.note && <p className="task-note">{t.note}</p>}
          <WhyLine task={t} />
          {subs.length > 0 && !done && !skipped && (
            <Checklist
              task={t}
              today={props.today}
              asking={asking}
              onDone={() => {
                setAsking(false)
                ui.afterDone({ taskId: t.id })
              }}
            />
          )}
          <div className="task-actions">
            {!done && !skipped && (
              <button className="btn btn-primary" onClick={() => ui.start(t)}>
                Start
              </button>
            )}
            {due.state === 'due' &&
              (isLater ? (
                <button className="btn btn-soft" onClick={() => void setLater(t.id, undefined)}>
                  Do it now
                </button>
              ) : (
                <button className="btn btn-soft" onClick={later} title="Still today, just not now. Free, not a push.">
                  Later today
                </button>
              ))}
            {canPush && (
              <button className={`btn ${pushBlocked ? 'btn-warn' : 'btn-soft'}`} onClick={push}>
                {pushBlocked ? 'Shrink it' : 'Tomorrow'}
              </button>
            )}
            {t.completionMode === 'partial_ok' && !done && (
              <button className="btn btn-soft" onClick={didSome}>
                Did some
              </button>
            )}
            {canSkip && (
              <button className="btn btn-soft" onClick={notNeeded} title="Doesn't need doing yet: restarts its schedule, no credit">
                Not needed
              </button>
            )}
            {guide && (
              <button className="btn btn-soft" onClick={() => setGuideOpen(true)}>
                How?
              </button>
            )}
            {!done && !skipped && t.type !== 'someday' && !t.parentId && (
              <button className="btn btn-ghost" onClick={() => setSplitting(true)}>
                {subs.length ? 'Change parts' : 'Split into parts'}
              </button>
            )}
            <button className="btn btn-ghost" onClick={() => ui.editTask(t)}>
              Edit
            </button>
          </div>
        </div>
      )}
      {splitting && <SplitSheet task={t} onClose={() => setSplitting(false)} />}
      {guideOpen && guide && <HowToSheet guide={guide} onClose={() => setGuideOpen(false)} />}
    </li>
  )
}

/** "Not needed" several times in a row → offer a less frequent schedule. */
function ScheduleHint({ task: t }: { task: Task }) {
  const ui = useUI()
  const s = t.schedule
  const suggested = s?.kind === 'interval' ? Math.max(s.every + 1, Math.round(s.every * 1.5)) : undefined
  const reset = () => saveTask({ ...t, skipStreak: 0 })
  return (
    <div className="hint">
      <p>
        Marked <b>not needed</b> {t.skipStreak}× in a row.{' '}
        {suggested ? `Try every ${suggested} days instead of ${s!.kind === 'interval' ? s!.every : ''}?` : 'Maybe it needs fewer days?'}
      </p>
      <div className="hint-actions">
        {suggested ? (
          <button
            className="btn btn-primary btn-sm"
            onClick={async () => {
              await saveTask({ ...t, schedule: { kind: 'interval', every: suggested }, skipStreak: 0 })
              ui.toast(`${t.title}: now every ${suggested} days`)
            }}
          >
            Every {suggested} days
          </button>
        ) : (
          <button className="btn btn-primary btn-sm" onClick={() => ui.editTask(t)}>
            Change schedule
          </button>
        )}
        <button className="btn btn-ghost btn-sm" onClick={reset}>
          Keep as is
        </button>
      </div>
    </div>
  )
}

/** Pieces from "shrink it", shown inside the parent. */
function Pieces({ pieces }: { pieces: Task[] }) {
  const ui = useUI()
  const sorted = [...pieces].sort((a, b) => a.createdAt - b.createdAt)
  const doneN = sorted.filter((p) => p.completedAt).length
  const next = sorted.find((p) => !p.completedAt)
  return (
    <div className="pieces">
      <div className="pieces-head">
        <span>
          Pieces: {doneN} of {sorted.length}
        </span>
        {next && (
          <button className="btn btn-primary btn-sm" onClick={() => ui.start(next)}>
            Start next piece
          </button>
        )}
      </div>
      <ul>
        {sorted.map((p) => (
          <li key={p.id} className={p.completedAt ? 'is-done' : ''}>
            <button
              className="piece-check"
              aria-label={p.completedAt ? `Undo ${p.title}` : `Mark ${p.title} done`}
              onClick={async (e) => {
                if (p.completedAt) return uncompleteTask(p.id)
                celebrateSome(e.currentTarget, p.category)
                await completeTask(p.id)
              }}
            />
            <span>{p.title}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function SubProgress({ task: t, total }: { task: Task; total: number }) {
  const n = useSubDone(t).size
  if (!n) return null
  return (
    <span className="task-project">
      <ProgressBar value={n} max={total} label={`${t.title} checklist`} />
      <span className="task-project-n">
        {n} of {total}
      </span>
    </span>
  )
}
