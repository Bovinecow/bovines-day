import { addDays, weekday } from './schedule'
import type { Category, Friction } from './types'

// Quick add: "buy cat litter tomorrow 15m" → title + settings. Plain word matching,
// no AI. Every recognised word becomes a chip you can switch off.

export interface QuickTag {
  id: string // the word as typed (lowercase), unique per input
  kind: 'day' | 'someday' | 'category' | 'minutes' | 'area' | 'friction'
  label: string
}
export interface QuickParse {
  title: string
  tags: QuickTag[]
  day?: string // planned day (snoozeUntil)
  someday?: boolean
  category?: Category
  minutes?: number
  area?: string
  friction?: Friction
}

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function parseQuick(text: string, today: string, areas: string[], ignore: Set<string> = new Set()): QuickParse {
  const words = text.trim().split(/\s+/).filter(Boolean)
  // "20 min" / "1 hour" → one word, read like "20min".
  for (let i = words.length - 2; i >= 0; i--)
    if (/^\d+(\.\d+)?$/.test(words[i]) && /^(m|min|mins|minutes?|h|hr|hrs|hours?)[.,!?]?$/i.test(words[i + 1]))
      words.splice(i, 2, words[i] + words[i + 1])
  const out: QuickParse = { title: '', tags: [] }
  const keep: string[] = []
  for (let i = 0; i < words.length; i++) {
    const raw = words[i]
    const w = raw.toLowerCase().replace(/[.,!?]$/, '')
    const hashed = w.startsWith('#')
    const bare = hashed ? w.slice(1) : w
    const tag = (t: Omit<QuickTag, 'id'>) => {
      if (ignore.has(w)) return false
      out.tags.push({ ...t, id: w })
      return true
    }
    let used = false
    if (!out.day && !out.someday && (bare === 'tomorrow' || bare === 'tmrw' || bare === 'tmr')) {
      used = tag({ kind: 'day', label: '📅 Tomorrow' })
      if (used) out.day = addDays(today, 1)
    } else if (!out.day && !out.someday && bare === 'today') {
      used = tag({ kind: 'day', label: '📅 Today' })
    } else if (!out.day && !out.someday && DAYS.includes(bare)) {
      const target = DAYS.indexOf(bare)
      const ahead = ((target - weekday(today) + 7) % 7) || 7
      used = tag({ kind: 'day', label: `📅 ${NAMES[target]} ${shortDate(addDays(today, ahead))}` })
      if (used) out.day = addDays(today, ahead)
    } else if (!out.day && !out.someday && (bare === 'someday' || bare === 'sometime')) {
      used = tag({ kind: 'someday', label: '💭 Someday' })
      if (used) out.someday = true
    } else if (!out.category && (bare === 'chore' || bare === 'fun' || bare === 'growth')) {
      used = tag({ kind: 'category', label: CAT_LABEL[bare] })
      if (used) out.category = bare
    } else if (!out.minutes && /^\d+(\.\d+)?(m|min|mins|minutes?|h|hr|hrs|hours?)$/.test(bare)) {
      const n = parseFloat(bare)
      const mins = Math.round(/h/.test(bare) ? n * 60 : n)
      if (mins > 0 && mins <= 600) {
        used = tag({ kind: 'minutes', label: `⏱ ${mins >= 60 ? `${+(mins / 60).toFixed(1)}h` : `${mins} min`}` })
        if (used) out.minutes = mins
      }
    } else if (hashed && !out.area && areas.includes(bare)) {
      used = tag({ kind: 'area', label: `# ${bare}` })
      if (used) out.area = bare
    } else if (hashed && !out.friction && (bare === 'easy' || bare === 'meh' || bare === 'dread')) {
      used = tag({ kind: 'friction', label: bare })
      if (used) out.friction = bare
    }
    if (used) {
      // "on monday" / "by friday": drop the little word before a day too.
      const prev = keep[keep.length - 1]?.toLowerCase()
      if ((out.tags[out.tags.length - 1].kind === 'day') && (prev === 'on' || prev === 'by' || prev === 'to' || prev === 'for')) keep.pop()
    } else keep.push(raw)
  }
  out.title = keep.join(' ')
  if (out.title) out.title = out.title[0].toUpperCase() + out.title.slice(1)
  return out
}

const CAT_LABEL: Record<Category, string> = { chore: '🧹 Chore', fun: '🎈 Fun', growth: '🌱 Growth' }
function shortDate(k: string) {
  return new Date(`${k}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}
