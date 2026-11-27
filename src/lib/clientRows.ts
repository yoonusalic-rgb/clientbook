import { normalizeClient } from '../utils/clientUtils.ts';
import type { Client } from '../types/client.ts';

/** Maps between the app's Client shape and the `public.clients` table columns. */
export interface ClientRow {
  user_id?: string;
  id: string;
  name: string;
  phone: string;
  company: string;
  service: string;
  instagram: string;
  notes: string;
  discussed: string;
  next_step: string;
  agenda: string;
  status: string;
  follow_up: string;
  follow_up_time: string;
  created_at: string;
  updated_at: string;
}

export function rowToClient(row: ClientRow): Client | null {
  return normalizeClient({
    id: row.id,
    name: row.name,
    phone: row.phone,
    company: row.company,
    service: row.service,
    instagram: row.instagram,
    notes: row.notes,
    discussed: row.discussed,
    nextStep: row.next_step,
    agenda: row.agenda,
    status: row.status,
    followUp: row.follow_up,
    followUpTime: row.follow_up_time,
    createdAt: Date.parse(row.created_at),
    updatedAt: Date.parse(row.updated_at),
  });
}

export function clientToRow(userId: string, c: Client): ClientRow {
  return {
    user_id: userId,
    id: c.id,
    name: c.name,
    phone: c.phone,
    company: c.company,
    service: c.service,
    instagram: c.instagram,
    notes: c.notes,
    discussed: c.discussed,
    next_step: c.nextStep,
    agenda: c.agenda,
    status: c.status,
    follow_up: c.followUp,
    follow_up_time: c.followUpTime,
    created_at: new Date(c.createdAt).toISOString(),
    updated_at: new Date(c.updatedAt).toISOString(),
  };
}
