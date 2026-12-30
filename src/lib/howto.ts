// Plain "how do I actually do this?" guides, kept in the app so they work offline.

export interface HowTo {
  title: string
  needs: string
  steps: string[]
  tip?: string
}

const G = (title: string, needs: string, steps: string[], tip?: string): HowTo => ({ title, needs, steps, tip })

/** Shown under every guide that uses cleaning products. */
export const MIX_WARNING =
  'Never mix cleaning products, especially bleach with vinegar, ammonia or toilet cleaner. Open a window or run the fan.'

const GUIDES = {
  bathSink: G(
    'Bathroom sink',
    'All-purpose or bathroom spray, a cloth, an old toothbrush',
    [
      'Take everything off the counter and out of the sink.',
      'Rinse the bowl, then spray the bowl, faucet and counter.',
      'Leave it 2 to 5 minutes. The spray does the work, not your arm.',
      'Toothbrush the grimy spots: the base of the faucet, the drain ring, the overflow hole.',
      'Wipe from the clean parts down to the dirty ones: counter, faucet, bowl, drain.',
      'Rinse, then dry the faucet and bowl with a dry cloth.',
    ],
    'Drying is what makes it shine. Water left to dry leaves the spots.',
  ),
  kitchenSink: G(
    'Kitchen sink',
    'Dish soap, baking soda, a soft sponge, a dry cloth',
    [
      'Empty it and rinse out the crumbs.',
      'Wet the sink, sprinkle baking soda over it, add a squirt of dish soap.',
      'Scrub with the soft side of the sponge. On stainless steel, follow the grain lines.',
      'Get the drain edge and around the faucet base with an old toothbrush.',
      'Rinse well and dry it with a cloth.',
    ],
    'Skip steel wool on stainless steel: it scratches and can leave rust.',
  ),
  toilet: G(
    'Toilet',
    'Toilet cleaner, a toilet brush, disinfecting spray or wipes, paper towels',
    [
      'Squirt cleaner under the rim and leave it to sit (check the label, often 5 to 10 minutes).',
      'Meanwhile spray the outside and wipe top to bottom: handle, tank, lid, seat, rim, base.',
      'Use a fresh paper towel for the seat and rim, and throw it away.',
      'Brush the bowl: under the rim first, then the sides, then the hole.',
      'Flush with the lid down. Rinse the brush in the clean flush and let it drip dry.',
      'Wash your hands.',
    ],
    'Do the bowl cleaner first, so it soaks while you do the rest.',
  ),
  shower: G(
    'Shower or tub',
    'Bathroom spray, a sponge or brush, a cloth',
    [
      'Pull the hair out of the drain with a paper towel.',
      'Rinse the walls with hot water, then spray from the bottom up.',
      'Leave it 5 to 10 minutes.',
      'Scrub from the top down: walls, fixtures, then the floor, where most soap scum is.',
      'Rinse from the top down. Wipe the fixtures dry.',
    ],
    'Doing it right after a shower is easier: the steam has already loosened things.',
  ),
  mirror: G(
    'Mirror',
    'Glass cleaner, two dry microfiber cloths',
    [
      'Wipe off toothpaste dots first with a damp cloth.',
      'Spray the cloth, not the mirror, so nothing drips behind the frame.',
      'Wipe in an S shape from top to bottom.',
      'Buff with the second, dry cloth.',
    ],
    'Streaks mean too much spray or a dirty cloth.',
  ),
  bathFloor: G('Bathroom floor', 'A vacuum or broom, floor cleaner, a mop or cloth', [
    'Move the mat, bin and scale out.',
    'Vacuum or sweep first, corners and behind the toilet too. Wet hair is much harder.',
    'Mop from the far corner toward the door.',
    'Use a separate cloth around the toilet base.',
    'Let it dry before you put the mat back.',
  ]),
  vacuum: G(
    'Vacuuming a room',
    'The vacuum, a crevice tool if you have one',
    [
      'Pick up anything bigger than a coin. Two minutes, straight into one basket.',
      'Plug in near the door and start at the far end, so you walk backward out.',
      'Go slowly: one pass forward, one pass back, each strip overlapping the last.',
      'Do the edges and under the furniture you can reach.',
      'Go over the walkways twice, crossing the first direction.',
    ],
    'Slow beats many: one slow pass picks up more than three fast ones.',
  ),
  vacuumKitchen: G(
    'Vacuuming the kitchen',
    'The vacuum on its hard-floor setting',
    [
      'Brush counter crumbs onto the floor first.',
      'Move the chairs and the trash can out.',
      'Turn the spinning brush off if you can: on hard floors it throws crumbs around.',
      'Start along the cabinets and under their edge, where the crumbs hide.',
      'Then the stove and fridge edges, then the middle, back toward the door.',
    ],
    'Let any wet spill dry or wipe it up first. Never vacuum it unless yours is a wet vacuum.',
  ),
  counters: G(
    'Kitchen counters',
    'All-purpose spray, a cloth',
    [
      'Push everything to one side.',
      'Wipe the crumbs into your hand or the sink.',
      'Spray, wait a minute, and wipe in long strokes from back to front.',
      'Move everything over and do the other side.',
    ],
    'Got stone counters? Use dish soap and water. Vinegar and lemon can mark stone.',
  ),
  stove: G(
    'Stovetop',
    'Dish soap, baking soda, a soft sponge',
    [
      'Make sure it is off and completely cool.',
      'Lift off the grates or drip pans and soak them in hot, soapy water.',
      'Wipe up the loose crumbs.',
      'Put baking soda paste on stuck spots for 10 minutes, then rub gently.',
      'Wipe clean, dry, and put the grates back once they are dry.',
    ],
    'On a glass top, use only a soft sponge or a plastic scraper.',
  ),
  microwave: G('Microwave', 'A bowl of water, half a lemon if you have one, a cloth', [
    'Put the lemon in the water with a wooden spoon in the bowl. Heat for 3 minutes.',
    'Leave the door shut for 5 minutes so the steam loosens everything.',
    'Take the bowl out carefully: it is hot.',
    'Wash the plate in the sink and wipe the roof, sides and door.',
  ]),
  fridge: G(
    'Fridge',
    'A trash bag, warm soapy water, a cloth',
    [
      'Throw out anything old. Just that is already a win.',
      'Do one shelf at a time: empty it, wipe it, dry it, put things back.',
      'Work from the top down, so drips land on what you have not cleaned yet.',
      'Wipe the handle and the door seal.',
    ],
    'One shelf a day is a perfectly good way to do this.',
  ),
  dust: G('Dusting', 'A slightly damp microfiber cloth', [
    'Start high and work down: shelves, then tables, then low things.',
    'Fold the cloth in four and switch sides as it gets dirty.',
    'Lift things up instead of wiping around them.',
    'Vacuum after, not before.',
  ]),
  sheets: G('Changing the sheets', 'A clean set of sheets', [
    'Strip everything and take it straight to the washer.',
    'Fitted sheet: do one top corner, then the opposite bottom corner. The other two then slide on.',
    'Top sheet and blanket, tucked at the foot.',
    'Pillowcases last.',
  ]),
  declutter: G(
    'Tidying a room',
    'A trash bag, one basket',
    [
      'Trash first. Walk around once and pick up only trash.',
      'Then dishes, all to the kitchen.',
      'Then clothes, all to the hamper.',
      'Put things that live elsewhere into the basket. Deliver them at the end.',
      'Put away what is left, one surface at a time.',
    ],
    'One kind of thing at a time means fewer decisions.',
  ),
  dishes: G(
    'Hand-washing dishes',
    'Dish soap, hot water, a sponge',
    [
      'Scrape the plates into the trash.',
      'Fill the sink or a big bowl with hot, soapy water.',
      'Wash cleanest to dirtiest: glasses, cutlery, plates, then pans.',
      'Leave stuck pans to soak while you do the rest.',
      'Rinse and stand them up to air-dry.',
    ],
    'Air-drying is fine. You do not have to towel anything.',
  ),
} satisfies Record<string, HowTo>

export type HowToKey = keyof typeof GUIDES

/** Finds a guide for a part ("Sink") of a task ("Clean bathroom"), or for a whole task. */
export function howTo(name: string, taskTitle = name): HowTo | undefined {
  const n = name.toLowerCase()
  const t = taskTitle.toLowerCase()
  const has = (re: RegExp) => re.test(n)
  const kitchen = /kitchen/.test(n) || /kitchen/.test(t)
  if (/vacuum/.test(t) || /vacuum/.test(n)) return /kitchen/.test(n) ? GUIDES.vacuumKitchen : GUIDES.vacuum
  if (has(/dishwasher/)) return undefined
  if (has(/\bdishes\b/)) return GUIDES.dishes
  if (has(/\bsink\b/)) return kitchen ? GUIDES.kitchenSink : GUIDES.bathSink
  if (has(/toilet/)) return GUIDES.toilet
  if (has(/daily shower spray/)) return undefined
  if (has(/\b(tub|bathtub)\b|shower/)) return name === taskTitle && !has(/clean|scrub/) ? undefined : GUIDES.shower
  if (has(/mirror/)) return GUIDES.mirror
  if (has(/counter/)) return GUIDES.counters
  if (has(/stove|hob/)) return GUIDES.stove
  if (has(/microwave/)) return GUIDES.microwave
  if (has(/fridge/)) return GUIDES.fridge
  if (has(/sheets/)) return GUIDES.sheets
  if (has(/\bdust/) || /\bdust/.test(t)) return GUIDES.dust
  if (has(/floor/) && /bath/.test(n + t)) return GUIDES.bathFloor
  if (has(/tidy|declutter/) || /tidy|declutter/.test(t)) return GUIDES.declutter
  return undefined
}
