import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase.ts';
import { friendlyAuthError } from '../lib/errors.ts';
import { loadProfile, saveProfile } from '../lib/profileApi.ts';
import { clearUserLocalData } from '../lib/syncQueue.ts';
import { normalizeEmail, normalizeWhatsapp } from '../utils/validation.ts';
import type { RegistrationInput } from '../utils/validation.ts';
import type { Profile } from '../types/client.ts';

export type AuthResult = { ok: true } | { ok: false; message: string };
export type SignUpResult = { ok: true; needsConfirmation: boolean } | { ok: false; message: string };

interface AuthContextValue {
  /** True until the saved session (if any) has been checked. */
  loading: boolean;
  configured: boolean;
  user: { id: string; email: string } | null;
  profile: Profile | null;
  /** True from the moment a password-recovery code is accepted until the reset flow is finished. */
  recovering: boolean;
  signUp: (input: RegistrationInput) => Promise<SignUpResult>;
  resendConfirmation: (email: string) => Promise<AuthResult>;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signOut: () => Promise<void>;
  requestRecoveryOtp: (email: string) => Promise<AuthResult>;
  verifyRecoveryOtp: (email: string, token: string) => Promise<AuthResult>;
  updatePassword: (newPassword: string) => Promise<AuthResult>;
  finishRecovery: () => void;
  updateProfile: (values: { fullName: string; place: string; whatsapp: string }) => Promise<AuthResult>;
  requestEmailChange: (newEmail: string) => Promise<AuthResult>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** Last signed-in profile, so the installed app still opens when the phone is offline. */
const PROFILE_KEY = 'clientbook:v2:last-profile';

function readCachedProfile(userId: string): Profile | null {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    const p = raw ? (JSON.parse(raw) as Partial<Profile>) : null;
    if (p && p.id === userId) {
      return { id: p.id, email: String(p.email ?? ''), fullName: String(p.fullName ?? ''), place: String(p.place ?? ''), whatsapp: String(p.whatsapp ?? '') };
    }
  } catch {
    /* ignore */
  }
  return null;
}

function cacheProfile(profile: Profile | null): void {
  try {
    if (profile) localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    else localStorage.removeItem(PROFILE_KEY);
  } catch {
    /* ignore */
  }
}

const basicProfile = (u: User): Profile => {
  const m = (u.user_metadata ?? {}) as Record<string, unknown>;
  const s = (v: unknown) => (typeof v === 'string' ? v : '');
  return { id: u.id, email: u.email ?? '', fullName: s(m.full_name), place: s(m.place), whatsapp: s(m.whatsapp_number) };
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [recovering, setRecovering] = useState(false);
  const recoveringRef = useRef(false);
  const userId = session?.user.id ?? null;

  const setRecoveringBoth = useCallback((v: boolean) => {
    recoveringRef.current = v;
    setRecovering(v);
  }, []);

  // Restore the saved session and then follow every change (sign-in, sign-out, token refresh, other tabs).
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (active) setSession(data.session);
      })
      .catch(() => {
        /* treated as signed out */
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY') setRecoveringBoth(true); // opened an emailed recovery link
      if (event === 'SIGNED_OUT') {
        cacheProfile(null);
        setProfile(null);
      }
      if (next?.user && event !== 'PASSWORD_RECOVERY' && !recoveringRef.current) {
        try {
          localStorage.setItem('clientbook:v2:seen-account', '1');
        } catch {
          /* ignore */
        }
      }
      setSession(next);
      setLoading(false);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [setRecoveringBoth]);

  // Load the profile whenever the signed-in user changes.
  useEffect(() => {
    const user = session?.user;
    if (!user) {
      setProfile(null);
      return;
    }
    let active = true;
    setProfile((p) => (p && p.id === user.id ? p : readCachedProfile(user.id) ?? basicProfile(user)));
    loadProfile(user)
      .then((p) => {
        if (!active) return;
        const merged = { ...p, email: user.email ?? p.email };
        setProfile(merged);
        cacheProfile(merged);
      })
      .catch(() => {
        /* offline or temporary error: keep the cached / sign-up copy already shown */
      });
    return () => {
      active = false;
    };
    // Only re-run when the account changes, not on every token refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const signUp = useCallback(async (input: RegistrationInput): Promise<SignUpResult> => {
    const { data, error } = await supabase.auth.signUp({
      email: normalizeEmail(input.email),
      password: input.password,
      options: {
        emailRedirectTo: window.location.origin,
        data: {
          full_name: input.fullName.trim(),
          place: input.place.trim(),
          whatsapp_number: normalizeWhatsapp(input.whatsapp),
        },
      },
    });
    if (error) return { ok: false, message: friendlyAuthError(error, 'signup') };
    // With email confirmation ON, Supabase answers an already-registered email with a fake user that has no identities.
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return { ok: false, message: 'An account with this email already exists. Try logging in instead.' };
    }
    return { ok: true, needsConfirmation: !data.session };
  }, []);

  const resendConfirmation = useCallback(async (email: string): Promise<AuthResult> => {
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: normalizeEmail(email),
      options: { emailRedirectTo: window.location.origin },
    });
    return error ? { ok: false, message: friendlyAuthError(error) } : { ok: true };
  }, []);

  const signIn = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    const { error } = await supabase.auth.signInWithPassword({ email: normalizeEmail(email), password });
    return error ? { ok: false, message: friendlyAuthError(error, 'login') } : { ok: true };
  }, []);

  const signOut = useCallback(async () => {
    const id = userId;
    try {
      // 'local' ends this device's session; a failed network call must not trap the person in the app.
      await supabase.auth.signOut({ scope: 'local' });
    } catch {
      /* fall through */
    }
    if (id) clearUserLocalData(id);
    cacheProfile(null);
    setProfile(null);
    setSession(null);
  }, [userId]);

  // --- Password recovery (six-digit email OTP) -----------------------------------------------

  const requestRecoveryOtp = useCallback(async (email: string): Promise<AuthResult> => {
    // Sends the "Reset Password" email. The template must show {{ .Token }} (see docs/SUPABASE_SETUP.md).
    const { error } = await supabase.auth.resetPasswordForEmail(normalizeEmail(email), {
      redirectTo: window.location.origin,
    });
    return error ? { ok: false, message: friendlyAuthError(error, 'recovery') } : { ok: true };
  }, []);

  const verifyRecoveryOtp = useCallback(
    async (email: string, token: string): Promise<AuthResult> => {
      // Flag first so the brief signed-in state Supabase creates never opens the dashboard.
      setRecoveringBoth(true);
      const { error } = await supabase.auth.verifyOtp({ email: normalizeEmail(email), token: token.trim(), type: 'recovery' });
      if (error) {
        setRecoveringBoth(false);
        return { ok: false, message: friendlyAuthError(error, 'verify') };
      }
      return { ok: true };
    },
    [setRecoveringBoth]
  );

  const updatePassword = useCallback(async (newPassword: string): Promise<AuthResult> => {
    if (!recoveringRef.current) return { ok: false, message: 'Your reset session has ended. Please request a new code.' };
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) return { ok: false, message: friendlyAuthError(error, 'password') };
    // End the recovery session everywhere so the person must log in with the new password.
    try {
      await supabase.auth.signOut({ scope: 'global' });
    } catch {
      await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
    }
    return { ok: true };
  }, []);

  const finishRecovery = useCallback(() => setRecoveringBoth(false), [setRecoveringBoth]);

  // --- Profile -------------------------------------------------------------------------------

  const updateProfile = useCallback(
    async (values: { fullName: string; place: string; whatsapp: string }): Promise<AuthResult> => {
      if (!userId) return { ok: false, message: 'Your session has expired. Please log in again.' };
      try {
        const saved = await saveProfile(userId, values);
        setProfile((p) => {
          const next = { ...saved, email: p?.email ?? saved.email };
          cacheProfile(next);
          return next;
        });
        return { ok: true };
      } catch (err) {
        return { ok: false, message: err instanceof Error ? err.message : 'We could not save your profile.' };
      }
    },
    [userId]
  );

  const requestEmailChange = useCallback(async (newEmail: string): Promise<AuthResult> => {
    const { error } = await supabase.auth.updateUser({ email: normalizeEmail(newEmail) }, { emailRedirectTo: window.location.origin });
    return error ? { ok: false, message: friendlyAuthError(error, 'profile') } : { ok: true };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      loading,
      configured: isSupabaseConfigured,
      user: session?.user ? { id: session.user.id, email: session.user.email ?? '' } : null,
      profile,
      recovering,
      signUp,
      resendConfirmation,
      signIn,
      signOut,
      requestRecoveryOtp,
      verifyRecoveryOtp,
      updatePassword,
      finishRecovery,
      updateProfile,
      requestEmailChange,
    }),
    [loading, session, profile, recovering, signUp, resendConfirmation, signIn, signOut, requestRecoveryOtp, verifyRecoveryOtp, updatePassword, finishRecovery, updateProfile, requestEmailChange]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
