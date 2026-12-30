import type {
  ArenaCard,
  BattleResult,
  BattleRound,
  CardArt,
  CardStats,
  CardType,
  Move,
  Rarity,
  Tier,
} from '../types';
import {seededRandom} from './naming';
import {generateMoves, generateName} from './naming';
import {tierForPower} from './scoring';

export type Combatant = {
  name: string;
  type: CardType;
  rarity: Rarity;
  hp: number;
  maxHp: number;
  stats: CardStats;
  moves: Move[];
  power: number;
};

export type RivalCard = Combatant & {
  tier: Tier;
  title: string;
  isRival: true;
  art?: CardArt;
};

const RIVAL_ART_KEYS: Record<CardType, string> = {
  Food: 'food',
  Person: 'portrait',
  Pet: 'cat',
  Sky: 'sky',
  Plant: 'plant',
  Building: 'city',
  Document: 'desk',
  Night: 'street',
  Street: 'street',
  Artifact: 'desk',
};

const RIVAL_TYPES: CardType[] = [
  'Night',
  'Street',
  'Building',
  'Artifact',
  'Sky',
  'Document',
  'Plant',
];

const RIVAL_EPITHETS = [
  'the Gatekeeper',
  'of the Back Alleys',
  'the Rooftop Regular',
  'the Unbeaten',
  'of the Night Shift',
  'the Frame Breaker',
  'the Quiet Threat',
];

export function generateRival(playerPower: number, seed = Date.now()): RivalCard {
  const rng = seededRandom(seed >>> 0);
  const power = Math.max(300, Math.round(playerPower + (rng() * 180 - 100)));
  const type = RIVAL_TYPES[Math.floor(rng() * RIVAL_TYPES.length)];
  const rarity: Rarity =
    power >= 900
      ? 'legendary'
      : power >= 810
        ? 'epic'
        : power >= 720
          ? 'rare'
          : power >= 590
            ? 'uncommon'
            : 'common';
  const hp = Math.round(40 + power * 0.09);
  const {name} = generateName(type, rarity, rng);
  const stats = {
    atk: 50 + Math.round(rng() * 55) + Math.round(power / 40),
    def: 45 + Math.round(rng() * 50),
    spd: 40 + Math.round(rng() * 50),
    luck: 30 + Math.round(rng() * 40),
  };
  const moves = generateMoves(type, rng, stats.atk, rarity);
  return {
    name,
    title: RIVAL_EPITHETS[Math.floor(rng() * RIVAL_EPITHETS.length)],
    type,
    rarity,
    hp,
    maxHp: hp,
    stats,
    moves,
    power,
    tier: tierForPower(power),
    isRival: true,
    art: {kind: 'art', key: RIVAL_ART_KEYS[type] ?? 'city'},
  };
}

const damageFor = (
  attacker: Combatant,
  defender: Combatant,
  move: Move,
  roll: number,
): {damage: number; crit: boolean} => {
  const crit = roll > 0.88;
  const variance = 0.85 + (roll % 0.3);
  const raw =
    move.power * (0.62 + attacker.stats.atk / 230) * variance -
    defender.stats.def * 0.13;
  const damage = Math.max(5, Math.round(raw * (crit ? 1.6 : 1)));
  return {damage, crit};
};

export const MAX_ROUNDS = 14;

/** One round of battle: each side uses the chosen move, faster card first. */
export function playRound(
  player: Combatant,
  rival: Combatant,
  playerMoveIndex: number,
  rivalMoveIndex: number,
  hp: {playerHp: number; rivalHp: number},
  startIndex: number,
  rng: () => number = Math.random,
): {rounds: BattleRound[]; playerHp: number; rivalHp: number} {
  let playerHp = hp.playerHp;
  let rivalHp = hp.rivalHp;
  const rounds: BattleRound[] = [];
  const playerFirst = player.stats.spd >= rival.stats.spd;

  const strike = (attacker: 'player' | 'rival'): void => {
    const me = attacker === 'player' ? player : rival;
    const foe = attacker === 'player' ? rival : player;
    const list = me.moves;
    if (!list.length) {
      return;
    }
    const pick = attacker === 'player' ? playerMoveIndex : rivalMoveIndex;
    const move = list[Math.abs(pick) % list.length];
    const {damage, crit} = damageFor(me, foe, move, rng());
    if (attacker === 'player') {
      rivalHp = Math.max(0, rivalHp - damage);
    } else {
      playerHp = Math.max(0, playerHp - damage);
    }
    rounds.push({
      index: startIndex + rounds.length,
      attacker,
      move: move.name,
      damage,
      crit,
      playerHp,
      rivalHp,
      note: crit ? 'Critical hit!' : move.flavour,
    });
  };

  if (playerFirst) {
    strike('player');
    if (rivalHp > 0) {
      strike('rival');
    }
  } else {
    strike('rival');
    if (playerHp > 0) {
      strike('player');
    }
  }
  return {rounds, playerHp, rivalHp};
}

/** Build the final result from the HP and rounds so far. */
export function finishBattle(
  player: Combatant,
  rival: Combatant,
  playerHp: number,
  rivalHp: number,
  rounds: BattleRound[],
): BattleResult {
  let winner: BattleResult['winner'];
  if (playerHp > 0 && rivalHp === 0) {
    winner = 'player';
  } else if (rivalHp > 0 && playerHp === 0) {
    winner = 'rival';
  } else if (playerHp === rivalHp) {
    winner = 'draw';
  } else if (playerHp / Math.max(1, player.maxHp) > rivalHp / Math.max(1, rival.maxHp)) {
    winner = 'player';
  } else {
    winner = 'rival';
  }

  const headline =
    winner === 'player'
      ? `${player.name} takes the round!`
      : winner === 'rival'
        ? `${rival.name} holds the Arena.`
        : 'Both cards stand. A draw.';

  return {winner, rounds, playerHp, rivalHp, xp: 0, headline};
}

/**
 * Simulate a quick battle. Pure and seedable so it can be tested.
 * Faster card strikes first each round; a card faints at 0 HP.
 */
export function simulateBattle(
  player: Combatant,
  rival: Combatant,
  rng: () => number = Math.random,
): BattleResult {
  let playerHp = player.hp;
  let rivalHp = rival.hp;
  let rounds: BattleRound[] = [];
  let index = 0;

  while (index < MAX_ROUNDS && playerHp > 0 && rivalHp > 0) {
    const outcome = playRound(
      player,
      rival,
      index,
      index,
      {playerHp, rivalHp},
      rounds.length,
      rng,
    );
    rounds = [...rounds, ...outcome.rounds];
    playerHp = outcome.playerHp;
    rivalHp = outcome.rivalHp;
    index += 1;
  }

  return finishBattle(player, rival, playerHp, rivalHp, rounds);
}

export const cardToCombatant = (card: ArenaCard): Combatant => ({
  name: card.name,
  type: card.type,
  rarity: card.rarity,
  hp: card.maxHp,
  maxHp: card.maxHp,
  stats: card.stats,
  moves: card.moves,
  power: card.power,
});
