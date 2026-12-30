import { useEffect, useMemo, useRef, useState } from 'react'
import { IconClock, IconClose, IconFoot } from '../components/Icons'
import { TimerRing, useCountdown } from '../components/Timer'
import { WhyLine } from '../components/WhyLine'
import { ringAlarm } from '../lib/celebrate'
import { minutesOf } from '../lib/subtasks'
import { candidates, PICK_LABEL, pickThree, smallest, TINY_STEPS, type Pick } from '../lib/picker'
import { dayKey } from '../lib/schedule'
import { inProgressLinks, startCheckin, updateCheckin, useAllTasksById, useChainCtx, useChains, useSettings, useTasks } from '../lib/store'
import type { Barrier, Feeling, Task } from '../lib/types'

type View =
  | { v: 'feeling' }
  | { v: 'picks' }
  | { v: 'barriers' }
  | { v: 'fix'; barrier: Barrier }
  | { v: 'timer'; label: string; minutes: number; endAt: number }

const FEELINGS: { f: Feeling; label: string; face: string }[] = [
  { f: 'low', label: 'Low', face: '😮‍💨' },
  { f: 'okay', label: 'Okay', face: '🙂' },
  { f: 'good', label: 'Good', face: '😄' },
]

export function WhatNow(props: {
  skipFeeling?: boolean
  feeling?: Feeling
  onClose: () => void
  onStart: (target: Task | string, feeling: Feeling | undefined) => void
}) {
  const settings = useSettings()
  const tasks = useTasks()
  const [view, setView] = useState<View>(props.skipFeeling ? { v: 'picks' } : { v: 'feeling' })
  const [feeling, setFeeling] = useState<Feeling | undefined>(props.feeling)
  const [shown, setShown] = useState<Set<string>>(new Set())
  const [rerolls, setRerolls] = useState(0)
  const [checkinId, setCheckinId] = useState<string | null>(null)

  useEffect(() => {
    if (props.skipFeeling) void startCheckin(props.feeling).then(setCheckinId)
  }, [props.skipFeeling, props.feeling])

  const today = dayKey(Date.now(), settings.dayStartHour)
  const pool = useMemo(() => candidates(tasks ?? [], today, settings.dayStartHour), [tasks, today, settings.dayStartHour])
  const chains = useChains()
  const ctx = useChainCtx(today)
  const tasksById = useAllTasksById()
  const chainNext = useMemo(() => {
    if (!chains || !ctx) return []
    const seen = new Set<string>()
    return inProgressLinks(chains, ctx, tasksById, today)
      .flatMap((l) => (l.task && !seen.has(l.task.id) && seen.add(l.task.id) ? [l.task] : []))
  }, [chains, ctx, tasksById, today])
  // Freeze picks per roll so they don't reshuffle while you look at them.
  const [roll, setRoll] = useState(0)
  const picks: Pick[] = useMemo(
    () => (tasks ? pickThree(pool, feeling, today, shown, chainNext, settings.nudgeOn ? settings.nudgeDays : 0) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [roll, tasks === undefined, ctx === undefined, chains === undefined, feeling],
  )

  function chooseFeeling(f: Feeling | undefined) {
    setFeeling(f)
    void startCheckin(f).then(setCheckinId)
    setView({ v: 'picks' })
  }

  function nah() {
    const next = rerolls + 1
    setRerolls(next)
    if (checkinId) void updateCheckin(checkinId, { rerolls: next })
    if (next >= settings.rerollLimit) {
      setView({ v: 'barriers' })
      return
    }
    setShown((s) => {
      const n = new Set(s)
      picks.forEach((p) => n.add(p.task.id))
      // Seen everything? Start over rather than run dry.
      if (pool.every((c) => n.has(c.task.id))) return new Set()
      return n
    })
    setRoll((r) => r + 1)
  }

  function start(t: Task | string, pickKind?: string) {
    if (checkinId) void updateCheckin(checkinId, { outcome: 'started', taskId: typeof t === 'string' ? undefined : t.id, pickKind })
    props.onStart(t, feeling)
  }

  function close() {
    if (checkinId && view.v !== 'fix' && view.v !== 'timer') void updateCheckin(checkinId, { outcome: 'closed' })
    props.onClose()
  }

  function pickBarrier(b: Barrier) {
    if (checkinId) void updateCheckin(checkinId, { outcome: 'barrier', barrier: b.label })
    setView({ v: 'fix', barrier: b })
  }

  function backToOptions() {
    setRerolls(0)
    setShown(new Set())
    setRoll((r) => r + 1)
    setView({ v: 'picks' })
  }

  return (
    <div className="focus" role="dialog" aria-modal="true" aria-label="What should I do?">
      <div className="focus-top">
        <span className="focus-chip">
          {view.v === 'barriers' || view.v === 'fix' ? 'What’s in the way?' : view.v === 'timer' ? 'Timer' : 'What should I do?'}
        </span>
        <button className="icon-btn" onClick={close} aria-label="Close">
          <IconClose />
        </button>
      </div>

      {view.v === 'feeling' && (
        <div className="focus-body">
          <p className="focus-big">How are you feeling?</p>
          <div className="feelings">
            {FEELINGS.map((x) => (
              <button key={x.f} className="feeling" onClick={() => chooseFeeling(x.f)}>
                <span className="feeling-face" aria-hidden="true">
                  {x.face}
                </span>
                {x.label}
              </button>
            ))}
          </div>
          <button className="btn btn-ghost" onClick={() => chooseFeeling(undefined)}>
            Skip
          </button>
        </div>
      )}

      {view.v === 'picks' && (
        <div className="focus-body focus-top-align">
          <p className="focus-big">Start with one of these.</p>
          <div className="picks">
            {picks.length ? (
              picks.map((p) => (
                <button key={p.task.id} className={`pick cat-${p.task.category}`} onClick={() => start(p.task, p.kind)}>
                  <span className="pick-kind">{PICK_LABEL[p.kind]}</span>
                  <span className="pick-title">{p.task.title}</span>
                  <span className="pick-step">
                    <IconFoot /> {p.task.firstStep || 'Walk over to it and begin.'}
                  </span>
                  <WhyLine task={p.task} still />
                  <span className="task-meta">
                    <span className="pill-min">
                      <IconClock /> {minutesOf(p.task)} min
                    </span>
                    <span className={`fr fr-${p.task.friction}`}>{p.task.friction}</span>
                    {p.overdueDays > 0 && <span className="overdue">{p.overdueDays}d overdue</span>}
                  </span>
                </button>
              ))
            ) : (
              TINY_STEPS.map((s) => (
                <button key={s} className="pick cat-growth" onClick={() => start(s)}>
                  <span className="pick-kind">Tiny step</span>
                  <span className="pick-title">{s}</span>
                </button>
              ))
            )}
          </div>
          <button className="btn btn-soft" onClick={nah}>
            Nah, others {settings.rerollLimit - rerolls > 1 ? `(${settings.rerollLimit - rerolls - 1} left)` : ''}
          </button>
        </div>
      )}

      {view.v === 'barriers' && (
        <div className="focus-body focus-top-align">
          <p className="focus-big">Okay, pause. What’s in the way?</p>
          <div className="barriers">
            {settings.barriers.map((b) => (
              <button key={b.id} className="barrier" onClick={() => pickBarrier(b)}>
                {b.label}
              </button>
            ))}
          </div>
          <button className="btn btn-ghost" onClick={backToOptions}>
            Actually, show me options again
          </button>
        </div>
      )}

      {view.v === 'fix' && (
        <Fix
          barrier={view.barrier}
          tasks={tasks ?? []}
          smallestTask={smallest(pool)}
          onTimer={(m) => setView({ v: 'timer', label: view.barrier.label, minutes: m, endAt: Date.now() + m * 60_000 })}
          onStart={start}
          onBack={backToOptions}
        />
      )}

      {view.v === 'timer' && <BarrierTimer view={view} onDone={backToOptions} onClose={props.onClose} />}
    </div>
  )
}

function Fix(props: {
  barrier: Barrier
  tasks: Task[]
  smallestTask?: Task
  onTimer: (m: number) => void
  onStart: (t: Task | string) => void
  onBack: () => void
}) {
  const b = props.barrier
  const linked = b.action === 'task' ? props.tasks.find((t) => t.id === b.taskId) : undefined
  const small = b.action === 'smallest' ? (props.smallestTask ?? TINY_STEPS[0]) : undefined
  return (
    <div className="focus-body">
      <p className="focus-sub">{b.label}</p>
      <p className="focus-big">{b.fix}</p>
      <div className="focus-actions">
        {b.timers.map((m) => (
          <button key={m} className="btn btn-primary btn-lg" onClick={() => props.onTimer(m)}>
            {m} min timer
          </button>
        ))}
        {linked && (
          <button className="btn btn-primary btn-lg" onClick={() => props.onStart(linked)}>
            Start: {linked.title}
          </button>
        )}
        {small && (
          <button className="btn btn-primary btn-lg" onClick={() => props.onStart(small)}>
            {typeof small === 'string' ? small : `${small.title}: ${small.firstStep || 'just begin'}`}
          </button>
        )}
        <button className="btn btn-ghost" onClick={props.onBack}>
          I’m ready, show me options
        </button>
      </div>
    </div>
  )
}

function BarrierTimer(props: { view: { label: string; minutes: number; endAt: number }; onDone: () => void; onClose: () => void }) {
  const [ringing, setRinging] = useState(false)
  const stop = useRef<(() => void) | null>(null)
  const remaining = useCountdown(props.view.endAt, () => {
    setRinging(true)
    stop.current = ringAlarm(true)
  })
  useEffect(() => () => stop.current?.(), [])
  return (
    <div className="focus-body">
      <p className="focus-sub">{props.view.label}</p>
      <TimerRing remaining={remaining} total={props.view.minutes * 60_000} done={ringing} label={ringing ? 'time’s up' : `${props.view.minutes} min`} />
      {ringing ? (
        <div className="focus-actions">
          <button
            className="btn btn-primary btn-lg"
            onClick={() => {
              stop.current?.()
              props.onDone()
            }}
          >
            I’m up. Show me options
          </button>
        </div>
      ) : (
        <div className="focus-actions">
          {props.view.minutes > 15 && (
            <p className="muted small center">
              The alarm only rings while this app is open on screen. For a long nap, set your phone’s alarm too (proper notifications come in Phase 6).
            </p>
          )}
          <button className="btn btn-ghost" onClick={props.onClose}>
            Cancel timer
          </button>
        </div>
      )}
    </div>
  )
}
