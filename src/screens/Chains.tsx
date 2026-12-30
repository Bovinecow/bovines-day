import { useMemo, useState, type MouseEvent } from 'react'
import { ChainMap } from '../components/ChainMap'
import { IconClose, IconPlus } from '../components/Icons'
import { Field, Segmented, Sheet, useUI, type StartTarget } from '../components/ui'
import { celebrateCleared, celebrateDone } from '../lib/celebrate'
import {
  addChild,
  chainOn,
  chainStatus,
  childrenOf,
  levelOf,
  litSet,
  moveAmongSiblings,
  nextNodes,
  nodeDays,
  removeNode,
  ROMAN,
  type ChainCtx,
} from '../lib/chains'
import { newId } from '../lib/db'
import { dayKey, isWorkDay } from '../lib/schedule'
import {
  completeTask,
  deleteChain,
  logNode,
  saveChain,
  uncompleteTask,
  unlogNode,
  useChainCtx,
  useChains,
  useSettings,
  useTasks,
} from '../lib/store'
import type { Chain, ChainNode, DayType, NodeKind, Task } from '../lib/types'

const KIND_LABEL: Record<NodeKind, string> = { anchor: 'Anchor', trigger: 'Trigger', step: 'Step', task: 'Task' }
const KIND_HELP: Record<NodeKind, string> = {
  anchor: 'Something you already do reliably (coffee, finishing work).',
  trigger: 'A moment or mess that kicks things off (after cooking).',
  step: 'A small action that isn’t a task on its own.',
  task: 'One of your tasks: doing it here counts everywhere.',
}

export function Chains(props: { now: number }) {
  const settings = useSettings()
  const today = dayKey(props.now, settings.dayStartHour)
  const chains = useChains()
  const tasks = useTasks()
  const ctx = useChainCtx(today)
  const tasksById = useMemo(() => new Map((tasks ?? []).map((t) => [t.id, t])), [tasks])
  const [openId, setOpenId] = useState<string | null>(null)
  const [editing, setEditing] = useState<Chain | null>(null)

  if (!chains || !ctx || !tasks) return <div className="screen" />
  const open = chains.find((c) => c.id === openId)

  return (
    <div className="screen">
      {open ? (
        <ChainView chain={open} ctx={ctx} tasksById={tasksById} onBack={() => setOpenId(null)} onEdit={() => setEditing(open)} />
      ) : (
        <>
          <header className="screen-head">
            <h1>Chains</h1>
          </header>
          <p className="muted small week-help">
            Routines as skill trees. Finish one step and the next lights up. Steps level up the more days you do them.
          </p>
          <ul className="chain-list">
            {[...chains]
              .sort((a, b) => Number(chainOn(b, today, isWorkDay)) - Number(chainOn(a, today, isWorkDay)))
              .map((c) => (
                <ChainCard
                  key={c.id}
                  chain={c}
                  ctx={ctx}
                  tasksById={tasksById}
                  today={chainOn(c, today, isWorkDay)}
                  onOpen={() => setOpenId(c.id)}
                />
              ))}
          </ul>
          <button
            className="fab"
            aria-label="New chain"
            onClick={() => setEditing({ id: newId(), updatedAt: 0, title: '', nodes: [], order: chains.length, createdAt: Date.now() })}
          >
            <IconPlus />
          </button>
        </>
      )}
      {editing && (
        <ChainEditor
          key={editing.id}
          chain={editing}
          tasks={tasks}
          isNew={!chains.some((c) => c.id === editing.id)}
          onClose={() => setEditing(null)}
          onSaved={(id) => {
            setEditing(null)
            setOpenId(id)
          }}
          onDeleted={() => {
            setEditing(null)
            setOpenId(null)
          }}
        />
      )}
    </div>
  )
}

function ChainCard(props: { chain: Chain; ctx: ChainCtx; tasksById: Map<string, Task>; today: boolean; onOpen: () => void }) {
  const { chain, ctx } = props
  const lit = litSet(chain, ctx)
  const status = chainStatus(chain, lit)
  const next = nextNodes(chain, lit)[0]
  const label = (n: ChainNode) => (n.taskId ? props.tasksById.get(n.taskId)?.title : undefined) ?? n.title
  const totalLevels = chain.nodes.reduce((s, n) => s + levelOf(nodeDays(chain, n, ctx)).level, 0)
  return (
    <li>
      <button className={`chain-card is-${status} ${props.today ? '' : 'is-off'}`} onClick={props.onOpen}>
        <div className="chain-card-top">
          <span className="chain-card-title">{chain.title || 'Untitled chain'}</span>
          {chain.auto && (
            <span className="chain-auto" title="Made automatically from things you often do together">
              ✨ Auto
            </span>
          )}
          {chain.when && chain.when !== 'any' && (
            <span className="chain-when">{chain.when === 'work' ? '💼 Work days' : '🌿 No-work days'}</span>
          )}
          <span className="chain-badge">
            {!props.today
              ? 'Not today'
              : status === 'complete'
                ? 'Done today ✓'
                : status === 'inProgress'
                  ? `${lit.size} of ${chain.nodes.length}`
                  : 'Not started'}
          </span>
        </div>
        <div className="chain-dots" aria-hidden="true">
          {chain.nodes.map((n) => (
            <span key={n.id} className={`chain-dot k-${n.kind} ${lit.has(n.id) ? 'is-lit' : ''}`} />
          ))}
        </div>
        <div className="chain-card-bottom">
          {next && status !== 'complete' ? (
            <span>
              {status === 'notStarted' ? 'Starts with' : 'Next'}: <b>{label(next)}</b>
            </span>
          ) : (
            <span>Routine complete. Nice.</span>
          )}
          {totalLevels > 0 && <span className="chain-levels">★ {totalLevels}</span>}
        </div>
      </button>
    </li>
  )
}

function ChainView(props: { chain: Chain; ctx: ChainCtx; tasksById: Map<string, Task>; onBack: () => void; onEdit: () => void }) {
  const { chain, ctx } = props
  const ui = useUI()
  const lit = litSet(chain, ctx)
  const next = new Set(nextNodes(chain, lit).map((n) => n.id))
  const [node, setNode] = useState<ChainNode | null>(null)
  const status = chainStatus(chain, lit)

  return (
    <>
      <header className="chain-view-head">
        <button className="btn btn-ghost" onClick={props.onBack}>
          ‹ Chains
        </button>
        <button className="btn btn-soft" onClick={props.onEdit}>
          Edit
        </button>
      </header>
      <h1 className="chain-view-title">{chain.title || 'Untitled chain'}</h1>
      <p className="muted small">
        {status === 'complete'
          ? 'Complete today ✓'
          : status === 'inProgress'
            ? `${lit.size} of ${chain.nodes.length} done today`
            : 'Tap the first node when it happens.'}
      </p>
      {chain.nodes.length ? (
        <ChainMap chain={chain} ctx={ctx} lit={lit} next={next} tasksById={props.tasksById} onNode={setNode} />
      ) : (
        <p className="muted center pad">No steps yet. Tap Edit to add some.</p>
      )}
      <div className="tree-legend muted small">
        <span>◆ anchor</span>
        <span>⚡ trigger</span>
        <span>★ task</span>
        <span>• step</span>
      </div>
      {node && (
        <NodeSheet
          chain={chain}
          node={node}
          ctx={ctx}
          lit={lit.has(node.id)}
          litAll={lit}
          task={node.taskId ? props.tasksById.get(node.taskId) : undefined}
          onClose={() => setNode(null)}
          onStart={(t) => {
            setNode(null)
            ui.start(t)
          }}
        />
      )}
    </>
  )
}

function NodeSheet(props: {
  chain: Chain
  node: ChainNode
  ctx: ChainCtx
  lit: boolean
  litAll: Set<string>
  task?: Task
  onClose: () => void
  onStart: (t: StartTarget) => void
}) {
  const { chain, node, task } = props
  const ui = useUI()
  const days = nodeDays(chain, node, props.ctx)
  const lv = levelOf(days)
  const title = task?.title ?? node.title

  async function done(e: MouseEvent) {
    const btn = e.currentTarget
    celebrateDone(btn, task?.category ?? 'growth')
    if (task) await completeTask(task.id)
    else await logNode(chain.id, node.id)
    props.onClose()
    // Whole routine done? Big moment.
    const byId = new Map(chain.nodes.map((x) => [x.id, x]))
    let anc = node.parentId ? byId.get(node.parentId) : undefined
    let pathLit = true
    while (anc) {
      if (!props.litAll.has(anc.id)) pathLit = false
      anc = anc.parentId ? byId.get(anc.parentId) : undefined
    }
    if (!childrenOf(chain, node.id).length && pathLit) {
      celebrateCleared()
      ui.toast(`Routine complete: ${chain.title}`)
    } else ui.afterDone(task ? { taskId: task.id } : { chainId: chain.id, nodeId: node.id })
  }
  async function undo() {
    if (task) await uncompleteTask(task.id)
    await unlogNode(chain.id, node.id)
    props.onClose()
  }

  return (
    <Sheet title={title} onClose={props.onClose}>
      <p className="node-kind">
        {KIND_LABEL[node.kind]}
        {node.note ? ` · ${node.note}` : ''}
      </p>
      <div className="node-level">
        <span className="node-level-badge">{lv.level ? `Level ${ROMAN[lv.level]}` : 'Level 0'}</span>
        <span className="muted small">
          {days} {days === 1 ? 'day' : 'days'}
          {lv.next ? ` · ${lv.next - days} more to level ${ROMAN[lv.level + 1]}` : ' · max level'}
        </span>
      </div>
      <div className="progress node-progress">
        <div className="progress-fill" style={{ width: `${lv.next ? ((days - lv.prev) / (lv.next - lv.prev)) * 100 : 100}%` }} />
      </div>
      {task?.firstStep && !props.lit && <p className="first-step node-step">First step: {task.firstStep}</p>}
      <div className="task-actions">
        {props.lit ? (
          <button className="btn btn-soft" onClick={undo}>
            Undo today
          </button>
        ) : (
          <>
            <button className="btn btn-primary" onClick={done}>
              {node.kind === 'anchor' || node.kind === 'trigger' ? 'It happened' : 'Done'}
            </button>
            {(task || node.kind === 'step') && (
              <button
                className="btn btn-soft"
                onClick={() =>
                  props.onStart(task ?? { chainId: chain.id, nodeId: node.id, title: node.title, note: node.note, chainTitle: chain.title })
                }
              >
                Start (timer)
              </button>
            )}
          </>
        )}
      </div>
    </Sheet>
  )
}

// ---------- Editor: an outline of the tree ----------

function ChainEditor(props: {
  chain: Chain
  tasks: Task[]
  isNew: boolean
  onClose: () => void
  onSaved: (id: string) => void
  onDeleted: () => void
}) {
  const [title, setTitle] = useState(props.chain.title)
  const [nodes, setNodes] = useState<ChainNode[]>(props.chain.nodes)
  const [editNode, setEditNode] = useState<{ node: ChainNode; parentId?: string; isNew: boolean } | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const tasksById = new Map(props.tasks.map((t) => [t.id, t]))
  const [when, setWhen] = useState<DayType>(props.chain.when ?? 'any')
  const chain: Chain = { ...props.chain, title, nodes, when }

  const rows: { node: ChainNode; depth: number; branch: boolean }[] = []
  const walk = (parentId: string | undefined, depth: number) => {
    const kids = childrenOf(chain, parentId)
    for (const k of kids) {
      rows.push({ node: k, depth, branch: kids.length > 1 })
      walk(k.id, depth + 1)
    }
  }
  walk(undefined, 0)

  const newNode = (): ChainNode => ({ id: newId(), kind: 'step', title: '', order: 0 })

  async function save() {
    await saveChain({ ...chain, title: title.trim() || 'Untitled chain' })
    props.onSaved(chain.id)
  }

  return (
    <div className="focus" role="dialog" aria-modal="true" aria-label="Edit chain">
      <div className="focus-top">
        <span className="focus-chip">{props.isNew ? 'New chain' : 'Edit chain'}</span>
        <button className="icon-btn" onClick={props.onClose} aria-label="Close">
          <IconClose />
        </button>
      </div>
      <div className="editor-body">
        <input
          className="input input-title"
          placeholder="Chain name, e.g. After work"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <Field label="Runs on">
          <Segmented<DayType>
            ariaLabel="Runs on"
            value={when}
            onChange={setWhen}
            options={[
              { value: 'any', label: 'Any day' },
              { value: 'work', label: 'Work days' },
              { value: 'free', label: 'No-work days' },
            ]}
          />
        </Field>
        <p className="muted small">
          Each step leads to the ones indented under it. Add two steps under the same one to make a branch; give each path an energy level
          and the app will ask “Energy right now?” at the fork.
        </p>
        <ul className="outline">
          {rows.map(({ node, depth, branch }) => (
            <li key={node.id} style={{ paddingLeft: depth * 18 }} className={branch ? 'is-branch' : ''}>
              <button className={`outline-node k-${node.kind}`} onClick={() => setEditNode({ node, isNew: false })}>
                <span className="outline-kind">
                  {node.kind === 'anchor' ? '◆' : node.kind === 'trigger' ? '⚡' : node.kind === 'task' ? '★' : '•'}
                </span>
                <span className="outline-title">
                  {(node.taskId ? tasksById.get(node.taskId)?.title : undefined) ?? (node.title || 'Untitled')}
                  {node.note && <span className="muted small"> · {node.note}</span>}
                  {node.energy && <span className="muted small"> · {node.energy.join('/')} energy</span>}
                </span>
              </button>
              <button
                className="icon-btn outline-add"
                aria-label="Add a step after this"
                onClick={() => setEditNode({ node: newNode(), parentId: node.id, isNew: true })}
              >
                <IconPlus width={18} height={18} />
              </button>
            </li>
          ))}
        </ul>
        {!rows.length && (
          <button
            className="btn btn-primary"
            onClick={() => setEditNode({ node: { ...newNode(), kind: 'anchor' }, parentId: undefined, isNew: true })}
          >
            Add the first step
          </button>
        )}
      </div>
      <div className="editor-foot">
        {!props.isNew &&
          (confirmDelete ? (
            <button
              className="btn btn-danger"
              onClick={async () => {
                await deleteChain(chain.id)
                props.onDeleted()
              }}
            >
              Really delete?
            </button>
          ) : (
            <button className="btn btn-ghost danger-text" onClick={() => setConfirmDelete(true)}>
              Delete chain
            </button>
          ))}
        <span className="spacer" />
        <button className="btn btn-primary" onClick={save} disabled={!nodes.length && !title.trim()}>
          Save
        </button>
      </div>

      {editNode && (
        <NodeEditor
          node={editNode.node}
          isNew={editNode.isNew}
          tasks={props.tasks}
          canMove={!editNode.isNew}
          onClose={() => setEditNode(null)}
          onSave={(n) => {
            setNodes((ns) => (editNode.isNew ? addChild(ns, editNode.parentId, n) : ns.map((x) => (x.id === n.id ? { ...x, ...n } : x))))
            setEditNode(null)
          }}
          onDelete={() => {
            setNodes((ns) => removeNode(ns, editNode.node.id))
            setEditNode(null)
          }}
          onMove={(dir) => setNodes((ns) => moveAmongSiblings(ns, editNode.node.id, dir))}
        />
      )}
    </div>
  )
}

function NodeEditor(props: {
  node: ChainNode
  isNew: boolean
  tasks: Task[]
  canMove: boolean
  onClose: () => void
  onSave: (n: ChainNode) => void
  onDelete: () => void
  onMove: (dir: -1 | 1) => void
}) {
  const [n, setN] = useState(props.node)
  const valid = n.kind === 'task' ? !!n.taskId : n.title.trim().length > 0
  const tasks = props.tasks.filter((t) => !t.parentId).sort((a, b) => a.title.localeCompare(b.title))
  return (
    <Sheet
      title={props.isNew ? 'Add a step' : 'Edit step'}
      onClose={props.onClose}
      footer={
        <>
          {!props.isNew && (
            <button className="btn btn-ghost danger-text" onClick={props.onDelete}>
              Remove
            </button>
          )}
          {props.canMove && (
            <>
              <button className="icon-btn" aria-label="Move up among siblings" onClick={() => props.onMove(-1)}>
                ↑
              </button>
              <button className="icon-btn" aria-label="Move down among siblings" onClick={() => props.onMove(1)}>
                ↓
              </button>
            </>
          )}
          <span className="spacer" />
          <button
            className="btn btn-primary"
            disabled={!valid}
            onClick={() => {
              const task = props.tasks.find((t) => t.id === n.taskId)
              props.onSave({
                ...n,
                title: n.kind === 'task' ? (task?.title ?? n.title) : n.title.trim(),
                note: n.note?.trim() || undefined,
              })
            }}
          >
            {props.isNew ? 'Add' : 'Done'}
          </button>
        </>
      }
    >
      <Field label="Kind">
        <Segmented<NodeKind>
          ariaLabel="Kind"
          value={n.kind}
          onChange={(k) => setN({ ...n, kind: k, taskId: k === 'task' ? n.taskId : undefined })}
          options={[
            { value: 'anchor', label: '◆ Anchor' },
            { value: 'trigger', label: '⚡ Trigger' },
            { value: 'step', label: '• Step' },
            { value: 'task', label: '★ Task' },
          ]}
        />
      </Field>
      <p className="muted small">{KIND_HELP[n.kind]}</p>
      {n.kind === 'task' ? (
        <Field label="Which task">
          <select className="input" value={n.taskId ?? ''} onChange={(e) => setN({ ...n, taskId: e.target.value || undefined })}>
            <option value="">Choose a task…</option>
            {tasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        </Field>
      ) : (
        <Field label="What happens">
          <input
            className="input"
            autoFocus={props.isNew}
            value={n.title}
            placeholder="e.g. Take pre-workout"
            onChange={(e) => setN({ ...n, title: e.target.value })}
          />
        </Field>
      )}
      <Field label="Note" hint="optional, e.g. while waiting for it to kick in">
        <input className="input" value={n.note ?? ''} onChange={(e) => setN({ ...n, note: e.target.value })} />
      </Field>
      <Field label="At a fork, take this path when energy is" hint="leave all off for any energy">
        <div className="chips wrap">
          {(
            [
              ['low', '🪫 Low'],
              ['okay', '🙂 Okay'],
              ['good', '⚡ Good'],
            ] as const
          ).map(([f, label]) => {
            const on = !!n.energy?.includes(f)
            return (
              <button
                key={f}
                type="button"
                className="chip"
                aria-pressed={on}
                onClick={() => {
                  const next = on ? (n.energy ?? []).filter((x) => x !== f) : [...(n.energy ?? []), f]
                  setN({ ...n, energy: next.length ? next : undefined })
                }}
              >
                {label}
              </button>
            )
          })}
        </div>
      </Field>
    </Sheet>
  )
}
