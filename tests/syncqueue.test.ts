import { test } from 'node:test';
import assert from 'node:assert/strict';

// Minimal localStorage for the module under test.
const store = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
};

const q = await import('../src/lib/syncQueue.ts');
const { normalizeClient } = await import('../src/utils/clientUtils.ts');
const mk = (id: string, name: string) => normalizeClient({ id, name })!;

test('cache and queue are separated per user', () => {
  q.writeCache('u1', [mk('1', 'Alice client')]);
  q.writeCache('u2', [mk('1', 'Bob client')]);
  assert.equal(q.readCache('u1')[0].name, 'Alice client');
  assert.equal(q.readCache('u2')[0].name, 'Bob client');
  assert.deepEqual(q.readCache('u3'), []);
});

test('clearUserLocalData wipes only that user', () => {
  q.writeCache('u1', [mk('1', 'A')]);
  q.writeCache('u2', [mk('1', 'B')]);
  q.writeQueue('u1', [{ seq: 1, t: 'del', id: '1' }]);
  q.clearUserLocalData('u1');
  assert.deepEqual(q.readCache('u1'), []);
  assert.deepEqual(q.readQueue('u1'), []);
  assert.equal(q.readCache('u2').length, 1);
});

test('enqueue keeps last write per client; applyQueue overlays unsynced edits', () => {
  let ops = q.enqueue([], [{ seq: 1, t: 'up', c: mk('1', 'v1') }]);
  ops = q.enqueue(ops, [{ seq: 2, t: 'up', c: mk('1', 'v2') }, { seq: 3, t: 'del', id: '9' }]);
  assert.equal(ops.length, 2);
  const merged = q.applyQueue([mk('1', 'server'), mk('9', 'gone'), mk('5', 'keep')], ops);
  assert.deepEqual(merged.map((c: any) => c.name).sort(), ['keep', 'v2']);
});

test('corrupt storage does not throw', () => {
  store.set(q.cacheKey('bad'), '{not json');
  store.set(q.queueKey('bad'), '[1,"x",{"t":"up","c":null}]');
  assert.deepEqual(q.readCache('bad'), []);
  assert.deepEqual(q.readQueue('bad'), []);
});
