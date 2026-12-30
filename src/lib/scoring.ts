import type {
  CardStats,
  CardType,
  DetectedLabel,
  QualityScores,
  Rarity,
  RawAnalysis,
  Tier,
  TimeBand,
  TimeScore,
} from '../types';

export const clamp = (value: number, min = 0, max = 100): number =>
  Math.min(max, Math.max(min, value));

const round1 = (value: number): number => Math.round(value * 10) / 10;

/** ---------------------------------------------------------------- quality */

/**
 * Turn raw pixel facts into 0-100 subscores.
 *
 * Calibration notes (measured on 320px-wide previews):
 * - Laplacian variance: 0 (blurred) .. 1200 (very crisp).
 * - Luma 0..255, ideal exposure sits around 140.
 * - Luma standard deviation 0..110, a lively photo sits near 55-70.
 * - HSV saturation 0..1, a punchy photo sits near 0.45.
 */
export function scoreQuality(raw: {
  laplacianVariance: number;
  meanLuma: number;
  stdLuma: number;
  meanSaturation: number;
  colorfulness: number;
  thirdsBalance: number;
  darkRatio: number;
  brightRatio: number;
}): QualityScores {
  const sharpness = clamp(
    (Math.log10(1 + Math.max(0, raw.laplacianVariance)) / Math.log10(901)) * 100,
  );

  const exposureGap = Math.abs(raw.meanLuma - 142);
  let brightness = clamp(100 - (exposureGap / 142) * 100);
  if (raw.darkRatio > 0.55) {
    brightness = clamp(brightness - (raw.darkRatio - 0.55) * 90);
  }
  if (raw.brightRatio > 0.35) {
    brightness = clamp(brightness - (raw.brightRatio - 0.35) * 80);
  }

  const contrast = clamp((raw.stdLuma / 62) * 100);

  const vibrancy = clamp(
    (Math.min(raw.meanSaturation, 0.7) / 0.62) * 82 +
      (Math.min(raw.colorfulness, 70) / 70) * 18,
  );

  const composition = clamp(32 + raw.thirdsBalance * 68);

  return {
    sharpness: round1(sharpness),
    brightness: round1(brightness),
    contrast: round1(contrast),
    vibrancy: round1(vibrancy),
    composition: round1(composition),
  };
}

export function overallQuality(quality: QualityScores): number {
  return round1(
    quality.sharpness * 0.3 +
      quality.brightness * 0.18 +
      quality.contrast * 0.18 +
      quality.vibrancy * 0.17 +
      quality.composition * 0.17,
  );
}

/** ------------------------------------------------------------- detection */

const TYPE_KEYWORDS: Record<CardType, string[]> = {
  Food: [
    'food',
    'dish',
    'cuisine',
    'meal',
    'fast food',
    'dessert',
    'baked goods',
    'bread',
    'cake',
    'pizza',
    'burger',
    'fruit',
    'vegetable',
    'coffee',
    'drink',
    'tableware',
    'plate',
    'recipe',
    'snack',
  ],
  Person: [
    'person',
    'people',
    'portrait',
    'selfie',
    'face',
    'smile',
    'human',
    'man',
    'woman',
    'child',
    'hair',
    'clothing',
  ],
  Pet: [
    'dog',
    'cat',
    'puppy',
    'kitten',
    'pet',
    'animal',
    'mammal',
    'whiskers',
    'snout',
    'paw',
    'bird',
    'fish',
    'rabbit',
    'hamster',
  ],
  Sky: [
    'sky',
    'cloud',
    'sunset',
    'sunrise',
    'horizon',
    'sunlight',
    'blue',
    'weather',
    'atmosphere',
    'daylight',
    'sun',
  ],
  Plant: [
    'plant',
    'flower',
    'leaf',
    'tree',
    'grass',
    'houseplant',
    'garden',
    'botany',
    'petal',
    'cactus',
    'fern',
    'nature',
  ],
  Building: [
    'building',
    'architecture',
    'house',
    'skyscraper',
    'tower',
    'facade',
    'city',
    'roof',
    'window',
    'urban',
    'bridge',
  ],
  Document: [
    'text',
    'document',
    'paper',
    'handwriting',
    'book',
    'font',
    'screenshot',
    'menu',
    'page',
    'letter',
    'poster',
    'receipt',
  ],
  Street: [
    'road',
    'car',
    'vehicle',
    'traffic',
    'street',
    'motorcycle',
    'bicycle',
    'sidewalk',
    'asphalt',
    'transport',
    'parking',
  ],
  Night: ['night', 'darkness', 'moon', 'light', 'lighting', 'neon', 'shadow'],
  Artifact: ['art', 'toy', 'figurine', 'machine', 'gadget', 'phone', 'gaming'],
};

const TYPE_PRIORITY: CardType[] = [
  'Food',
  'Pet',
  'Person',
  'Document',
  'Plant',
  'Sky',
  'Building',
  'Street',
  'Artifact',
  'Night',
];

export function hexToHue(hex: string): number {
  const clean = hex.replace('#', '');
  if (clean.length < 6) {
    return 0;
  }
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (delta === 0) {
    return 0;
  }
  let hue = 0;
  if (max === r) {
    hue = ((g - b) / delta) % 6;
  } else if (max === g) {
    hue = (b - r) / delta + 2;
  } else {
    hue = (r - g) / delta + 4;
  }
  return Math.round(hue * 60 + 360) % 360;
}

export type TypeGuess = {
  type: CardType;
  confidence: number;
  source: 'detector' | 'colour';
};

export function detectType(
  labels: DetectedLabel[],
  colourFacts: {
    meanLuma: number;
    meanSaturation: number;
    darkRatio: number;
    dominantColors: string[];
  },
): TypeGuess {
  const totals = new Map<CardType, number>();
  for (const label of labels) {
    const text = label.text.toLowerCase();
    for (const type of TYPE_PRIORITY) {
      const hit = TYPE_KEYWORDS[type].some(
        keyword => text === keyword || text.includes(keyword),
      );
      if (hit) {
        totals.set(type, (totals.get(type) ?? 0) + label.confidence);
      }
    }
  }

  let bestType: CardType | null = null;
  let bestScore = 0;
  let bestConfidence = 0;
  for (const type of TYPE_PRIORITY) {
    const score = totals.get(type) ?? 0;
    if (score > bestScore) {
      bestScore = score;
      bestType = type;
      const direct = labels.find(label =>
        TYPE_KEYWORDS[type].some(keyword =>
          label.text.toLowerCase().includes(keyword),
        ),
      );
      bestConfidence = direct ? direct.confidence : Math.min(0.9, score);
    }
  }

  if (bestType && bestScore >= 0.35) {
    return {
      type: bestType,
      confidence: Math.min(0.99, round1(bestConfidence * 100) / 100),
      source: 'detector',
    };
  }

  // Offline fallback: type from colour and light only.
  const topHue = colourFacts.dominantColors.length
    ? hexToHue(colourFacts.dominantColors[0])
    : 0;
  const dark =
    colourFacts.darkRatio > 0.5 || colourFacts.meanLuma < 62;
  if (dark) {
    return {type: 'Night', confidence: 0.42, source: 'colour'};
  }
  if (colourFacts.meanSaturation < 0.14 && colourFacts.meanLuma > 120) {
    return {type: 'Document', confidence: 0.38, source: 'colour'};
  }
  if (topHue >= 65 && topHue <= 170) {
    return {type: 'Plant', confidence: 0.44, source: 'colour'};
  }
  if (topHue >= 175 && topHue <= 260) {
    return {type: 'Sky', confidence: 0.4, source: 'colour'};
  }
  if (topHue < 45 || topHue > 320) {
    return {type: 'Food', confidence: 0.4, source: 'colour'};
  }
  return {type: 'Street', confidence: 0.34, source: 'colour'};
}

/** ------------------------------------------------------------------ time */

const TIME_BANDS: Record<
  TimeBand,
  {label: string; score: number; note: string}
> = {
  golden: {
    label: 'Golden Hour',
    score: 100,
    note: 'Warm, low sun. The best light of the day.',
  },
  dawn: {
    label: 'Dawn',
    score: 86,
    note: 'Soft morning light. Quiet and clean.',
  },
  dusk: {
    label: 'Blue Hour',
    score: 84,
    note: 'Cool dusk light with deep colour.',
  },
  morning: {
    label: 'Morning',
    score: 78,
    note: 'Bright, even light. Easy to shoot.',
  },
  midday: {
    label: 'Midday',
    score: 70,
    note: 'Strong overhead light. Watch the hard shadows.',
  },
  night: {
    label: 'Nightfall',
    score: 62,
    note: 'Low light. Keep the phone steady.',
  },
  late: {
    label: 'Late Night',
    score: 44,
    note: 'Very late shot. The Arena rewards the night owl.',
  },
};

export function scoreTime(takenAt: number): TimeScore {
  const date = new Date(takenAt);
  const hour = date.getHours() + date.getMinutes() / 60;
  let band: TimeBand;
  if (hour >= 5 && hour < 7) {
    band = 'dawn';
  } else if (hour >= 7 && hour < 10) {
    band = 'morning';
  } else if (hour >= 10 && hour < 16) {
    band = 'midday';
  } else if (hour >= 16 && hour < 18.5) {
    band = 'golden';
  } else if (hour >= 18.5 && hour < 20.5) {
    band = 'dusk';
  } else if (hour >= 20.5 && hour < 23) {
    band = 'night';
  } else {
    band = 'late';
  }
  const meta = TIME_BANDS[band];
  return {
    band,
    label: meta.label,
    hour: Math.floor(hour),
    score: meta.score,
    note: meta.note,
  };
}

export const isLateHour = (takenAt: number): boolean => {
  const hour = new Date(takenAt).getHours();
  return hour >= 23 || hour < 5;
};

/** ---------------------------------------------------------------- ranking */

export function rarityForPower(basePower: number, confidence: number): Rarity {
  const boost = confidence > 0.7 ? 3 : 0;
  if (basePower + boost >= 91) {
    return 'legendary';
  }
  if (basePower + boost >= 82) {
    return 'epic';
  }
  if (basePower + boost >= 72) {
    return 'rare';
  }
  if (basePower + boost >= 59) {
    return 'uncommon';
  }
  return 'common';
}

export function tierForPower(power: number): Tier {
  if (power >= 880) {
    return 'S';
  }
  if (power >= 780) {
    return 'A';
  }
  if (power >= 660) {
    return 'B';
  }
  return 'C';
}

export function statsForCard(input: {
  quality: QualityScores;
  typeConfidence: number;
  timeScore: number;
  type: CardType;
}): CardStats {
  const {quality, typeConfidence, timeScore} = input;
  return {
    atk: Math.round(
      40 + quality.sharpness * 0.32 + quality.contrast * 0.18 + quality.vibrancy * 0.08,
    ),
    def: Math.round(38 + quality.composition * 0.34 + quality.brightness * 0.16),
    spd: Math.round(30 + quality.vibrancy * 0.24 + timeScore * 0.26),
    luck: Math.round(18 + typeConfidence * 32 + quality.composition * 0.1),
  };
}

/** -------------------------------------------------------------- xp/levels */

export const xpForLevel = (level: number): number => 120 + (level - 1) * 90;

export type LevelInfo = {
  level: number;
  title: string;
  xpIntoLevel: number;
  xpForNext: number;
  progress: number;
};

const LEVEL_TITLES = [
  'Rookie Shutter',
  'Frame Scout',
  'Card Tracker',
  'Glint Hunter',
  'Arena Regular',
  'Foil Chaser',
  'Tier Climber',
  'Hall of Famer',
  'Arena Legend',
  'Mythic Lens',
];

export function levelForXp(xp: number): LevelInfo {
  let level = 1;
  let remaining = Math.max(0, Math.floor(xp));
  while (level < 99 && remaining >= xpForLevel(level)) {
    remaining -= xpForLevel(level);
    level += 1;
  }
  const needed = xpForLevel(level);
  return {
    level,
    title: LEVEL_TITLES[Math.min(LEVEL_TITLES.length - 1, Math.floor((level - 1) / 2))],
    xpIntoLevel: remaining,
    xpForNext: needed,
    progress: Math.min(1, remaining / needed),
  };
}

export function xpForBattle(winner: 'player' | 'rival' | 'draw', rarity: Rarity): number {
  const rarityBonus: Record<Rarity, number> = {
    common: 0,
    uncommon: 6,
    rare: 12,
    epic: 20,
    legendary: 30,
  };
  if (winner === 'player') {
    return 36 + rarityBonus[rarity];
  }
  if (winner === 'draw') {
    return 18;
  }
  return 10;
}

/** ----------------------------------------------------------- scan summary */

export function summarize(
  raw: RawAnalysis,
  labels: DetectedLabel[] = raw.labels,
): {
  quality: QualityScores;
  qualityOverall: number;
  type: CardType;
  typeConfidence: number;
  typeSource: 'detector' | 'colour';
  time: TimeScore;
  dominantColors: string[];
} {
  const quality = scoreQuality(raw);
  const guess = detectType(labels, {
    meanLuma: raw.meanLuma,
    meanSaturation: raw.meanSaturation,
    darkRatio: raw.darkRatio,
    dominantColors: raw.dominantColors,
  });
  return {
    quality,
    qualityOverall: overallQuality(quality),
    type: guess.type,
    typeConfidence: guess.confidence,
    typeSource: guess.source,
    time: scoreTime(raw.capturedAt),
    dominantColors: raw.dominantColors,
  };
}
