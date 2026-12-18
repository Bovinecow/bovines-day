import { describe, expect, it } from 'vitest'
import { addChild, chainStatus, layout, levelOf, litSet, moveAmongSiblings, nextAfterNode, nextNodes, removeNode, type ChainCtx } from './chains'
import type { Chain, ChainNode } from './types'

// work → pre → pickup → gym(task) ; gym has a branch: shake → laundry, and shower
const n = (id: string, parentId: string | undefined, order = 0, extra: Partial<ChainNode> = {}): ChainNode => ({
  id, parentId, order, kind: 'step', title: id, ...extra,
})
const chain: Chain = {
  id: 'c', updatedAt: 0, title: 'After work', order: 0, createdAt: 0,
  nodes: [
    n('work', undefined, 0, { kind: 'anchor' }), n('pre', 'work'), n('pickup', 'pre'),
    n('gym', 'pickup', 0, { kind: 'task', taskId: 'seed-gym' }),
    n('shake', 'gym', 0), n('laundry', 'shake'), n('shower', 'gym', 1),
  ],
}
const ctx = (logs: string[], tasks: string[] = []): ChainCtx => ({
  tasksDoneToday: new Set(tasks), logsToday: new Set(logs.map((x) => `c:${x}`)), taskDays: new Map(), nodeDays: new Map(),
})

describe('chains', () => {
  it('not started: the root is next', () => {
    const lit = litSet(chain, ctx([]))
    expect(chainStatus(chain, lit)).toBe('notStarted')
    expect(nextNodes(chain, lit).map((x) => x.id)).toEqual(['work'])
  })
  it('lights task nodes from task completions', () => {
    const lit = litSet(chain, ctx(['work', 'pre', 'pickup'], ['seed-gym']))
    expect(lit.has('gym')).toBe(true)
    expect(chainStatus(chain, lit)).toBe('inProgress')
    expect(nextAfterNode(chain, 'gym', lit).map((x) => x.id)).toEqual(['shake', 'shower']) // a branch
  })
  it('one full path to a leaf completes it', () => {
    const lit = litSet(chain, ctx(['work', 'pre', 'pickup', 'shower'], ['seed-gym']))
    expect(chainStatus(chain, lit)).toBe('complete')
  })
  it('levels grow with days', () => {
    expect(levelOf(0).level).toBe(0)
    expect(levelOf(1).level).toBe(1)
    expect(levelOf(14)).toEqual({ level: 2, next: 15, prev: 5 })
  })
  it('lays out a tidy tree', () => {
    const { placed, width, height } = layout(chain)
    const pos = Object.fromEntries(placed.map((p) => [p.node.id, p]))
    expect(width).toBe(2)
    expect(height).toBe(6)
    expect(pos.gym.x).toBe(0.5) // centred over its two branches
    expect(pos.shower.x).toBe(1)
  })
  it('editing: add, remove (children move up), reorder', () => {
    let nodes = addChild(chain.nodes, 'gym', { id: 'stretch', kind: 'step', title: 'stretch' })
    expect(nodes.find((x) => x.id === 'stretch')?.order).toBe(2)
    nodes = removeNode(nodes, 'shake')
    expect(nodes.find((x) => x.id === 'laundry')?.parentId).toBe('gym')
    nodes = moveAmongSiblings(nodes, 'shower', -1)
    const kids = nodes.filter((x) => x.parentId === 'gym').sort((a, b) => a.order - b.order).map((x) => x.id)
    expect(kids[0]).toBe('shower')
  })
})
