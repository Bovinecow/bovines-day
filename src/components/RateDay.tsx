import { celebrateSome } from '../lib/celebrate'
import { FACE_LABEL, FACES } from '../lib/insights'
import { rateDay } from '../lib/store'

/** Five faces, one tap. Tapping the chosen face again clears it. */
export function FacePicker(props: { day: string; value?: number; onRated?: (score: number | null) => void }) {
  return (
    <div className="faces" role="radiogroup" aria-label="How was the day?">
      {[1, 2, 3, 4, 5].map((s) => (
        <button
          key={s}
          role="radio"
          aria-checked={props.value === s}
          aria-label={FACE_LABEL[s]}
          className={`face ${props.value === s ? 'is-on' : ''} ${props.value && props.value !== s ? 'is-other' : ''}`}
          onClick={async (e) => {
            const next = props.value === s ? null : s
            if (next) celebrateSome(e.currentTarget, 'fun')
            await rateDay(props.day, next)
            props.onRated?.(next)
          }}
        >
          <span className="face-emoji">{FACES[s]}</span>
          <span className="face-label">{FACE_LABEL[s]}</span>
        </button>
      ))}
    </div>
  )
}
