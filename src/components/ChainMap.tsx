import { layout, levelOf, nodeDays, ROMAN, type ChainCtx } from '../lib/chains'
import type { Chain, ChainNode, Task } from '../lib/types'

const COL = 116
const ROW = 112
const PAD_X = 20
const PAD_Y = 30

/** A routine drawn as a skill tree. Lit = done today; glowing = next. */
export function ChainMap(props: {
  chain: Chain
  ctx: ChainCtx
  lit: Set<string>
  next: Set<string>
  tasksById: Map<string, Task>
  onNode: (n: ChainNode) => void
}) {
  const { chain, ctx, lit, next } = props
  const { placed, width, height } = layout(chain)
  const W = Math.max(width * COL + PAD_X * 2, 280)
  const H = height * ROW + PAD_Y * 2 - 20
  const offset = (W - width * COL) / 2
  const pos = new Map(placed.map((p) => [p.node.id, { x: offset + p.x * COL + COL / 2, y: PAD_Y + p.y * ROW + 32 }]))

  return (
    <div className="tree-scroll">
      <div className="tree" style={{ width: W, height: H }}>
        <svg className="tree-edges" width={W} height={H} aria-hidden="true">
          <defs>
            <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="3" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          {placed
            .filter((p) => p.node.parentId)
            .map((p) => {
              const a = pos.get(p.node.parentId!)!
              const b = pos.get(p.node.id)!
              const my = (a.y + b.y) / 2
              const d = `M${a.x},${a.y + 30} C${a.x},${my} ${b.x},${my} ${b.x},${b.y - 30}`
              const cls = lit.has(p.node.id) && lit.has(p.node.parentId!) ? 'edge is-lit' : next.has(p.node.id) ? 'edge is-next' : 'edge'
              return <path key={p.node.id} d={d} className={cls} filter={cls === 'edge is-lit' ? 'url(#glow)' : undefined} />
            })}
        </svg>
        {placed.map(({ node }) => {
          const p = pos.get(node.id)!
          const task = node.taskId ? props.tasksById.get(node.taskId) : undefined
          const lv = levelOf(nodeDays(chain, node, ctx)).level
          const state = lit.has(node.id) ? 'is-lit' : next.has(node.id) ? 'is-next' : 'is-dim'
          return (
            <button
              key={node.id}
              className={`tnode k-${node.kind} ${state} ${task ? `cat-${task.category}` : ''}`}
              style={{ left: p.x, top: p.y }}
              onClick={() => props.onNode(node)}
              aria-label={`${task?.title ?? node.title}${state === 'is-lit' ? ', done today' : state === 'is-next' ? ', next' : ''}${lv ? `, level ${lv}` : ''}`}
            >
              <span className="tnode-shape">
                <span className="tnode-icon" aria-hidden="true">
                  {state === 'is-lit' ? '✓' : node.kind === 'anchor' ? '◆' : node.kind === 'trigger' ? '⚡' : node.kind === 'task' ? '★' : '•'}
                </span>
              </span>
              {lv > 0 && <span className="tnode-level">{ROMAN[lv]}</span>}
              <span className="tnode-label">{task?.title ?? node.title}</span>
              {node.note && <span className="tnode-note">{node.note}</span>}
              {node.energy && <span className="tnode-energy">{node.energy.map((e) => ENERGY_ICON[e]).join(' ')} energy</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}

const ENERGY_ICON = { low: '🪫', okay: '🙂', good: '⚡' } as const
