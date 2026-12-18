import { useState } from 'react'
import { useSettings } from '../lib/store'
import type { Task } from '../lib/types'
import { pickWhy, whysFor } from '../lib/why'
import { dayKey } from '../lib/schedule'

/** One rotating reason. Tap to see another. */
export function WhyLine(props: { task: Task; parent?: Task; big?: boolean; still?: boolean }) {
  const s = useSettings()
  const [offset, setOffset] = useState(0)
  const list = whysFor(props.task, s, props.parent)
  const cycle = list.length > 1 && !props.still
  const why = pickWhy(list, dayKey(Date.now(), s.dayStartHour) + props.task.id, offset)
  if (!why) return null
  return (
    <span
      role={cycle ? 'button' : undefined}
      tabIndex={cycle ? 0 : undefined}
      className={`why ${props.big ? 'why-big' : ''}`}
      title={cycle ? 'Tap for another reason' : undefined}
      onClick={(e) => {
        if (!cycle) return
        e.stopPropagation()
        setOffset((o) => o + 1)
      }}
      onKeyDown={(e) => e.key === 'Enter' && cycle && setOffset((o) => o + 1)}
    >
      <span className="why-mark" aria-hidden="true">
        ♥
      </span>
      <span>{why.text}</span>
    </span>
  )
}
