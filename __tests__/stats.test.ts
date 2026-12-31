import {
  mergeStats,
  parseCloudStats,
  sameStats,
  statsOf,
  type CloudStats,
} from '../src/lib/stats';
import {EMPTY_SAVE} from '../src/types';

const base: CloudStats = {
  xp: 0,
  wins: 0,
  losses: 0,
  battles: 0,
  streak: 0,
  bestStreak: 0,
  lastPackDate: null,
  at: 0,
};

describe('cloud stats merge', () => {
  it('keeps the larger counter from two phones', () => {
    const local = {...base, xp: 200, wins: 5, losses: 1, battles: 6, bestStreak: 4, at: 10};
    const cloud = {...base, xp: 160, wins: 3, losses: 4, battles: 7, bestStreak: 3, at: 20};
    const merged = mergeStats(local, cloud);
    expect(merged.xp).toBe(200);
    expect(merged.wins).toBe(5);
    expect(merged.losses).toBe(4);
    expect(merged.battles).toBe(7);
    expect(merged.bestStreak).toBe(4);
    expect(merged.at).toBe(20);
  });

  it('takes the active streak from the newer side', () => {
    const local = {...base, streak: 3, at: 50};
    const cloud = {...base, streak: 1, at: 40};
    expect(mergeStats(local, cloud).streak).toBe(3);
    expect(mergeStats({...local, at: 30}, cloud).streak).toBe(1);
  });

  it('keeps the newest pack date and change time', () => {
    const local = {...base, lastPackDate: '2026-12-31', at: 100};
    const cloud = {...base, lastPackDate: '2026-12-30', at: 200};
    const merged = mergeStats(local, cloud);
    expect(merged.lastPackDate).toBe('2026-12-31');
    expect(merged.at).toBe(200);
  });

  it('returns the local copy when there is no cloud copy yet', () => {
    const local = {...base, xp: 42, at: 7};
    expect(mergeStats(local, null)).toBe(local);
  });

  it('parses a cloud row and fills missing values with zero', () => {
    expect(parseCloudStats(null)).toBeNull();
    expect(
      parseCloudStats({xp: 120, lastPackDate: '2026-12-31', at: 99}),
    ).toEqual({
      xp: 120,
      wins: 0,
      losses: 0,
      battles: 0,
      streak: 0,
      bestStreak: 0,
      lastPackDate: '2026-12-31',
      at: 99,
    });
    expect(parseCloudStats({xp: 'bad'})?.xp).toBe(0);
  });

  it('reads stats from a save and compares copies', () => {
    const save = {...EMPTY_SAVE, xp: 30, streak: 2, statsAt: 555};
    const stats = statsOf(save);
    expect(stats.xp).toBe(30);
    expect(stats.at).toBe(555);
    expect(sameStats(stats, statsOf(save))).toBe(true);
    expect(sameStats(stats, {...stats, xp: 31})).toBe(false);
  });
});
