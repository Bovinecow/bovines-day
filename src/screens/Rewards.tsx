import { useState } from 'react'
import { IconPlus } from '../components/Icons'
import { Field, Sheet, useUI } from '../components/ui'
import { isUnlocked, PALETTES, recipeText, UNLOCKS, type Stats } from '../lib/motivation'
import { dayKey } from '../lib/schedule'
import { blankJar, deleteJar, saveJar, saveSettings, useJars, useMotivation, useSettings, useTasks } from '../lib/store'
import type { Category, Jar } from '../lib/types'

const CATS: Category[] = ['chore', 'fun', 'growth']
const EMOJIS = ['🎁', '🎽', '🍜', '🛍️', '🎮', '🎬', '📚', '☕', '🍰', '🌿', '🎧', '✈️', '🛋️', '💆']

export function Rewards(props: { now: number }) {
  const settings = useSettings()
  const today = dayKey(props.now, settings.dayStartHour)
  const m = useMotivation(today)
  const jars = useJars()
  const [editing, setEditing] = useState<{ jar: Jar; isNew: boolean } | null>(null)
  if (!m || !jars) return <div className="screen" />

  const stats: Stats = { best: m.best, goodDays: m.goodDays, totalDone: m.totalDone, jarsUnlocked: m.jarsUnlocked }
  const history = jars
    .flatMap((j) => (j.unlocks ?? []).map((u) => ({ jar: j, at: u.at })))
    .sort((a, b) => b.at - a.at)
    .slice(0, 12)

  return (
    <div className="screen">
      <header className="screen-head">
        <h1>Rewards</h1>
      </header>

      <section className="streak-card">
        <div className="streak-main">
          <span className={`streak-flame ${m.current ? 'is-on' : ''}`}>🔥</span>
          <div>
            <p className="streak-n">
              {m.current} <span>{m.current === 1 ? 'day' : 'days'}</span>
            </p>
            <p className="muted small">good-day streak</p>
          </div>
        </div>
        <div className="streak-stats">
          <span>
            <b>{m.best}</b> best
          </span>
          <span>
            <b>{m.goodDays}</b> good days
          </span>
          <span title="A missed day is covered automatically, once a week">
            🧊 <b>{m.freezesLeftThisWeek}</b> freeze{m.freezesLeftThisWeek === 1 ? '' : 's'} left
          </span>
        </div>
        <p className="muted small streak-recipe">
          A good day = {recipeText(settings.recipe)} on work days, {recipeText(settings.recipeFree)} without work. {m.todayMet ? 'Today counts ✓' : 'Today isn’t over yet.'}
          {m.frozen.length > 0 && ` Saved by a freeze: ${m.frozen.map(shortDay).join(', ')}.`}
        </p>
      </section>

      <h2 className="section-title">Jars</h2>
      <ul className="jar-list">
        {jars.map((j) => (
          <JarCard key={j.id} jar={j} onEdit={() => setEditing({ jar: j, isNew: false })} />
        ))}
      </ul>
      {!jars.length && <p className="muted center pad">No jars yet. Make one for a treat you want.</p>}

      <h2 className="section-title">Unlocks</h2>
      <p className="muted small week-help">New looks you earn by keeping at it. Tap an unlocked one to use it.</p>
      <ul className="unlock-grid">
        {(['slate', 'sunrise'] as const).map((id) => (
          <UnlockTile
            key={id}
            title={PALETTES[id].title}
            need={id === 'slate' ? 'Starter theme' : 'The original look'}
            swatch={PALETTES[id].swatch}
            open
            active={settings.palette === id}
            onUse={() => void saveSettings({ palette: id })}
          />
        ))}
        <UnlockTile
          title="Confetti bursts"
          need="Starter bursts"
          icon="🎉"
          open
          active={settings.burstStyle === 'confetti'}
          onUse={() => void saveSettings({ burstStyle: 'confetti' })}
        />
        {UNLOCKS.map((u) => {
          const open = isUnlocked(u, stats)
          const active = u.kind === 'palette' ? settings.palette === u.value : settings.burstStyle === u.value
          return (
            <UnlockTile
              key={u.id}
              title={u.title}
              need={u.need}
              progress={open ? undefined : [Math.min(stats[u.stat], u.at), u.at]}
              swatch={u.kind === 'palette' ? PALETTES[u.value].swatch : undefined}
              icon={u.kind === 'burst' ? BURST_ICON[u.value] : undefined}
              open={open}
              active={active}
              onUse={() => void saveSettings(u.kind === 'palette' ? { palette: u.value } : { burstStyle: u.value })}
            />
          )
        })}
      </ul>

      {history.length > 0 && (
        <>
          <h2 className="section-title">Unlocked</h2>
          <ul className="unlock-history">
            {history.map((h) => (
              <li key={h.jar.id + h.at}>
                <span className="unlock-history-emoji">{h.jar.emoji}</span>
                <span className="unlock-history-title">{h.jar.title}</span>
                <span className="muted small">{new Date(h.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      <button className="fab" aria-label="New jar" onClick={() => setEditing({ jar: blankJar(jars.length), isNew: true })}>
        <IconPlus />
      </button>

      {editing && <JarEditor key={editing.jar.id} jar={editing.jar} isNew={editing.isNew} onClose={() => setEditing(null)} />}
    </div>
  )
}

const BURST_ICON: Record<string, string> = { stars: '✨', hearts: '💖', rainbow: '🌈' }

const shortDay = (k: string) => new Date(`${k}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short' })

function JarCard({ jar: j, onEdit }: { jar: Jar; onEdit: () => void }) {
  const pct = j.target > 0 ? Math.min(100, (j.progress / j.target) * 100) : 0
  const tasks = useTasks()
  const feedNames = [...j.categories.map((c) => `all ${c}s`), ...j.taskIds.map((id) => tasks?.find((t) => t.id === id)?.title).filter(Boolean)]
  return (
    <li>
      <button className="jar-card" onClick={onEdit}>
        <span className="jar" aria-hidden="true">
          <span className="jar-lid" />
          <span className="jar-body">
            <span className="jar-fill" style={{ height: `${pct}%` }} />
            <span className="jar-emoji">{j.emoji}</span>
          </span>
        </span>
        <span className="jar-text">
          <span className="jar-title">{j.title || 'Untitled jar'}</span>
          <span className="jar-points">
            <b>{j.progress}</b> / {j.target} pts
          </span>
          <span className="muted small">
            +{j.perDone} per {feedNames.length ? feedNames.join(', ') : '(nothing yet: tap to choose)'}
          </span>
          {(j.unlocks?.length ?? 0) > 0 && <span className="jar-times">Unlocked {j.unlocks.length}×</span>}
        </span>
      </button>
    </li>
  )
}

function UnlockTile(props: {
  title: string
  need: string
  open: boolean
  active: boolean
  progress?: [number, number]
  swatch?: string[]
  icon?: string
  onUse: () => void
}) {
  return (
    <li>
      <button
        className={`unlock-tile ${props.open ? 'is-open' : 'is-locked'} ${props.active ? 'is-active' : ''}`}
        disabled={!props.open}
        onClick={props.onUse}
        aria-pressed={props.active}
      >
        <span className="unlock-art">
          {props.swatch ? (
            <span className="unlock-swatch" style={{ background: `linear-gradient(135deg, ${props.swatch[0]} 50%, ${props.swatch[1]} 50%)` }} />
          ) : (
            <span className="unlock-icon">{props.icon}</span>
          )}
          {!props.open && <span className="unlock-lock">🔒</span>}
        </span>
        <span className="unlock-title">{props.title}</span>
        <span className="unlock-need">{props.active ? 'In use' : props.open ? 'Tap to use' : props.need}</span>
        {props.progress && (
          <span className="unlock-progress">
            <span style={{ width: `${(props.progress[0] / props.progress[1]) * 100}%` }} />
          </span>
        )}
      </button>
    </li>
  )
}

function JarEditor(props: { jar: Jar; isNew: boolean; onClose: () => void }) {
  const ui = useUI()
  const tasks = (useTasks() ?? []).filter((t) => !t.parentId).sort((a, b) => a.title.localeCompare(b.title))
  const [j, setJ] = useState<Jar>(props.jar)
  const [confirm, setConfirm] = useState(false)
  const set = <K extends keyof Jar>(k: K, v: Jar[K]) => setJ((cur) => ({ ...cur, [k]: v }))
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])
  const canSave = j.title.trim() && j.target > 0 && j.perDone > 0

  async function save() {
    if (!canSave) return
    await saveJar({ ...j, title: j.title.trim(), progress: Math.min(j.progress, j.target - 1) })
    ui.toast(props.isNew ? 'Jar added' : 'Saved')
    props.onClose()
  }

  return (
    <Sheet
      title={props.isNew ? 'New jar' : 'Edit jar'}
      onClose={props.onClose}
      footer={
        <>
          {!props.isNew &&
            (confirm ? (
              <button
                className="btn btn-danger"
                onClick={async () => {
                  await deleteJar(j.id)
                  props.onClose()
                }}
              >
                Delete jar?
              </button>
            ) : (
              <button className="btn btn-ghost danger-text" onClick={() => setConfirm(true)}>
                Delete
              </button>
            ))}
          <span className="spacer" />
          <button className="btn btn-primary" disabled={!canSave} onClick={save}>
            Save
          </button>
        </>
      }
    >
      <Field label="Treat">
        <input className="input" value={j.title} placeholder="e.g. Takeout night" onChange={(e) => set('title', e.target.value)} autoFocus={props.isNew} />
      </Field>
      <Field label="Icon">
        <div className="chips wrap">
          {EMOJIS.map((e) => (
            <button key={e} className="chip chip-emoji" aria-pressed={j.emoji === e} onClick={() => set('emoji', e)}>
              {e}
            </button>
          ))}
        </div>
      </Field>
      <Field label="Filled by" hint="whole categories, or pick tasks">
        <div className="chips wrap">
          {CATS.map((c) => (
            <button key={c} className={`chip chip-${c}`} aria-selected={j.categories.includes(c)} onClick={() => set('categories', toggle(j.categories, c))}>
              all {c}s
            </button>
          ))}
        </div>
        <div className="chips wrap jar-task-chips">
          {tasks.map((t) => (
            <button key={t.id} className="chip" aria-pressed={j.taskIds.includes(t.id)} onClick={() => set('taskIds', toggle(j.taskIds, t.id))}>
              {t.title}
            </button>
          ))}
        </div>
      </Field>
      <Field label="Points per thing done" hint="half for “did some”; + half for “one more round”">
        <input className="input" type="number" min={1} value={j.perDone} onChange={(e) => set('perDone', Math.max(0, Number(e.target.value)))} />
      </Field>
      <Field label="Points to unlock">
        <input className="input" type="number" min={1} value={j.target} onChange={(e) => set('target', Math.max(0, Number(e.target.value)))} />
      </Field>
      {!props.isNew && (
        <p className="muted small">
          Now at {j.progress} points. Pushing a task to tomorrow takes back {Math.round(j.perDone / 2)} from the jars it feeds.
        </p>
      )}
    </Sheet>
  )
}
