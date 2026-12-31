/**
 * Core domain types for PhotoCard Arena.
 * Everything here is plain data so it can be stored as JSON, ranked, and tested
 * without React Native.
 */

export type QualityKey =
  | 'sharpness'
  | 'brightness'
  | 'contrast'
  | 'vibrancy'
  | 'composition';

export type QualityScores = Record<QualityKey, number>;

export const QUALITY_KEYS: QualityKey[] = [
  'sharpness',
  'brightness',
  'contrast',
  'vibrancy',
  'composition',
];

export type CardType =
  | 'Food'
  | 'Person'
  | 'Pet'
  | 'Sky'
  | 'Plant'
  | 'Building'
  | 'Document'
  | 'Night'
  | 'Street'
  | 'Artifact';

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export const RARITIES: Rarity[] = [
  'common',
  'uncommon',
  'rare',
  'epic',
  'legendary',
];

export type Tier = 'S' | 'A' | 'B' | 'C';

export type DetectedLabel = {text: string; confidence: number};

/** Raw pixel + sensor facts. The Kotlin side fills this in. */
export type RawAnalysis = {
  uri: string;
  width: number;
  height: number;
  capturedAt: number;
  exifTime: boolean;
  laplacianVariance: number;
  meanLuma: number;
  stdLuma: number;
  meanSaturation: number;
  colorfulness: number;
  thirdsBalance: number;
  darkRatio: number;
  brightRatio: number;
  labels: DetectedLabel[];
  dominantColors: string[];
};

export type TimeBand =
  | 'dawn'
  | 'morning'
  | 'midday'
  | 'golden'
  | 'dusk'
  | 'night'
  | 'late';

export type TimeScore = {
  band: TimeBand;
  label: string;
  hour: number;
  score: number;
  note: string;
};

export type Move = {
  name: string;
  power: number;
  cost: number;
  kind: 'attack' | 'guard' | 'special';
  flavour: string;
};

export type CardStats = {
  atk: number;
  def: number;
  spd: number;
  luck: number;
};

export type CardArt =
  | {kind: 'file'; path: string}
  | {kind: 'art'; key: string}
  | {kind: 'url'; url: string};

export type ArenaCard = {
  id: string;
  createdAt: number;
  /** Photo taken time, or EXIF time when present. */
  photoTakenAt: number;
  art: CardArt;
  name: string;
  title: string;
  type: CardType;
  typeConfidence: number;
  typeSource: 'detector' | 'colour';
  rarity: Rarity;
  holo: boolean;
  number: number;
  quality: QualityScores;
  qualityOverall: number;
  time: TimeScore;
  stats: CardStats;
  hp: number;
  maxHp: number;
  power: number;
  tier: Tier;
  moves: Move[];
  flavour: string;
  labels: DetectedLabel[];
  width: number;
  height: number;
  dominantColors: string[];
};

export type ScanSummary = {
  raw: RawAnalysis;
  quality: QualityScores;
  qualityOverall: number;
  type: CardType;
  typeConfidence: number;
  typeSource: 'detector' | 'colour';
  time: TimeScore;
  dominantColors: string[];
};

export type BattleRound = {
  index: number;
  attacker: 'player' | 'rival';
  move: string;
  damage: number;
  crit: boolean;
  playerHp: number;
  rivalHp: number;
  note: string;
};

export type BattleResult = {
  winner: 'player' | 'rival' | 'draw';
  rounds: BattleRound[];
  playerHp: number;
  rivalHp: number;
  xp: number;
  headline: string;
};

export type ArenaSave = {
  version: 1;
  cards: ArenaCard[];
  /** Cards deleted on this phone or another phone. Stops deleted cards coming back. */
  deleted: {id: string; at: number}[];
  xp: number;
  wins: number;
  losses: number;
  streak: number;
  bestStreak: number;
  lastPackDate: string | null;
  battles: number;
  seenIntro: boolean;
  /** Time of the newest XP or streak change. Used for cloud merge. */
  statsAt: number;
};

export const EMPTY_SAVE: ArenaSave = {
  version: 1,
  cards: [],
  deleted: [],
  xp: 0,
  wins: 0,
  losses: 0,
  streak: 0,
  bestStreak: 0,
  lastPackDate: null,
  battles: 0,
  seenIntro: false,
  statsAt: 0,
};
