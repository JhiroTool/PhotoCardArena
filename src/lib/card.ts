import type {
  ArenaCard,
  CardArt,
  CardType,
  DetectedLabel,
  Rarity,
  RawAnalysis,
  Tier,
} from '../types';
import {clamp, overallQuality, rarityForPower, scoreQuality, scoreTime, statsForCard, tierForPower, detectType} from './scoring';
import {
  generateFlavour,
  generateMoves,
  generateName,
  hashString,
  seededRandom,
} from './naming';

export type CardBuild = {
  raw: RawAnalysis;
  art: CardArt;
  number: number;
  id?: string;
  labels?: DetectedLabel[];
};

export const rarityLabel: Record<Rarity, string> = {
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  epic: 'Epic',
  legendary: 'Legendary',
};

export const rarityRank: Record<Rarity, number> = {
  common: 0,
  uncommon: 1,
  rare: 2,
  epic: 3,
  legendary: 4,
};

export const typeEmblem: Record<CardType, string> = {
  Food: 'FORK',
  Person: 'HUMAN',
  Pet: 'PAW',
  Sky: 'SKY',
  Plant: 'LEAF',
  Building: 'BLOCK',
  Document: 'PAGE',
  Night: 'MOON',
  Street: 'LANE',
  Artifact: 'CURIO',
};

/** The single source of truth for turning a photo into a collectible card. */
export function buildCard(input: CardBuild): ArenaCard {
  const {raw, art, number} = input;
  const labels = input.labels ?? raw.labels;
  const quality = scoreQuality(raw);
  const qualityOverall = overallQuality(quality);
  const guess = detectType(labels, {
    meanLuma: raw.meanLuma,
    meanSaturation: raw.meanSaturation,
    darkRatio: raw.darkRatio,
    dominantColors: raw.dominantColors,
  });
  const time = scoreTime(raw.capturedAt);
  const stats = statsForCard({
    quality,
    typeConfidence: guess.confidence,
    timeScore: time.score,
    type: guess.type,
  });

  const labelVariety = Math.min(6, new Set(labels.map(l => l.text)).size) * 0.6;
  const basePower = clamp(
    qualityOverall * 0.58 +
      (50 + guess.confidence * 50) * 0.2 +
      time.score * 0.22 +
      labelVariety,
  );
  const power = Math.round(basePower * 10);
  const rarity = rarityForPower(basePower, guess.confidence);
  const tier = tierForPower(power);
  const hp = Math.round(40 + power * 0.09);

  const id = input.id ?? `${raw.capturedAt.toString(36)}-${hashString(raw.uri).toString(36)}`;
  const rng = seededRandom(hashString(id) ^ Math.round(qualityOverall * 31));
  const {name, title} = generateName(guess.type, rarity, rng);
  const moves = generateMoves(guess.type, rng, stats.atk, rarity);
  const flavour = generateFlavour(guess.type, rarity, rng);

  return {
    id,
    createdAt: Date.now(),
    photoTakenAt: raw.capturedAt,
    art,
    name,
    title,
    type: guess.type,
    typeConfidence: guess.confidence,
    typeSource: guess.source,
    rarity,
    holo: rarity === 'legendary' || rarity === 'epic',
    number,
    quality,
    qualityOverall,
    time,
    stats,
    hp,
    maxHp: hp,
    power,
    tier,
    moves,
    flavour,
    labels,
    width: raw.width,
    height: raw.height,
    dominantColors: raw.dominantColors,
  };
}

/** A sample card for the daily pack. Numbers are hand-tuned, not analysed. */
export function buildSampleCard(input: {
  id: string;
  key: string;
  type: CardType;
  name: string;
  title: string;
  rarity: Rarity;
  quality: number;
  power: number;
  time: ReturnType<typeof scoreTime>;
  qualitySplit: [number, number, number, number, number];
  number: number;
  flavour: string;
  moveNames: [string, number][];
  colours: string[];
  takenAt?: number;
}): ArenaCard {
  const [sharpness, brightness, contrast, vibrancy, composition] =
    input.qualitySplit;
  const quality = {
    sharpness,
    brightness,
    contrast,
    vibrancy,
    composition,
  };
  const overall = overallQuality(quality);
  const stats = statsForCard({
    quality,
    typeConfidence: 0.86,
    timeScore: input.time.score,
    type: input.type,
  });
  const hp = Math.round(40 + input.power * 0.09);
  const moves = input.moveNames.map(([moveName, powerValue], index) => ({
    name: moveName,
    power: powerValue,
    cost: powerValue >= 70 ? 3 : powerValue >= 52 ? 2 : 1,
    kind: (index === 0 ? 'attack' : index === 1 ? 'special' : 'guard') as
      | 'attack'
      | 'special'
      | 'guard',
    flavour: 'Pulled from the sample pack.',
  }));
  return {
    id: input.id,
    createdAt: Date.now(),
    photoTakenAt: input.takenAt ?? Date.now(),
    art: {kind: 'art', key: input.key},
    name: input.name,
    title: input.title,
    type: input.type,
    typeConfidence: 0.86,
    typeSource: 'detector',
    rarity: input.rarity,
    holo: input.rarity === 'legendary' || input.rarity === 'epic',
    number: input.number,
    quality,
    qualityOverall: overall,
    time: input.time,
    stats,
    hp,
    maxHp: hp,
    power: input.power,
    tier: tierForPower(input.power),
    moves,
    flavour: input.flavour,
    labels: [{text: input.type, confidence: 0.86}],
    width: 1024,
    height: 1024,
    dominantColors: input.colours,
  };
}

/** Display helpers shared by the UI. */
export const cardNumberLabel = (n: number): string =>
  `${n.toString().padStart(3, '0')} / 999`;

export const tierSortValue = (tier: Tier): number =>
  ({S: 4, A: 3, B: 2, C: 1}[tier]);

export function rankCards(cards: ArenaCard[]): ArenaCard[] {
  return [...cards].sort((a, b) => b.power - a.power || b.createdAt - a.createdAt);
}

export function tierGroups(cards: ArenaCard[]): Record<Tier, ArenaCard[]> {
  const groups: Record<Tier, ArenaCard[]> = {S: [], A: [], B: [], C: []};
  for (const card of rankCards(cards)) {
    groups[card.tier].push(card);
  }
  return groups;
}

export const qualityLabels = {
  sharpness: 'SHARPNESS',
  brightness: 'LIGHT',
  contrast: 'CONTRAST',
  vibrancy: 'COLOUR',
  composition: 'FRAMING',
} as const;
