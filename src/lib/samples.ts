import type {ArenaCard, CardType, Rarity, TimeBand} from '../types';
import {buildSampleCard} from './card';
import {seededRandom} from './naming';
import {hashString} from './naming';

export const SAMPLE_ART_KEYS = [
  'food',
  'cat',
  'sky',
  'plant',
  'city',
  'portrait',
  'desk',
  'street',
] as const;

type SampleSeed = {
  key: (typeof SAMPLE_ART_KEYS)[number];
  type: CardType;
  name: string;
  title: string;
  rarity: Rarity;
  power: number;
  qualitySplit: [number, number, number, number, number];
  band: TimeBand;
  hour: number;
  flavour: string;
  moves: [string, number][];
  colours: string[];
};

const SAMPLE_DECK: SampleSeed[] = [
  {
    key: 'food',
    type: 'Food',
    name: 'Golden Skillet',
    title: 'of Second Helpings',
    rarity: 'rare',
    power: 812,
    qualitySplit: [84, 78, 82, 90, 74],
    band: 'golden',
    hour: 17,
    flavour: 'Warm, bold, and impossible to ignore. Holo edge only.',
    moves: [
      ['Umami Overload', 80],
      ['Hot Plate', 66],
      ['Crumb Shower', 41],
      ['Second Serving', 45],
    ],
    colours: ['#FF9A3D', '#C8412A', '#FFD9A0'],
  },
  {
    key: 'cat',
    type: 'Pet',
    name: 'Whiskered Boss',
    title: 'of the Sofa Throne',
    rarity: 'epic',
    power: 856,
    qualitySplit: [88, 72, 80, 66, 91],
    band: 'dusk',
    hour: 18,
    flavour: 'No thoughts. Only instinct and glory.',
    moves: [
      ['Sofa Ambush', 76],
      ['Zoomies', 68],
      ['Big Stare', 44],
      ['Soft Paw', 36],
    ],
    colours: ['#B6FF3D', '#3B2A1E', '#F4E6C8'],
  },
  {
    key: 'sky',
    type: 'Sky',
    name: 'Amber Horizon',
    title: 'of the Long Light',
    rarity: 'rare',
    power: 790,
    qualitySplit: [70, 92, 74, 96, 78],
    band: 'golden',
    hour: 17,
    flavour: 'The weather showed up for the photo.',
    moves: [
      ['Golden Break', 74],
      ['Colour Wash', 68],
      ['Horizon Line', 57],
    ],
    colours: ['#FFB13D', '#FF4D6D', '#3A2E70'],
  },
  {
    key: 'plant',
    type: 'Plant',
    name: 'Window Sprout',
    title: 'the Patient One',
    rarity: 'uncommon',
    power: 688,
    qualitySplit: [74, 66, 62, 72, 80],
    band: 'morning',
    hour: 9,
    flavour: 'A small green world, framed carefully.',
    moves: [
      ['Thorn Volley', 66],
      ['Leaf Slash', 55],
      ['Sun Stretch', 43],
    ],
    colours: ['#3DFFA5', '#12503A', '#D9FFE9'],
  },
  {
    key: 'city',
    type: 'Night',
    name: 'Neon Watcher',
    title: 'the Night Owl',
    rarity: 'legendary',
    power: 934,
    qualitySplit: [90, 62, 88, 94, 86],
    band: 'late',
    hour: 23,
    flavour: 'Shot after dark. Lit by nerve and streetlights. Holo pull. Do not trade it away.',
    moves: [
      ['Neon Flare', 92],
      ['Shadow Step', 71],
      ['Last Bus', 66],
      ['Quiet Hours', 40],
    ],
    colours: ['#A66BFF', '#FF2E88', '#35E9FF'],
  },
  {
    key: 'portrait',
    type: 'Person',
    name: 'Sunlit Gaze',
    title: 'of the Golden Look',
    rarity: 'epic',
    power: 871,
    qualitySplit: [86, 84, 78, 70, 88],
    band: 'golden',
    hour: 16,
    flavour: 'Confidence reads clearly, even at card size.',
    moves: [
      ['Main Character', 82],
      ['Golden Gaze', 66],
      ['Crowd Work', 52],
      ['Perfect Timing', 61],
    ],
    colours: ['#FF3D8A', '#F7C7A0', '#2B1A34'],
  },
  {
    key: 'desk',
    type: 'Document',
    name: 'Final Deadline',
    title: 'of Small Print',
    rarity: 'common',
    power: 548,
    qualitySplit: [66, 58, 52, 34, 62],
    band: 'midday',
    hour: 13,
    flavour: 'Flat, bright, and readable. The Arena approves.',
    moves: [
      ['Deadline', 63],
      ['Paper Cut', 44],
      ['Filing Shield', 35],
    ],
    colours: ['#FFD23D', '#5B5138', '#F5F1E4'],
  },
  {
    key: 'street',
    type: 'Street',
    name: 'Rainy Crossing',
    title: 'of the Long Route',
    rarity: 'uncommon',
    power: 702,
    qualitySplit: [72, 60, 74, 58, 76],
    band: 'night',
    hour: 21,
    flavour: 'Caught in motion, right where it happens.',
    moves: [
      ['Rain Splash', 62],
      ['Quick Lane', 54],
      ['Horn Blast', 47],
    ],
    colours: ['#FF5C4D', '#1E2A3A', '#9AB6D9'],
  },
];

export const todayKey = (date = new Date()): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const timeScoreFor = (band: TimeBand, hour: number) => {
  const map: Record<TimeBand, {label: string; score: number; note: string}> = {
    golden: {label: 'Golden Hour', score: 100, note: 'Warm, low sun. The best light of the day.'},
    dawn: {label: 'Dawn', score: 86, note: 'Soft morning light. Quiet and clean.'},
    dusk: {label: 'Blue Hour', score: 84, note: 'Cool dusk light with deep colour.'},
    morning: {label: 'Morning', score: 78, note: 'Bright, even light. Easy to shoot.'},
    midday: {label: 'Midday', score: 70, note: 'Strong overhead light. Watch the hard shadows.'},
    night: {label: 'Nightfall', score: 62, note: 'Low light. Keep the phone steady.'},
    late: {label: 'Late Night', score: 44, note: 'Very late shot. The Arena rewards the night owl.'},
  };
  return {band, hour, ...map[band]};
};

function seedToCard(
  seed: SampleSeed,
  id: string,
  number: number,
  takenAt: number,
): ArenaCard {
  return buildSampleCard({
    id,
    key: seed.key,
    type: seed.type,
    name: seed.name,
    title: seed.title,
    rarity: seed.rarity,
    quality: 0,
    power: seed.power,
    time: timeScoreFor(seed.band, seed.hour),
    qualitySplit: seed.qualitySplit,
    number,
    flavour: seed.flavour,
    moveNames: seed.moves,
    colours: seed.colours,
    takenAt,
  });
}

export function buildDailyPack(
  dateKey: string,
  startingNumber: number,
): ArenaCard[] {
  const rng = seededRandom(hashString(`pack-${dateKey}`));
  const pool = [...SAMPLE_DECK];
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const base = new Date();
  base.setHours(12, 0, 0, 0);
  return pool
    .slice(0, 3)
    .map((seed, index) =>
      seedToCard(
        seed,
        `pack-${dateKey}-${seed.key}`,
        startingNumber + index,
        base.getTime() - index * 86400000,
      ),
    );
}

/** All eight samples. Used by the docs harness and for demo screens. */
export function buildShowcaseCards(startingNumber = 1): ArenaCard[] {
  return SAMPLE_DECK.map((seed, index) =>
    seedToCard(
      seed,
      `showcase-${seed.key}`,
      startingNumber + index,
      new Date(2026, 11, 20 + index, seed.hour, 0, 0).getTime(),
    ),
  );
}
