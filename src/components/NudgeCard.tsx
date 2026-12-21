import { useLiveQuery } from 'dexie-react-hooks'
import { celebrateDone } from '../lib/celebrate'
import { getMeta, setMeta } from '../lib/db'
import { daysSince, staleIdeas } from '../lib/picker'
import { completeTask, undoCompletion } from '../lib/store'
import type { Task } from '../lib/types'
import { useUI } from './ui'

/** At most one gentle "haven't done this in a while" card. "Not today" hides it until tomorrow. */
export function NudgeCard(props: { tasks: Task[]; today: string; days: number }) {
  const ui = useUI()
  const key = `nudgeSkip:${props.today}`
  const skipped = useLiveQuery(async () => (await getMeta<string[]>(key)) ?? [], [key])
  if (!skipped) return null
  const t = staleIdeas(props.tasks, props.today, props.days).find((x) => !skipped.includes(x.id))
  if (!t) return null
  const n = daysSince(t, props.today)
  const line = t.lastDone ? `It’s been ${n} days since “${t.title}”.` : `You haven’t tried “${t.title}” yet.`
  return (
    <section className={`nudge cat-${t.category}`}>
      <span className="nudge-emoji" aria-hidden="true">
        {t.category === 'fun' ? '🎈' : '🌱'}
      </span>
      <div className="nudge-body">
        <p className="nudge-text">{line} Today?</p>
        {t.firstStep && <p className="muted small">First step: {t.firstStep}</p>}
        <div className="nudge-actions">
          <button className="btn btn-primary btn-sm" onClick={() => ui.start(t)}>
            Start
          </button>
          <button
            className="btn btn-soft btn-sm"
            onClick={async (e) => {
              celebrateDone(e.currentTarget, t.category)
              const cid = await completeTask(t.id)
              if (cid) ui.toast(`Done: ${t.title}`, () => void undoCompletion(cid))
            }}
          >
            Did it
          </button>
          <button className="btn btn-ghost btn-sm" onClick={() => void setMeta(key, [...skipped, t.id])}>
            Not today
          </button>
        </div>
      </div>
    </section>
  )
}
