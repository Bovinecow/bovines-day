import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { IconClose, IconFoot } from '../components/Icons'
import { TimerRing, useCountdown, useWakeLock } from '../components/Timer'
import { WhyLine } from '../components/WhyLine'
import { celebrateBig, celebrateSome, ringAlarm } from '../lib/celebrate'
import { db } from '../lib/db'
import { completeTask, useSettings } from '../lib/store'
import type { Task } from '../lib/types'

type Phase = 'running' | 'ended' | 'complete' | 'stopped'

/**
 * The standing-up moment: one tiny first step, big, with a short timer.
 * Stopping when the timer ends still counts as a win.
 */
export function StartMode(props: { target: Task | string; onClose: () => void; onNext: () => void; onStart: (t: Task) => void }) {
  const settings = useSettings()
  const tiny = typeof props.target === 'string' ? props.target : null
  const id = typeof props.target === 'string' ? null : props.target.id
  const live = useLiveQuery(() => (id ? db.tasks.get(id) : undefined), [id])
  const task = live ?? (typeof props.target === 'string' ? null : props.target)

  const total = settings.timerMinutes * 60_000
  const [endAt, setEndAt] = useState(() => Date.now() + total)
  const [phase, setPhase] = useState<Phase>('running')
  const [rounds, setRounds] = useState(0)
  const stopAlarm = useRef<(() => void) | null>(null)
  const remaining = useCountdown(phase === 'running' ? endAt : null, () => {
    setPhase('ended')
    stopAlarm.current = ringAlarm(false)
  })
  useWakeLock(phase === 'running')
  useEffect(() => () => stopAlarm.current?.(), [])

  // Pieces from "shrink it": after one, offer the next.
  const nextPiece = useLiveQuery(async () => {
    if (!task?.parentId) return null
    const sibs = await db.tasks.where('parentId').equals(task.parentId).toArray()
    return sibs.filter((s) => !s.deleted && !s.completedAt && s.id !== task.id).sort((a, b) => a.createdAt - b.createdAt)[0] ?? null
  }, [task?.parentId, task?.id, phase])
  const parent = useLiveQuery(() => (task?.parentId ? db.tasks.get(task.parentId) : undefined), [task?.parentId])

  const title = tiny ?? task?.title ?? ''
  const step = tiny ?? (task?.firstStep || 'Walk over to it and begin.')
  const cat = task?.category ?? 'growth'

  async function finish() {
    stopAlarm.current?.()
    if (task) await completeTask(task.id, { oneMoreRound: rounds > 0 })
    celebrateBig()
    setPhase('complete')
  }
  async function doneSome() {
    stopAlarm.current?.()
    if (task) await completeTask(task.id, { partial: true, oneMoreRound: rounds > 0 })
    celebrateSome(null, cat)
    setPhase('stopped')
  }
  async function stop() {
    stopAlarm.current?.()
    if (task) await completeTask(task.id, { partial: true, started: true, oneMoreRound: rounds > 0 })
    celebrateSome(null, cat)
    setPhase('stopped')
  }
  function oneMore() {
    stopAlarm.current?.()
    setRounds((r) => r + 1)
    setEndAt(Date.now() + total)
    setPhase('running')
  }

  const partialOk = task?.completionMode === 'partial_ok'

  return (
    <div className={`focus cat-${cat}`} role="dialog" aria-modal="true" aria-label={`Start: ${title}`}>
      <div className="focus-top">
        <span className="focus-chip">{tiny ? 'Tiny step' : task?.category}</span>
        <button className="icon-btn" onClick={props.onClose} aria-label="Close">
          <IconClose />
        </button>
      </div>

      {(phase === 'running' || phase === 'ended') && (
        <div className="focus-body">
          <p className="focus-title">{title}</p>
          {parent && <p className="focus-sub">a piece of “{parent.title}”</p>}
          <p className="focus-step">
            <IconFoot /> {step}
          </p>
          {task && <WhyLine task={task} parent={parent} big />}
          <TimerRing
            remaining={phase === 'ended' ? 0 : remaining}
            total={total}
            done={phase === 'ended'}
            label={phase === 'ended' ? 'time!' : rounds ? `round ${rounds + 1}` : 'just this long'}
          />
          {phase === 'running' ? (
            <div className="focus-actions">
              <button className="btn btn-primary btn-lg" onClick={finish}>
                Done!
              </button>
              {partialOk && (
                <button className="btn btn-soft" onClick={doneSome}>
                  Done some
                </button>
              )}
            </div>
          ) : (
            <div className="focus-actions">
              <p className="focus-win">That counts. You started.</p>
              <button className="btn btn-primary btn-lg" onClick={oneMore}>
                One more round? <span className="bonus">+ bonus</span>
              </button>
              <div className="row center-row">
                <button className="btn btn-soft" onClick={finish}>
                  Finished it
                </button>
                {partialOk && (
                  <button className="btn btn-soft" onClick={doneSome}>
                    Done some
                  </button>
                )}
                <button className="btn btn-ghost" onClick={stop}>
                  Stop here
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {(phase === 'complete' || phase === 'stopped') && (
        <div className="focus-body focus-end">
          <p className="focus-big">{phase === 'complete' ? 'Done!' : 'Nice. That counts.'}</p>
          <p className="focus-title">{title}</p>
          {rounds > 0 && <p className="focus-sub">+ bonus for {rounds === 1 ? 'one more round' : `${rounds} extra rounds`}</p>}
          <div className="focus-actions">
            {nextPiece ? (
              <button className="btn btn-primary btn-lg" onClick={() => props.onStart(nextPiece)}>
                Next piece: {nextPiece.title}
              </button>
            ) : parent && phase === 'complete' ? (
              <button className="btn btn-primary btn-lg" onClick={() => props.onStart(parent)}>
                Now: {parent.title}?
              </button>
            ) : (
              <button className="btn btn-primary btn-lg" onClick={props.onNext}>
                What’s next?
              </button>
            )}
            <button className="btn btn-ghost" onClick={props.onClose}>
              Back to today
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
