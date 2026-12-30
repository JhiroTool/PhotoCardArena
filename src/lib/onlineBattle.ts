import {supabase} from './supabase';
import type {Combatant, RivalCard} from './battle';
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

/** The card facts both players need to simulate and render a battle. */
export type BattleCardPayload = {
  id: string;
  name: string;
  title: string;
  type: CardType;
  rarity: Rarity;
  tier: Tier;
  power: number;
  hp: number;
  maxHp: number;
  stats: CardStats;
  moves: Move[];
  art?: CardArt;
};

/** Live state of a friend battle, stored in the room result column.
 *  Host card is always "player", guest card is always "rival". */
export type FriendBattleState = {
  live: true;
  game: number;
  rounds: BattleRound[];
  hostHp: number;
  guestHp: number;
  hostMove: number | null;
  guestMove: number | null;
  turn: 'host' | 'guest';
  seq: number;
};

/** A finished friend battle. game counts rematches in the same room. */
export type FriendBattleResult = BattleResult & {game?: number};

export function isLiveBattleState(
  value: FriendBattleResult | FriendBattleState | null | undefined,
): value is FriendBattleState {
  return !!value && (value as FriendBattleState).live === true;
}

export type OnlineRoom = {
  id: string;
  code: string;
  host_id: string;
  host_name: string | null;
  host_card: BattleCardPayload;
  guest_id: string | null;
  guest_name: string | null;
  guest_card: BattleCardPayload | null;
  status: 'waiting' | 'ready' | 'done';
  result: FriendBattleResult | FriendBattleState | null;
  created_at: string;
};

export type RoomResult = {room: OnlineRoom | null; error: string | null};

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function makeRoomCode(): string {
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

export function cardPayload(card: ArenaCard, art: CardArt = card.art): BattleCardPayload {
  return {
    id: card.id,
    name: card.name,
    title: card.title,
    type: card.type,
    rarity: card.rarity,
    tier: card.tier,
    power: card.power,
    hp: card.maxHp,
    maxHp: card.maxHp,
    stats: card.stats,
    moves: card.moves,
    art,
  };
}

// A local photo file only exists on this phone. Upload it so the other player can see it.
async function roomArt(card: ArenaCard, userId: string): Promise<CardArt> {
  if (card.art.kind !== 'file') {
    return card.art;
  }
  try {
    const localPath = card.art.path;
    const response = await fetch(
      localPath.startsWith('file://') ? localPath : `file://${localPath}`,
    );
    const blob = await response.blob();
    const storagePath = `${userId}/${card.id}.jpg`;
    const {error} = await supabase.storage
      .from('card-art')
      .upload(storagePath, blob, {upsert: true});
    if (!error) {
      const {data} = supabase.storage.from('card-art').getPublicUrl(storagePath);
      if (data?.publicUrl) {
        return {kind: 'url', url: data.publicUrl};
      }
    }
  } catch (e) {
    console.warn('room art upload error', e);
  }
  return {kind: 'art', key: 'portrait'};
}

export function payloadAsCombatant(payload: BattleCardPayload): Combatant {
  return {
    name: payload.name,
    type: payload.type,
    rarity: payload.rarity,
    hp: payload.maxHp,
    maxHp: payload.maxHp,
    stats: payload.stats,
    moves: payload.moves,
    power: payload.power,
  };
}

export function payloadAsRival(payload: BattleCardPayload): RivalCard {
  return {
    ...payloadAsCombatant(payload),
    tier: payload.tier,
    title: payload.title,
    isRival: true,
    art: payload.art,
  };
}

export async function createRoom(
  userId: string,
  userName: string,
  card: ArenaCard,
): Promise<RoomResult> {
  const art = await roomArt(card, userId);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const code = makeRoomCode();
    const {data, error} = await supabase
      .from('battle_rooms')
      .insert({
        code,
        host_id: userId,
        host_name: userName,
        host_card: cardPayload(card, art),
        status: 'waiting',
      })
      .select('*')
      .single();
    if (!error && data) {
      return {room: data as OnlineRoom, error: null};
    }
    if (error && !/duplicate|unique/i.test(error.message)) {
      return {room: null, error: error.message};
    }
  }
  return {room: null, error: 'Could not create a room. Try again.'};
}

export async function joinRoom(
  code: string,
  userId: string,
  userName: string,
  card: ArenaCard,
): Promise<RoomResult> {
  const clean = code.trim().toUpperCase();
  const {data, error} = await supabase
    .from('battle_rooms')
    .select('*')
    .eq('code', clean)
    .eq('status', 'waiting')
    .is('guest_id', null)
    .maybeSingle();
  if (error) {
    return {room: null, error: error.message};
  }
  if (!data) {
    return {room: null, error: 'Room not found. Check the code.'};
  }
  const room = data as OnlineRoom;
  if (room.host_id === userId) {
    return {room: null, error: 'That is your own room. Share the code with a friend.'};
  }
  const art = await roomArt(card, userId);
  const {data: updated, error: updateError} = await supabase
    .from('battle_rooms')
    .update({
      guest_id: userId,
      guest_name: userName,
      guest_card: cardPayload(card, art),
      status: 'ready',
      updated_at: new Date().toISOString(),
    })
    .eq('id', room.id)
    .is('guest_id', null)
    .select('*')
    .single();
  if (updateError || !updated) {
    return {
      room: null,
      error: updateError?.message ?? 'Someone already joined this room.',
    };
  }
  return {room: updated as OnlineRoom, error: null};
}

export async function fetchRoom(id: string): Promise<OnlineRoom | null> {
  const {data, error} = await supabase
    .from('battle_rooms')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error || !data) {
    return null;
  }
  return data as OnlineRoom;
}

export async function saveRoomState(id: string, state: FriendBattleState): Promise<boolean> {
  const {error} = await supabase
    .from('battle_rooms')
    .update({result: state, status: 'ready', updated_at: new Date().toISOString()})
    .eq('id', id);
  return !error;
}

export async function saveRoomResult(id: string, result: BattleResult): Promise<boolean> {
  const {error} = await supabase
    .from('battle_rooms')
    .update({result, status: 'done', updated_at: new Date().toISOString()})
    .eq('id', id);
  return !error;
}

export async function cancelRoom(id: string): Promise<void> {
  await supabase.from('battle_rooms').delete().eq('id', id).eq('status', 'waiting');
}
