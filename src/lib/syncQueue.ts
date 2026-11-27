import { normalizeClient } from '../utils/clientUtils.ts';
import type { Client } from '../types/client.ts';

/**
 * Per-user local cache + queue of changes not yet saved to the server.
 * This keeps ClientBook usable offline (it is a PWA): edits are applied locally and
 * uploaded when the connection returns. Everything is keyed by user id, and is wiped
 * on sign-out so a shared device never keeps the previous user's clients.
 */

export type Op =
  | { seq: number; t: 'up'; c: Client }
  | { seq: number; t: 'del'; id: string };

const PREFIX = 'clientbook:v2:';
export const cacheKey = (userId: string) => `${PREFIX}${userId}:clients`;
export const queueKey = (userId: string) => `${PREFIX}${userId}:queue`;

let seqCounter = 0;
export function nextSeq(): number {
  seqCounter += 1;
  return Date.now() * 1000 + (seqCounter % 1000);
}

function readJson(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or unavailable: the server copy is still the source of truth */
  }
}

export function readCache(userId: string): Client[] {
  const raw = readJson(cacheKey(userId));
  if (!Array.isArray(raw)) return [];
  const out: Client[] = [];
  for (const item of raw) {
    const c = normalizeClient(item);
    if (c) out.push(c);
  }
  return out;
}

export function writeCache(userId: string, clients: Client[]): void {
  writeJson(cacheKey(userId), clients);
}

export function readQueue(userId: string): Op[] {
  const raw = readJson(queueKey(userId));
  if (!Array.isArray(raw)) return [];
  const ops: Op[] = [];
  for (const item of raw as Array<Record<string, unknown>>) {
    if (!item || typeof item !== 'object') continue;
    const seq = typeof item.seq === 'number' ? item.seq : nextSeq();
    if (item.t === 'up') {
      const c = normalizeClient(item.c);
      if (c) ops.push({ seq, t: 'up', c });
    } else if (item.t === 'del' && typeof item.id === 'string') {
      ops.push({ seq, t: 'del', id: item.id });
    }
  }
  return ops;
}

export function writeQueue(userId: string, ops: Op[]): void {
  if (ops.length === 0) {
    try {
      localStorage.removeItem(queueKey(userId));
    } catch {
      /* ignore */
    }
    return;
  }
  writeJson(queueKey(userId), ops);
}

export function opId(op: Op): string {
  return op.t === 'up' ? op.c.id : op.id;
}

/** Adds ops, replacing any earlier queued op for the same client (last write wins). */
export function enqueue(existing: Op[], incoming: Op[]): Op[] {
  const replaced = new Set(incoming.map(opId));
  return [...existing.filter((o) => !replaced.has(opId(o))), ...incoming];
}

/** Lays not-yet-synced local changes over a list fetched from the server. */
export function applyQueue(list: Client[], queue: Op[]): Client[] {
  const map = new Map(list.map((c) => [c.id, c] as const));
  for (const op of queue) {
    if (op.t === 'up') map.set(op.c.id, op.c);
    else map.delete(op.id);
  }
  return Array.from(map.values());
}

export function clearUserLocalData(userId: string): void {
  try {
    localStorage.removeItem(cacheKey(userId));
    localStorage.removeItem(queueKey(userId));
  } catch {
    /* ignore */
  }
}
