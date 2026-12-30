import { useEffect, useState } from 'react'
import { Field, Segmented, Sheet } from '../components/ui'
import { newId } from '../lib/db'
import { saveSettings, useSettings, useTasks } from '../lib/store'
import { sendLoginEmail, signOut, syncNow, useSyncState, verifyCode } from '../lib/sync'
import type { Barrier, Settings as SettingsT, ThemeMode } from '../lib/types'
import { areaWhys } from '../lib/why'

// Android Chrome fires this when the app can be installed.
type InstallEvent = Event & { prompt: () => Promise<void> }
let deferredInstall: InstallEvent | null = null
const installListeners = new Set<() => void>()
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  deferredInstall = e as InstallEvent
  installListeners.forEach((l) => l())
})

function hourLabel(h: number) {
  return new Date(2000, 0, 1, h).toLocaleTimeString(undefined, { hour: 'numeric' })
}

export function Settings() {
  const s = useSettings()
  const [newArea, setNewArea] = useState('')
  const [canInstall, setCanInstall] = useState(!!deferredInstall)
  useEffect(() => {
    const l = () => setCanInstall(!!deferredInstall)
    installListeners.add(l)
    return () => void installListeners.delete(l)
  }, [])
  const standalone = window.matchMedia('(display-mode: standalone)').matches

  return (
    <div className="screen">
      <header className="screen-head">
        <h1>Settings</h1>
      </header>

      <section className="card">
        <h2 className="card-title">Sync</h2>
        <Account />
      </section>

      {!standalone && (
        <section className="card">
          <h2 className="card-title">Install</h2>
          {canInstall ? (
            <button
              className="btn btn-primary"
              onClick={async () => {
                await deferredInstall?.prompt()
                deferredInstall = null
                setCanInstall(false)
              }}
            >
              Add to home screen
            </button>
          ) : (
            <p className="muted">
              In Chrome on Android: open the ⋮ menu and tap <b>Add to Home screen</b> (or <b>Install app</b>).
            </p>
          )}
        </section>
      )}

      <section className="card">
        <h2 className="card-title">Appearance</h2>
        <Field label="Theme">
          <Segmented<ThemeMode>
            ariaLabel="Theme"
            value={s.theme}
            onChange={(v) => saveSettings({ theme: v })}
            options={[
              { value: 'system', label: 'System' },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
          />
        </Field>
        {s.theme === 'system' && (
          <label className="toggle-row">
            <span>
              Dark in the evening
              <span className="field-hint">from {hourLabel(s.eveningDarkHour)}</span>
            </span>
            <input
              type="checkbox"
              className="switch"
              checked={s.eveningDark}
              onChange={(e) => saveSettings({ eveningDark: e.target.checked })}
            />
          </label>
        )}
        {s.theme === 'system' && s.eveningDark && (
          <Field label="Evening starts at">
            <select className="input" value={s.eveningDarkHour} onChange={(e) => saveSettings({ eveningDarkHour: Number(e.target.value) })}>
              {Array.from({ length: 24 }, (_, h) => (
                <option key={h} value={h}>
                  {hourLabel(h)}
                </option>
              ))}
            </select>
          </Field>
        )}
      </section>

      <section className="card">
        <h2 className="card-title">Getting started</h2>
        <NumberRow
          label="Start Mode timer"
          unit="min"
          value={s.timerMinutes}
          min={1}
          max={30}
          onChange={(v) => saveSettings({ timerMinutes: v })}
        />
        <NumberRow
          label="“Nah” re-rolls before “What’s in the way?”"
          value={s.rerollLimit}
          min={1}
          max={10}
          onChange={(v) => saveSettings({ rerollLimit: v })}
        />
        <NumberRow
          label="Pushes before a task must shrink"
          value={s.pushLimit}
          min={1}
          max={10}
          onChange={(v) => saveSettings({ pushLimit: v })}
        />
      </section>

      <section className="card">
        <h2 className="card-title">Work days</h2>
        <p className="muted small">
          Days you have work. Weekends never count. Mark a holiday or day off with the switch on Today, or ahead of time in Week.
        </p>
        <div className="weekdays" role="group" aria-label="Usual work days">
          {[1, 2, 3, 4, 5].map((d) => (
            <button
              key={d}
              type="button"
              className="weekday"
              aria-pressed={s.workDays.includes(d)}
              onClick={() =>
                saveSettings({ workDays: s.workDays.includes(d) ? s.workDays.filter((x) => x !== d) : [...s.workDays, d].sort() })
              }
            >
              {['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'][d]}
            </button>
          ))}
        </div>
      </section>

      <section className="card">
        <h2 className="card-title">A good day</h2>
        <p className="muted small">What a day needs to count toward your streak. “Did some” counts; “Not needed” doesn’t.</p>
        <p className="recipe-label">On work days</p>
        {(['chore', 'fun', 'growth'] as const).map((c) => (
          <NumberRow
            key={c}
            label={c[0].toUpperCase() + c.slice(1)}
            value={s.recipe[c]}
            min={0}
            max={5}
            onChange={(v) => saveSettings({ recipe: { ...s.recipe, [c]: v } })}
          />
        ))}
        <p className="recipe-label">On days without work</p>
        {(['chore', 'fun', 'growth'] as const).map((c) => (
          <NumberRow
            key={'f' + c}
            label={c[0].toUpperCase() + c.slice(1)}
            value={s.recipeFree[c]}
            min={0}
            max={5}
            onChange={(v) => saveSettings({ recipeFree: { ...s.recipeFree, [c]: v } })}
          />
        ))}
        <NumberRow
          label="Streak freezes per week"
          value={s.freezesPerWeek}
          min={0}
          max={3}
          onChange={(v) => saveSettings({ freezesPerWeek: v })}
        />
      </section>

      <section className="card">
        <h2 className="card-title">Why it matters</h2>
        <AreaWhys s={s} />
      </section>

      <section className="card">
        <h2 className="card-title">What’s in the way?</h2>
        <Barriers list={s.barriers} />
      </section>

      <section className="card">
        <h2 className="card-title">Looking back</h2>
        <label className="toggle-row first">
          <span>
            Ask “How was today?” in the evening
            <span className="field-hint">one tap, skippable; powers the insights</span>
          </span>
          <input type="checkbox" className="switch" checked={s.ratingOn} onChange={(e) => saveSettings({ ratingOn: e.target.checked })} />
        </label>
        {s.ratingOn && (
          <Field label="Ask from">
            <select className="input" value={s.ratingHour} onChange={(e) => saveSettings({ ratingHour: Number(e.target.value) })}>
              {Array.from({ length: 8 }, (_, i) => 16 + i).map((h) => (
                <option key={h} value={h}>
                  {hourLabel(h)}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Week in review on">
          <select className="input" value={s.lookbackDay} onChange={(e) => saveSettings({ lookbackDay: Number(e.target.value) })}>
            {['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((d, i) => (
              <option key={d} value={i}>
                {d}
              </option>
            ))}
          </select>
        </Field>
      </section>

      <section className="card">
        <h2 className="card-title">Someday ideas</h2>
        <label className="toggle-row first">
          <span>
            Remind me of fun & growth ideas I haven’t done in a while
            <span className="field-hint">one card on Today at most, and a spot in the picks</span>
          </span>
          <input type="checkbox" className="switch" checked={s.nudgeOn} onChange={(e) => saveSettings({ nudgeOn: e.target.checked })} />
        </label>
        {s.nudgeOn && (
          <NumberRow label="After" unit="days" value={s.nudgeDays} min={2} max={60} onChange={(v) => saveSettings({ nudgeDays: v })} />
        )}
      </section>

      <section className="card">
        <h2 className="card-title">Today’s pace</h2>
        <label className="toggle-row first">
          <span>
            Fit my list to my energy
            <span className="field-hint">pick Low, Okay or Good on Today; the rest folds away</span>
          </span>
          <input type="checkbox" className="switch" checked={s.paceOn} onChange={(e) => saveSettings({ paceOn: e.target.checked })} />
        </label>
        {s.paceOn &&
          (['low', 'okay', 'good'] as const).map((e) => (
            <NumberRow
              key={e}
              label={`${{ low: '🪫 Low', okay: '🙂 Okay', good: '⚡ Good' }[e]} day`}
              unit="min"
              value={s.paceMinutes[e]}
              min={5}
              max={480}
              onChange={(v) => saveSettings({ paceMinutes: { ...s.paceMinutes, [e]: v } })}
            />
          ))}
      </section>

      <section className="card">
        <h2 className="card-title">Auto chains</h2>
        <label className="toggle-row first">
          <span>
            Make chains from things I often do together
            <span className="field-hint">you’ll see a message with Undo; delete one in Chains and it won’t come back</span>
          </span>
          <input
            type="checkbox"
            className="switch"
            checked={s.autoChainOn}
            onChange={(e) => saveSettings({ autoChainOn: e.target.checked })}
          />
        </label>
        {s.autoChainOn && (
          <>
            <label className="toggle-row">
              <span>
                Same day is enough
                <span className="field-hint">any gap counts, as long as the order is the same</span>
              </span>
              <input
                type="checkbox"
                className="switch"
                checked={s.autoChainSameDay}
                onChange={(e) => saveSettings({ autoChainSameDay: e.target.checked })}
              />
            </label>
            {!s.autoChainSameDay && (
              <NumberRow
                label="Back to back: within"
                unit="min"
                value={s.autoChainGap}
                min={5}
                max={120}
                onChange={(v) => saveSettings({ autoChainGap: v })}
              />
            )}
            <NumberRow
              label="On at least"
              unit="days (in 2 weeks)"
              value={s.autoChainDays}
              min={2}
              max={10}
              onChange={(v) => saveSettings({ autoChainDays: v })}
            />
          </>
        )}
      </section>

      <section className="card">
        <h2 className="card-title">Feel</h2>
        <label className="toggle-row first">
          <span>
            Sounds when you finish things
            <span className="field-hint">vibration is always on</span>
          </span>
          <input type="checkbox" className="switch" checked={s.sound} onChange={(e) => saveSettings({ sound: e.target.checked })} />
        </label>
      </section>

      <section className="card">
        <h2 className="card-title">Your day</h2>
        <Field label="A new day starts at" hint="late nights count as the day before">
          <select className="input" value={s.dayStartHour} onChange={(e) => saveSettings({ dayStartHour: Number(e.target.value) })}>
            {Array.from({ length: 9 }, (_, h) => (
              <option key={h} value={h}>
                {hourLabel(h)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Life areas">
          <div className="chips wrap">
            {s.areas.map((a) => (
              <span key={a} className="chip chip-removable">
                {a}
                <button aria-label={`Remove ${a}`} onClick={() => saveSettings({ areas: s.areas.filter((x) => x !== a) })}>
                  ×
                </button>
              </span>
            ))}
          </div>
          <form
            className="inline-form"
            onSubmit={(e) => {
              e.preventDefault()
              const v = newArea.trim().toLowerCase()
              if (v && !s.areas.includes(v)) saveSettings({ areas: [...s.areas, v] })
              setNewArea('')
            }}
          >
            <input className="input" placeholder="Add an area…" value={newArea} onChange={(e) => setNewArea(e.target.value)} />
            <button className="btn btn-soft" disabled={!newArea.trim()}>
              Add
            </button>
          </form>
        </Field>
      </section>

      <p className="muted center small pad">Bovine’s Day · Phase 6</p>
    </div>
  )
}

function Account() {
  const { status, error, email } = useSyncState()
  const [addr, setAddr] = useState('')
  const [sent, setSent] = useState(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  if (status === 'off') {
    return (
      <p className="muted">
        Sync isn’t connected yet. Everything is saved on this device, and works offline. Once Supabase is set up, you can sign in here to
        sync your phone and computer.
      </p>
    )
  }

  if (status !== 'signedOut') {
    const label = { idle: 'Synced', syncing: 'Syncing…', offline: 'Offline: changes will sync later', error: 'Sync problem' }[status]
    return (
      <div className="stack">
        <p>
          Signed in as <b>{email}</b>
        </p>
        <p className={status === 'error' ? 'danger-text' : 'muted'}>
          {label}
          {status === 'error' && error ? `: ${error}` : ''}
        </p>
        <div className="row">
          <button className="btn btn-soft" onClick={() => void syncNow()}>
            Sync now
          </button>
          <button className="btn btn-ghost" onClick={() => void signOut()}>
            Sign out
          </button>
        </div>
      </div>
    )
  }

  async function run(fn: () => Promise<void>) {
    setBusy(true)
    setMsg('')
    try {
      await fn()
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  if (!sent) {
    return (
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          void run(async () => {
            await sendLoginEmail(addr.trim())
            setSent(true)
          })
        }}
      >
        <p className="muted">Sign in to sync between your phone and computer. We’ll email you a link (no password).</p>
        <input
          className="input"
          type="email"
          required
          placeholder="you@example.com"
          value={addr}
          onChange={(e) => setAddr(e.target.value)}
          autoComplete="email"
        />
        <button className="btn btn-primary" disabled={busy || !addr.includes('@')}>
          {busy ? 'Sending…' : 'Email me a sign-in link'}
        </button>
        {msg && <p className="danger-text">{msg}</p>}
      </form>
    )
  }

  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        void run(() => verifyCode(addr.trim(), code.trim()))
      }}
    >
      <p>
        Check <b>{addr}</b>. Tap the link in the email <i>on this device</i>, or type the code from the email here:
      </p>
      <input
        className="input input-code"
        inputMode="numeric"
        autoComplete="one-time-code"
        placeholder="123456"
        value={code}
        onChange={(e) => setCode(e.target.value)}
      />
      <div className="row">
        <button className="btn btn-primary" disabled={busy || code.trim().length < 6}>
          Sign in
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => setSent(false)}>
          Use a different email
        </button>
      </div>
      {msg && <p className="danger-text">{msg}</p>}
    </form>
  )
}

function NumberRow(props: { label: string; unit?: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  const set = (v: number) => props.onChange(Math.min(props.max, Math.max(props.min, v)))
  return (
    <div className="num-row">
      <span>{props.label}</span>
      <span className="stepper">
        <button type="button" onClick={() => set(props.value - 1)} aria-label={`Less: ${props.label}`}>
          −
        </button>
        <span className="stepper-val">
          {props.value}
          {props.unit ? ` ${props.unit}` : ''}
        </span>
        <button type="button" onClick={() => set(props.value + 1)} aria-label={`More: ${props.label}`}>
          +
        </button>
      </span>
    </div>
  )
}

function Barriers({ list }: { list: Barrier[] }) {
  const [editing, setEditing] = useState<Barrier | null>(null)
  const save = (b: Barrier) => {
    const exists = list.some((x) => x.id === b.id)
    void saveSettings({ barriers: exists ? list.map((x) => (x.id === b.id ? b : x)) : [...list, b] })
    setEditing(null)
  }
  const remove = (id: string) => {
    void saveSettings({ barriers: list.filter((x) => x.id !== id) })
    setEditing(null)
  }
  return (
    <>
      <ul className="barrier-list">
        {list.map((b) => (
          <li key={b.id}>
            <button onClick={() => setEditing(b)}>
              <b>{b.label}</b>
              <span className="muted small">{b.fix}</span>
            </button>
          </li>
        ))}
      </ul>
      <button className="btn btn-soft" onClick={() => setEditing({ id: newId(), label: '', fix: '', timers: [] })}>
        Add a barrier
      </button>
      {editing && (
        <BarrierEditor
          barrier={editing}
          isNew={!list.some((x) => x.id === editing.id)}
          onSave={save}
          onDelete={remove}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}

function BarrierEditor(props: {
  barrier: Barrier
  isNew: boolean
  onSave: (b: Barrier) => void
  onDelete: (id: string) => void
  onClose: () => void
}) {
  const [b, setB] = useState(props.barrier)
  const [timers, setTimers] = useState(props.barrier.timers.join(', '))
  const tasks = useTasks()
  const parsed = timers
    .split(/[,\s]+/)
    .map(Number)
    .filter((n) => n > 0 && n < 600)
  return (
    <Sheet
      title={props.isNew ? 'New barrier' : 'Edit barrier'}
      onClose={props.onClose}
      footer={
        <>
          {!props.isNew && (
            <button className="btn btn-ghost danger-text" onClick={() => props.onDelete(b.id)}>
              Delete
            </button>
          )}
          <span className="spacer" />
          <button
            className="btn btn-primary"
            disabled={!b.label.trim()}
            onClick={() => props.onSave({ ...b, label: b.label.trim(), timers: parsed })}
          >
            Save
          </button>
        </>
      }
    >
      <Field label="What’s in the way">
        <input className="input" value={b.label} placeholder="e.g. Too cold" onChange={(e) => setB({ ...b, label: e.target.value })} />
      </Field>
      <Field label="The fix">
        <textarea
          className="input"
          rows={3}
          value={b.fix}
          placeholder="e.g. Put on a hoodie first."
          onChange={(e) => setB({ ...b, fix: e.target.value })}
        />
      </Field>
      <Field label="Timer buttons" hint="minutes, comma-separated">
        <input
          className="input"
          inputMode="numeric"
          value={timers}
          placeholder="e.g. 10 or 20, 90"
          onChange={(e) => setTimers(e.target.value)}
        />
      </Field>
      <Field label="Also offer">
        <select
          className="input"
          value={b.action === 'smallest' ? 'smallest' : b.action === 'task' ? `task:${b.taskId}` : ''}
          onChange={(e) => {
            const v = e.target.value
            if (v === 'smallest') setB({ ...b, action: 'smallest', taskId: undefined })
            else if (v.startsWith('task:')) setB({ ...b, action: 'task', taskId: v.slice(5) })
            else setB({ ...b, action: undefined, taskId: undefined })
          }}
        >
          <option value="">Nothing else</option>
          <option value="smallest">The single smallest thing</option>
          {(tasks ?? [])
            .filter((t) => !t.parentId)
            .sort((a, z) => a.title.localeCompare(z.title))
            .map((t) => (
              <option key={t.id} value={`task:${t.id}`}>
                Start a task: {t.title}
              </option>
            ))}
        </select>
      </Field>
    </Sheet>
  )
}

function AreaWhys({ s }: { s: SettingsT }) {
  const [area, setArea] = useState(s.areas[0] ?? 'home')
  const [text, setText] = useState(() => areaWhys(area, s).join('\n'))
  const [saved, setSaved] = useState(false)
  function choose(a: string) {
    setArea(a)
    setText(areaWhys(a, s).join('\n'))
    setSaved(false)
  }
  function save() {
    const list = text
      .split('\n')
      .map((x) => x.trim())
      .filter(Boolean)
    void saveSettings({ areaWhys: { ...(s.areaWhys ?? {}), [area]: list } })
    setSaved(true)
  }
  return (
    <>
      <p className="muted small">
        Reasons for each life area. They rotate on every task in that area, mixed with the task’s own reasons. Starter ones are suggestions:
        replace anything that doesn’t ring true.
      </p>
      <div className="chips wrap why-areas">
        {s.areas.map((a) => (
          <button key={a} className="chip" aria-pressed={a === area} onClick={() => choose(a)}>
            {a}
          </button>
        ))}
      </div>
      <textarea
        className="input"
        rows={4}
        value={text}
        placeholder={`Why does ${area} matter to you? One reason per line.`}
        onChange={(e) => {
          setText(e.target.value)
          setSaved(false)
        }}
      />
      <div className="row why-save">
        <button className="btn btn-soft" onClick={save}>
          {saved ? 'Saved' : `Save ${area} reasons`}
        </button>
      </div>
    </>
  )
}
