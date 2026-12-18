import { useState } from 'react'
import { Sheet, useUI } from '../components/ui'
import { deleteTask, shrinkTask } from '../lib/store'
import type { Task } from '../lib/types'

/** Pushed too many times: break it into smaller pieces (do the first now), or let it go. */
export function ShrinkSheet(props: { task: Task; onClose: () => void; onStartPiece: (t: Task) => void }) {
  const t = props.task
  const ui = useUI()
  const [pieces, setPieces] = useState<string[]>([
    `Stand up and walk to it (${t.title.toLowerCase()})`,
    t.firstStep || `Do ${t.title.toLowerCase()} for 2 minutes`,
    `Finish ${t.title.toLowerCase()}`,
  ])
  const [confirmDelete, setConfirmDelete] = useState(false)

  async function shrink() {
    const made = await shrinkTask(t.id, pieces)
    props.onClose()
    if (made[0]) props.onStartPiece(made[0])
  }

  return (
    <Sheet
      title="Shrink it"
      onClose={props.onClose}
      footer={
        <>
          {confirmDelete ? (
            <button
              className="btn btn-danger"
              onClick={async () => {
                await deleteTask(t.id)
                ui.toast(`Let go: ${t.title}`)
                props.onClose()
              }}
            >
              Really delete?
            </button>
          ) : (
            <button className="btn btn-ghost danger-text" onClick={() => setConfirmDelete(true)}>
              Let it go (delete)
            </button>
          )}
          <span className="spacer" />
          <button className="btn btn-primary" onClick={shrink} disabled={!pieces.some((p) => p.trim())}>
            Shrink & start
          </button>
        </>
      }
    >
      <p className="muted">
        <b>{t.title}</b> has been pushed {t.pushCount}×. It can’t be pushed again, but it can get smaller. Break it into pieces, the first one tiny.
        You’ll do that one now.
      </p>
      <ol className="pieces-edit">
        {pieces.map((p, i) => (
          <li key={i}>
            <input
              className="input"
              value={p}
              onChange={(e) => setPieces((ps) => ps.map((x, j) => (j === i ? e.target.value : x)))}
              aria-label={`Piece ${i + 1}`}
            />
            {pieces.length > 1 && (
              <button className="icon-btn" aria-label={`Remove piece ${i + 1}`} onClick={() => setPieces((ps) => ps.filter((_, j) => j !== i))}>
                ×
              </button>
            )}
          </li>
        ))}
      </ol>
      <button className="btn btn-soft" onClick={() => setPieces((ps) => [...ps, ''])}>
        Add a piece
      </button>
    </Sheet>
  )
}
