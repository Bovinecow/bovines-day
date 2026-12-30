import { useState, type MouseEvent } from 'react'
import { createPortal } from 'react-dom'
import { celebrateDone, celebrateSome } from '../lib/celebrate'
import { howTo, MIX_WARNING, type HowTo } from '../lib/howto'
import { newId } from '../lib/db'
import { dayKey, diffDays } from '../lib/schedule'
import {
  completeTask,
  finishParts,
  saveTask,
  toggleSub,
  undoCompletion,
  undoParts,
  usePartTimes,
  useSettings,
  useSubDone,
} from '../lib/store'
import { byNeglect, minutesOf, rotates, setsFor, subtasksOf } from '../lib/subtasks'
import type { Task } from '../lib/types'
import { IconCheck } from './Icons'
import { Sheet, useUI } from './ui'

function ago(at: number | undefined, today: string, dayStartHour: number) {
  if (!at) return 'not noted yet'
  const n = diffDays(dayKey(at, dayStartHour), today)
  return n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`
}

/** On a closed row: which part's turn it is. */
export function TurnHint({ task: t, today }: { task: Task; today: string }) {
  const { dayStartHour } = useSettings()
  const last = usePartTimes(t)
  const done = useSubDone(t)
  if (!last) return null
  const next = byNeglect(subtasksOf(t), last).find((s) => !done.has(s.id))
  if (!next) return null
  return (
    <span className="turn-hint">
      Next up: <b>{next.title}</b> · {ago(last.get(next.id), today, dayStartHour)}
    </span>
  )
}

/** Tick parts off as you go. When parts take turns, one is enough for the day. */
export function Checklist(props: { task: Task; today: string; asking: boolean; onDone: () => void }) {
  const t = props.task
  const ui = useUI()
  const { dayStartHour } = useSettings()
  const doneIds = useSubDone(t)
  const last = usePartTimes(t)
  const [guide, setGuide] = useState<HowTo | null>(null)
  const turns = rotates(t)
  if (!last) return null
  const all = subtasksOf(t)
  // Ticked parts keep their place in the order they had before today's ticks.
  const subs = turns
    ? [
        ...byNeglect(
          all.filter((s) => !doneIds.has(s.id)),
          last,
        ),
        ...all.filter((s) => doneIds.has(s.id)),
      ]
    : all

  async function tick(e: MouseEvent<HTMLButtonElement>, id: string, title: string) {
    const btn = e.currentTarget
    if (!doneIds.has(id)) {
      if (all.filter((s) => !doneIds.has(s.id)).length === 1) celebrateDone(btn, t.category)
      else celebrateSome(btn, t.category)
    }
    const r = await toggleSub(t, id)
    if (r === 'all') {
      ui.toast(`All done: ${t.title}`)
      props.onDone()
    } else if (r === 'on') ui.toast(`${title} ✓ (${doneIds.size + 1} of ${all.length})`)
  }
  async function enough(btn: HTMLElement) {
    celebrateDone(btn, t.category)
    const cid = await completeTask(t.id)
    if (cid) ui.toast(`Done: ${t.title}`, () => void undoCompletion(cid))
    props.onDone()
  }
  async function wholeThing(btn: HTMLElement) {
    celebrateDone(btn, t.category)
    const ids = await finishParts(
      t,
      all.filter((s) => !doneIds.has(s.id)).map((s) => s.id),
    )
    ui.toast(`All of it done: ${t.title}`, () => void undoParts(ids))
    props.onDone()
  }

  return (
    <>
      {turns && (
        <p className={`turns-note ${props.asking ? 'is-asking' : ''}`}>
          {props.asking ? 'Which part did you do?' : 'One part is enough for the day. The most neglected is on top.'}
        </p>
      )}
      <ul className="checklist" aria-label={`${t.title} checklist`}>
        {subs.map((s) => {
          const on = doneIds.has(s.id)
          const g = howTo(s.title, t.title)
          return (
            <li key={s.id} className="check-row">
              <button className={`check-item ${on ? 'is-on' : ''}`} aria-pressed={on} onClick={(e) => tick(e, s.id, s.title)}>
                <span className="check-box">
                  <IconCheck />
                </span>
                <span className="check-label">{s.title}</span>
                {!on && <span className="check-ago">{turns || last.has(s.id) ? ago(last.get(s.id), props.today, dayStartHour) : ''}</span>}
              </button>
              {g && (
                <button className="howto-btn" onClick={() => setGuide(g)} aria-label={`How to: ${g.title}`}>
                  How?
                </button>
              )}
            </li>
          )
        })}
      </ul>
      {turns && (
        <div className="turns-actions">
          {doneIds.size > 0 && (
            <button className="btn btn-primary btn-sm" onClick={(e) => void enough(e.currentTarget)}>
              That’s enough for today
            </button>
          )}
          <button className="btn btn-soft btn-sm" onClick={(e) => void wholeThing(e.currentTarget)}>
            {doneIds.size ? 'I did the rest too' : 'I did all of it'}
          </button>
        </div>
      )}
      {guide && <HowToSheet guide={guide} onClose={() => setGuide(null)} />}
    </>
  )
}

export function HowToSheet({ guide: g, onClose }: { guide: HowTo; onClose: () => void }) {
  return createPortal(
    <Sheet title={g.title} onClose={onClose}>
      <p className="muted">
        <b>You need:</b> {g.needs}.
      </p>
      <ol className="howto-steps">
        {g.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      {g.tip && <p className="howto-tip">💡 {g.tip}</p>}
      {/spray|cleaner|disinfect/i.test(g.needs) && <p className="muted small">⚠️ {MIX_WARNING}</p>}
    </Sheet>,
    document.body,
  )
}

/** Pick or type the parts of a task: no blank page. */
export function SplitSheet({ task: t, onClose }: { task: Task; onClose: () => void }) {
  const ui = useUI()
  const sets = setsFor(t.title)
  const existing = subtasksOf(t)
  const [setId, setSetId] = useState(sets[0].id)
  const [picked, setPicked] = useState<string[]>(existing.map((s) => s.title))
  const [own, setOwn] = useState('')
  const [turns, setTurns] = useState(t.rotate ?? t.type === 'recurring')
  const set = sets.find((s) => s.id === setId)!
  const toggle = (p: string) => setPicked((x) => (x.includes(p) ? x.filter((y) => y !== p) : [...x, p]))
  const addOwn = () => {
    const p = own.trim()
    if (p && !picked.includes(p)) setPicked((x) => [...x, p])
    setOwn('')
  }
  const final = own.trim() && !picked.includes(own.trim()) ? [...picked, own.trim()] : picked

  async function save() {
    const ids = new Map(existing.map((s) => [s.title, s.id]))
    await saveTask({ ...t, subtasks: final.map((title) => ({ id: ids.get(title) ?? newId(), title })), rotate: turns })
    ui.toast(`${t.title}: ${final.length} parts`, () => void saveTask(t))
    onClose()
  }

  return createPortal(
    <Sheet
      title={`Split “${t.title}”`}
      onClose={onClose}
      footer={
        <>
          <span className="spacer" />
          <button className="btn btn-primary" disabled={final.length < 2} onClick={save}>
            {final.length < 2 ? 'Pick at least 2 parts' : `Split into ${final.length} parts`}
          </button>
        </>
      }
    >
      <p className="muted small">Tap the parts that fit, or add your own.</p>
      <div className="chips wrap split-sets">
        {sets.map((s) => (
          <button key={s.id} className="chip" aria-pressed={s.id === setId} onClick={() => setSetId(s.id)}>
            {s.label}
          </button>
        ))}
      </div>
      <div className="split-parts">
        {[...new Set([...set.parts, ...picked])].map((p) => (
          <button
            key={p}
            className={`split-part ${picked.includes(p) ? 'is-on' : ''}`}
            aria-pressed={picked.includes(p)}
            onClick={() => toggle(p)}
          >
            <span aria-hidden="true">{picked.includes(p) ? '✓' : '+'}</span> {p}
          </button>
        ))}
      </div>
      <form
        className="inline-form"
        onSubmit={(e) => {
          e.preventDefault()
          addOwn()
        }}
      >
        <input
          className="input"
          value={own}
          onChange={(e) => setOwn(e.target.value)}
          placeholder="Your own part…"
          aria-label="Your own part"
        />
        <button className="btn btn-soft" disabled={!own.trim()}>
          Add
        </button>
      </form>
      {t.type === 'recurring' && (
        <label className="toggle-row">
          <span>
            Parts take turns
            <span className="field-hint">
              {turns && t.schedule?.kind === 'interval' && final.length > 1
                ? `one part is enough each time: about ${minutesOf({ ...t, rotate: true, subtasks: final.map((title) => ({ id: title, title })) })} min, and each part comes around about every ${t.schedule.every * final.length} days`
                : 'one part is enough each time, the most neglected goes first'}
            </span>
          </span>
          <input type="checkbox" className="switch" checked={turns} onChange={(e) => setTurns(e.target.checked)} />
        </label>
      )}
    </Sheet>,
    document.body,
  )
}
