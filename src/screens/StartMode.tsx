import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { IconClose, IconFoot } from '../components/Icons'
import { TimerRing, useCountdown, useWakeLock } from '../components/Timer'
import { WhyLine } from '../components/WhyLine'
import { celebrateBig, celebrateSome, ringAlarm } from '../lib/celebrate'
import { db } from '../lib/db'
import { isChainStep, type StartTarget } from '../components/ui'
import { asksEnergy, fitsEnergy } from '../lib/chains'
import type { Feeling } from '../lib/types'
import { completeTask, creditText, finishParts, logNode, nextLinksAfter, usePartTimes, useSettings, type NextLink } from '../lib/store'
import { howTo } from '../lib/howto'
import { byNeglect, rotates, subtasksOf } from '../lib/subtasks'
import { blankTask } from '../lib/store'
import { HowToSheet } from '../components/Parts'

type Phase = 'running' | 'ended' | 'complete' | 'stopped'

/**
 * The standing-up moment: one tiny first step, big, with a short timer.
 * Stopping when the timer ends still counts as a win.
 */
export function StartMode(props: { target: StartTarget; onClose: () => void; onNext: () => void; onStart: (t: StartTarget) => void }) {
  const settings = useSettings()
  const target = props.target
  const tiny = typeof target === 'string' ? target : null
  const chainStep = typeof target !== 'string' && isChainStep(target) ? target : null
  const initialTask = typeof target === 'string' || isChainStep(target) ? null : target
  const id = initialTask?.id ?? null
  const live = useLiveQuery(() => (id ? db.tasks.get(id) : undefined), [id])
  const task = live ?? initialTask
  const [chainNext, setChainNext] = useState<NextLink[]>([])
  const [points, setPoints] = useState('')
  const [energy, setEnergy] = useState<Feeling | null>(null)
  const fork = asksEnergy(chainNext.map((l) => l.node))
  const nextShown =
    fork && energy
      ? fitsEnergy(
          chainNext.map((l) => ({ ...l, energy: l.node.energy })),
          energy,
        )
      : chainNext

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

  // Parts take turns: start with the most neglected one (you can switch), and remember which you did.
  const [nobody] = useState(blankTask)
  const partTimes = usePartTimes(initialTask ?? nobody)
  const turns = !!task && rotates(task)
  const [partId, setPartId] = useState<string | null>(null)
  const [guideOpen, setGuideOpen] = useState(false)
  const partOrder = turns && partTimes ? byNeglect(subtasksOf(task), partTimes) : []
  if (turns && !partId && partOrder[0]) setPartId(partOrder[0].id)
  const part = turns ? subtasksOf(task).find((s) => s.id === partId) : undefined
  const guide = part ? howTo(part.title, task!.title) : task ? howTo(task.title) : undefined

  const title = tiny ?? chainStep?.title ?? task?.title ?? ''
  // "Spray the sink" is no help when today's part is the mirror: use that part's own first step.
  const otherPart =
    part && !task!.firstStep.toLowerCase().includes(part.title.toLowerCase())
      ? partOrder.some((s) => s.id !== part.id && task!.firstStep.toLowerCase().includes(s.title.toLowerCase()))
      : false
  const step =
    tiny ??
    (chainStep ? chainStep.note || 'Just this one step.' : (otherPart ? guide?.steps[0] : task?.firstStep) || 'Walk over to it and begin.')
  const cat = task?.category ?? 'growth'

  async function finish() {
    stopAlarm.current?.()
    if (task) setPoints(await creditText((await finishParts(task, part ? [part.id] : [], { oneMoreRound: rounds > 0 })).at(-1)))
    if (chainStep) await logNode(chainStep.chainId, chainStep.nodeId)
    celebrateBig()
    setPhase('complete')
    const done = task ? { taskId: task.id } : chainStep ? { chainId: chainStep.chainId, nodeId: chainStep.nodeId } : null
    if (done) setChainNext(await nextLinksAfter(done))
  }
  async function doneSome() {
    stopAlarm.current?.()
    if (task) setPoints(await creditText(await completeTask(task.id, { partial: true, oneMoreRound: rounds > 0 })))
    celebrateSome(null, cat)
    setPhase('stopped')
  }
  async function stop() {
    stopAlarm.current?.()
    if (task) setPoints(await creditText(await completeTask(task.id, { partial: true, started: true, oneMoreRound: rounds > 0 })))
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
        <span className="focus-chip">{tiny ? 'Tiny step' : chainStep ? chainStep.chainTitle : task?.category}</span>
        <button className="icon-btn" onClick={props.onClose} aria-label="Close">
          <IconClose />
        </button>
      </div>

      {(phase === 'running' || phase === 'ended') && (
        <div className="focus-body">
          <p className="focus-title">{title}</p>
          {part && (
            <div className="part-pick">
              <p className="focus-sub">Just this part today:</p>
              <div className="chips wrap">
                {partOrder.map((s) => (
                  <button key={s.id} className="chip" aria-pressed={s.id === part.id} onClick={() => setPartId(s.id)}>
                    {s.title}
                  </button>
                ))}
              </div>
            </div>
          )}
          {parent && <p className="focus-sub">a piece of “{parent.title}”</p>}
          <p className="focus-step">
            <IconFoot /> {step}
          </p>
          {guide && (
            <button className="btn btn-soft btn-sm" onClick={() => setGuideOpen(true)}>
              How do I do this?
            </button>
          )}
          {guide && guideOpen && <HowToSheet guide={guide} onClose={() => setGuideOpen(false)} />}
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
          {points && <p className="focus-points">{points}</p>}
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
            ) : chainNext.length && phase === 'complete' && fork && !energy ? (
              <div className="energy-ask is-big">
                <span className="energy-q">Next comes a fork. Energy right now?</span>
                <div className="energy-btns">
                  {(
                    [
                      ['low', '🪫 Low'],
                      ['okay', '🙂 Okay'],
                      ['good', '⚡ Good'],
                    ] as const
                  ).map(([f, label]) => (
                    <button key={f} className="btn btn-soft" onClick={() => setEnergy(f)}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            ) : chainNext.length && phase === 'complete' ? (
              nextShown.slice(0, 3).map((l) => (
                <button
                  key={l.chain.id + l.node.id}
                  className="btn btn-primary btn-lg chain-next-btn"
                  onClick={() =>
                    props.onStart(
                      l.task ?? {
                        chainId: l.chain.id,
                        nodeId: l.node.id,
                        title: l.node.title,
                        note: l.node.note,
                        chainTitle: l.chain.title,
                      },
                    )
                  }
                >
                  ⛓ Next: {l.task?.title ?? l.node.title}
                </button>
              ))
            ) : (
              <button className="btn btn-primary btn-lg" onClick={props.onNext}>
                What’s next?
              </button>
            )}
            {chainNext.length > 0 && phase === 'complete' && !nextPiece && (
              <button className="btn btn-soft" onClick={props.onNext}>
                Something else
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
