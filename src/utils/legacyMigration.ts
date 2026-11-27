import { normalizeClient } from './clientUtils.ts';
import type { Client } from '../types/client.ts';

/**
 * Before accounts existed, ClientBook kept its clients in this browser's localStorage.
 * These helpers find that data so it can be offered to the first user who signs in on
 * this device. The old data is NEVER deleted or modified by this code.
 */

const NEW_PREFIX = 'clientbook:v2:';
const CLAIMED_KEY = `${NEW_PREFIX}legacy-claimed-by`;
const dismissedKey = (userId: string) => `${NEW_PREFIX}legacy-dismissed:${userId}`;

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'key' | 'length'>;

function safeStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function extractList(parsed: unknown): unknown[] | null {
  if (Array.isArray(parsed)) return parsed;
  if (parsed && typeof parsed === 'object') {
    const clients = (parsed as { clients?: unknown }).clients;
    if (Array.isArray(clients)) return clients;
  }
  return null;
}

/** Small deterministic hash so a record without an id gets the same id every time it is scanned. */
function hash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i += 1) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/**
 * Old records that never had an id get one derived from their content, so importing twice
 * (or from two keys) can never create duplicates.
 */
export function withStableId(item: unknown): unknown {
  if (!item || typeof item !== 'object') return item;
  const r = item as Record<string, unknown>;
  if (typeof r.id === 'string' && r.id.trim()) return item;
  if (typeof r.id === 'number' && Number.isFinite(r.id)) return { ...r, id: String(r.id) };
  return { ...r, id: `legacy_${hash(JSON.stringify([r.name, r.phone, r.company, r.createdAt]))}` };
}

/**
 * Looks through localStorage for entries that look like saved ClientBook client lists
 * (key mentions "client", value is a JSON array of client-shaped objects).
 * Keys written by this version and the theme setting are ignored.
 */
export function findLegacyClients(storage: StorageLike | null = safeStorage()): Client[] {
  if (!storage) return [];
  const byId = new Map<string, Client>();

  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (!key || key.startsWith(NEW_PREFIX) || key.startsWith('clientbook:supabase') || key.startsWith('sb-')) continue;
    if (!/client/i.test(key)) continue;
    let parsed: unknown;
    try {
      const raw = storage.getItem(key);
      if (!raw) continue;
      parsed = JSON.parse(raw);
    } catch {
      continue;
    }
    const list = extractList(parsed);
    if (!list) continue;
    for (const item of list) {
      const client = normalizeClient(withStableId(item));
      if (client && !byId.has(client.id)) byId.set(client.id, client);
    }
  }
  return Array.from(byId.values());
}

/**
 * Legacy data is offered to a user only if nobody on this device has already claimed it
 * (so a second account on a shared device never gets the first person's old clients)
 * and this user has not dismissed the offer.
 */
export function shouldOfferLegacyImport(userId: string, storage: StorageLike | null = safeStorage()): boolean {
  if (!storage) return false;
  try {
    const claimedBy = storage.getItem(CLAIMED_KEY);
    if (claimedBy && claimedBy !== userId) return false;
    if (storage.getItem(dismissedKey(userId))) return false;
    if (claimedBy === userId) return false;
  } catch {
    return false;
  }
  return true;
}

export function markLegacyClaimed(userId: string, storage: StorageLike | null = safeStorage()): void {
  try {
    storage?.setItem(CLAIMED_KEY, userId);
  } catch {
    /* ignore */
  }
}

export function dismissLegacyOffer(userId: string, storage: StorageLike | null = safeStorage()): void {
  try {
    storage?.setItem(dismissedKey(userId), new Date().toISOString());
  } catch {
    /* ignore */
  }
}
