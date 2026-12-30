import {buildCard, cardNumberLabel, rankCards, tierGroups} from '../src/lib/card';
import type {ArenaCard, RawAnalysis} from '../src/types';
import {buildDailyPack, buildShowcaseCards, todayKey} from '../src/lib/samples';

const raw = (overrides: Partial<RawAnalysis> = {}): RawAnalysis => ({
  uri: '/data/user/0/com.photocardarena/files/cards/abc.jpg',
  width: 1200,
  height: 900,
  capturedAt: new Date(2026, 11, 29, 17, 5).getTime(),
  exifTime: true,
  laplacianVariance: 640,
  meanLuma: 148,
  stdLuma: 61,
  meanSaturation: 0.5,
  colorfulness: 48,
  thirdsBalance: 0.86,
  darkRatio: 0.06,
  brightRatio: 0.03,
  labels: [
    {text: 'Food', confidence: 0.9},
    {text: 'Dish', confidence: 0.82},
    {text: 'Cuisine', confidence: 0.7},
  ],
  dominantColors: ['#D97A33', '#3A2418', '#F0D9A8'],
  ...overrides,
});

const make = (overrides: Partial<RawAnalysis> = {}, number = 1): ArenaCard =>
  buildCard({
    raw: raw(overrides),
    art: {kind: 'file', path: '/files/cards/abc.jpg'},
    number,
    id: 'card-abc',
  });

describe('card generation', () => {
  it('turns a sharp golden-hour food photo into a strong food card', () => {
    const card = make();
    expect(card.type).toBe('Food');
    expect(card.hp).toBeGreaterThan(80);
    expect(card.power).toBeGreaterThan(850);
    expect(['S', 'A']).toContain(card.tier);
    expect(['epic', 'legendary']).toContain(card.rarity);
    expect(card.moves.length).toBeGreaterThanOrEqual(3);
    expect(card.moves.length).toBeLessThanOrEqual(4);
    expect(card.name.split(' ').length).toBeGreaterThanOrEqual(2);
    expect(card.time.label).toBe('Golden Hour');
    expect(card.flavour.length).toBeGreaterThan(10);
    expect(card.qualityOverall).toBeGreaterThan(75);
  });

  it('is deterministic for the same photo and id', () => {
    const a = make();
    const b = make();
    expect(a.name).toBe(b.name);
    expect(a.power).toBe(b.power);
    expect(a.rarity).toBe(b.rarity);
    expect(a.moves.map(m => m.name)).toEqual(b.moves.map(m => m.name));
    expect(a.hp).toBe(b.hp);
  });

  it('makes a weaker card from a dark, blurry photo', () => {
    const bad = make({
      laplacianVariance: 6,
      meanLuma: 34,
      stdLuma: 12,
      meanSaturation: 0.08,
      colorfulness: 4,
      thirdsBalance: 0.2,
      darkRatio: 0.8,
      labels: [],
      dominantColors: ['#15121A'],
    });
    expect(bad.type).toBe('Night');
    expect(bad.typeSource).toBe('colour');
    expect(bad.rarity).toBe('common');
    expect(bad.power).toBeLessThan(600);
    expect(bad.tier).toBe('C');
    expect(bad.hp).toBeLessThan(100);
  });

  it('keeps HP and power in a sane range', () => {
    const ids = ['a', 'b', 'c', 'd', 'e'];
    ids.forEach((id, i) => {
      const card = buildCard({
        raw: raw({uri: `/tmp/${id}.jpg`, laplacianVariance: 30 + i * 260}),
        art: {kind: 'file', path: `/tmp/${id}.jpg`},
        number: i + 1,
        id: `id-${id}`,
      });
      expect(card.hp).toBeGreaterThanOrEqual(40);
      expect(card.hp).toBeLessThanOrEqual(140);
      expect(card.power).toBeGreaterThanOrEqual(0);
      expect(card.power).toBeLessThanOrEqual(1000);
      expect(card.rarity === 'legendary' ? card.holo : !card.holo || card.rarity === 'epic').toBe(true);
    });
  });

  it('formats the collector number', () => {
    expect(cardNumberLabel(7)).toBe('007 / 999');
  });
});

describe('ranking', () => {
  it('sorts by power and groups by tier without losing cards', () => {
    const cards = buildShowcaseCards(1);
    const ranked = rankCards(cards);
    expect(ranked).toHaveLength(cards.length);
    for (let i = 1; i < ranked.length; i += 1) {
      expect(ranked[i - 1].power).toBeGreaterThanOrEqual(ranked[i].power);
    }
    const groups = tierGroups(cards);
    const total = groups.S.length + groups.A.length + groups.B.length + groups.C.length;
    expect(total).toBe(cards.length);
  });
});

describe('daily pack', () => {
  it('gives three stable, unique cards for a date', () => {
    const first = buildDailyPack('2026-12-29', 10);
    const second = buildDailyPack('2026-12-29', 10);
    expect(first).toHaveLength(3);
    expect(new Set(first.map(c => c.id)).size).toBe(3);
    expect(first.map(c => c.name)).toEqual(second.map(c => c.name));
    expect(first.map(c => c.number)).toEqual([10, 11, 12]);
  });

  it('changes the pack on another day', () => {
    const a = buildDailyPack('2026-12-29', 1).map(c => c.id);
    const b = buildDailyPack('2026-12-30', 1).map(c => c.id);
    expect(a).not.toEqual(b);
  });

  it('builds a stable today key', () => {
    expect(todayKey(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});
