import { useRef, useState } from 'react'
import { parseQuick } from '../lib/quickadd'
import { relativeDay } from '../lib/schedule'
import { blankTask, saveTask, useSettings } from '../lib/store'
import { IconPlus } from './Icons'
import { useUI } from './ui'

/** Type it and press Enter. Words like "tomorrow", "someday", "fun", "15m" set details. */
export function QuickAdd(props: { today: string }) {
  const settings = useSettings()
  const ui = useUI()
  const [text, setText] = useState('')
  const [ignore, setIgnore] = useState<Set<string>>(new Set())
  const input = useRef<HTMLInputElement>(null)
  const p = parseQuick(text, props.today, settings.areas, ignore)

  async function add() {
    if (!p.title) return
    const t = {
      ...blankTask(),
      title: p.title,
      type: p.someday ? ('someday' as const) : ('one_time' as const),
      schedule: undefined,
      category: p.category ?? 'chore',
      area: p.area ?? (p.category === 'fun' ? 'self-care' : p.category === 'growth' ? 'learning' : 'home'),
      minutes: p.minutes ?? 10,
      friction: p.friction ?? 'meh',
      snoozeUntil: p.day,
    }
    if (!settings.areas.includes(t.area)) t.area = settings.areas[0] ?? 'home'
    await saveTask(t)
    const when = p.someday ? 'someday' : p.day ? relativeDay(p.day, props.today) : 'today'
    ui.toast(`Added: ${t.title} (${when})`, undefined, { label: 'Details', run: () => ui.editTask(t) })
    setText('')
    setIgnore(new Set())
    input.current?.focus()
  }

  return (
    <form
      className={`quickadd ${text ? 'has-text' : ''}`}
      onSubmit={(e) => {
        e.preventDefault()
        void add()
      }}
    >
      <div className="quickadd-row">
        <input
          ref={input}
          className="quickadd-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Add a to-do…"
          aria-label="Add a to-do"
          enterKeyHint="done"
          autoComplete="off"
        />
        <button className="quickadd-btn" type="submit" disabled={!p.title} aria-label="Add">
          <IconPlus />
        </button>
      </div>
      {text ? (
        p.tags.length > 0 || ignore.size > 0 ? (
          <div className="quickadd-tags">
            {p.tags.map((t) => (
              <button
                key={t.id}
                type="button"
                className="quickadd-tag"
                title="Tap to keep this word in the title instead"
                onClick={() => setIgnore(new Set([...ignore, t.id]))}
              >
                {t.label} <span aria-hidden="true">×</span>
              </button>
            ))}
            {[...ignore]
              .filter((w) => text.toLowerCase().includes(w))
              .map((w) => (
                <button
                  key={'i' + w}
                  type="button"
                  className="quickadd-tag is-off"
                  onClick={() => setIgnore(new Set([...ignore].filter((x) => x !== w)))}
                >
                  “{w}” in title
                </button>
              ))}
          </div>
        ) : (
          <p className="quickadd-hint">Try “tomorrow”, “friday”, “someday”, “fun”, “growth”, “15m”, “#friends”.</p>
        )
      ) : null}
    </form>
  )
}
