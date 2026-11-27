import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeClient, whatsappUrl, cleanInstagram, isFollowUpDue } from '../src/utils/clientUtils.ts';
import { validateRegistration, normalizeWhatsapp, normalizeEmail } from '../src/utils/validation.ts';
import {
  findLegacyClients, shouldOfferLegacyImport, markLegacyClaimed, dismissLegacyOffer,
} from '../src/utils/legacyMigration.ts';

class MemStorage {
  private m = new Map<string, string>();
  get length() { return this.m.size; }
  key(i: number) { return Array.from(this.m.keys())[i] ?? null; }
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
}

test('registration requires all five fields', () => {
  const e = validateRegistration({ fullName: '', place: '', whatsapp: '', email: '', password: '' });
  assert.deepEqual(Object.keys(e).sort(), ['email', 'fullName', 'password', 'place', 'whatsapp']);
});

test('registration accepts valid input and rejects bad email / short password / bad number', () => {
  const ok = { fullName: 'Yoonus', place: 'Tirur', whatsapp: '+91 98765 43210', email: 'A@B.com', password: 'longenough1' };
  assert.deepEqual(validateRegistration(ok), {});
  assert.ok(validateRegistration({ ...ok, email: 'nope' }).email);
  assert.ok(validateRegistration({ ...ok, password: 'short' }).password);
  assert.ok(validateRegistration({ ...ok, whatsapp: '123' }).whatsapp);
});

test('normalizers', () => {
  assert.equal(normalizeWhatsapp('+91 98765-43210'), '+919876543210');
  assert.equal(normalizeWhatsapp('(98765) 43210'), '9876543210');
  assert.equal(normalizeEmail('  Me@Example.COM '), 'me@example.com');
});

test('normalizeClient repairs, defaults and rejects', () => {
  assert.equal(normalizeClient(null), null);
  assert.equal(normalizeClient({}), null);
  const c = normalizeClient({ name: 'A', status: 'bogus', followUp: 'bad', instagram: '@x', phone: 5 })!;
  assert.equal(c.status, 'lead');
  assert.equal(c.followUp, '');
  assert.equal(c.instagram, 'x');
  assert.equal(c.phone, '5');
  assert.ok(c.id.length > 0);
});

test('links', () => {
  assert.equal(whatsappUrl('98765 43210'), 'https://wa.me/919876543210');
  assert.equal(whatsappUrl('+44 7700 900123'), 'https://wa.me/447700900123');
  assert.equal(cleanInstagram('https://www.instagram.com/foo/?x=1'), 'foo');
});

test('follow-up due logic', () => {
  const base = normalizeClient({ name: 'A', followUp: '2020-01-01' })!;
  assert.equal(isFollowUpDue(base, '2020-01-01'), true);
  assert.equal(isFollowUpDue({ ...base, status: 'lost' }, '2020-01-02'), false);
  assert.equal(isFollowUpDue(base, '2019-12-31'), false);
});

test('legacy clients are found without being modified; other keys ignored', () => {
  const s = new MemStorage();
  const legacy = JSON.stringify([{ id: 'a', name: 'Old One', phone: '1' }, { id: 'b', name: 'Old Two' }]);
  s.setItem('clientbook_clients', legacy);
  s.setItem('clientbook:theme', 'dark');
  s.setItem('sb-abc-auth-token', '{"clients":[{"name":"x"}]}');
  s.setItem('clientbook:v2:u1:clients', JSON.stringify([{ id: 'z', name: 'New' }]));
  const found = findLegacyClients(s);
  assert.deepEqual(found.map((c) => c.id).sort(), ['a', 'b']);
  assert.equal(s.getItem('clientbook_clients'), legacy); // untouched
});

test('legacy offer goes to ONE user only on a shared device', () => {
  const s = new MemStorage();
  assert.equal(shouldOfferLegacyImport('u1', s), true);
  markLegacyClaimed('u1', s);
  assert.equal(shouldOfferLegacyImport('u2', s), false, 'second user must never be offered the first user data');
  assert.equal(shouldOfferLegacyImport('u1', s), false, 'already imported');
  const t = new MemStorage();
  dismissLegacyOffer('u1', t);
  assert.equal(shouldOfferLegacyImport('u1', t), false);
  assert.equal(shouldOfferLegacyImport('u2', t), true, 'dismissal is per-user');
});
