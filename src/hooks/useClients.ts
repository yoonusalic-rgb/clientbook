import { useCallback, useEffect, useRef, useState } from 'react';
import { deleteClients, fetchClients, upsertClients } from '../lib/clientsApi.ts';
import {
  applyQueue,
  clearUserLocalData,
  enqueue,
  nextSeq,
  readCache,
  readQueue,
  writeCache,
  writeQueue,
} from '../lib/syncQueue.ts';
import type { Op } from '../lib/syncQueue.ts';
import type { Client, ClientStatus } from '../types/client.ts';

export type LoadStatus = 'loading' | 'ready' | 'error';

/**
 * Loads and edits the signed-in user's clients.
 *  - Reads are served from a per-user cache instantly, then refreshed from the server.
 *  - Writes apply locally first and are saved to the server in the background
 *    (queued while offline, retried when the connection returns).
 * The server enforces ownership with Row Level Security, so only this user's rows are
 * ever returned or writable regardless of what this code does.
 */
export function useClients(userId: string) {
  const cached = useRef<Client[] | null>(null);
  if (cached.current === null) cached.current = readCache(userId);

  const [clients, setClients] = useState<Client[]>(cached.current);
  const [status, setStatus] = useState<LoadStatus>(cached.current.length > 0 ? 'ready' : 'loading');
  const [pending, setPending] = useState<number>(() => readQueue(userId).length);
  const [syncError, setSyncError] = useState<string | null>(null);

  const clientsRef = useRef(clients);
  clientsRef.current = clients;
  const flushing = useRef<Promise<void> | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // Mirror the list into the per-user cache (used for instant start and offline use).
  useEffect(() => {
    if (status !== 'loading') writeCache(userId, clients);
  }, [clients, status, userId]);

  const flush = useCallback(async (): Promise<number> => {
    if (flushing.current) {
      await flushing.current;
      return readQueue(userId).length;
    }
    const run = (async () => {
      const queue = readQueue(userId);
      if (queue.length === 0 || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
      try {
        const ups = queue.filter((o): o is Extract<Op, { t: 'up' }> => o.t === 'up');
        const dels = queue.filter((o): o is Extract<Op, { t: 'del' }> => o.t === 'del');
        await upsertClients(userId, ups.map((o) => o.c));
        await deleteClients(userId, dels.map((o) => o.id));
        const done = new Set(queue.map((o) => o.seq));
        // Re-read: more changes may have been queued while we were uploading.
        writeQueue(userId, readQueue(userId).filter((o) => !done.has(o.seq)));
        if (alive.current) setSyncError(null);
      } catch (err) {
        if (alive.current) {
          setSyncError(err instanceof Error ? err.message : 'Could not save changes to the server.');
        }
      } finally {
        if (alive.current) setPending(readQueue(userId).length);
      }
    })();
    flushing.current = run;
    try {
      await run;
    } finally {
      flushing.current = null;
    }
    return readQueue(userId).length;
  }, [userId]);

  const refresh = useCallback(async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      if (alive.current) setStatus((s) => (s === 'loading' ? 'ready' : s));
      return;
    }
    try {
      await flush();
      const remote = await fetchClients();
      if (!alive.current) return;
      // Read the queue AFTER the fetch so edits made while loading are not lost.
      setClients(applyQueue(remote, readQueue(userId)));
      setStatus('ready');
      setSyncError(null);
    } catch (err) {
      if (!alive.current) return;
      setSyncError(err instanceof Error ? err.message : 'Could not load clients.');
      setStatus((s) => (s === 'loading' && clientsRef.current.length === 0 ? 'error' : 'ready'));
    }
  }, [flush, userId]);

  // Initial load, and re-sync when the connection returns or the app is brought back to the foreground.
  useEffect(() => {
    void refresh();
    const onOnline = () => void refresh();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  const queueOps = useCallback(
    (ops: Op[]) => {
      writeQueue(userId, enqueue(readQueue(userId), ops));
      setPending(readQueue(userId).length);
      void flush();
    },
    [userId, flush]
  );

  const upsert = useCallback(
    (client: Client) => {
      setClients((prev) =>
        prev.some((c) => c.id === client.id)
          ? prev.map((c) => (c.id === client.id ? client : c))
          : [...prev, client]
      );
      queueOps([{ seq: nextSeq(), t: 'up', c: client }]);
    },
    [queueOps]
  );

  const upsertMany = useCallback(
    (list: Client[]) => {
      if (list.length === 0) return;
      setClients((prev) => {
        const map = new Map(prev.map((c) => [c.id, c] as const));
        for (const c of list) map.set(c.id, c);
        return Array.from(map.values());
      });
      queueOps(list.map((c) => ({ seq: nextSeq(), t: 'up' as const, c })));
    },
    [queueOps]
  );

  const changeStatus = useCallback(
    (id: string, next: ClientStatus) => {
      const current = clientsRef.current.find((c) => c.id === id);
      if (current) upsert({ ...current, status: next, updatedAt: Date.now() });
    },
    [upsert]
  );

  const remove = useCallback(
    (id: string) => {
      setClients((prev) => prev.filter((c) => c.id !== id));
      queueOps([{ seq: nextSeq(), t: 'del', id }]);
    },
    [queueOps]
  );

  /**
   * Saves a batch to the server right now and resolves only when the server has accepted it
   * (throws otherwise). Used for the one-time import of pre-account local clients, where the
   * person needs a clear success or failure.
   */
  const importNow = useCallback(
    async (list: Client[]) => {
      await upsertClients(userId, list);
      setClients((prev) => {
        const map = new Map(prev.map((c) => [c.id, c] as const));
        for (const c of list) map.set(c.id, c);
        return Array.from(map.values());
      });
    },
    [userId]
  );

  /** Tries to upload everything pending; resolves with how many changes are still unsaved. */
  const flushNow = useCallback(() => flush(), [flush]);

  /** Wipes this user's cache + queue from the device (called on sign-out). */
  const clearLocal = useCallback(() => clearUserLocalData(userId), [userId]);

  return {
    clients,
    status,
    pending,
    syncError,
    reload: refresh,
    upsert,
    upsertMany,
    importNow,
    changeStatus,
    remove,
    flushNow,
    clearLocal,
  };
}
