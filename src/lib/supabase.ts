import { createClient } from '@supabase/supabase-js';

const url = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
// Supports both the legacy "anon" key and the newer "publishable" key (sb_publishable_...).
// Both are safe to ship in the browser. NEVER put the service_role / secret key here.
const key = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export const isSupabaseConfigured = Boolean(url && key && !/^your-|^replace/i.test(key));

/**
 * One shared client. It keeps the session in localStorage (so refresh and PWA reopen stay signed in),
 * refreshes the access token automatically, and reads the session from the URL after
 * email-confirmation links.
 * Placeholder values are used when unconfigured so the app can still render a setup notice.
 */
export const supabase = createClient(isSupabaseConfigured ? url : 'https://placeholder.supabase.co', isSupabaseConfigured ? key : 'placeholder-key', {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storageKey: 'clientbook:supabase-auth',
  },
});
