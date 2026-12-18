import type { MouseEvent } from 'react'
import { celebrateDone } from '../lib/celebrate'
import { completeTask, logNode, type NextLink } from '../lib/store'
import { IconClose } from './Icons'
import { useUI } from './ui'

/** "Next in <routine>": one or more next steps (several = a branch, pick one). */
export function NextLinks(props: { links: NextLink[]; onClose?: () => void; compact?: boolean; title?: string }) {
  const ui = useUI()
  if (!props.links.length) return null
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
      {props.links.map((l) => (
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
