import type { User } from '@supabase/supabase-js';
import { supabase } from './supabase.ts';
import { friendlyAuthError } from './errors.ts';
import { normalizeWhatsapp } from '../utils/validation.ts';
import type { Profile } from '../types/client.ts';

interface ProfileRow {
  id: string;
  full_name: string;
  place: string;
  whatsapp_number: string;
  email: string;
}

const fromRow = (r: ProfileRow, email: string): Profile => ({
  id: r.id,
  email: email || r.email,
  fullName: r.full_name ?? '',
  place: r.place ?? '',
  whatsapp: r.whatsapp_number ?? '',
});

/** Details typed at registration, kept in the auth user's metadata as a backup for the profile row. */
function fromMetadata(user: User): Profile {
  const m = (user.user_metadata ?? {}) as Record<string, unknown>;
  const s = (v: unknown) => (typeof v === 'string' ? v : '');
  return {
    id: user.id,
    email: user.email ?? '',
    fullName: s(m.full_name),
    place: s(m.place),
    whatsapp: s(m.whatsapp_number),
  };
}

/**
 * Loads the signed-in user's profile. The database trigger normally created it at sign-up; if the
 * row is somehow missing (or was created blank) it is repaired from the sign-up details.
 */
export async function loadProfile(user: User): Promise<Profile> {
  const meta = fromMetadata(user);
  const { data, error } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
  if (error) throw error;

  if (!data) {
    const { error: insertError } = await supabase.from('profiles').insert({
      id: user.id,
      email: user.email ?? '',
      full_name: meta.fullName.slice(0, 100),
      place: meta.place.slice(0, 100),
      whatsapp_number: meta.whatsapp.slice(0, 25),
    });
    // A concurrent insert (trigger or another tab) is fine; anything else falls back to the metadata copy.
    if (insertError && insertError.code !== '23505') return meta;
    return meta;
  }

  const row = data as ProfileRow;
  const blank = !row.full_name && !row.place && !row.whatsapp_number;
  if (blank && (meta.fullName || meta.place || meta.whatsapp)) {
    await supabase
      .from('profiles')
      .update({ full_name: meta.fullName.slice(0, 100), place: meta.place.slice(0, 100), whatsapp_number: meta.whatsapp.slice(0, 25) })
      .eq('id', user.id);
    return { ...meta, email: user.email ?? row.email };
  }
  return fromRow(row, user.email ?? '');
}

export async function saveProfile(
  userId: string,
  values: { fullName: string; place: string; whatsapp: string }
): Promise<Profile> {
  const { data, error } = await supabase
    .from('profiles')
    .update({
      full_name: values.fullName.trim(),
      place: values.place.trim(),
      whatsapp_number: normalizeWhatsapp(values.whatsapp),
    })
    .eq('id', userId)
    .select('*')
    .single();
  if (error) throw new Error(friendlyAuthError(error, 'profile'));
  return fromRow(data as ProfileRow, '');
}
