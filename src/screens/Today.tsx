import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { celebrateBig, celebrateCleared, celebrateDone, lastCelebration } from '../lib/celebrate'
import { recipeText } from '../lib/motivation'
import { FacePicker } from '../components/RateDay'
import { QuickAdd } from '../components/QuickAdd'
import { IDid } from '../components/IDid'
import { ComingUp } from '../components/ComingUp'
import { BREATHER, pace } from '../lib/pace'
import { minutesOf } from '../lib/subtasks'
import { NudgeCard } from '../components/NudgeCard'
import { useLiveQuery } from 'dexie-react-hooks'
import { getMeta, setMeta } from '../lib/db'
import { isWeekend, isWorkDay, weekday as weekdayOf } from '../lib/schedule'
import { NextLinks } from '../components/NextLinkCard'
import { chainOn, chainStatus, litSet } from '../lib/chains'
import { TaskRow } from '../components/TaskRow'
import { IconPlus } from '../components/Icons'
import { useUI } from '../components/ui'
import { dayKey, dueState, type DueState } from '../lib/schedule'
import {
  inProgressLinks,
  logNode,
  piecesByParent,
  useAllTasksById,
  useChainCtx,
  useChains,
  saveSettings,
  useDoneMinutes,
  useMotivation,
  useRatings,
  toggleNoWork,
  usePartialCounts,
  useSettings,
  useTasks,
} from '../lib/store'
import type { Feeling, Task } from '../lib/types'

const ENERGIES: [Feeling, string, string][] = [
  ['low', '🪫', 'Low'],
  ['okay', '🙂', 'Okay'],
  ['good', '⚡', 'Good'],
]
const FRICTION_ORDER = { easy: 0, meh: 1, dread: 2 }

export function Today(props: { now: number; syncBadge: ReactNode }) {
  const settings = useSettings()
  const tasks = useTasks()
  const ui = useUI()
  const today = dayKey(props.now, settings.dayStartHour)
  const partials = usePartialCounts(today)
  const pieces = useMemo(() => piecesByParent(tasks ?? []), [tasks])
  const work = isWorkDay(today)
  const recipe = work ? settings.recipe : settings.recipeFree
  const mot = useMotivation(today)
  // Just met the good-day recipe (not on app open)? Celebrate the streak.
  const prevMet = useRef<boolean | null>(null)
  useEffect(() => {
    if (!mot) return
    const prev = prevMet.current
    prevMet.current = mot.todayMet
    if (prev === false && mot.todayMet && Date.now() - lastCelebration < 4000) {
      setTimeout(celebrateBig, 650)
      ui.toast(`Good day! 🔥 ${mot.current}-day streak`)
    }
  }, [mot, ui])
  const ratings = useRatings()
  const hour = new Date(props.now).getHours()
  const evening =
    settings.ratingHour > settings.dayStartHour
      ? hour >= settings.ratingHour || hour < settings.dayStartHour
      : hour >= settings.ratingHour && hour < settings.dayStartHour
  const showRating = settings.ratingOn && evening && ratings !== undefined
  const reviewKey = `lookbackSeen:${today}`
  const reviewSeen = useLiveQuery(() => getMeta<boolean>(reviewKey), [reviewKey], true)
  const showReview = weekdayOf(today) === settings.lookbackDay && !reviewSeen
  const chains = useChains()
  const ctx = useChainCtx(today)
  const tasksById = useAllTasksById()
  const { links, starters } = useMemo(() => {
    if (!chains || !ctx) return { links: [], starters: [] }
    const links = inProgressLinks(chains, ctx, tasksById, today)
    // Routines not started today whose first link is a moment you can tap ("Coffee", "Finished cooking").
    const starters = chains.flatMap((chain) =>
      chainOn(chain, today, isWorkDay) && chainStatus(chain, litSet(chain, ctx)) === 'notStarted'
        ? chain.nodes.filter((n) => !n.parentId && n.kind !== 'task').map((node) => ({ chain, node }))
        : [],
    )
    return { links, starters }
  }, [chains, ctx, tasksById, today])

  const { due, done, ideas } = useMemo(() => {
    const due: { t: Task; d: DueState }[] = []
    const done: { t: Task; d: DueState }[] = []
    const ideas: Task[] = []
    for (const t of tasks ?? []) {
      if (t.parentId) continue
      const d = dueState(t, today, settings.dayStartHour)
      if (d.state === 'due') due.push({ t, d })
      else if (d.state === 'doneToday' || d.state === 'skippedToday') done.push({ t, d })
      else if (d.state === 'someday' && t.category !== 'chore') ideas.push(t)
    }
    due.sort((a, b) => {
      const oa = a.d.state === 'due' ? a.d.overdueDays : 0
      const ob = b.d.state === 'due' ? b.d.overdueDays : 0
      return ob - oa || FRICTION_ORDER[a.t.friction] - FRICTION_ORDER[b.t.friction] || minutesOf(a.t) - minutesOf(b.t)
    })
    // least recently done first
    ideas.sort((a, b) => (a.lastDone ?? 0) - (b.lastDone ?? 0))
    return { due, done, ideas: ideas.slice(0, 3) }
  }, [tasks, today, settings.dayStartHour])

  const date = new Date(props.now - settings.dayStartHour * 3600_000)
  const weekday = date.toLocaleDateString(undefined, { weekday: 'long' })
  const monthDay = date.toLocaleDateString(undefined, { month: 'long', day: 'numeric' })
  const now = due.filter((x) => x.t.laterOn !== today)
  const later = due.filter((x) => x.t.laterOn === today)
  const fullMin = due.reduce((s, x) => s + minutesOf(x.t), 0)
  // Today's pace: only what fits the energy you have. Finishing things doesn't refill the list.
  const energy = settings.paceOn && settings.dayEnergy?.day === today ? settings.dayEnergy.energy : null
  const doneMinutes = useDoneMinutes(today)
  const paced = energy ? pace(now, energy, settings.paceMinutes[energy], doneMinutes, today) : null
  const listed = paced ? paced.plan : now
  const totalMin = paced ? paced.minutes + later.reduce((s, x) => s + minutesOf(x.t), 0) : fullMin
  const [showRest, setShowRest] = useState(false)
  const setEnergy = (e: Feeling | null) => void saveSettings({ dayEnergy: e ? { day: today, energy: e } : undefined })
  const doneCount = done.filter((x) => x.d.state === 'doneToday').length

  // Cleared the whole list just now (not on app open)? Big moment.
  const prevDue = useRef<number | null>(null)
  const [cleared, setCleared] = useState(false)
  useEffect(() => {
    if (!tasks) return
    const prev = prevDue.current
    prevDue.current = due.length
    if (prev && due.length === 0 && Date.now() - lastCelebration < 4000) {
      celebrateCleared()
      setCleared(true)
    }
  }, [due.length, tasks])

  if (!tasks) return <div className="screen" />

  return (
    <div className="screen">
      <header className="today-head">
        <div>
          <p className="eyebrow">{monthDay}</p>
          <h1 className="today-title">{weekday}</h1>
          {isWeekend(today) || !settings.workDays.includes(weekdayOf(today)) ? (
            <span className="daytype is-free">🌿 No work today</span>
          ) : (
            <button
              className={`daytype ${work ? 'is-work' : 'is-free'}`}
              onClick={() => {
                void toggleNoWork(today)
                ui.toast(work ? 'No work today: more time, bigger picks, day-off routines.' : 'Back to a work day.')
              }}
              aria-pressed={!work}
              title="Tap to switch"
            >
              {work ? '💼 Work day' : '🌿 No work today'} <span className="daytype-switch">switch</span>
            </button>
          )}
        </div>
        <div className="today-head-right">
          {mot && (
            <span className={`streak-pill ${mot.current ? 'is-on' : ''} ${mot.todayMet ? 'is-met' : ''}`} title="Good-day streak">
              🔥 {mot.current}
            </span>
          )}
          {props.syncBadge}
        </div>
      </header>

      <button className="whatnow-btn" onClick={() => ui.whatNow()}>
        <span className="whatnow-label">What should I do?</span>
        <span className="whatnow-sub">One tiny step, right now</span>
      </button>

      <QuickAdd today={today} />
      <IDid today={today} />

      <ComingUp today={today} tasks={tasks} />

      {settings.paceOn && due.length > 0 && (
        <section className={`pace ${energy ? 'is-set' : ''}`} aria-label="Today's pace">
          <p className="pace-q">{energy ? 'Today’s pace' : 'How much is in the tank today?'}</p>
          <div className="pace-btns">
            {ENERGIES.map(([e, icon, label]) => (
              <button key={e} className="pace-btn" aria-pressed={energy === e} onClick={() => setEnergy(energy === e ? null : e)}>
                <span aria-hidden="true">{icon}</span> {label}
              </button>
            ))}
          </div>
          {paced && energy && (
            <p className="muted small">
              {paced.plan.length
                ? `${paced.plan.length} ${paced.plan.length === 1 ? 'thing' : 'things'}, about ${paced.minutes} min. ${energy === 'low' ? 'Rest is part of the plan.' : 'Breathers included.'}`
                : 'You’ve done today’s share. Resting now is right on pace.'}{' '}
              Change it any time.
            </p>
          )}
        </section>
      )}

      <section className="summary">
        <div className="summary-stat">
          <span className="summary-n">{paced ? listed.length + later.length : due.length}</span>
          <span className="summary-l">to do</span>
        </div>
        <div className="summary-stat">
          <span className="summary-n">
            {totalMin >= 60 ? `${Math.floor(totalMin / 60)}h${totalMin % 60 ? ` ${totalMin % 60}m` : ''}` : `${totalMin}m`}
          </span>
          <span className="summary-l">estimated</span>
        </div>
        <div className="summary-stat">
          <span className={`summary-n ${doneCount ? 'bump' : ''}`} key={doneCount}>
            {doneCount}
          </span>
          <span className="summary-l">done</span>
        </div>
      </section>

      {showReview && (
        <section className="review-card">
          <button
            className="review-main"
            onClick={() => {
              void setMeta(reviewKey, true)
              ui.openLookback()
            }}
          >
            <span className="review-emoji">📖</span>
            <span>
              <b>Your week in review is ready</b>
              <span className="muted small"> What you did, by life area, plus insights.</span>
            </span>
          </button>
          <button className="icon-btn" aria-label="Dismiss" onClick={() => void setMeta(reviewKey, true)}>
            ×
          </button>
        </section>
      )}

      {showRating && (
        <section className={`rate-card ${ratings.get(today) ? 'is-rated' : ''}`}>
          <p className="rate-title">{ratings.get(today) ? 'Thanks. Sleep well.' : 'How was today?'}</p>
          <FacePicker day={today} value={ratings.get(today)} />
        </section>
      )}

      {mot && recipe.chore + recipe.fun + recipe.growth > 0 && (
        <section className={`goodday ${mot.todayMet ? 'is-met' : ''}`} aria-label="Good day progress">
          <div className="goodday-head">
            <span className="goodday-title">{mot.todayMet ? 'Good day ✓' : 'A good day'}</span>
            <span className="muted small">{mot.todayMet ? `🔥 ${mot.current}-day streak` : recipeText(recipe)}</span>
          </div>
          <div className="goodday-slots">
            {(['chore', 'fun', 'growth'] as const).flatMap((c) =>
              Array.from({ length: recipe[c] }, (_, i) => (
                <span key={c + i} className={`goodday-slot cat-${c} ${mot.todayCounts[c] > i ? 'is-filled' : ''}`}>
                  <span className="goodday-dot" />
                  {c}
                </span>
              )),
            )}
          </div>
        </section>
      )}

      {links.length > 0 && <NextLinks links={links} title="Keep your chains going" />}

      {starters.length > 0 && (
        <section className="starters">
          <h2 className="section-title">Tap when it happens</h2>
          <div className="starter-chips">
            {starters.map(({ chain, node }) => (
              <button
                key={chain.id + node.id}
                className={`starter-chip k-${node.kind}`}
                title={chain.title}
                onClick={async (e) => {
                  celebrateDone(e.currentTarget, 'growth')
                  await logNode(chain.id, node.id)
                  ui.afterDone({ chainId: chain.id, nodeId: node.id })
                }}
              >
                <span className="starter-icon">{node.kind === 'anchor' ? '◆' : node.kind === 'trigger' ? '⚡' : '•'}</span>
                {node.title}
              </button>
            ))}
          </div>
        </section>
      )}

      {listed.length > 0 && (
        <section>
          <h2 className="section-title">Today</h2>
          <ul className="task-list">
            {listed.flatMap(({ t, d }) => [
              <TaskRow key={t.id} task={t} due={d} today={today} pieces={pieces.get(t.id)} partialToday={partials.get(t.id)} />,
              ...(paced?.breakAfter.has(t.id) && energy
                ? [
                    <li key={`${t.id}-break`} className="breather">
                      ☕ Breather, {BREATHER[energy]} min
                    </li>,
                  ]
                : []),
            ])}
          </ul>
        </section>
      )}
      {paced && paced.rest.length > 0 && (
        <section className="over-pace">
          <button className="over-pace-btn" aria-expanded={showRest} onClick={() => setShowRest((v) => !v)}>
            <span>
              {paced.rest.length} more {paced.rest.length === 1 ? 'thing is' : 'things are'} beyond today’s pace. Fine to leave.
            </span>
            <span aria-hidden="true">{showRest ? '▴' : '▾'}</span>
          </button>
          {showRest && (
            <ul className="task-list">
              {paced.rest.map(({ t, d }) => (
                <TaskRow key={t.id} task={t} due={d} today={today} pieces={pieces.get(t.id)} partialToday={partials.get(t.id)} />
              ))}
            </ul>
          )}
        </section>
      )}
      {now.length === 0 && later.length > 0 && (
        <section className="all-clear">
          <p className="all-clear-title">Nothing for right now.</p>
          <p className="muted">The rest is set aside for later today.</p>
        </section>
      )}
      {later.length > 0 && (
        <section className="later-group">
          <h2 className="section-title">Later today</h2>
          <ul className="task-list">
            {later.map(({ t, d }) => (
              <TaskRow key={t.id} task={t} due={d} today={today} pieces={pieces.get(t.id)} partialToday={partials.get(t.id)} />
            ))}
          </ul>
        </section>
      )}
      {due.length === 0 && (
        <section className={`all-clear ${cleared ? 'is-cleared' : ''}`}>
          {cleared && <p className="all-clear-badge">List cleared!</p>}
          <p className="all-clear-title">{cleared ? 'You did everything due today.' : 'Chores are clear for today.'}</p>
          <p className="muted">Want something fun or meaningful too?</p>
        </section>
      )}

      {settings.nudgeOn && (!work || now.length <= 3 || hour >= 17) && <NudgeCard tasks={tasks} today={today} days={settings.nudgeDays} />}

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
              <TaskRow key={t.id} task={t} due={d} today={today} pieces={pieces.get(t.id)} />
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
