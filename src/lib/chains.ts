import type { Chain, ChainNode, Feeling } from './types'

// Chains (routines) as skill trees. Pure logic here; storage lives in store.ts.
// A node is "lit" when done today. Next = unlit nodes whose parent is lit (or
// unlit roots). Branches: a node with several children; you pick a path.

export interface ChainCtx {
  /** task ids fully done today */
  tasksDoneToday: Set<string>
  /** `${chainId}:${nodeId}` logged today */
  logsToday: Set<string>
  /** task id → distinct days done (all time) */
  taskDays: Map<string, number>
  /** `${chainId}:${nodeId}` → distinct days logged (all time) */
  nodeDays: Map<string, number>
}

export const nodeKey = (chainId: string, nodeId: string) => `${chainId}:${nodeId}`

export function childrenOf(chain: Chain, parentId: string | undefined): ChainNode[] {
  return chain.nodes.filter((n) => (n.parentId ?? undefined) === parentId).sort((a, b) => a.order - b.order)
}

export function isLit(chain: Chain, n: ChainNode, ctx: ChainCtx): boolean {
  if (ctx.logsToday.has(nodeKey(chain.id, n.id))) return true
  return n.kind === 'task' && !!n.taskId && ctx.tasksDoneToday.has(n.taskId)
}

export function litSet(chain: Chain, ctx: ChainCtx): Set<string> {
  return new Set(chain.nodes.filter((n) => isLit(chain, n, ctx)).map((n) => n.id))
}

/** Unlit nodes you can do next: children of lit nodes, or unlit roots. */
export function nextNodes(chain: Chain, lit: Set<string>): ChainNode[] {
  return chain.nodes
    .filter((n) => !lit.has(n.id) && (!n.parentId || lit.has(n.parentId)))
    .sort((a, b) => depth(chain, b) - depth(chain, a) || a.order - b.order)
}

export function depth(chain: Chain, n: ChainNode): number {
  let d = 0
  let cur: ChainNode | undefined = n
  const byId = new Map(chain.nodes.map((x) => [x.id, x]))
  while (cur?.parentId && d < 100) {
    cur = byId.get(cur.parentId)
    d++
  }
  return d
}

/** A full path from a root to a leaf is lit. */
export function isComplete(chain: Chain, lit: Set<string>): boolean {
  const byId = new Map(chain.nodes.map((x) => [x.id, x]))
  const leaves = chain.nodes.filter((n) => !chain.nodes.some((c) => c.parentId === n.id))
  return leaves.some((leaf) => {
    let cur: ChainNode | undefined = leaf
    while (cur) {
      if (!lit.has(cur.id)) return false
      cur = cur.parentId ? byId.get(cur.parentId) : undefined
    }
    return true
  })
}

export type ChainStatus = 'notStarted' | 'inProgress' | 'complete'
export function chainStatus(chain: Chain, lit: Set<string>): ChainStatus {
  if (!lit.size) return 'notStarted'
  if (isComplete(chain, lit)) return 'complete'
  return nextNodes(chain, lit).length ? 'inProgress' : 'complete'
}

/** Next steps right after a node (its unlit children). */
export function nextAfterNode(chain: Chain, nodeId: string, lit: Set<string>): ChainNode[] {
  return childrenOf(chain, nodeId).filter((c) => !lit.has(c.id))
}

// ---------- Levels: the tree grows as you repeat steps ----------
export const LEVELS = [1, 5, 15, 30, 60, 100] // distinct days needed for level 1..6
export const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI']

export function levelOf(days: number): { level: number; next?: number; prev: number } {
  let level = 0
  for (const t of LEVELS) if (days >= t) level++
  return { level, next: LEVELS[level], prev: LEVELS[level - 1] ?? 0 }
}

export function nodeDays(chain: Chain, n: ChainNode, ctx: ChainCtx): number {
  const logged = ctx.nodeDays.get(nodeKey(chain.id, n.id)) ?? 0
  const task = n.kind === 'task' && n.taskId ? (ctx.taskDays.get(n.taskId) ?? 0) : 0
  return Math.max(logged, task)
}

// ---------- Layout: a tidy top-down tree ----------
export interface Placed {
  node: ChainNode
  x: number // in leaf slots
  y: number // depth
}

export function layout(chain: Chain): { placed: Placed[]; width: number; height: number } {
  const placed: Placed[] = []
  let slot = 0
  const visit = (n: ChainNode, d: number): number => {
    const kids = childrenOf(chain, n.id)
    let x: number
    if (!kids.length) x = slot++
    else {
      const xs = kids.map((k) => visit(k, d + 1))
      x = (xs[0] + xs[xs.length - 1]) / 2
    }
    placed.push({ node: n, x, y: d })
    return x
  }
  for (const r of childrenOf(chain, undefined)) visit(r, 0)
  const height = placed.reduce((m, p) => Math.max(m, p.y + 1), 0)
  return { placed, width: Math.max(1, slot), height }
}

// ---------- Editing helpers (return new node arrays) ----------
export function addChild(nodes: ChainNode[], parentId: string | undefined, node: Omit<ChainNode, 'order' | 'parentId'>): ChainNode[] {
  const order = nodes.filter((n) => n.parentId === parentId).reduce((m, n) => Math.max(m, n.order + 1), 0)
  return [...nodes, { ...node, parentId, order }]
}

/** Remove a node; its children move up to its parent. */
export function removeNode(nodes: ChainNode[], id: string): ChainNode[] {
  const gone = nodes.find((n) => n.id === id)
  if (!gone) return nodes
  return nodes.filter((n) => n.id !== id).map((n) => (n.parentId === id ? { ...n, parentId: gone.parentId, order: n.order + gone.order } : n))
}

export function moveAmongSiblings(nodes: ChainNode[], id: string, dir: -1 | 1): ChainNode[] {
  const n = nodes.find((x) => x.id === id)
  if (!n) return nodes
  const sibs = nodes.filter((x) => x.parentId === n.parentId).sort((a, b) => a.order - b.order)
  const i = sibs.findIndex((x) => x.id === id)
  const j = i + dir
  if (j < 0 || j >= sibs.length) return nodes
  const order = sibs.map((s) => s.id)
  ;[order[i], order[j]] = [order[j], order[i]]
  return nodes.map((x) => (x.parentId === n.parentId ? { ...x, order: order.indexOf(x.id) } : x))
}

// ---------- Day types and energy forks ----------

/** Does this routine apply on this day (work days / days without work / any)? */
export function chainOn(chain: Chain, day: string, isWork: (d: string) => boolean): boolean {
  return !chain.when || chain.when === 'any' || (chain.when === 'work') === isWork(day)
}

/** A fork where at least one path says which energy level it's for. */
export function asksEnergy(nodes: { energy?: Feeling[] }[]): boolean {
  return nodes.length > 1 && nodes.some((n) => n.energy?.length)
}
/** Paths that fit the energy you have (paths without an energy label always fit). */
export function fitsEnergy<T extends { energy?: Feeling[] }>(nodes: T[], e: Feeling): T[] {
  return nodes.filter((n) => !n.energy?.length || n.energy.includes(e))
}
