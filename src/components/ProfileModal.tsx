import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Loader2, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { Banner, FieldError, inputCls, labelCls, primaryBtnCls } from './auth/ui.tsx';
import { validateEmail, validateProfile } from '../utils/validation.ts';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

/** View and edit the signed-in person's profile. Email changes go through Supabase's confirmation emails. */
export function ProfileModal({ isOpen, onClose }: Props) {
  const { profile, updateProfile, requestEmailChange } = useAuth();
  const [fullName, setFullName] = useState('');
  const [place, setPlace] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [errors, setErrors] = useState<Partial<Record<'fullName' | 'place' | 'whatsapp' | 'email', string>>>({});
  const [busy, setBusy] = useState(false);
  const [emailBusy, setEmailBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [emailMessage, setEmailMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setFullName(profile?.fullName ?? '');
    setPlace(profile?.place ?? '');
    setWhatsapp(profile?.whatsapp ?? '');
    setNewEmail('');
    setErrors({});
    setMessage(null);
    setEmailMessage(null);
    // Reset the form each time it opens; later profile refreshes must not wipe what is being typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setMessage(null);
    const found = validateProfile({ fullName, place, whatsapp });
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    const result = await updateProfile({ fullName, place, whatsapp });
    setBusy(false);
    setMessage(result.ok ? { kind: 'success', text: 'Profile saved.' } : { kind: 'error', text: result.message });
  };

  const changeEmail = async (e: FormEvent) => {
    e.preventDefault();
    if (emailBusy) return;
    setEmailMessage(null);
    const err = validateEmail(newEmail);
    if (err) return setErrors((p) => ({ ...p, email: err }));
    if (newEmail.trim().toLowerCase() === (profile?.email ?? '').toLowerCase()) {
      return setErrors((p) => ({ ...p, email: 'That is already your email address.' }));
    }
    setErrors((p) => ({ ...p, email: undefined }));
    setEmailBusy(true);
    const result = await requestEmailChange(newEmail);
    setEmailBusy(false);
    setEmailMessage(
      result.ok
        ? { kind: 'success', text: 'Check your inbox. Your email changes once you confirm using the link we sent (you may need to confirm from both the old and new address).' }
        : { kind: 'error', text: result.message }
    );
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-end sm:place-items-center bg-black/50 p-0 sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-title"
        className="w-full sm:max-w-[460px] max-h-[92dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white dark:bg-[#161B23] text-[#11161E] dark:text-[#E8ECF3] border border-[#D8DEE8] dark:border-[#2A313D] p-5 flex flex-col gap-5 animate-[fadeUp_.2s_ease-out]"
      >
        <div className="flex items-center justify-between">
          <h2 id="profile-title" className="font-display text-xl font-bold">Your profile</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="w-9 h-9 grid place-items-center rounded-lg hover:bg-[#E9EDF4] dark:hover:bg-[#1E2430] cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={save} noValidate className="flex flex-col gap-4">
          <label className={labelCls}>
            Full Name
            <input className={inputCls} value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={100} autoComplete="name"
              aria-invalid={!!errors.fullName} aria-describedby={errors.fullName ? 'pf-name' : undefined} />
            <FieldError id="pf-name" message={errors.fullName} />
          </label>
          <label className={labelCls}>
            Place
            <input className={inputCls} value={place} onChange={(e) => setPlace(e.target.value)} maxLength={100} autoComplete="address-level2"
              aria-invalid={!!errors.place} aria-describedby={errors.place ? 'pf-place' : undefined} />
            <FieldError id="pf-place" message={errors.place} />
          </label>
          <label className={labelCls}>
            WhatsApp Number
            <input className={inputCls} type="tel" inputMode="tel" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} maxLength={25} autoComplete="tel"
              aria-invalid={!!errors.whatsapp} aria-describedby={errors.whatsapp ? 'pf-wa' : undefined} />
            <FieldError id="pf-wa" message={errors.whatsapp} />
          </label>
          {message && <Banner kind={message.kind}>{message.text}</Banner>}
          <button type="submit" disabled={busy} className={primaryBtnCls}>
            {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}
            Save changes
          </button>
        </form>

        <hr className="border-[#D8DEE8] dark:border-[#2A313D]" />

        <form onSubmit={changeEmail} noValidate className="flex flex-col gap-3">
          <div>
            <p className="text-sm font-medium">Email address</p>
            <p className="text-sm text-[#566173] dark:text-[#9AA3B3] break-all">{profile?.email}</p>
          </div>
          <label className={labelCls}>
            New email address
            <input className={inputCls} type="email" inputMode="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} autoComplete="email"
              autoCapitalize="none" spellCheck={false} maxLength={254} aria-invalid={!!errors.email} aria-describedby={errors.email ? 'pf-email' : undefined} />
            <FieldError id="pf-email" message={errors.email} />
          </label>
          {emailMessage && <Banner kind={emailMessage.kind}>{emailMessage.text}</Banner>}
          <button type="submit" disabled={emailBusy || !newEmail.trim()}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl border border-[#D8DEE8] dark:border-[#2A313D] text-sm font-semibold hover:bg-[#E9EDF4] dark:hover:bg-[#1E2430] disabled:opacity-60 cursor-pointer">
            {emailBusy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}
            Send verification email
          </button>
        </form>
      </div>
    </div>
  );
}
