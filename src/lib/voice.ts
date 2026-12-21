// Voice commands: rule-based matching against what you said. No AI.
//   "what should I do" / "what's next"      → open What should I do?
//   "done with laundry" / "finished coffee" → complete a task or log a routine step
//   "push dishes" / "move dishes to friday"   → push (or plan) a task
//   "add vacuum to tomorrow" / "add buy milk" → plan an existing task, or add a new one
//   "start vacuum" / "start timer"            → Start Mode

export type Command =
  | { kind: 'whatnow' }
  | { kind: 'timer' }
  | { kind: 'done'; query: string }
  | { kind: 'push'; query: string }
  | { kind: 'start'; query: string }
  | { kind: 'add'; text: string }
  | { kind: 'unknown'; text: string }

const clean = (s: string) =>
  s
    .toLowerCase()
    .replace(/[.,!?]/g, '')
    .replace(/\s+/g, ' ')
    .trim()

export function parseCommand(said: string): Command {
  const t = clean(said)
  if (!t) return { kind: 'unknown', text: '' }
  if (/^(what('?s| is) next|what (should|can|do) i do( now)?|what now|help me (start|choose))$/.test(t)) return { kind: 'whatnow' }
  if (/^(start (a |the )?timer|start mode|just start)$/.test(t)) return { kind: 'timer' }
  let m = t.match(/^(?:i'?m |i am |i )?(?:done|finished|did|completed?|complete)(?: with| the| doing)? (.+)$/)
  if (m) return { kind: 'done', query: m[1] }
  m = t.match(/^(?:mark|check off) (.+?)(?: as)?(?: done| complete)?$/)
  if (m) return { kind: 'done', query: m[1] }
  m = t.match(/^(?:push|postpone|skip until tomorrow|move|delay) (.+)$/)
  if (m) return { kind: 'push', query: m[1] }
  m = t.match(/^(?:start|begin|let'?s do|let me do) (.+)$/)
  if (m) return { kind: 'start', query: m[1] }
  m = t.match(/^(?:add|new|remind me to|i need to|todo|to do) (.+)$/)
  if (m) return { kind: 'add', text: m[1] }
  return { kind: 'unknown', text: t }
}

// ---------- Fuzzy matching against names ----------

const STOP = new Set(['the', 'a', 'an', 'my', 'some', 'of', 'to', 'up', 'with', 'out', 'and'])
function words(s: string): string[] {
  return clean(s)
    .replace(/[()/-]/g, ' ')
    .split(' ')
    .filter((w) => w && !STOP.has(w))
    .map(stem)
}
function stem(w: string) {
  return w.length > 4 && w.endsWith('ing') ? w.slice(0, -3) : w.length > 3 && w.endsWith('es') ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w
}

/** 0..1: how much of what you said is in this name (prefix matches count). */
export function score(query: string, name: string): number {
  const q = words(query)
  const n = words(name)
  if (!q.length || !n.length) return 0
  let hit = 0
  for (const w of q) if (n.some((x) => x === w || x.startsWith(w) || w.startsWith(x))) hit++
  const cover = hit / q.length
  // small bonus for names that are mostly what you said ("dishes" fits "Dishes" better than "Hand-wash dishes")
  return cover * (0.85 + 0.15 * (hit / n.length))
}

export interface Match<T> {
  item: T
  name: string
  score: number
}

/** Best matches above a floor; `sure` when the top one clearly wins. */
export function bestMatches<T>(query: string, items: { item: T; name: string }[], max = 3): { matches: Match<T>[]; sure: boolean } {
  const ranked = items
    .map((x) => ({ ...x, score: score(query, x.name) }))
    .filter((x) => x.score >= 0.5)
    .sort((a, b) => b.score - a.score || a.name.length - b.name.length)
  const top = ranked[0]
  const sure = !!top && top.score >= 0.85 && (!ranked[1] || top.score - ranked[1].score >= 0.08)
  return { matches: ranked.slice(0, max), sure }
}
