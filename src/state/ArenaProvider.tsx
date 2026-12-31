import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
} from 'react';
import {
  EMPTY_SAVE,
  type ArenaCard,
  type ArenaSave,
  type Rarity,
  type Tier,
} from '../types';
import {rankCards, tierGroups} from '../lib/card';
import {levelForXp, type LevelInfo} from '../lib/scoring';
import type {CloudStats} from '../lib/stats';
import {deleteFile, readStore, writeStore} from '../native/arena';

/** Local key for the offline binder. Signed-in accounts use their user id. */
const GUEST_KEY = 'guest';

type StoreFile = {version: 2; saves: Record<string, ArenaSave>};

/** Read the binder file. Old single-binder files become the guest binder. */
function readSaves(raw: string | null): Record<string, ArenaSave> {
  if (!raw) {
    return {};
  }
  try {
    const parsed = JSON.parse(raw);
    if (parsed && parsed.version === 2 && parsed.saves && typeof parsed.saves === 'object') {
      return parsed.saves as Record<string, ArenaSave>;
    }
    if (parsed && parsed.version === 1 && Array.isArray(parsed.cards)) {
      return {[GUEST_KEY]: parsed as ArenaSave};
    }
  } catch {
    // A broken save file should never block the app. Start fresh.
  }
  return {};
}

function isValidSave(value: ArenaSave | undefined): value is ArenaSave {
  return Boolean(value && value.version === 1 && Array.isArray(value.cards));
}

type Action =
  | {type: 'hydrate'; save: ArenaSave}
  | {type: 'addCards'; cards: ArenaCard[]}
  | {type: 'deleteCard'; id: string; at: number}
  | {
      type: 'recordBattle';
      winner: 'player' | 'rival' | 'draw';
      xp: number;
    }
  | {type: 'markPack'; date: string}
  | {type: 'mergeDeleted'; items: {id: string; at: number}[]}
  | {type: 'applyStats'; stats: CloudStats}
  | {type: 'reset'};

function reducer(state: ArenaSave, action: Action): ArenaSave {
  switch (action.type) {
    case 'hydrate':
      return {...EMPTY_SAVE, ...action.save};
    case 'addCards': {
      if (action.cards.length === 0) {
        return state;
      }
      let cards = state.cards;
      let changed = false;
      const dead = new Set((state.deleted ?? []).map(item => item.id));
      for (const card of action.cards) {
        if (dead.has(card.id)) {
          continue;
        }
        const index = cards.findIndex(item => item.id === card.id);
        if (index < 0) {
          cards = [...cards, card];
          changed = true;
          continue;
        }
        const existing = cards[index];
        // A cloud copy with a real photo link upgrades placeholder art,
        // but never replaces the local photo file on this phone.
        if (
          card.art.kind === 'url' &&
          existing.art.kind !== 'url' &&
          existing.art.kind !== 'file'
        ) {
          cards = cards.map((item, i) =>
            i === index ? {...item, art: card.art} : item,
          );
          changed = true;
        }
      }
      return changed ? {...state, cards} : state;
    }
    case 'deleteCard': {
      const deleted = state.deleted ?? [];
      const nextDeleted = deleted.some(item => item.id === action.id)
        ? deleted
        : [...deleted, {id: action.id, at: action.at}];
      return {
        ...state,
        cards: state.cards.filter(card => card.id !== action.id),
        deleted: nextDeleted,
      };
    }
    case 'recordBattle': {
      const battles = state.battles + 1;
      if (action.winner === 'player') {
        const streak = state.streak + 1;
        return {
          ...state,
          battles,
          wins: state.wins + 1,
          streak,
          bestStreak: Math.max(state.bestStreak, streak),
          xp: state.xp + action.xp,
          statsAt: Date.now(),
        };
      }
      if (action.winner === 'rival') {
        return {
          ...state,
          battles,
          losses: state.losses + 1,
          streak: 0,
          xp: state.xp + action.xp,
          statsAt: Date.now(),
        };
      }
      return {
        ...state,
        battles,
        xp: state.xp + action.xp,
        statsAt: Date.now(),
      };
    }
    case 'markPack':
      return {
        ...state,
        lastPackDate: action.date,
        seenIntro: true,
        statsAt: Date.now(),
      };
    case 'mergeDeleted': {
      const deleted = state.deleted ?? [];
      const seen = new Set(deleted.map(item => item.id));
      const added = action.items.filter(item => {
        if (seen.has(item.id)) {
          return false;
        }
        seen.add(item.id);
        return true;
      });
      return added.length > 0
        ? {...state, deleted: [...deleted, ...added]}
        : state;
    }
    case 'applyStats':
      return {
        ...state,
        xp: action.stats.xp,
        wins: action.stats.wins,
        losses: action.stats.losses,
        battles: action.stats.battles,
        streak: action.stats.streak,
        bestStreak: action.stats.bestStreak,
        lastPackDate: action.stats.lastPackDate,
        statsAt: action.stats.at,
      };
    case 'reset':
      return EMPTY_SAVE;
    default:
      return state;
  }
}

type ArenaContextValue = {
  save: ArenaSave;
  ready: boolean;
  /** Binder that is loaded now: 'guest' or a user id. */
  owner: string;
  ranked: ArenaCard[];
  tiers: Record<Tier, ArenaCard[]>;
  level: LevelInfo;
  addCards: (cards: ArenaCard[]) => void;
  /** Move cards and delete markers from the guest binder into the current account binder. */
  claimGuestCards: () => {cards: ArenaCard[]; deleted: {id: string; at: number}[]};
  /** Apply merged cloud progress (XP, streak, pack date). */
  applyStats: (stats: CloudStats) => void;
  deleteCard: (card: ArenaCard) => Promise<void>;
  recordBattle: (winner: 'player' | 'rival' | 'draw', xp: number, rarity: Rarity) => void;
  markPack: (date: string) => void;
  resetArena: () => void;
  nextNumber: () => number;
};

const ArenaContext = createContext<ArenaContextValue | null>(null);

export function ArenaProvider({
  children,
  seed,
  accountId = null,
  authLoading = false,
}: {
  children: React.ReactNode;
  seed?: Partial<ArenaSave>;
  /** Signed-in user id, or null for the offline guest binder. */
  accountId?: string | null;
  /** Wait for the auth check before loading a binder. */
  authLoading?: boolean;
}): React.JSX.Element {
  const accountKey = accountId ?? GUEST_KEY;
  const [save, dispatch] = useReducer(reducer, {...EMPTY_SAVE, ...(seed ?? {})});
  const [ready, setReady] = React.useState(Boolean(seed));
  const [owner, setOwner] = React.useState(accountKey);

  const savesRef = useRef<Record<string, ArenaSave>>({});
  const saveRef = useRef(save);
  saveRef.current = save;
  const ownerRef = useRef(accountKey);
  const loadedRef = useRef(false);

  // Load the binder for the signed-in account, or the guest binder when signed out.
  useEffect(() => {
    if (seed || authLoading) {
      return undefined;
    }
    let cancelled = false;
    (async () => {
      if (!loadedRef.current) {
        try {
          const raw = await readStore();
          if (cancelled) {
            return;
          }
          savesRef.current = readSaves(raw);
        } catch {
          if (cancelled) {
            return;
          }
          savesRef.current = {};
        }
        loadedRef.current = true;
      } else if (ownerRef.current !== accountKey) {
        // Keep the binder of the account we are leaving.
        savesRef.current[ownerRef.current] = saveRef.current;
      }
      if (cancelled) {
        return;
      }
      ownerRef.current = accountKey;
      const stored = savesRef.current[accountKey];
      dispatch({type: 'hydrate', save: isValidSave(stored) ? stored : EMPTY_SAVE});
      setOwner(accountKey);
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [accountKey, authLoading, seed]);

  useEffect(() => {
    if (!ready || seed || owner !== accountKey) {
      return undefined;
    }
    savesRef.current[accountKey] = save;
    const timer = setTimeout(() => {
      const file: StoreFile = {version: 2, saves: savesRef.current};
      writeStore(JSON.stringify(file)).catch(() => {});
    }, 250);
    return () => clearTimeout(timer);
  }, [save, ready, seed, accountKey, owner]);

  const ranked = useMemo(() => rankCards(save.cards), [save.cards]);
  const tiers = useMemo(() => tierGroups(save.cards), [save.cards]);
  const level = useMemo(() => levelForXp(save.xp), [save.xp]);

  const addCards = useCallback((cards: ArenaCard[]) => {
    dispatch({type: 'addCards', cards});
  }, []);

  const claimGuestCards = useCallback(
    (): {cards: ArenaCard[]; deleted: {id: string; at: number}[]} => {
      const guestSave = savesRef.current[GUEST_KEY];
      if (!isValidSave(guestSave)) {
        return {cards: [], deleted: []};
      }
      const guestDeleted = Array.isArray(guestSave.deleted)
        ? guestSave.deleted
        : [];
      const dead = new Set<string>();
      guestDeleted.forEach(item => dead.add(item.id));
      (saveRef.current.deleted ?? []).forEach(item => dead.add(item.id));
      const owned = new Set(saveRef.current.cards.map(card => card.id));
      const moved = guestSave.cards.filter(
        card => !owned.has(card.id) && !dead.has(card.id),
      );
      if (moved.length === 0 && guestDeleted.length === 0) {
        return {cards: [], deleted: []};
      }
      delete savesRef.current[GUEST_KEY];
      if (guestDeleted.length > 0) {
        dispatch({type: 'mergeDeleted', items: guestDeleted});
      }
      if (moved.length > 0) {
        dispatch({type: 'addCards', cards: moved});
      }
      return {cards: moved, deleted: guestDeleted};
    },
    [],
  );

  const deleteCard = useCallback(
    async (card: ArenaCard) => {
      dispatch({type: 'deleteCard', id: card.id, at: Date.now()});
      if (card.art.kind === 'file') {
        try {
          await deleteFile(card.art.path);
        } catch {
          // The card is already gone from the binder.
        }
      }
    },
    [],
  );

  const recordBattle = useCallback(
    (winner: 'player' | 'rival' | 'draw', xp: number, _rarity: Rarity) => {
      dispatch({type: 'recordBattle', winner, xp});
    },
    [],
  );

  const markPack = useCallback((date: string) => {
    dispatch({type: 'markPack', date});
  }, []);

  const applyStats = useCallback((stats: CloudStats) => {
    dispatch({type: 'applyStats', stats});
  }, []);

  const resetArena = useCallback(() => {
    const cards = saveRef.current.cards;
    dispatch({type: 'reset'});
    for (const card of cards) {
      if (card.art.kind === 'file') {
        deleteFile(card.art.path).catch(() => {});
      }
    }
  }, []);

  const nextNumber = useCallback(
    () => save.cards.reduce((max, card) => Math.max(max, card.number), 0) + 1,
    [save.cards],
  );

  const value = useMemo<ArenaContextValue>(
    () => ({
      save,
      ready,
      owner,
      ranked,
      tiers,
      level,
      addCards,
      claimGuestCards,
      applyStats,
      deleteCard,
      recordBattle,
      markPack,
      resetArena,
      nextNumber,
    }),
    [
      save,
      ready,
      owner,
      ranked,
      tiers,
      level,
      addCards,
      claimGuestCards,
      applyStats,
      deleteCard,
      recordBattle,
      markPack,
      resetArena,
      nextNumber,
    ],
  );

  return <ArenaContext.Provider value={value}>{children}</ArenaContext.Provider>;
}

export function useArena(): ArenaContextValue {
  const value = useContext(ArenaContext);
  if (!value) {
    throw new Error('useArena must be used inside ArenaProvider');
  }
  return value;
}
