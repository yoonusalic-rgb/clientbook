import { useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { ArrowLeft, CheckCircle2, MailCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import {
  FieldError,
  Banner,
  OtpInput,
  PasswordField,
  SubmitButton,
  inputCls,
  labelCls,
  linkBtnCls,
  primaryBtnCls,
  useCooldown,
} from './auth/ui.tsx';
import {
  MIN_PASSWORD_LENGTH,
  OTP_LENGTH,
  isValidOtp,
  validateEmail,
  validateNewPassword,
  validateRegistration,
} from '../utils/validation.ts';
import type { RegistrationErrors } from '../utils/validation.ts';

type View = 'register' | 'login' | 'verify-pending' | 'forgot' | 'otp' | 'new-password' | 'success';

const RESEND_SECONDS = 60;

/** Returning people land on Log In; first-time visitors land on the registration form. */
function hasUsedThisDevice(): boolean {
  try {
    return localStorage.getItem('clientbook:v2:seen-account') === '1';
  } catch {
    return false;
  }
}

function Shell({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="min-h-dvh bg-[#F3F5F9] dark:bg-[#0D1117] text-[#11161E] dark:text-[#E8ECF3] px-4 py-8 flex items-center justify-center">
      <div className="w-full max-w-[440px] flex flex-col gap-5 animate-[fadeUp_.25s_ease-out]">
        <div className="text-center">
          <img src="/icon.svg" alt="" className="w-14 h-14 mx-auto mb-3 rounded-2xl" />
          <h1 className="font-display text-[1.75rem] sm:text-[1.9rem] font-bold tracking-tight text-balance">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-[#566173] dark:text-[#9AA3B3]">{subtitle}</p>}
        </div>
        {children}
        {footer && <div className="text-center text-sm text-[#566173] dark:text-[#9AA3B3]">{footer}</div>}
      </div>
    </div>
  );
}

const cardCls =
  'rounded-2xl border border-[#D8DEE8] dark:border-[#2A313D] bg-white dark:bg-[#161B23] p-5 flex flex-col gap-4 shadow-sm';

export function AuthScreen() {
  const auth = useAuth();
  const [view, setView] = useState<View>(() => (hasUsedThisDevice() ? 'login' : 'register'));
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const [errors, setErrors] = useState<RegistrationErrors>({});

  const [fullName, setFullName] = useState('');
  const [place, setPlace] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [pwErrors, setPwErrors] = useState<{ password?: string; confirm?: string }>({});
  const [cooldown, setCooldown] = useCooldown();

  const go = (next: View) => {
    setView(next);
    setErrors({});
    setPwErrors({});
    setFormError('');
    setNotice('');
    setPassword('');
    setOtp('');
    setNewPassword('');
    setConfirm('');
  };

  // Someone opened an emailed recovery link: skip straight to choosing a new password.
  useEffect(() => {
    if (auth.recovering && view !== 'new-password' && view !== 'success' && view !== 'otp') {
      setView('new-password');
    }
  }, [auth.recovering, view]);

  if (!auth.configured) {
    return (
      <Shell title="Clientbook" subtitle="One more step before you can sign in.">
        <div className={cardCls}>
          <Banner kind="error">Supabase is not configured for this site yet.</Banner>
          <p className="text-sm text-[#566173] dark:text-[#9AA3B3]">
            The site owner needs to set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> (in Vercel under
            Project Settings → Environment Variables, or in a local <code>.env</code> file) and redeploy. See{' '}
            <code>docs/SUPABASE_SETUP.md</code>.
          </p>
        </div>
      </Shell>
    );
  }

  // ---------------------------------------------------------------- handlers

  const submitRegister = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setFormError('');
    const found = validateRegistration({ fullName, place, whatsapp, email, password });
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    const result = await auth.signUp({ fullName, place, whatsapp, email, password });
    setBusy(false);
    if (!result.ok) return setFormError(result.message);
    if (result.needsConfirmation) {
      setCooldown(RESEND_SECONDS);
      setView('verify-pending');
      setPassword('');
    }
    // Otherwise a session already exists and the app opens by itself.
  };

  const submitLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setFormError('');
    const found: RegistrationErrors = {};
    const emailErr = validateEmail(email);
    if (emailErr) found.email = emailErr;
    if (!password) found.password = 'Enter your password.';
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    const result = await auth.signIn(email, password);
    setBusy(false);
    if (!result.ok) setFormError(result.message);
  };

  const resendConfirmation = async () => {
    if (cooldown > 0 || busy) return;
    setBusy(true);
    setFormError('');
    const result = await auth.resendConfirmation(email);
    setBusy(false);
    if (result.ok) {
      setNotice('Confirmation email sent again.');
      setCooldown(RESEND_SECONDS);
    } else setFormError(result.message);
  };

  const sendOtp = async (e?: FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    setFormError('');
    const emailErr = validateEmail(email);
    if (emailErr) return setErrors({ email: emailErr });
    setErrors({});
    setBusy(true);
    const result = await auth.requestRecoveryOtp(email);
    setBusy(false);
    if (!result.ok) return setFormError(result.message);
    setOtp('');
    setNotice('');
    setCooldown(RESEND_SECONDS);
    setView('otp');
  };

  const resendOtp = async () => {
    if (cooldown > 0 || busy) return;
    setFormError('');
    setBusy(true);
    const result = await auth.requestRecoveryOtp(email);
    setBusy(false);
    if (result.ok) {
      setOtp('');
      setNotice('A new code has been sent. Older codes no longer work.');
      setCooldown(RESEND_SECONDS);
    } else setFormError(result.message);
  };

  const verifyOtp = async (code: string = otp) => {
    if (busy) return;
    setNotice('');
    if (!isValidOtp(code)) return setFormError(`Enter the ${OTP_LENGTH}-digit code from your email.`);
    setFormError('');
    setBusy(true);
    const result = await auth.verifyRecoveryOtp(email, code);
    setBusy(false);
    if (!result.ok) {
      setOtp('');
      return setFormError(result.message);
    }
    setView('new-password');
  };

  const submitNewPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setFormError('');
    const found = validateNewPassword(newPassword, confirm);
    setPwErrors(found);
    if (found.password || found.confirm) return;
    setBusy(true);
    const result = await auth.updatePassword(newPassword);
    setBusy(false);
    if (!result.ok) return setFormError(result.message);
    setNewPassword('');
    setConfirm('');
    setView('success');
  };

  const backToLogin = () => {
    auth.finishRecovery();
    go('login');
  };

  // ------------------------------------------------------------------- views

  if (view === 'register') {
    return (
      <Shell
        title="Welcome to ClientBook"
        subtitle="Create your account to manage your clients easily."
        footer={
          <>
            Already have an account?{' '}
            <button type="button" onClick={() => go('login')} className={linkBtnCls}>
              Log In
            </button>
            .
          </>
        }
      >
        <form onSubmit={submitRegister} noValidate className={cardCls}>
          <label className={labelCls}>
            Full Name
            <input className={inputCls} value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" maxLength={100}
              aria-invalid={!!errors.fullName} aria-describedby={errors.fullName ? 'err-name' : undefined} />
            <FieldError id="err-name" message={errors.fullName} />
          </label>
          <label className={labelCls}>
            Place
            <input className={inputCls} value={place} onChange={(e) => setPlace(e.target.value)} autoComplete="address-level2" maxLength={100}
              placeholder="City or town" aria-invalid={!!errors.place} aria-describedby={errors.place ? 'err-place' : undefined} />
            <FieldError id="err-place" message={errors.place} />
          </label>
          <label className={labelCls}>
            WhatsApp Number
            <input className={inputCls} type="tel" inputMode="tel" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} autoComplete="tel"
              maxLength={25} placeholder="+91 98765 43210" aria-invalid={!!errors.whatsapp} aria-describedby={errors.whatsapp ? 'err-wa' : undefined} />
            <FieldError id="err-wa" message={errors.whatsapp} />
          </label>
          <label className={labelCls}>
            Email Address
            <input className={inputCls} type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email"
              autoCapitalize="none" spellCheck={false} maxLength={254} aria-invalid={!!errors.email} aria-describedby={errors.email ? 'err-email' : undefined} />
            <FieldError id="err-email" message={errors.email} />
          </label>
          <PasswordField label="Password" value={password} onChange={setPassword} autoComplete="new-password"
            placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`} error={errors.password} errorId="err-pw" />
          {formError && <Banner kind="error">{formError}</Banner>}
          <SubmitButton busy={busy}>Create Account</SubmitButton>
        </form>
      </Shell>
    );
  }

  if (view === 'verify-pending') {
    return (
      <Shell title="Check your email" subtitle="One last step to activate your account.">
        <div className={cardCls}>
          <div className="flex items-center gap-3">
            <MailCheck className="w-8 h-8 text-[#2A45CF] dark:text-[#8FA2FF] shrink-0" aria-hidden />
            <p className="text-sm">
              We sent a confirmation link to <strong className="break-all">{email.trim()}</strong>. Open it, then come back and log in.
            </p>
          </div>
          {notice && <Banner kind="success">{notice}</Banner>}
          {formError && <Banner kind="error">{formError}</Banner>}
          <button type="button" onClick={resendConfirmation} disabled={cooldown > 0 || busy} className={primaryBtnCls}>
            {cooldown > 0 ? `Resend email in ${cooldown}s` : 'Resend confirmation email'}
          </button>
          <p className="text-xs text-[#566173] dark:text-[#9AA3B3]">Can’t find it? Check your spam folder.</p>
        </div>
        <div className="text-center text-sm">
          <button type="button" onClick={() => go('login')} className={linkBtnCls}>
            Back to Log In
          </button>
        </div>
      </Shell>
    );
  }

  if (view === 'forgot') {
    return (
      <Shell title="Forgot password?" subtitle="Enter your registered email and we’ll send you a six-digit code.">
        <form onSubmit={sendOtp} noValidate className={cardCls}>
          <label className={labelCls}>
            Email Address
            <input className={inputCls} type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email"
              autoCapitalize="none" spellCheck={false} maxLength={254} autoFocus aria-invalid={!!errors.email} aria-describedby={errors.email ? 'err-email' : undefined} />
            <FieldError id="err-email" message={errors.email} />
          </label>
          {formError && <Banner kind="error">{formError}</Banner>}
          <SubmitButton busy={busy}>Send OTP</SubmitButton>
        </form>
        <div className="text-center text-sm">
          <button type="button" onClick={() => go('login')} className={`${linkBtnCls} inline-flex items-center gap-1`}>
            <ArrowLeft className="w-4 h-4" aria-hidden /> Back to Log In
          </button>
        </div>
      </Shell>
    );
  }

  if (view === 'otp') {
    return (
      <Shell title="Enter the code" subtitle={`If an account exists for ${email.trim()}, we’ve emailed it a six-digit code.`}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void verifyOtp();
          }}
          noValidate
          className={cardCls}
        >
          <OtpInput value={otp} onChange={(v) => { setOtp(v); setFormError(''); }} onComplete={(v) => void verifyOtp(v)} disabled={busy} invalid={!!formError} />
          {notice && <Banner kind="success">{notice}</Banner>}
          {formError && <Banner kind="error">{formError}</Banner>}
          <SubmitButton busy={busy} disabled={otp.length !== OTP_LENGTH}>Verify OTP</SubmitButton>
          <p className="text-sm text-center text-[#566173] dark:text-[#9AA3B3]">
            Didn’t get it?{' '}
            <button type="button" onClick={resendOtp} disabled={cooldown > 0 || busy} className={linkBtnCls}>
              {cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend OTP'}
            </button>
          </p>
        </form>
        <div className="text-center text-sm flex justify-center gap-4">
          <button type="button" onClick={() => go('forgot')} className={linkBtnCls}>
            Change email
          </button>
          <button type="button" onClick={() => go('login')} className={linkBtnCls}>
            Back to Log In
          </button>
        </div>
      </Shell>
    );
  }

  if (view === 'new-password') {
    return (
      <Shell title="Create a new password" subtitle="Choose a password you haven’t used before.">
        <form onSubmit={submitNewPassword} noValidate className={cardCls}>
          <PasswordField label="New Password" value={newPassword} onChange={setNewPassword} autoComplete="new-password"
            placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`} error={pwErrors.password} errorId="err-new" autoFocus />
          <PasswordField label="Confirm New Password" value={confirm} onChange={setConfirm} autoComplete="new-password"
            error={pwErrors.confirm} errorId="err-confirm" />
          {formError && <Banner kind="error">{formError}</Banner>}
          <SubmitButton busy={busy}>Reset Password</SubmitButton>
        </form>
      </Shell>
    );
  }

  if (view === 'success') {
    return (
      <Shell title="All done">
        <div className={`${cardCls} items-center text-center`}>
          <CheckCircle2 className="w-12 h-12 text-[#2E7D32] dark:text-[#8FE0A2]" aria-hidden />
          <p role="status" className="text-base font-medium">Your password has been reset successfully!</p>
          <button type="button" onClick={backToLogin} className={`${primaryBtnCls} w-full`}>
            Back to Login
          </button>
        </div>
      </Shell>
    );
  }

  // login (default)
  return (
    <Shell
      title="Welcome back"
      subtitle="Log in to see your clients."
      footer={
        <>
          New to ClientBook?{' '}
          <button type="button" onClick={() => go('register')} className={linkBtnCls}>
            Sign Up
          </button>
        </>
      }
    >
      <form onSubmit={submitLogin} noValidate className={cardCls}>
        {notice && <Banner kind="success">{notice}</Banner>}
        <label className={labelCls}>
          Email Address
          <input className={inputCls} type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username"
            autoCapitalize="none" spellCheck={false} maxLength={254} aria-invalid={!!errors.email} aria-describedby={errors.email ? 'err-email' : undefined} />
          <FieldError id="err-email" message={errors.email} />
        </label>
        <PasswordField label="Password" value={password} onChange={setPassword} autoComplete="current-password" error={errors.password} errorId="err-pw" />
        <div className="-mt-1 text-right text-sm">
          <button type="button" onClick={() => go('forgot')} className={linkBtnCls}>
            Forgot Password?
          </button>
        </div>
        {formError && <Banner kind="error">{formError}</Banner>}
        <SubmitButton busy={busy}>Log In</SubmitButton>
      </form>
    </Shell>
  );
}
