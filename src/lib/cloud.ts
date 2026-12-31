import {supabase} from './supabase';
import {readCardFileBase64} from '../native/arena';
import {parseCloudStats, type CloudStats} from './stats';
import type {
  ArenaCard,
  CardArt,
  CardType,
  Rarity,
  Tier,
} from '../types';

export type CloudSyncStatus = {
  state: 'idle' | 'syncing' | 'ok' | 'error';
  error?: string;
  at?: number;
};

const CARD_TYPES: CardType[] = [
  'Food',
  'Person',
  'Pet',
  'Sky',
  'Plant',
  'Building',
  'Document',
  'Night',
  'Street',
  'Artifact',
];

const RARITIES: Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
const TIERS: Tier[] = ['S', 'A', 'B', 'C'];

const SAMPLE_KEY_BY_TYPE: Record<CardType, string> = {
  Food: 'food',
  Person: 'portrait',
  Pet: 'cat',
  Sky: 'sky',
  Plant: 'plant',
  Building: 'city',
  Document: 'desk',
  Night: 'city',
  Street: 'street',
  Artifact: 'desk',
};

/** A safe picture for a card when its photo file is not on this phone. */
export function fallbackArtForType(type: CardType): CardArt {
  return {kind: 'art', key: SAMPLE_KEY_BY_TYPE[type] ?? 'city'};
}

/** Push local progress and get the merged account progress back. */
export async function mergeProfileStats(
  stats: CloudStats,
): Promise<{stats: CloudStats | null; error?: string}> {
  const {data, error} = await supabase.rpc('merge_profile_stats', {
    p_stats: stats,
  });
  if (error) {
    return {stats: null, error: error.message};
  }
  const parsed = parseCloudStats(data);
  return parsed ? {stats: parsed} : {stats: null, error: 'Bad stats response.'};
}

export async function ensureProfile(userId: string, email: string): Promise<void> {
  // Only create the profile when it is missing. Do not reset XP or username.
  const {error} = await supabase.from('profiles').upsert(
    {id: userId, username: email.split('@')[0] || null},
    {onConflict: 'id', ignoreDuplicates: true},
  );
  if (error) console.warn('profile upsert error', error.message);
}

function hash32(text: string, seed: number): number {
  let h = (0x811c9dc5 ^ seed) >>> 0;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function formatUuid(hex: string): string {
  const versioned = hex.slice(0, 12) + '5' + hex.slice(13, 16) + '8' + hex.slice(17);
  return `${versioned.slice(0, 8)}-${versioned.slice(8, 12)}-${versioned.slice(12, 16)}-${versioned.slice(16, 20)}-${versioned.slice(20)}`;
}

/**
 * The cloud cards table stores a UUID id. Each account gets its own row for a
 * card, so two accounts with the same daily pack card never collide.
 */
export function cloudCardId(userId: string, cardId: string): string {
  const key = `${userId}:${cardId}`;
  const hex =
    hash32(key, 0).toString(16).padStart(8, '0') +
    hash32(key, 0x9e3779b9).toString(16).padStart(8, '0') +
    hash32(key, 0x85ebca6b).toString(16).padStart(8, '0') +
    hash32(key, 0xc2b2ae35).toString(16).padStart(8, '0');
  return formatUuid(hex);
}

/** Row id used by older app versions (no account in the hash). */
export function legacyCloudCardId(cardId: string): string {
  const hex =
    hash32(cardId, 0).toString(16).padStart(8, '0') +
    hash32(cardId, 0x9e3779b9).toString(16).padStart(8, '0') +
    hash32(cardId, 0x85ebca6b).toString(16).padStart(8, '0') +
    hash32(cardId, 0xc2b2ae35).toString(16).padStart(8, '0');
  return formatUuid(hex);
}

function safeFileId(cardId: string): string {
  return cardId.replace(/[^A-Za-z0-9._-]/g, '_');
}

const B64_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Decode a base64 string to bytes without relying on atob. */
function base64ToBytes(input: string): Uint8Array {
  const clean = input.replace(/[^A-Za-z0-9+/=]/g, '');
  let padding = 0;
  if (clean.endsWith('==')) {
    padding = 2;
  } else if (clean.endsWith('=')) {
    padding = 1;
  }
  const length = clean.length;
  const out = new Uint8Array(Math.max(0, Math.floor((length * 3) / 4) - padding));
  let p = 0;
  for (let i = 0; i < length; i += 4) {
    const c1 = B64_CHARS.indexOf(clean[i] ?? '');
    const c2 = B64_CHARS.indexOf(clean[i + 1] ?? '');
    const c3 = clean[i + 2] === '=' ? 0 : B64_CHARS.indexOf(clean[i + 2] ?? '');
    const c4 = clean[i + 3] === '=' ? 0 : B64_CHARS.indexOf(clean[i + 3] ?? '');
    if (c1 < 0 || c2 < 0) {
      break;
    }
    const n = (c1 << 18) | (c2 << 12) | ((c3 < 0 ? 0 : c3) << 6) | (c4 < 0 ? 0 : c4);
    if (p < out.length) out[p++] = (n >> 16) & 0xff;
    if (p < out.length) out[p++] = (n >> 8) & 0xff;
    if (p < out.length) out[p++] = n & 0xff;
  }
  return out;
}

/**
 * Read the photo bytes and upload them to the card-art bucket.
 * Android cannot fetch file:// URLs, so the native module reads the file.
 */
export async function uploadPhotoArt(
  card: ArenaCard,
  userId: string,
): Promise<{art: CardArt; error?: string}> {
  if (card.art.kind !== 'file') {
    return {art: card.art};
  }
  const localPath = card.art.path;
  const cleanPath = localPath.startsWith('file://') ? localPath.slice(7) : localPath;
  let bytes: ArrayBuffer | null = null;
  let contentType = 'image/jpeg';
  let missing = false;

  try {
    const base64 = await readCardFileBase64(cleanPath);
    if (base64) {
      const raw = base64ToBytes(base64);
      bytes = raw.buffer.slice(
        raw.byteOffset,
        raw.byteOffset + raw.byteLength,
      ) as ArrayBuffer;
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (!/missing/i.test(message)) {
      return {art: card.art, error: message || 'Could not read the card photo.'};
    }
    missing = true;
  }

  if (!bytes && !missing) {
    // Browser fallback.
    try {
      const response = await fetch(
        localPath.startsWith('file://') ? localPath : `file://${localPath}`,
      );
      if (response.ok) {
        const blob = await response.blob();
        const reader = blob as unknown as {
          arrayBuffer?: () => Promise<ArrayBuffer>;
        };
        if (typeof reader.arrayBuffer === 'function') {
          bytes = await reader.arrayBuffer();
          if (blob.type) {
            contentType = blob.type;
          }
        } else {
          missing = true;
        }
      } else {
        missing = true;
      }
    } catch {
      missing = true;
    }
  }

  if (!bytes) {
    // The photo file is gone. Save the card with sample art so it still shows.
    return {art: fallbackArtForType(card.type)};
  }

  const storagePath = `${userId}/${safeFileId(card.id)}.jpg`;
  const {error} = await supabase.storage
    .from('card-art')
    .upload(storagePath, bytes, {upsert: true, contentType});
  if (error) {
    return {art: card.art, error: error.message};
  }
  const {data} = supabase.storage.from('card-art').getPublicUrl(storagePath);
  if (!data?.publicUrl) {
    return {art: card.art, error: 'Could not build the photo link.'};
  }
  return {art: {kind: 'url', url: `${data.publicUrl}?v=${Date.now()}`}};
}

export async function syncCardToCloud(
  card: ArenaCard,
  userId: string,
): Promise<{success: boolean; error?: string; art?: CardArt}> {
  let art = card.art;
  if (card.art.kind === 'file') {
    const uploaded = await uploadPhotoArt(card, userId);
    if (uploaded.error) {
      // Do not save a row that points to a phone file. Retry later instead.
      return {success: false, error: uploaded.error};
    }
    art = uploaded.art;
  }

  const cardData = {
    id: card.id,
    number: card.number,
    name: card.name,
    type: card.type,
    power: card.power,
    rarity: card.rarity,
    tier: card.tier,
    holo: card.holo,
    width: card.width,
    height: card.height,
    createdAt: card.createdAt,
    photoTakenAt: card.photoTakenAt,
    art,
    qualityOverall: card.qualityOverall,
    labels: card.labels,
    time: card.time,
    hp: card.hp,
    maxHp: card.maxHp,
    moves: card.moves,
    stats: card.stats,
    flavour: card.flavour,
    title: card.title,
    typeConfidence: card.typeConfidence,
    typeSource: card.typeSource,
    quality: card.quality,
    dominantColors: card.dominantColors,
  };

  const rowId = cloudCardId(userId, card.id);
  const {error} = await supabase.from('cards').upsert(
    {
      id: rowId,
      user_id: userId,
      data: cardData,
      name: card.name || 'Unknown',
      number: card.number ?? 0,
      type: card.type || 'Artifact',
      power: card.power ?? 0,
      rarity: card.rarity || 'common',
      tier: card.tier || 'C',
      width: card.width ?? 0,
      height: card.height ?? 0,
      image_url: art.kind === 'url' ? art.url : null,
    },
    {onConflict: 'id'},
  );
  if (error) {
    console.warn('sync card error', error.message);
    return {success: false, error: error.message};
  }

  // Remove the row from the old id scheme, if it belongs to this account.
  const legacyId = legacyCloudCardId(card.id);
  if (legacyId !== rowId) {
    await supabase
      .from('cards')
      .delete()
      .eq('id', legacyId)
      .eq('user_id', userId);
  }
  return {success: true, art};
}

/**
 * Delete a card everywhere. A marker row stops other phones from uploading
 * the card back. Returns false when the cloud could not be reached.
 */
export async function markCardDeleted(
  cardId: string,
  userId: string,
): Promise<boolean> {
  const {error: markError} = await supabase.from('deleted_cards').upsert(
    {
      user_id: userId,
      card_id: cardId,
      deleted_at: new Date().toISOString(),
    },
    {onConflict: 'user_id,card_id'},
  );
  const ids = [cloudCardId(userId, cardId), legacyCloudCardId(cardId)];
  const {error: rowError} = await supabase
    .from('cards')
    .delete()
    .in('id', ids)
    .eq('user_id', userId);
  try {
    await supabase.storage
      .from('card-art')
      .remove([`${userId}/${safeFileId(cardId)}.jpg`]);
  } catch {
    // The row is gone; an unused photo file is harmless.
  }
  return !markError && !rowError;
}

export async function fetchDeletedCards(
  userId: string,
): Promise<{deleted: {cardId: string; at: number}[]; error?: string}> {
  const {data, error} = await supabase
    .from('deleted_cards')
    .select('card_id, deleted_at')
    .eq('user_id', userId);
  if (error || !data) {
    return {deleted: [], error: error?.message ?? 'Unknown error'};
  }
  const deleted = (data as {card_id: string; deleted_at: string}[]).map(
    row => ({
      cardId: String(row.card_id),
      at: Date.parse(row.deleted_at) || Date.now(),
    }),
  );
  return {deleted};
}

function parseCardPayload(raw: unknown): Record<string, any> | null {
  let value: unknown = raw;
  // Old rows stored the card as a JSON string inside the JSONB column.
  for (let i = 0; i < 2 && typeof value === 'string'; i += 1) {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, any>;
}

function normalizeCloudCard(parsed: Record<string, any>): ArenaCard | null {
  if (typeof parsed.id !== 'string' || !parsed.id) {
    return null;
  }
  if (typeof parsed.name !== 'string' || !parsed.name) {
    return null;
  }
  if (!CARD_TYPES.includes(parsed.type as CardType)) {
    return null;
  }
  const type = parsed.type as CardType;
  const rarity: Rarity = RARITIES.includes(parsed.rarity as Rarity)
    ? (parsed.rarity as Rarity)
    : 'common';
  const tier: Tier = TIERS.includes(parsed.tier as Tier)
    ? (parsed.tier as Tier)
    : 'C';

  const artIn = parsed.art;
  let art: CardArt;
  if (
    artIn &&
    artIn.kind === 'url' &&
    typeof artIn.url === 'string' &&
    artIn.url.length > 0
  ) {
    art = {kind: 'url', url: artIn.url};
  } else if (
    artIn &&
    artIn.kind === 'art' &&
    typeof artIn.key === 'string' &&
    artIn.key.length > 0
  ) {
    art = {kind: 'art', key: artIn.key};
  } else {
    // Old rows point to the photo file of the phone that made them.
    art = fallbackArtForType(type);
  }

  const createdAt = Number(parsed.createdAt) || Date.now();
  const stats = parsed.stats ?? {atk: 1, def: 1, spd: 1, luck: 1};
  const hp = Number(parsed.hp ?? 100);
  return {
    id: parsed.id,
    createdAt,
    photoTakenAt: Number(parsed.photoTakenAt) || createdAt,
    art,
    name: parsed.name,
    title: typeof parsed.title === 'string' ? parsed.title : parsed.name,
    type,
    typeConfidence: Number(parsed.typeConfidence ?? 1),
    typeSource: parsed.typeSource === 'detector' ? 'detector' : 'colour',
    rarity,
    holo:
      typeof parsed.holo === 'boolean'
        ? parsed.holo
        : rarity === 'epic' || rarity === 'legendary',
    number: Number(parsed.number ?? 0),
    quality: parsed.quality ?? {
      sharpness: 1,
      brightness: 1,
      contrast: 1,
      vibrancy: 1,
      composition: 1,
    },
    qualityOverall: Number(parsed.qualityOverall ?? 0),
    time: parsed.time ?? {
      band: 'midday',
      label: 'Unknown',
      hour: 0,
      score: 0,
      note: '',
    },
    stats: {
      atk: Number(stats.atk ?? 1),
      def: Number(stats.def ?? 1),
      spd: Number(stats.spd ?? 1),
      luck: Number(stats.luck ?? 1),
    },
    hp,
    maxHp: Number(parsed.maxHp ?? hp),
    power: Number(parsed.power ?? 0),
    tier,
    moves: Array.isArray(parsed.moves) ? parsed.moves : [],
    flavour: typeof parsed.flavour === 'string' ? parsed.flavour : '',
    labels: Array.isArray(parsed.labels) ? parsed.labels : [],
    width: Number(parsed.width ?? 0),
    height: Number(parsed.height ?? 0),
    dominantColors: Array.isArray(parsed.dominantColors)
      ? parsed.dominantColors
      : [],
  };
}

export async function fetchUserCards(
  userId: string,
): Promise<{cards: ArenaCard[]; error?: string}> {
  const {data, error} = await supabase
    .from('cards')
    .select('data')
    .eq('user_id', userId);
  if (error || !data) {
    console.warn('fetch cards error', error?.message);
    return {cards: [], error: error?.message ?? 'Unknown error'};
  }

  // Two rows with the same local id can exist when a card was re-uploaded.
  // Keep the one with a real photo link.
  const byId = new Map<string, ArenaCard>();
  for (const row of data as {data: unknown}[]) {
    try {
      const parsed = parseCardPayload(row.data);
      if (!parsed) {
        continue;
      }
      const card = normalizeCloudCard(parsed);
      if (!card) {
        continue;
      }
      const existing = byId.get(card.id);
      if (!existing) {
        byId.set(card.id, card);
        continue;
      }
      const betterArt =
        card.art.kind === 'url' && existing.art.kind !== 'url';
      const sameArtNewer =
        card.art.kind === existing.art.kind && card.createdAt > existing.createdAt;
      if (betterArt || sameArtNewer) {
        byId.set(card.id, card);
      }
    } catch (e) {
      console.warn('parse card error', e);
    }
  }
  const cards = Array.from(byId.values()).sort(
    (a, b) => a.createdAt - b.createdAt,
  );
  return {cards};
}

// helper to extract cards from result
export function cardsFromResult(r: {cards: ArenaCard[]; error?: string}): ArenaCard[] {
  return r.cards;
}
