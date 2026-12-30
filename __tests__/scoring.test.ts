import {
  detectType,
  levelForXp,
  overallQuality,
  rarityForPower,
  scoreQuality,
  scoreTime,
  tierForPower,
  xpForBattle,
} from '../src/lib/scoring';

const sharp = {
  laplacianVariance: 820,
  meanLuma: 142,
  stdLuma: 68,
  meanSaturation: 0.52,
  colorfulness: 58,
  thirdsBalance: 0.92,
  darkRatio: 0.04,
  brightRatio: 0.02,
};

describe('quality scoring', () => {
  it('gives a crisp, well-lit photo high scores', () => {
    const q = scoreQuality(sharp);
    expect(q.sharpness).toBeGreaterThan(85);
    expect(q.brightness).toBeGreaterThan(90);
    expect(q.vibrancy).toBeGreaterThan(80);
    expect(overallQuality(q)).toBeGreaterThan(85);
  });

  it('punishes blur, darkness and flat colour', () => {
    const q = scoreQuality({
      laplacianVariance: 4,
      meanLuma: 22,
      stdLuma: 8,
      meanSaturation: 0.03,
      colorfulness: 3,
      thirdsBalance: 0.1,
      darkRatio: 0.92,
      brightRatio: 0,
    });
    expect(q.sharpness).toBeLessThan(35);
    expect(q.brightness).toBeLessThan(30);
    expect(q.contrast).toBeLessThan(20);
    expect(overallQuality(q)).toBeLessThan(35);
  });

  it('stays inside 0..100', () => {
    const q = scoreQuality({
      laplacianVariance: 999999,
      meanLuma: 255,
      stdLuma: 300,
      meanSaturation: 4,
      colorfulness: 400,
      thirdsBalance: 5,
      darkRatio: 0,
      brightRatio: 1,
    });
    Object.values(q).forEach(value => {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(100);
    });
    expect(q.brightness).toBeLessThan(50);
  });
});

describe('time scoring', () => {
  it('rewards golden hour and notes late night shots', () => {
    const golden = scoreTime(new Date(2026, 11, 29, 17, 10).getTime());
    expect(golden.band).toBe('golden');
    expect(golden.score).toBe(100);

    const late = scoreTime(new Date(2026, 11, 29, 2, 15).getTime());
    expect(late.band).toBe('late');
    expect(late.score).toBeLessThan(golden.score);
    expect(late.note).toMatch(/night/i);
  });

  it('uses the local clock', () => {
    const dawn = scoreTime(new Date(2026, 11, 29, 6, 0).getTime());
    expect(dawn.label).toBe('Dawn');
    const midday = scoreTime(new Date(2026, 11, 29, 12, 0).getTime());
    expect(midday.band).toBe('midday');
  });
});

describe('type detection', () => {
  const neutral = {
    meanLuma: 140,
    meanSaturation: 0.4,
    darkRatio: 0.1,
    dominantColors: ['#3366CC'],
  };

  it('classifies from ML Kit labels', () => {
    expect(
      detectType([{text: 'Food', confidence: 0.88}, {text: 'Dish', confidence: 0.8}], neutral),
    ).toMatchObject({type: 'Food', source: 'detector'});

    expect(
      detectType([{text: 'Cat', confidence: 0.93}, {text: 'Whiskers', confidence: 0.7}], neutral),
    ).toMatchObject({type: 'Pet', source: 'detector'});

    expect(
      detectType([{text: 'Skyscraper', confidence: 0.74}, {text: 'Architecture', confidence: 0.7}], neutral),
    ).toMatchObject({type: 'Building', source: 'detector'});
  });

  it('falls back to colour and light when labels are weak', () => {
    const dark = detectType([], {...neutral, meanLuma: 30, darkRatio: 0.8});
    expect(dark.source).toBe('colour');
    expect(dark.type).toBe('Night');

    const green = detectType([], {...neutral, dominantColors: ['#3DFF66']});
    expect(green.type).toBe('Plant');

    const blue = detectType([], {...neutral, dominantColors: ['#2266CC']});
    expect(blue.type).toBe('Sky');
  });

  it('ignores labels far below the threshold', () => {
    const guess = detectType([{text: 'Food', confidence: 0.12}], {
      ...neutral,
      dominantColors: ['#CC5522'],
    });
    expect(guess.source).toBe('colour');
  });
});

describe('ranks and levels', () => {
  it('maps power to rarity and tier', () => {
    expect(rarityForPower(40, 0.4)).toBe('common');
    expect(rarityForPower(64, 0.4)).toBe('uncommon');
    expect(rarityForPower(75, 0.4)).toBe('rare');
    expect(rarityForPower(85, 0.4)).toBe('epic');
    expect(rarityForPower(93, 0.9)).toBe('legendary');

    expect(tierForPower(900)).toBe('S');
    expect(tierForPower(800)).toBe('A');
    expect(tierForPower(700)).toBe('B');
    expect(tierForPower(500)).toBe('C');
  });

  it('levels grow with XP and never go backwards', () => {
    let previous = 0;
    for (let xp = 0; xp < 4000; xp += 137) {
      const info = levelForXp(xp);
      expect(info.level).toBeGreaterThanOrEqual(previous);
      previous = info.level;
      expect(info.progress).toBeGreaterThanOrEqual(0);
      expect(info.progress).toBeLessThanOrEqual(1);
    }
    expect(levelForXp(0).level).toBe(1);
    expect(levelForXp(5000).level).toBeGreaterThan(3);
  });

  it('pays more XP for a win with a rarer card', () => {
    expect(xpForBattle('player', 'legendary')).toBeGreaterThan(
      xpForBattle('player', 'common'),
    );
    expect(xpForBattle('rival', 'common')).toBeLessThan(xpForBattle('player', 'common'));
  });
});
