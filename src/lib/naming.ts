import type {CardType, Move, Rarity} from '../types';

/** Small deterministic PRNG (mulberry32) so a photo always makes the same card. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

type NameBank = {first: string[]; second: string[]; title: string[]};

const NAMES: Record<CardType, NameBank> = {
  Food: {
    first: ['Golden', 'Sizzling', 'Umami', 'Buttered', 'Smoky', 'Sugar-Glazed', 'Crispy'],
    second: ['Feast', 'Skillet', 'Bite', 'Banquet', 'Dumpling', 'Roast', 'Snack'],
    title: ['of the Open Kitchen', 'the Table Champion', 'of Second Helpings'],
  },
  Person: {
    first: ['Midnight', 'Neon', 'Quiet', 'Sharp', 'Sunlit', 'Velvet', 'Steady'],
    second: ['Portrait', 'Gaze', 'Strider', 'Muse', 'Visitor', 'Frame'],
    title: ['the Unbothered', 'of the Golden Look', 'the Room Reader'],
  },
  Pet: {
    first: ['Tiny', 'Whiskered', 'Fluffy', 'Zooming', 'Sleepy', 'Boss', 'Chaos'],
    second: ['Paw', 'Companion', 'Munchkin', 'Furball', 'Sentinel', 'Sidekick'],
    title: ['the Beloved', 'of the Sofa Throne', 'the Snack Seeker'],
  },
  Sky: {
    first: ['Endless', 'Bruised', 'Cotton', 'Amber', 'Electric', 'High'],
    second: ['Sky', 'Front', 'Drift', 'Horizon', 'Ceiling', 'Bloom'],
    title: ['of the Long Light', 'the Weather Maker', 'above the Rooftops'],
  },
  Plant: {
    first: ['Overgrown', 'Quiet', 'Sun-Fed', 'Wild', 'Window', 'Fern-Laced'],
    second: ['Sprout', 'Grove', 'Bloom', 'Vine', 'Canopy', 'Garden'],
    title: ['the Patient One', 'of the Green Hour', 'the Leaf Keeper'],
  },
  Building: {
    first: ['Concrete', 'Towering', 'Rain-Streaked', 'Glass', 'Old', 'Grey'],
    second: ['Block', 'Spire', 'Facade', 'Bastion', 'Stack', 'Landmark'],
    title: ['the Unmoved', 'of the Skyline', 'the Cornerstone'],
  },
  Document: {
    first: ['Fine', 'Official', 'Scribbled', 'Stacked', 'Underlined', 'Final'],
    second: ['Print', 'Ledger', 'Page', 'Receipt', 'Manuscript', 'Paperwork'],
    title: ['the Record Keeper', 'of Small Print', 'the Deadline'],
  },
  Night: {
    first: ['After-Midnight', 'Lamp-Lit', 'Hollow', 'Neon', 'Moonless', 'Static'],
    second: ['Hour', 'Alley', 'Signal', 'Shade', 'Watcher', 'Glow'],
    title: ['the Night Owl', 'of the Last Bus', 'the Streetlight'],
  },
  Street: {
    first: ['Rush-Hour', 'Rainy', 'Chrome', 'Corner', 'Downtown', 'Late'],
    second: ['Commute', 'Crossing', 'Driver', 'Lane', 'Traffic', 'Run'],
    title: ['the Daily Grind', 'of the Long Route', 'the Green Light'],
  },
  Artifact: {
    first: ['Desk-Dweller', 'Vintage', 'Pocket', 'Chrome', 'Tiny', 'Collector'],
    second: ['Gadget', 'Relic', 'Trinket', 'Machine', 'Oddity', 'Keepsake'],
    title: ['the Curio', 'of the Shelf', 'the Hand-Me-Down'],
  },
};

const RARITY_TITLES: Record<Rarity, string[]> = {
  common: ['the Starter', 'the Everyday', 'the Fresh Pull'],
  uncommon: ['the Promising', 'the Sharp-Eyed', 'the Rising'],
  rare: ['the Cut Above', 'the Collector’s Pick', 'the Fine Print'],
  epic: ['the Foil-Bound', 'the Arena Favourite', 'the Heavy Hitter'],
  legendary: ['the One of a Kind', 'the Mythic Frame', 'the Arena Sovereign'],
};

export function generateName(
  type: CardType,
  rarity: Rarity,
  rng: () => number,
): {name: string; title: string} {
  const bank = NAMES[type];
  const first = bank.first[Math.floor(rng() * bank.first.length)];
  const second = bank.second[Math.floor(rng() * bank.second.length)];
  const titlePool = rng() > 0.45 ? RARITY_TITLES[rarity] : bank.title;
  const title = titlePool[Math.floor(rng() * titlePool.length)];
  return {name: `${first} ${second}`, title};
}

type MoveSeed = Omit<Move, 'power' | 'cost'> & {base: number};

const MOVE_BANK: Record<CardType, MoveSeed[]> = {
  Food: [
    {name: 'Flavour Burst', base: 58, kind: 'attack', flavour: 'A hit of pure seasoning.'},
    {name: 'Hot Plate', base: 66, kind: 'attack', flavour: 'Straight from the pan.'},
    {name: 'Second Serving', base: 44, kind: 'guard', flavour: 'Heal up, then eat again.'},
    {name: 'Crumb Shower', base: 38, kind: 'attack', flavour: 'Messy, but effective.'},
    {name: 'Umami Overload', base: 78, kind: 'special', flavour: 'The savoury finish.'},
    {name: 'Table Flip', base: 62, kind: 'special', flavour: 'Dinner is over.'},
  ],
  Person: [
    {name: 'Steady Look', base: 46, kind: 'attack', flavour: 'No blink. No fear.'},
    {name: 'Main Character', base: 74, kind: 'special', flavour: 'The frame is theirs.'},
    {name: 'Quick Pose', base: 40, kind: 'guard', flavour: 'Hold still, hit fast.'},
    {name: 'Golden Gaze', base: 60, kind: 'attack', flavour: 'Warm light, cold nerve.'},
    {name: 'Crowd Work', base: 54, kind: 'attack', flavour: 'Charm the whole arena.'},
    {name: 'Perfect Timing', base: 68, kind: 'special', flavour: 'Caught mid-moment.'},
  ],
  Pet: [
    {name: 'Zoomies', base: 64, kind: 'attack', flavour: 'No warning. No brakes.'},
    {name: 'Soft Paw', base: 36, kind: 'guard', flavour: 'Gentle, but firm.'},
    {name: 'Snack Demand', base: 50, kind: 'attack', flavour: 'Resistance is useless.'},
    {name: 'Sofa Ambush', base: 70, kind: 'special', flavour: 'From the cushions!'},
    {name: 'Big Stare', base: 42, kind: 'attack', flavour: 'Emotional damage.'},
    {name: 'Tail Spin', base: 56, kind: 'special', flavour: 'Round and round.'},
  ],
  Sky: [
    {name: 'Cloud Roll', base: 52, kind: 'attack', flavour: 'Soft, then heavy.'},
    {name: 'Golden Break', base: 76, kind: 'special', flavour: 'The sun cuts through.'},
    {name: 'Wind Push', base: 48, kind: 'attack', flavour: 'A long, clean gust.'},
    {name: 'Horizon Line', base: 62, kind: 'guard', flavour: 'Draw the line here.'},
    {name: 'Colour Wash', base: 70, kind: 'special', flavour: 'The whole sky changes.'},
    {name: 'Rain Check', base: 40, kind: 'guard', flavour: 'Later. Maybe.'},
  ],
  Plant: [
    {name: 'Leaf Slash', base: 56, kind: 'attack', flavour: 'Sharp edge, green heart.'},
    {name: 'Root Hold', base: 38, kind: 'guard', flavour: 'Impossible to move.'},
    {name: 'Pollen Cloud', base: 62, kind: 'special', flavour: 'Breathe carefully.'},
    {name: 'Sun Stretch', base: 52, kind: 'guard', flavour: 'Grow through it.'},
    {name: 'Thorn Volley', base: 72, kind: 'attack', flavour: 'Do not touch.'},
    {name: 'Overgrowth', base: 68, kind: 'special', flavour: 'The garden takes over.'},
  ],
  Building: [
    {name: 'Concrete Slam', base: 72, kind: 'attack', flavour: 'The ground shakes.'},
    {name: 'Hard Facade', base: 40, kind: 'guard', flavour: 'Nothing gets through.'},
    {name: 'Glass Shine', base: 54, kind: 'special', flavour: 'Blinding reflection.'},
    {name: 'Elevator Drop', base: 66, kind: 'attack', flavour: 'Going down.'},
    {name: 'Cornerstone', base: 48, kind: 'guard', flavour: 'Built to last.'},
    {name: 'Skyline Rise', base: 78, kind: 'special', flavour: 'Up and over.'},
  ],
  Document: [
    {name: 'Fine Print', base: 46, kind: 'attack', flavour: 'Read it carefully.'},
    {name: 'Red Stamp', base: 64, kind: 'attack', flavour: 'Approved. Somehow.'},
    {name: 'Paper Cut', base: 52, kind: 'attack', flavour: 'Small, painful.'},
    {name: 'Filing Shield', base: 42, kind: 'guard', flavour: 'Sorted and safe.'},
    {name: 'Deadline', base: 80, kind: 'special', flavour: 'It is due now.'},
    {name: 'Footnotes', base: 38, kind: 'special', flavour: 'The details matter.'},
  ],
  Night: [
    {name: 'Shadow Step', base: 60, kind: 'attack', flavour: 'Gone before you look.'},
    {name: 'Neon Flare', base: 74, kind: 'special', flavour: 'Bright in the dark.'},
    {name: 'Low Light', base: 44, kind: 'guard', flavour: 'Slow shutter, steady hands.'},
    {name: 'Streetlight', base: 56, kind: 'attack', flavour: 'A cone of safety.'},
    {name: 'Last Bus', base: 68, kind: 'special', flavour: 'Do not miss it.'},
    {name: 'Quiet Hours', base: 48, kind: 'guard', flavour: 'The city sleeps.'},
  ],
  Street: [
    {name: 'Quick Lane', base: 58, kind: 'attack', flavour: 'Cut through traffic.'},
    {name: 'Horn Blast', base: 50, kind: 'attack', flavour: 'Loud and sudden.'},
    {name: 'Crosswalk', base: 40, kind: 'guard', flavour: 'Hold the line.'},
    {name: 'Rain Splash', base: 66, kind: 'special', flavour: 'Puddle revenge.'},
    {name: 'Downtown Rush', base: 76, kind: 'special', flavour: 'Everything at once.'},
    {name: 'Sidewalk Shuffle', base: 44, kind: 'attack', flavour: 'Weave and move.'},
  ],
  Artifact: [
    {name: 'Odd Spark', base: 54, kind: 'attack', flavour: 'It still works.'},
    {name: 'Shelf Guard', base: 42, kind: 'guard', flavour: 'A patient object.'},
    {name: 'Pocket Charge', base: 62, kind: 'attack', flavour: 'Small and heavy.'},
    {name: 'Vintage Curse', base: 72, kind: 'special', flavour: 'Old, strange power.'},
    {name: 'Tinker', base: 48, kind: 'special', flavour: 'A quick fix.'},
    {name: 'Collector’s Pull', base: 68, kind: 'attack', flavour: 'Kept in a case.'},
  ],
};

export function generateMoves(
  type: CardType,
  rng: () => number,
  attackStat: number,
  rarity: Rarity,
): Move[] {
  const pool = [...MOVE_BANK[type]];
  const count = rarity === 'legendary' || rarity === 'epic' ? 4 : rng() > 0.5 ? 4 : 3;
  const moves: Move[] = [];
  const statScale = 0.85 + (attackStat - 60) / 220;
  for (let i = 0; i < count && pool.length > 0; i += 1) {
    const index = Math.floor(rng() * pool.length);
    const seed = pool.splice(index, 1)[0];
    const power = Math.round(
      Math.min(95, Math.max(20, seed.base * statScale + (rng() * 10 - 5))),
    );
    const cost = power >= 70 ? 3 : power >= 52 ? 2 : 1;
    moves.push({
      name: seed.name,
      power,
      cost,
      kind: seed.kind,
      flavour: seed.flavour,
    });
  }
  return moves.sort((a, b) => b.power - a.power);
}

const FLAVOUR: Record<CardType, string[]> = {
  Food: [
    'The Arena judges with its stomach, and it is impressed.',
    'Warm, bold, and impossible to ignore.',
    'Every plate has a story. This one shouts.',
  ],
  Person: [
    'A face that holds the frame without trying.',
    'The light found the right angle here.',
    'Confidence reads clearly, even at card size.',
  ],
  Pet: [
    'Small paws. Enormous presence.',
    'The Arena is not immune to this face.',
    'No thoughts. Only instinct and glory.',
  ],
  Sky: [
    'A wide, open frame with room to breathe.',
    'The weather showed up for the photo.',
    'Colour and scale, held together by light.',
  ],
  Plant: [
    'Quiet growth, loud colour.',
    'The Arena respects anything that keeps growing.',
    'A small green world, framed carefully.',
  ],
  Building: [
    'Hard lines and steady weight.',
    'The city stands still for one shot.',
    'Scale, geometry, and a bit of attitude.',
  ],
  Document: [
    'The details are the whole point.',
    'Flat, bright, and readable. The Arena approves.',
    'Proof, filed and framed.',
  ],
  Night: [
    'Shot after dark. Lit by nerve and streetlights.',
    'The Arena rewards the ones who stay out late.',
    'Low light. High drama.',
  ],
  Street: [
    'Caught in motion, right where it happens.',
    'The everyday rush, stopped for a second.',
    'A slice of the commute, made permanent.',
  ],
  Artifact: [
    'An object with a past and a little power left.',
    'Small things carry strange weight.',
    'The Arena likes a good junk-drawer legend.',
  ],
};

export function generateFlavour(
  type: CardType,
  rarity: Rarity,
  rng: () => number,
): string {
  const pool = FLAVOUR[type];
  const base = pool[Math.floor(rng() * pool.length)];
  if (rarity === 'legendary') {
    return `${base} Holo pull. Do not trade it away.`;
  }
  if (rarity === 'epic') {
    return `${base} Epic foil. Keep it sleeved.`;
  }
  return base;
}
