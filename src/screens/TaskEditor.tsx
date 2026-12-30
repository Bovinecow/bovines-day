import { useState } from 'react'
import { Field, Segmented, Sheet, useUI } from '../components/ui'
import { WEEKDAY_LETTERS } from '../lib/schedule'
import { deleteTask, saveTask, useSettings } from '../lib/store'
import { rotates, subtasksOf } from '../lib/subtasks'
import { newId } from '../lib/db'
import { taskWhys } from '../lib/why'
import type { Category, CompletionMode, DayPref, Friction, Task, TaskType } from '../lib/types'

const MINUTE_CHIPS = [2, 5, 10, 15, 30, 60]
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] // Monday first

export function TaskEditor(props: { task: Task; isNew: boolean; onClose: () => void }) {
  const [t, setT] = useState<Task>(props.task)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [whyText, setWhyText] = useState(() => taskWhys(props.task).join('\n'))
  const [subText, setSubText] = useState(() => subtasksOf(props.task).map((s) => s.title).join('\n'))
  const settings = useSettings()
  const ui = useUI()
  const set = <K extends keyof Task>(k: K, v: Task[K]) => setT((cur) => ({ ...cur, [k]: v }))

  const areas = Array.from(new Set([...settings.areas, t.area].filter(Boolean)))
  const sched = t.schedule ?? { kind: 'interval' as const, every: 1 }
  const canSave = t.title.trim().length > 0 && (t.type !== 'recurring' || sched.kind !== 'days' || sched.days.length > 0)

  async function save() {
    if (!canSave) return
    const whys = whyText.split('\n').map((x) => x.trim()).filter(Boolean)
    const clean: Task = { ...t, title: t.title.trim(), firstStep: t.firstStep.trim(), whys }
    const oldSubs = subtasksOf(props.task)
    if (subText !== oldSubs.map((s) => s.title).join('\n')) {
      // Keep ids for parts that stayed, so today's ticks survive an edit.
      const byTitle = new Map(oldSubs.map((s) => [s.title, s.id]))
      clean.subtasks = subText
        .split('\n')
        .map((x) => x.trim())
        .filter(Boolean)
        .map((title) => ({ id: byTitle.get(title) ?? newId(), title }))
    }
    if (clean.type !== 'recurring') delete clean.schedule
    else clean.schedule = sched
    if (clean.projectTarget != null && clean.projectTarget <= 0) {
      delete clean.projectTarget
      delete clean.projectDone
    }
    await saveTask(clean)
    ui.toast(props.isNew ? 'Task added' : 'Saved')
    props.onClose()
  }

  async function remove() {
    await deleteTask(t.id)
    ui.toast(`Deleted: ${t.title}`)
    props.onClose()
  }

  return (
    <Sheet
      title={props.isNew ? 'New task' : 'Edit task'}
      onClose={props.onClose}
      footer={
        <>
          {!props.isNew &&
            (confirmDelete ? (
              <button className="btn btn-danger" onClick={remove}>
                Really delete?
              </button>
            ) : (
              <button className="btn btn-ghost danger-text" onClick={() => setConfirmDelete(true)}>
                Delete
              </button>
            ))}
          <span className="spacer" />
          <button className="btn btn-primary" onClick={save} disabled={!canSave}>
            {props.isNew ? 'Add task' : 'Save'}
          </button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <input
          className="input input-title"
          placeholder="What is it?"
          value={t.title}
          autoFocus={props.isNew}
          onChange={(e) => set('title', e.target.value)}
          aria-label="Title"
        />

        <Field label="Tiny first step" hint="a physical action, ~10 seconds">
          <input
            className="input"
            placeholder="e.g. grab the trash bag"
            value={t.firstStep}
            onChange={(e) => set('firstStep', e.target.value)}
          />
        </Field>

        <Field label="Why it matters" hint="one reason per line; they rotate with the life area's">
          <textarea
            className="input"
            rows={2}
            placeholder="e.g. so the cat stays happy"
            value={whyText}
            onChange={(e) => setWhyText(e.target.value)}
          />
        </Field>

        <Field label="Parts (checklist)" hint="one per line; tick them off as you go">
          <textarea
            className="input"
            rows={Math.min(6, Math.max(2, subText.split('\n').length))}
            placeholder={'e.g. Kitchen\nBedroom\nLiving room'}
            value={subText}
            onChange={(e) => setSubText(e.target.value)}
          />
        </Field>

        {t.type === 'recurring' && subText.split('\n').filter((x) => x.trim()).length > 1 && (
          <label className="toggle-row">
            <span>
              Parts take turns
              <span className="field-hint">one part is enough each time, and the most neglected goes first</span>
            </span>
            <input type="checkbox" className="switch" checked={t.rotate ?? rotates(props.task)} onChange={(e) => set('rotate', e.target.checked)} />
          </label>
        )}

        <Field label="Category">
          <Segmented<Category>
            ariaLabel="Category"
            value={t.category}
            onChange={(v) => set('category', v)}
            options={[
              { value: 'chore', label: 'Chore', className: 'c-chore' },
              { value: 'fun', label: 'Fun', className: 'c-fun' },
              { value: 'growth', label: 'Growth', className: 'c-growth' },
            ]}
          />
        </Field>

        <Field label="Life area">
          <div className="chips wrap">
            {areas.map((a) => (
              <button type="button" key={a} className="chip" aria-pressed={t.area === a} onClick={() => set('area', a)}>
                {a}
              </button>
            ))}
          </div>
        </Field>

        <Field label="How often">
          <Segmented<TaskType>
            ariaLabel="How often"
            value={t.type}
            onChange={(v) => {
              set('type', v)
              if (v === 'recurring' && !t.schedule) set('schedule', { kind: 'interval', every: 1 })
            }}
            options={[
              { value: 'recurring', label: 'Repeats' },
              { value: 'one_time', label: 'Once' },
              { value: 'someday', label: 'Someday' },
            ]}
          />
        </Field>

        {t.type === 'recurring' && (
          <div className="sub-panel">
            <Segmented<'interval' | 'days'>
              ariaLabel="Schedule type"
              value={sched.kind}
              onChange={(k) => set('schedule', k === 'interval' ? { kind: 'interval', every: 1 } : { kind: 'days', days: [] })}
              options={[
                { value: 'interval', label: 'Every few days' },
                { value: 'days', label: 'On set weekdays' },
              ]}
            />
            {sched.kind === 'interval' ? (
              <div className="stepper-row">
                <span>Every</span>
                <Stepper value={sched.every} min={1} max={90} onChange={(n) => set('schedule', { kind: 'interval', every: n })} />
                <span>{sched.every === 1 ? 'day' : 'days'} after it’s done</span>
              </div>
            ) : (
              <div className="weekdays" role="group" aria-label="Days of the week">
                {WEEK_ORDER.map((d) => {
                  const on = sched.days.includes(d)
                  return (
                    <button
                      type="button"
                      key={d}
                      className="weekday"
                      aria-pressed={on}
                      aria-label={['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d]}
                      onClick={() =>
                        set('schedule', { kind: 'days', days: on ? sched.days.filter((x) => x !== d) : [...sched.days, d] })
                      }
                    >
                      {WEEKDAY_LETTERS[d]}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {t.type !== 'someday' && (
          <Field label="Best on">
            <Segmented<DayPref>
              ariaLabel="Day preference"
              value={t.dayPref}
              onChange={(v) => set('dayPref', v)}
              options={[
                { value: 'any', label: 'Any day' },
                { value: 'weekdays', label: 'Work days' },
                { value: 'weekends', label: 'No-work days' },
              ]}
            />
          </Field>
        )}

        <Field label="Honest time" hint={`${t.minutes} min`}>
          <div className="chips wrap">
            {MINUTE_CHIPS.map((m) => (
              <button type="button" key={m} className="chip" aria-pressed={t.minutes === m} onClick={() => set('minutes', m)}>
                {m < 60 ? `${m}m` : `${m / 60}h`}
              </button>
            ))}
            <input
              className="input input-num"
              type="number"
              inputMode="numeric"
              min={1}
              value={t.minutes}
              onChange={(e) => set('minutes', Math.max(1, Number(e.target.value) || 1))}
              aria-label="Minutes"
            />
          </div>
        </Field>

        <Field label="How hard to start?">
          <Segmented<Friction>
            ariaLabel="Friction"
            value={t.friction}
            onChange={(v) => set('friction', v)}
            options={[
              { value: 'easy', label: 'Easy', className: 'f-easy' },
              { value: 'meh', label: 'Meh', className: 'f-meh' },
              { value: 'dread', label: 'Dread', className: 'f-dread' },
            ]}
          />
        </Field>

        <Field label="Finishing">
          <Segmented<CompletionMode>
            ariaLabel="Completion mode"
            value={t.completionMode}
            onChange={(v) => set('completionMode', v)}
            options={[
              { value: 'all_or_nothing', label: 'All or nothing' },
              { value: 'partial_ok', label: 'Partial counts' },
            ]}
          />
        </Field>

        {t.completionMode === 'partial_ok' && (
          <Field label="Big project?" hint="optional count, e.g. 30 boxes">
            <div className="stepper-row">
              <Stepper
                value={t.projectDone ?? 0}
                min={0}
                max={t.projectTarget ?? 0}
                onChange={(n) => set('projectDone', n)}
              />
              <span>of</span>
              <Stepper value={t.projectTarget ?? 0} min={0} max={9999} onChange={(n) => set('projectTarget', n)} />
            </div>
          </Field>
        )}
        <button type="submit" hidden />
      </form>
    </Sheet>
  )
}

function Stepper(props: { value: number; min: number; max: number; onChange: (n: number) => void }) {
  const clamp = (n: number) => Math.min(props.max, Math.max(props.min, n))
  return (
    <span className="stepper">
      <button type="button" onClick={() => props.onChange(clamp(props.value - 1))} aria-label="Less">
        −
      </button>
      <input
        type="number"
        inputMode="numeric"
        value={props.value}
        onChange={(e) => props.onChange(clamp(Number(e.target.value) || 0))}
      />
      <button type="button" onClick={() => props.onChange(clamp(props.value + 1))} aria-label="More">
        +
      </button>
    </span>
  )
}
