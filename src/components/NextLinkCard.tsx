import { useState, type MouseEvent } from 'react'
import { asksEnergy, fitsEnergy } from '../lib/chains'
import type { Feeling } from '../lib/types'
import { celebrateDone } from '../lib/celebrate'
import { completeTask, logNode, type NextLink } from '../lib/store'
import { IconClose } from './Icons'
import { useUI } from './ui'

/** "Next in <routine>": one or more next steps (several = a branch, pick one). */
export function NextLinks(props: { links: NextLink[]; onClose?: () => void; compact?: boolean; title?: string }) {
  const ui = useUI()
  const [energy, setEnergy] = useState<Feeling | null>(null)
  if (!props.links.length) return null
  // A fork with energy-labelled paths asks first, then shows the path that fits.
  const forks = new Map<string, NextLink[]>()
  for (const l of props.links) forks.set(l.chain.id + ':' + (l.node.parentId ?? ''), [...(forks.get(l.chain.id + ':' + (l.node.parentId ?? '')) ?? []), l])
  const forked = [...forks.values()].filter((g) => asksEnergy(g.map((l) => l.node)))
  const ask = forked.length > 0 && !energy
  const shown = energy
    ? [...forks.values()].flatMap((g) => (asksEnergy(g.map((l) => l.node)) ? fitsEnergy(g.map((l) => ({ ...l, energy: l.node.energy })), energy) : g))
    : props.links.filter((l) => !forked.some((g) => g.includes(l)))
  const chains = new Set(props.links.map((l) => l.chain.id))
  const heading =
    props.title ??
    (chains.size === 1 ? `Next in ${props.links[0].chain.title}${props.links.length > 1 ? ': pick a path' : ''}` : 'Next in your routines')

  async function done(e: MouseEvent, l: NextLink) {
    celebrateDone(e.currentTarget, l.task?.category ?? 'growth')
    if (l.task) await completeTask(l.task.id)
    else await logNode(l.chain.id, l.node.id)
    props.onClose?.()
    ui.afterDone(l.task ? { taskId: l.task.id } : { chainId: l.chain.id, nodeId: l.node.id })
  }
  function start(l: NextLink) {
    props.onClose?.()
    ui.start(l.task ?? { chainId: l.chain.id, nodeId: l.node.id, title: l.node.title, note: l.node.note, chainTitle: l.chain.title })
  }

  return (
    <div className={`nextlink ${props.compact ? 'is-compact' : ''}`}>
      <div className="nextlink-head">
        <span className="nextlink-title">⛓ {heading}</span>
        {props.onClose && (
          <button className="icon-btn nextlink-x" onClick={props.onClose} aria-label="Later">
            <IconClose width={18} height={18} />
          </button>
        )}
      </div>
      {ask && (
        <div className="energy-ask">
          <span className="energy-q">Energy right now?</span>
          <div className="energy-btns">
            {ENERGY.map(([f, face, label]) => (
              <button key={f} className="btn btn-soft btn-sm" onClick={() => setEnergy(f)}>
                {face} {label}
              </button>
            ))}
          </div>
        </div>
      )}
      {energy && forked.length > 0 && (
        <button className="energy-chosen muted small" onClick={() => setEnergy(null)}>
          {ENERGY.find((x) => x[0] === energy)?.[1]} {ENERGY.find((x) => x[0] === energy)?.[2]} energy · change
        </button>
      )}
      {shown.map((l) => (
        <div key={l.chain.id + l.node.id} className={`nextlink-row ${l.task ? `cat-${l.task.category}` : ''}`}>
          <div className="nextlink-text">
            <b>{l.task?.title ?? l.node.title}</b>
            {l.node.note && <span className="muted small"> · {l.node.note}</span>}
            {chains.size > 1 && <span className="muted small"> · {l.chain.title}</span>}
          </div>
          <div className="nextlink-actions">
            {l.node.kind !== 'anchor' && l.node.kind !== 'trigger' && (
              <button className="btn btn-soft btn-sm" onClick={() => start(l)}>
                Start
              </button>
            )}
            <button className="btn btn-primary btn-sm" onClick={(e) => done(e, l)}>
              {l.node.kind === 'anchor' || l.node.kind === 'trigger' ? 'It happened' : 'Done'}
            </button>
          </div>
        </div>
      ))}
    </div>
  )
}

const ENERGY: [Feeling, string, string][] = [
  ['low', '🪫', 'Low'],
  ['okay', '🙂', 'Okay'],
  ['good', '⚡', 'Good'],
]
