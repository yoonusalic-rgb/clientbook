import { STATUS_LIST } from '../types/client.ts';
import type { Client, ClientStatus } from '../types/client.ts';

/** Used to build WhatsApp links for numbers saved without a country code. */
export const DEFAULT_COUNTRY_CODE = '91';

export function digitsOnly(value: string): string {
  return (value || '').replace(/\D+/g, '');
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

const STATUS_VALUES = new Set<string>(STATUS_LIST.map((s) => s.value));

export function isClientStatus(value: unknown): value is ClientStatus {
  return typeof value === 'string' && STATUS_VALUES.has(value);
}

function str(value: unknown, max: number): string {
  if (typeof value === 'string') return value.slice(0, max);
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

function num(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Strips "@", spaces and instagram.com URLs down to a bare handle. */
export function cleanInstagram(value: string): string {
  let v = (value || '').trim();
  v = v.replace(/^https?:\/\/(www\.)?instagram\.com\//i, '');
  v = v.replace(/[/?#].*$/, '');
  v = v.replace(/^@+/, '');
  return v.slice(0, 100);
}

/**
 * Turns untrusted data (a backup file, an old localStorage entry, a database row)
 * into a valid Client, or null when it cannot be a client at all.
 */
export function normalizeClient(raw: unknown, now: number = Date.now()): Client | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const name = str(r.name, 200).trim();
  const phone = str(r.phone, 40).trim();
  if (!name && !phone) return null;

  const followUp = str(r.followUp, 10);
  const followUpTime = str(r.followUpTime, 5);
  const id = str(r.id, 64).trim();

  return {
    id: id || newId(),
    name,
    phone,
    company: str(r.company, 200),
    service: str(r.service, 200),
    instagram: cleanInstagram(str(r.instagram, 200)),
    notes: str(r.notes, 10000),
    discussed: str(r.discussed, 10000),
    nextStep: str(r.nextStep, 10000),
    agenda: str(r.agenda, 10000),
    status: isClientStatus(r.status) ? r.status : 'lead',
    followUp: /^\d{4}-\d{2}-\d{2}$/.test(followUp) ? followUp : '',
    followUpTime: /^\d{2}:\d{2}$/.test(followUpTime) ? followUpTime : '',
    createdAt: num(r.createdAt, num(r.updatedAt, now)),
    updatedAt: num(r.updatedAt, now),
  };
}

export function telUrl(phone: string): string {
  const cleaned = (phone || '').replace(/[^\d+]/g, '');
  return `tel:${cleaned}`;
}

/** wa.me needs digits with country code. 10-digit local numbers get the default code. */
export function whatsappUrl(phone: string): string {
  let digits = digitsOnly(phone);
  if (digits.startsWith('00')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (digits.length === 10) digits = DEFAULT_COUNTRY_CODE + digits;
  return `https://wa.me/${digits}`;
}

export function instagramUrl(handle: string): string {
  return `https://instagram.com/${encodeURIComponent(cleanInstagram(handle))}`;
}

export function todayISO(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDaysISO(days: number, from: Date = new Date()): string {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + days);
  return todayISO(d);
}

/** A follow-up is due when it is set, today or earlier, and the client is not lost. */
export function isFollowUpDue(client: Client, today: string = todayISO()): boolean {
  return client.status !== 'lost' && !!client.followUp && client.followUp <= today;
}

export function formatFollowUp(followUp: string, followUpTime: string, today: string = todayISO()): string {
  if (!followUp) return '';
  let label: string;
  if (followUp === today) label = 'Today';
  else if (followUp === addDaysISO(1)) label = 'Tomorrow';
  else if (followUp === addDaysISO(-1)) label = 'Yesterday';
  else {
    const [y, m, d] = followUp.split('-').map(Number);
    label = new Date(y, m - 1, d).toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
      year: y === new Date().getFullYear() ? undefined : 'numeric',
    });
  }
  return followUpTime ? `${label}, ${followUpTime}` : label;
}
