import { useMemo, useState } from 'react'
import { FacePicker } from '../components/RateDay'
import { Sheet } from '../components/ui'
import { FACES, insights, lookback } from '../lib/insights'
import { recipeText } from '../lib/motivation'
import { addDays, weekday } from '../lib/schedule'
import { useMotivation, useReflection, useSettings } from '../lib/store'

const LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
const fmtDay = (k: string, opts: Intl.DateTimeFormatOptions) => new Date(`${k}T12:00:00`).toLocaleDateString(undefined, opts)

/** Weekly look-back: what you actually did, by life area, plus insights. */
export function Lookback(props: { today: string }) {
  const settings = useSettings()
  const data = useReflection()
  const mot = useMotivation(props.today)
  const [weeksBack, setWeeksBack] = useState(0)
  const [rating, setRating] = useState<string | null>(null)
  const end = addDays(props.today, -7 * weeksBack)
  const lb = useMemo(() => (data ? lookback(data, end, settings.recipe, settings.dayStartHour) : null), [data, end, settings.recipe, settings.dayStartHour])
  const ins = useMemo(() => (data ? insights(data, props.today, settings.recipe) : []), [data, props.today, settings.recipe])
  if (!lb || !mot) return null

  const range = `${fmtDay(lb.start, { month: 'short', day: 'numeric' })} – ${fmtDay(lb.end, { month: 'short', day: 'numeric' })}`

  return (
    <div className="lookback">
      <div className="lb-nav">
        <button className="icon-btn" aria-label="Earlier week" onClick={() => setWeeksBack((w) => w + 1)}>
          ‹
        </button>
        <div className="lb-range">
          <b>{weeksBack === 0 ? 'Last 7 days' : weeksBack === 1 ? 'The week before' : `${weeksBack} weeks ago`}</b>
          <span className="muted small">{range}</span>
        </div>
        <button className="icon-btn" aria-label="Later week" disabled={weeksBack === 0} onClick={() => setWeeksBack((w) => Math.max(0, w - 1))}>
          ›
        </button>
      </div>

      <div className="lb-strip">
        {lb.days.map((d) => (
          <button
            key={d.day}
            className={`lb-day ${d.good ? 'is-good' : ''} ${d.day === props.today ? 'is-today' : ''}`}
            onClick={() => d.day <= props.today && setRating(d.day)}
            aria-label={`${fmtDay(d.day, { weekday: 'long' })}: ${d.done} done${d.good ? ', good day' : ''}${d.rating ? `, rated ${d.rating}` : ', not rated'}`}
          >
            <span className="lb-letter">{LETTERS[weekday(d.day)]}</span>
            <span className="lb-face">{d.rating ? FACES[d.rating] : d.day <= props.today ? '＋' : ''}</span>
            <span className="lb-cats">
              {(['chore', 'fun', 'growth'] as const).map((c) => (
                <span key={c} className={`lb-cat cat-${c} ${d.counts[c] ? 'is-on' : ''}`} />
              ))}
            </span>
            <span className="lb-done">{d.done || ''}</span>
          </button>
        ))}
      </div>
      <p className="muted small lb-hint">Dots: chore · fun · growth. Gold days met your recipe ({recipeText(settings.recipe)}). Tap a day to rate it.</p>

      <div className="lb-stats">
        <div>
          <b>{lb.goodDays}</b>
          <span>good {lb.goodDays === 1 ? 'day' : 'days'}</span>
        </div>
        <div>
          <b>{lb.total}</b>
          <span>things done</span>
        </div>
        <div>
          <b>{lb.meaningful}</b>
          <span>fun & growth</span>
        </div>
        <div>
          <b>{lb.avgRating ? FACES[Math.round(lb.avgRating)] : '–'}</b>
          <span>{lb.avgRating ? `avg ${lb.avgRating.toFixed(1)}` : 'no ratings'}</span>
        </div>
      </div>
      {weeksBack === 0 && (
        <p className="lb-streak">
          🔥 {mot.current}-day streak{mot.best > mot.current ? ` · best ${mot.best}` : ''}
        </p>
      )}

      {lb.byArea.length ? (
        <section>
          <h2 className="section-title">What you did</h2>
          <div className="lb-areas">
            {lb.byArea.map((a) => (
              <div key={a.area} className="lb-area">
                <div className="lb-area-head">
                  <span className="lb-area-name">{a.area}</span>
                  <span className="muted small">{a.n}</span>
                </div>
                <ul>
                  {a.items.map((it) => (
                    <li key={it.title} className={`cat-${it.category}`}>
                      <span className="lb-item-dot" />
                      {it.title}
                      {it.n > 1 && <span className="muted"> ×{it.n}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <p className="muted center pad">Nothing logged this week.</p>
      )}

      {(lb.routines.length > 0 || lb.unlocks.length > 0) && (
        <section>
          <h2 className="section-title">Wins</h2>
          <ul className="lb-wins">
            {lb.unlocks.map((u) => (
              <li key={u.at}>
                <span>{u.emoji}</span> Unlocked <b>{u.title}</b>
              </li>
            ))}
            {lb.routines.map((r) => (
              <li key={r.title}>
                <span>⛓</span> Finished <b>{r.title}</b> {r.complete === 1 ? 'once' : `${r.complete} times`}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className="section-title">Insights</h2>
        <p className="muted small week-help">Plain counting over everything you’ve logged. They get sharper the longer you use the app.</p>
        <div className="insights">
          {ins.map((i) => (
            <article key={i.id} className={`insight ${i.waiting ? 'is-waiting' : ''}`}>
              <h3>{i.title}</h3>
              {i.waiting ? (
                <p className="muted small">{i.waiting}</p>
              ) : (
                <ul>
                  {i.lines.map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
              )}
            </article>
          ))}
        </div>
      </section>

      {rating && (
        <Sheet title={`How was ${rating === props.today ? 'today' : fmtDay(rating, { weekday: 'long', month: 'short', day: 'numeric' })}?`} onClose={() => setRating(null)}>
          <FacePicker day={rating} value={data?.ratings.get(rating)} onRated={() => setTimeout(() => setRating(null), 350)} />
        </Sheet>
      )}
    </div>
  )
}
