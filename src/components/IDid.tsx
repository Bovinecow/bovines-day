import { useRef, useState } from 'react'
import { celebrateDone } from '../lib/celebrate'
import { parseQuick } from '../lib/quickadd'
import { completeTask, deleteTask, saveTask, undoCompletion, useSettings, useTasks } from '../lib/store'
import type { Category, Task } from '../lib/types'
import { bestMatches } from '../lib/voice'
import { quickTask } from './QuickAdd'
import { useUI } from './ui'

const CATS: { c: Category; label: string; emoji: string }[] = [
  { c: 'chore', label: 'Chore', emoji: '🧹' },
  { c: 'fun', label: 'Fun', emoji: '🎈' },
  { c: 'growth', label: 'Growth', emoji: '🌱' },
]

/** Note something you already did: tick off a match, or make it a new idea and tick that. */
export function IDid(props: { today: string }) {
  const ui = useUI()
  const settings = useSettings()
  const tasks = useTasks() ?? []
  const [cat, setCat] = useState<Category | null>(null)
  const [text, setText] = useState('')
  const input = useRef<HTMLInputElement>(null)

  // Things in this category you could mean: open tasks and ideas (not finished one-offs or pieces).
  const pool = tasks.filter((t) => t.category === cat && !t.completedAt && !t.parentId)
  const query = text.trim()
  const { matches, sure } = query
    ? bestMatches(
        query,
        pool.map((t) => ({ item: t, name: t.title })),
        4,
      )
    : {
        matches: [...pool]
          .sort((a, b) => (b.lastDone ?? 0) - (a.lastDone ?? 0))
          .slice(0, 4)
          .map((t) => ({ item: t, name: t.title })),
        sure: false,
      }
  const exact = matches.find((m) => m.name.toLowerCase() === query.toLowerCase())

  function close() {
    setCat(null)
    setText('')
  }

  async function log(t: Task, made: boolean, el?: HTMLElement | null) {
    celebrateDone(el ?? null, t.category)
    const cid = await completeTask(t.id, { logged: true })
    close()
    if (!cid) return
    ui.toast(made ? `New ${t.category} noted: ${t.title} ✓` : `Noted: ${t.title} ✓`, () => {
      void undoCompletion(cid)
      if (made) void deleteTask(t.id)
    })
    ui.afterDone({ taskId: t.id })
  }

  async function addNew(el?: HTMLElement | null) {
    if (!query || !cat) return
    const p = parseQuick(query, props.today, settings.areas)
    const t = quickTask({ ...p, title: p.title || query, category: cat, someday: true, day: undefined }, settings.areas)
    await saveTask(t)
    await log(t, true, el)
  }

  return (
    <section className={`idid ${cat ? `is-open cat-${cat}` : ''}`} aria-label="I did something">
      <div className="idid-row">
        <span className="idid-label">I did…</span>
        {CATS.map(({ c, label, emoji }) => (
          <button
            key={c}
            className={`idid-cat cat-${c} ${cat === c ? 'is-on' : ''}`}
            aria-pressed={cat === c}
            onClick={() => {
              if (cat === c) return close()
              setCat(c)
              setTimeout(() => input.current?.focus(), 0)
            }}
          >
            <span aria-hidden="true">{emoji}</span> {label}
          </button>
        ))}
      </div>
      {cat && (
        <form
          className="idid-form"
          onSubmit={(e) => {
            e.preventDefault()
            const el = input.current
            const hit = exact ?? (sure ? matches[0] : undefined)
            void (hit ? log(hit.item, false, el) : addNew(el))
          }}
        >
          <input
            ref={input}
            className="quickadd-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={`What ${cat === 'chore' ? 'chore' : cat === 'fun' ? 'fun thing' : 'growth thing'} did you do?`}
            aria-label="What did you do?"
            enterKeyHint="done"
            autoComplete="off"
          />
          <ul className="idid-matches">
            {matches.map(({ item, name }) => (
              <li key={item.id}>
                <button type="button" className="idid-match" onClick={(e) => void log(item, false, e.currentTarget)}>
                  <span className="idid-tick">✓</span> {name}
                </button>
              </li>
            ))}
            {query && !exact && (
              <li>
                <button type="button" className="idid-match is-new" onClick={(e) => void addNew(e.currentTarget)}>
                  <span className="idid-tick">+</span> New: “{parseQuick(query, props.today, settings.areas).title || query}”
                </button>
              </li>
            )}
          </ul>
          {!query && !matches.length && <p className="muted small">Type it and press Enter: it’s saved as a new idea and ticked off.</p>}
        </form>
      )}
    </section>
  )
}
