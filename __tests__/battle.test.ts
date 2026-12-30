import {
  cardToCombatant,
  generateRival,
  simulateBattle,
  type Combatant,
} from '../src/lib/battle';
import {buildShowcaseCards} from '../src/lib/samples';
import {seededRandom} from '../src/lib/naming';

const cards = buildShowcaseCards(1);

describe('battle simulation', () => {
  it('always ends with HP at or above zero and a log', () => {
    const player = cardToCombatant(cards[0]);
    const rival = generateRival(player.power, 1234);
    const result = simulateBattle(player, rival, seededRandom(7));
    expect(result.rounds.length).toBeGreaterThan(0);
    expect(result.rounds.length).toBeLessThanOrEqual(28);
    expect(result.playerHp).toBeGreaterThanOrEqual(0);
    expect(result.rivalHp).toBeGreaterThanOrEqual(0);
    expect(result.playerHp).toBeLessThanOrEqual(player.maxHp);
    expect(['player', 'rival', 'draw']).toContain(result.winner);
    expect(result.headline.length).toBeGreaterThan(5);
    const last = result.rounds[result.rounds.length - 1];
    expect(last.playerHp).toBe(result.playerHp);
    expect(last.rivalHp).toBe(result.rivalHp);
  });

  it('is reproducible with the same seed', () => {
    const player = cardToCombatant(cards[1]);
    const rival = generateRival(player.power, 42);
    const a = simulateBattle(player, rival, seededRandom(99));
    const b = simulateBattle(player, rival, seededRandom(99));
    expect(a.winner).toBe(b.winner);
    expect(a.rounds).toEqual(b.rounds);
  });

  it('favours the much stronger card over many runs', () => {
    const strong: Combatant = {
      ...cardToCombatant(cards[0]),
      stats: {atk: 190, def: 150, spd: 150, luck: 90},
      hp: 160,
      maxHp: 160,
    };
    const weak: Combatant = {
      ...cardToCombatant(cards[6]),
      stats: {atk: 30, def: 20, spd: 20, luck: 10},
      hp: 60,
      maxHp: 60,
    };
    const rng = seededRandom(2026);
    let wins = 0;
    for (let i = 0; i < 40; i += 1) {
      if (simulateBattle(strong, weak, rng).winner === 'player') {
        wins += 1;
      }
    }
    expect(wins).toBeGreaterThan(34);
  });

  it('generates a rival near the player power', () => {
    for (let seed = 1; seed < 12; seed += 1) {
      const rival = generateRival(800, seed * 991);
      expect(rival.power).toBeGreaterThan(600);
      expect(rival.power).toBeLessThan(1000);
      expect(rival.moves.length).toBeGreaterThanOrEqual(3);
      expect(rival.hp).toBeGreaterThan(50);
      expect(['S', 'A', 'B']).toContain(rival.tier);
    }
  });
});
