import type {ArenaSave} from '../types';

/** Progress that follows the account across phones. */
export type CloudStats = {
  xp: number;
  wins: number;
  losses: number;
  battles: number;
  streak: number;
  bestStreak: number;
  lastPackDate: string | null;
  /** Time of the newest change. Used to pick the active streak. */
  at: number;
};

const toInt = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
};

export function statsOf(save: ArenaSave): CloudStats {
  return {
    xp: toInt(save.xp),
    wins: toInt(save.wins),
    losses: toInt(save.losses),
    battles: toInt(save.battles),
    streak: toInt(save.streak),
    bestStreak: toInt(save.bestStreak),
    lastPackDate: save.lastPackDate ?? null,
    at: toInt(save.statsAt),
  };
}

/** Read the stats JSON that the cloud function returns. */
export function parseCloudStats(value: unknown): CloudStats | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  const raw = value as Record<string, unknown>;
  const date = raw.lastPackDate;
  return {
    xp: toInt(raw.xp),
    wins: toInt(raw.wins),
    losses: toInt(raw.losses),
    battles: toInt(raw.battles),
    streak: toInt(raw.streak),
    bestStreak: toInt(raw.bestStreak),
    lastPackDate: typeof date === 'string' && date.length > 0 ? date : null,
    at: toInt(raw.at),
  };
}

/**
 * Merge two copies. Counters take the larger value, so progress from two
 * phones adds up. The active streak comes from the side with the newer change.
 */
export function mergeStats(local: CloudStats, cloud: CloudStats | null): CloudStats {
  if (!cloud) {
    return local;
  }
  const localNewer = local.at >= cloud.at;
  const packLocal = local.lastPackDate ?? '';
  const packCloud = cloud.lastPackDate ?? '';
  const lastPackDate = packLocal >= packCloud ? packLocal : packCloud;
  return {
    xp: Math.max(local.xp, cloud.xp),
    wins: Math.max(local.wins, cloud.wins),
    losses: Math.max(local.losses, cloud.losses),
    battles: Math.max(local.battles, cloud.battles),
    streak: localNewer ? local.streak : cloud.streak,
    bestStreak: Math.max(local.bestStreak, cloud.bestStreak),
    lastPackDate: lastPackDate === '' ? null : lastPackDate,
    at: Math.max(local.at, cloud.at),
  };
}

export function sameStats(a: CloudStats, b: CloudStats): boolean {
  return (
    a.xp === b.xp &&
    a.wins === b.wins &&
    a.losses === b.losses &&
    a.battles === b.battles &&
    a.streak === b.streak &&
    a.bestStreak === b.bestStreak &&
    a.lastPackDate === b.lastPackDate &&
    a.at === b.at
  );
}
