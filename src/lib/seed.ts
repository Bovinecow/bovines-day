import { db, getMeta, setMeta } from './db'
import type { Chain, ChainNode, DayType, Feeling, NodeKind, Task, Jar } from './types'

// Starter data from the spec (§7). Seed records use fixed ids and
// updatedAt = 1, and are NOT marked dirty: every device seeds the same rows,
// and any real edit (newer updatedAt) wins during sync, so nothing duplicates.
// Subtask checklists and "why" reasons are suggestions kept in code (subtasks.ts, why.ts).

const SEED_VERSION = 4

type SeedTask = Partial<Task> & Pick<Task, 'title' | 'category' | 'area' | 'type' | 'minutes' | 'friction' | 'firstStep'>

const seeds: Record<string, SeedTask> = {
  vacuum: {
    title: 'Vacuum', category: 'chore', area: 'home', type: 'recurring',
    schedule: { kind: 'interval', every: 7 }, dayPref: 'weekends', minutes: 20, friction: 'dread',
    firstStep: 'Walk to the laundry spot and unplug the vacuum',
  },
  bathroom: {
    title: 'Clean bathroom', category: 'chore', area: 'home', type: 'recurring',
    schedule: { kind: 'interval', every: 7 }, dayPref: 'weekends', minutes: 30, friction: 'dread',
    firstStep: 'Grab the spray bottle and spray the sink',
  },
  litterbox: {
    title: 'Litterbox', category: 'chore', area: 'home', type: 'recurring',
    schedule: { kind: 'interval', every: 2 }, minutes: 5, friction: 'meh',
    firstStep: 'Grab the scoop and a bag',
  },
  dishwasher: {
    title: 'Dishes (dishwasher)', category: 'chore', area: 'home', type: 'recurring',
    schedule: { kind: 'interval', every: 1 }, minutes: 10, friction: 'easy',
    firstStep: 'Open the dishwasher',
  },
  handwash: {
    title: 'Hand-wash dishes', category: 'chore', area: 'home', type: 'recurring',
    schedule: { kind: 'interval', every: 2 }, minutes: 15, friction: 'meh',
    firstStep: 'Turn on the hot water', completionMode: 'partial_ok',
  },
  showerSpray: {
    title: 'Daily shower spray', category: 'chore', area: 'home', type: 'recurring',
    schedule: { kind: 'interval', every: 1 }, minutes: 1, friction: 'easy',
    firstStep: 'Pick up the spray bottle in the shower',
  },
  groceries: {
    title: 'Groceries', category: 'chore', area: 'errands', type: 'recurring',
    schedule: { kind: 'interval', every: 7 }, minutes: 45, friction: 'meh',
    firstStep: 'Open the fridge and write down three things you need',
  },
  boxes: {
    title: 'Move boxes out', category: 'chore', area: 'home', type: 'one_time',
    minutes: 10, friction: 'meh', firstStep: 'Pick up one box', completionMode: 'partial_ok',
    projectDone: 0, projectTarget: 30,
  },
  gym: {
    title: 'Gym', category: 'growth', area: 'health', type: 'recurring',
    schedule: { kind: 'days', days: [1, 3, 5] }, minutes: 75, friction: 'meh',
    firstStep: 'Put on your gym shoes',
  },
  music: {
    title: 'Listen to music', category: 'fun', area: 'self-care', type: 'someday',
    minutes: 20, friction: 'easy', firstStep: 'Put on headphones and pick one album',
  },
  spire: {
    title: 'Play Slay the Spire', category: 'fun', area: 'self-care', type: 'someday',
    minutes: 45, friction: 'easy', firstStep: 'Launch the game',
  },
  shopping: {
    title: 'Browse a different store', category: 'fun', area: 'errands', type: 'someday',
    minutes: 60, friction: 'meh', firstStep: 'Pick a store you haven’t been to lately',
  },
  selfcare: {
    title: 'Self-care / hygiene treat', category: 'fun', area: 'self-care', type: 'someday',
    minutes: 20, friction: 'easy', firstStep: 'Go to the bathroom and lay out what you need',
  },
  writing: {
    title: 'Writing', category: 'growth', area: 'creativity', type: 'someday',
    minutes: 20, friction: 'meh', firstStep: 'Open a blank page and write one sentence',
  },
  reading: {
    title: 'Reading', category: 'growth', area: 'learning', type: 'someday',
    minutes: 20, friction: 'easy', firstStep: 'Pick up the book',
  },
  friend: {
    title: 'Reach out to a friend', category: 'growth', area: 'friends', type: 'someday',
    minutes: 10, friction: 'meh', firstStep: 'Think of one person and open your chat with them',
  },
}

// Chains from the spec. [kind, title, note?, children?, energy?]; task nodes use 'task:<seed key>'.
type SeedNode = [NodeKind | `task:${string}`, string, string?, SeedNode[]?, Feeling[]?]
const chainSeeds: { key: string; title: string; when?: DayType; root: SeedNode }[] = [
  {
    key: 'freeMorning',
    title: 'No-work morning',
    when: 'free',
    root: ['anchor', 'Wake up', undefined, [
      ['anchor', 'Coffee', 'no rush today', [
        ['step', 'Eat breakfast', undefined, undefined, ['low', 'okay']],
        ['step', 'Take pre-workout', undefined, [
          ['step', '5-minute pickup', 'while it kicks in', [
            ['task:gym', 'Gym', undefined, [['anchor', 'Protein shake']]],
          ]],
        ], ['good']],
      ]],
    ]],
  },
  { key: 'morning', title: 'Work morning', when: 'work', root: ['anchor', 'Coffee', 'even a pre-made latte counts', [['anchor', 'Sit down at computer']]] },
  {
    key: 'gym',
    title: 'After work → Gym',
    when: 'work',
    root: ['anchor', 'Finish work', undefined, [
      ['step', 'Take pre-workout', undefined, [
        ['step', '5-minute pickup', 'while waiting for it to kick in', [
          ['task:gym', 'Gym', undefined, [
            ['step', 'Head home', undefined, [
              ['anchor', 'Protein shake', undefined, [
                ['step', 'Fold laundry', 'while drinking'],
                ['step', 'Shower'],
              ]],
            ]],
          ]],
        ]],
      ]],
    ]],
  },
  { key: 'laundry', title: 'Laundry', root: ['step', 'Start laundry', undefined, [['task:vacuum', 'Vacuum', 'it’s stored right by the laundry']]] },
  { key: 'shower', title: 'Shower', root: ['anchor', 'Shower', undefined, [['task:showerSpray', 'Daily shower spray', undefined, [['step', 'Brush teeth']]]]] },
  { key: 'cooking', title: 'After cooking', root: ['trigger', 'Finished cooking', undefined, [['step', 'Wipe the counter']]] },
  { key: 'eating', title: 'After eating', root: ['trigger', 'Finished eating', undefined, [['step', 'Rinse your plate']]] },
]

function buildNodes(chainKey: string, root: SeedNode): ChainNode[] {
  const out: ChainNode[] = []
  let i = 0
  const walk = (n: SeedNode, parentId: string | undefined, order: number) => {
    const [kind, title, note, kids, energy] = n
    const id = `${chainKey}-${i++}`
    const isTask = kind.startsWith('task:')
    out.push({ id, parentId, order, kind: isTask ? 'task' : (kind as NodeKind), title, note, taskId: isTask ? `seed-${kind.slice(5)}` : undefined, energy })
    kids?.forEach((k, j) => walk(k, id, j))
  }
  walk(root, undefined, 0)
  return out
}

// Starter reward jars (points toward any treat). Edit or delete them in Rewards.
const jarSeeds: Omit<Jar, 'id' | 'updatedAt' | 'progress' | 'unlocks' | 'order' | 'createdAt'>[] = [
  { title: 'New gym gear', emoji: '🎽', categories: [], taskIds: ['seed-gym'], perDone: 10, target: 100 },
  { title: 'Takeout night', emoji: '🍜', categories: ['chore'], taskIds: [], perDone: 5, target: 100 },
  { title: 'Shopping trip', emoji: '🛍️', categories: ['growth'], taskIds: [], perDone: 10, target: 120 },
]
const jarKeys = ['gear', 'takeout', 'shopping']

export async function seedIfNeeded() {
  const v = (await getMeta<number>('seedVersion')) ?? 0
  if (v >= SEED_VERSION) return
  const created = Date.now()
  await db.transaction('rw', db.tasks, db.chains, db.jars, db.meta, async () => {
    for (const [i, j] of jarSeeds.entries()) {
      const id = `seed-jar-${jarKeys[i]}`
      if (await db.jars.get(id)) continue
      await db.jars.put({ ...j, id, progress: 0, unlocks: [], order: i, createdAt: created, updatedAt: 1, dirty: 0 })
    }
    for (const [i, c] of chainSeeds.entries()) {
      const id = `seed-chain-${c.key}`
      const have = await db.chains.get(id)
      if (have) {
        // Untouched starter chains learn which days they're for (v4).
        if (have.updatedAt === 1 && !have.when && c.when) await db.chains.put({ ...have, when: c.when, title: c.title })
        continue
      }
      const chain: Chain = { id, title: c.title, when: c.when, nodes: buildNodes(c.key, c.root), order: i, createdAt: created, updatedAt: 1, dirty: 0 }
      await db.chains.put(chain)
    }
    for (const [key, s] of Object.entries(seeds)) {
      const id = `seed-${key}`
      if (await db.tasks.get(id)) continue
      const t: Task = {
        dayPref: 'any',
        completionMode: 'all_or_nothing',
        pushCount: 0,
        createdAt: created,
        ...s,
        id,
        updatedAt: 1,
        dirty: 0,
      }
      await db.tasks.put(t)
    }
    await setMeta('seedVersion', SEED_VERSION)
  })
}

/** One time: the main look moved from Sunrise to Slate, so move saved settings along (Sunrise stays pickable in Rewards). */
export async function moveToSlate() {
  if (await getMeta<boolean>('paletteSlate')) return
  const s = await db.settings.get('settings')
  if (s && s.palette === 'sunrise') await db.settings.put({ ...s, palette: 'slate', updatedAt: Date.now(), dirty: 1 })
  await setMeta('paletteSlate', true)
}
