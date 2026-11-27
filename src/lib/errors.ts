/**
 * Turns Supabase / network errors into short messages that are safe to show.
 * Raw database or server errors are never shown to the user.
 */
type ErrLike = { message?: string; status?: number; code?: string; name?: string } | null | undefined;

export function isNetworkError(err: ErrLike): boolean {
  const m = (err?.message ?? '').toLowerCase();
  return err?.status === 0 || m.includes('failed to fetch') || m.includes('networkerror') || m.includes('network request failed') || m.includes('load failed');
}

export function friendlyAuthError(err: ErrLike, context: 'signup' | 'login' | 'recovery' | 'verify' | 'password' | 'profile' | 'general' = 'general'): string {
  if (!err) return 'Something went wrong. Please try again.';
  if (isNetworkError(err)) return 'Cannot reach the server. Check your internet connection and try again.';
  const m = (err.message ?? '').toLowerCase();
  const code = (err.code ?? '').toLowerCase();

  if (err.status === 429 || code.includes('rate_limit') || m.includes('rate limit') || m.includes('security purposes')) {
    return 'Too many attempts. Please wait a minute and try again.';
  }
  if (code === 'user_already_exists' || code === 'email_exists' || m.includes('already registered') || m.includes('already been registered')) {
    return 'An account with this email already exists. Try logging in instead.';
  }
  if (code === 'invalid_credentials' || m.includes('invalid login credentials')) return 'Incorrect email or password.';
  if (code === 'email_not_confirmed' || m.includes('email not confirmed')) {
    return 'Please confirm your email first. Check your inbox for the confirmation message.';
  }
  if (code === 'otp_expired' || (context === 'verify' && (m.includes('expired') || m.includes('invalid')))) {
    return 'That code is incorrect, has expired, or was already used. Check the code or request a new one.';
  }
  if (code === 'same_password' || m.includes('different from the old password')) {
    return 'Your new password must be different from your old password.';
  }
  if (code === 'weak_password' || m.includes('password should be')) {
    return 'That password is too weak. Use at least 8 characters.';
  }
  if (code === 'session_not_found' || code === 'refresh_token_not_found' || m.includes('jwt') || m.includes('session')) {
    return 'Your session has expired. Please log in again.';
  }
  if (code === 'email_address_invalid' || m.includes('email address') && m.includes('invalid')) return 'Enter a valid email address.';
  if (code === 'over_email_send_rate_limit') return 'Too many emails requested. Please wait a few minutes.';
  if (code === 'signup_disabled') return 'New registrations are currently disabled.';
  switch (context) {
    case 'signup': return 'We could not create your account. Please try again.';
    case 'login': return 'We could not log you in. Please try again.';
    case 'recovery': return 'We could not send the code. Please try again.';
    case 'verify': return 'We could not verify that code. Please try again.';
    case 'password': return 'We could not update your password. Please try again.';
    case 'profile': return 'We could not save your profile. Please try again.';
    default: return 'Something went wrong. Please try again.';
  }
}

/** Database / sync errors: generic text only. */
export function friendlyDataError(err: ErrLike): string {
  if (isNetworkError(err)) return 'Cannot reach the server. Check your internet connection and try again.';
  const m = (err?.message ?? '').toLowerCase();
  const code = err?.code ?? '';
  if (err?.status === 401 || m.includes('jwt') || code === 'PGRST301') return 'Your session has expired. Please log in again.';
  if (code === '42501' || err?.status === 403) return 'You do not have permission to do that.';
  return 'Could not sync with the server. Your changes are saved on this device and will be retried.';
}
