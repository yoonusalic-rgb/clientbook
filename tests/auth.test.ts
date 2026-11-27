import { test } from 'node:test';
import assert from 'node:assert/strict';
import { friendlyAuthError, friendlyDataError } from '../src/lib/errors.ts';
import { clientToRow, rowToClient } from '../src/lib/clientRows.ts';
import { normalizeClient } from '../src/utils/clientUtils.ts';
import { findLegacyClients } from '../src/utils/legacyMigration.ts';
import {
  extractOtpDigits, isValidOtp, validateEmail, validateNewPassword, validateProfile, validateRegistration,
} from '../src/utils/validation.ts';

test('registration: every missing field is reported', () => {
  const e = validateRegistration({ fullName: ' ', place: '', whatsapp: '', email: '', password: '' });
  assert.equal(Object.keys(e).length, 5);
});

test('registration: invalid email, weak password, bad WhatsApp', () => {
  const ok = { fullName: 'A', place: 'B', whatsapp: '+91 98765 43210', email: 'a@b.com', password: '12345678' };
  assert.deepEqual(validateRegistration(ok), {});
  assert.ok(validateRegistration({ ...ok, email: 'not-an-email' }).email);
  assert.ok(validateRegistration({ ...ok, password: '1234567' }).password, '7 chars is too short');
  assert.ok(validateRegistration({ ...ok, whatsapp: 'abc' }).whatsapp);
});

test('recovery email validation', () => {
  assert.ok(validateEmail(''));
  assert.ok(validateEmail('x@y'));
  assert.equal(validateEmail('x@y.co'), undefined);
});

test('OTP: only six digits are valid; pasted text is cleaned', () => {
  assert.equal(isValidOtp('123456'), true);
  assert.equal(isValidOtp('12345'), false);
  assert.equal(isValidOtp('12345a'), false);
  assert.equal(extractOtpDigits('Your code: 123 456'), '123456');
  assert.equal(extractOtpDigits('1234567890'), '123456');
});

test('new password: length and mismatch', () => {
  assert.ok(validateNewPassword('short', 'short').password);
  assert.ok(validateNewPassword('longenough', 'different1').confirm);
  assert.ok(validateNewPassword('longenough', '').confirm);
  assert.deepEqual(validateNewPassword('longenough', 'longenough'), {});
});

test('profile validation covers name, place and WhatsApp only', () => {
  assert.deepEqual(Object.keys(validateProfile({ fullName: '', place: '', whatsapp: '' })).sort(), ['fullName', 'place', 'whatsapp']);
  assert.deepEqual(validateProfile({ fullName: 'A', place: 'B', whatsapp: '+911234567890' }), {});
});

test('auth errors become friendly text and never leak internals', () => {
  assert.match(friendlyAuthError({ message: 'Invalid login credentials', code: 'invalid_credentials', status: 400 }, 'login'), /Incorrect email or password/);
  assert.match(friendlyAuthError({ message: 'User already registered' }, 'signup'), /already exists/);
  assert.match(friendlyAuthError({ message: 'Token has expired or is invalid', code: 'otp_expired' }, 'verify'), /incorrect, has expired, or was already used/);
  assert.match(friendlyAuthError({ message: 'New password should be different from the old password.', code: 'same_password' }, 'password'), /different/);
  assert.match(friendlyAuthError({ message: 'Failed to fetch' }), /internet connection/);
  assert.match(friendlyAuthError({ message: 'email rate limit exceeded', status: 429 }, 'recovery'), /Too many/);
  assert.doesNotMatch(friendlyAuthError({ message: 'relation "auth.users" exists; stack at pg.query' }), /relation|stack|pg\./);
  assert.doesNotMatch(friendlyDataError({ message: 'duplicate key value violates unique constraint "clients_pkey"', code: '23505' }), /constraint|clients_pkey/);
  assert.match(friendlyDataError({ message: 'JWT expired', status: 401 }), /session has expired/);
});

test('client <-> database row mapping keeps every field', () => {
  const c = normalizeClient({
    id: 'abc', name: 'Ravi', phone: '98765 43210', company: 'Acme', service: 'SEO', instagram: 'ravi', notes: 'n', discussed: 'd',
    nextStep: 'call', agenda: 'a', status: 'proposal', followUp: '2026-12-01', followUpTime: '10:30', createdAt: 1700000000000, updatedAt: 1700000500000,
  })!;
  const row = clientToRow('user-1', c);
  assert.equal(row.user_id, 'user-1');
  assert.equal(row.next_step, 'call');
  assert.deepEqual(rowToClient(row), c);
});

test('legacy records without ids get stable ids, so importing twice cannot duplicate', () => {
  const store = new Map([['clientbook_clients', JSON.stringify([{ name: 'No Id', phone: '1' }, { id: 7, name: 'Numeric' }])]]);
  const storage = {
    get length() { return store.size; },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  };
  const first = findLegacyClients(storage);
  const second = findLegacyClients(storage);
  assert.equal(first.length, 2);
  assert.deepEqual(first.map((c) => c.id), second.map((c) => c.id));
  assert.ok(first.some((c) => c.id === '7'));
});
