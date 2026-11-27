import { supabase } from './supabase.ts';
import { friendlyDataError } from './errors.ts';
import { clientToRow, rowToClient } from './clientRows.ts';
import type { ClientRow } from './clientRows.ts';
import type { Client } from '../types/client.ts';

const CHUNK = 200;
const PAGE = 1000;

/**
 * Every call goes through Supabase with the signed-in user's token. PostgreSQL Row Level Security
 * (auth.uid() = user_id) decides what is visible or writable, so these calls can only ever touch
 * the signed-in user's own rows, even if this code were changed to send someone else's id.
 */

export async function fetchClients(): Promise<Client[]> {
  const out: Client[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('clients')
      .select('*')
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) throw new Error(friendlyDataError(error));
    for (const row of (data ?? []) as ClientRow[]) {
      const c = rowToClient(row);
      if (c) out.push(c);
    }
    if (!data || data.length < PAGE) break;
  }
  return out;
}

export async function upsertClients(userId: string, clients: Client[]): Promise<void> {
  for (let i = 0; i < clients.length; i += CHUNK) {
    const rows = clients.slice(i, i + CHUNK).map((c) => clientToRow(userId, c));
    const { error } = await supabase.from('clients').upsert(rows, { onConflict: 'user_id,id' });
    if (error) throw new Error(friendlyDataError(error));
  }
}

export async function deleteClients(userId: string, ids: string[]): Promise<void> {
  for (let i = 0; i < ids.length; i += CHUNK) {
    const { error } = await supabase.from('clients').delete().eq('user_id', userId).in('id', ids.slice(i, i + CHUNK));
    if (error) throw new Error(friendlyDataError(error));
  }
}
