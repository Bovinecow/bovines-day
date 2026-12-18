import { useEffect } from 'react'
import { celebrateUnlock } from '../lib/celebrate'

export interface UnlockMoment {
  key: string
  art: string // emoji, or a CSS background for a theme swatch
  swatch?: boolean
  title: string
  sub: string
  cta?: { label: string; run: () => void }
}

/** The big "Unlocked!" moment for a filled jar or a new theme. */
export function Unlocked(props: { moment: UnlockMoment; onClose: () => void }) {
  const m = props.moment
  useEffect(() => {
    const t = setTimeout(celebrateUnlock, 120)
    return () => clearTimeout(t)
  }, [m.key])
  return (
    <div className="unlocked" role="dialog" aria-modal="true" aria-label={`Unlocked: ${m.title}`} onClick={props.onClose}>
      <div className="unlocked-rays" aria-hidden="true" />
      <div className="unlocked-card" onClick={(e) => e.stopPropagation()}>
        <p className="unlocked-kicker">Unlocked!</p>
        {m.swatch ? <span className="unlocked-swatch" style={{ background: m.art }} /> : <span className="unlocked-art">{m.art}</span>}
        <p className="unlocked-title">{m.title}</p>
        <p className="unlocked-sub">{m.sub}</p>
        {m.cta && (
          <button
            className="btn btn-primary btn-lg"
            onClick={() => {
              m.cta?.run()
              props.onClose()
            }}
          >
            {m.cta.label}
          </button>
        )}
        <button className={`btn ${m.cta ? 'btn-ghost' : 'btn-primary btn-lg'}`} onClick={props.onClose}>
          {m.cta ? 'Later' : 'Yes!'}
        </button>
      </div>
    </div>
  )
}
