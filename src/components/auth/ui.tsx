import { useEffect, useRef, useState } from 'react';
import type { ClipboardEvent, KeyboardEvent, ReactNode } from 'react';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { OTP_LENGTH, extractOtpDigits } from '../../utils/validation.ts';

export const inputCls =
  'w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0D1117] border border-[#D8DEE8] dark:border-[#2A313D] text-base text-[#11161E] dark:text-[#E8ECF3] placeholder:text-[#8A94A6] focus-visible:outline-2 focus-visible:outline-[#2A45CF] dark:focus-visible:outline-[#8FA2FF] aria-[invalid=true]:border-[#C62828] disabled:opacity-60';
export const labelCls = 'flex flex-col gap-1.5 text-sm font-medium';
export const primaryBtnCls =
  'inline-flex items-center justify-center gap-2 min-h-[48px] rounded-xl bg-[#2A45CF] dark:bg-[#8FA2FF] text-white dark:text-[#0D1117] font-semibold text-base hover:brightness-110 transition disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer';
export const linkBtnCls =
  'font-semibold text-[#2A45CF] dark:text-[#AEBCFF] underline underline-offset-2 cursor-pointer disabled:opacity-50 disabled:no-underline disabled:cursor-not-allowed';

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <span id={id} role="alert" className="text-xs font-normal text-[#C62828] dark:text-[#FF8A8A]">
      {message}
    </span>
  );
}

export function Banner({ kind, children }: { kind: 'error' | 'success' | 'info'; children: ReactNode }) {
  const tone =
    kind === 'error'
      ? 'bg-[#FDECEC] dark:bg-[#2D1517] text-[#B71C1C] dark:text-[#FF9C9C]'
      : kind === 'success'
        ? 'bg-[#E6F4EA] dark:bg-[#12281A] text-[#1B5E20] dark:text-[#8FE0A2]'
        : 'bg-[#EEF1FF] dark:bg-[#1B2140] text-[#1F2F8F] dark:text-[#B9C6FF]';
  return (
    <p role={kind === 'error' ? 'alert' : 'status'} className={`text-sm rounded-xl px-3.5 py-2.5 ${tone}`}>
      {children}
    </p>
  );
}

export function SubmitButton({ busy, children, disabled }: { busy: boolean; children: ReactNode; disabled?: boolean }) {
  return (
    <button type="submit" disabled={busy || disabled} className={primaryBtnCls}>
      {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

interface PasswordFieldProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: 'new-password' | 'current-password';
  error?: string;
  errorId: string;
  placeholder?: string;
  autoFocus?: boolean;
}

export function PasswordField({ label, value, onChange, autoComplete, error, errorId, placeholder, autoFocus }: PasswordFieldProps) {
  const [show, setShow] = useState(false);
  return (
    <label className={labelCls}>
      {label}
      <span className="relative block">
        <input
          className={`${inputCls} pr-12`}
          type={show ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          maxLength={72}
          placeholder={placeholder}
          aria-invalid={!!error}
          aria-describedby={error ? errorId : undefined}
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? 'Hide password' : 'Show password'}
          aria-pressed={show}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 grid place-items-center rounded-lg text-[#566173] dark:text-[#9AA3B3] hover:bg-[#E9EDF4] dark:hover:bg-[#1E2430] cursor-pointer"
        >
          {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </span>
      <FieldError id={errorId} message={error} />
    </label>
  );
}

/** Six single-digit boxes: auto-advance, backspace goes back, arrow keys move, paste fills all six. */
export function OtpInput({
  value,
  onChange,
  onComplete,
  disabled,
  invalid,
}: {
  value: string;
  onChange: (v: string) => void;
  onComplete?: (v: string) => void;
  disabled?: boolean;
  invalid?: boolean;
}) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: OTP_LENGTH }, (_, i) => value[i] ?? '');

  const set = (next: string) => {
    onChange(next);
    if (next.length === OTP_LENGTH) onComplete?.(next);
  };
  const focus = (i: number) => refs.current[Math.max(0, Math.min(OTP_LENGTH - 1, i))]?.focus();

  const onInput = (i: number, raw: string) => {
    const typed = extractOtpDigits(raw);
    if (!typed) return;
    if (typed.length > 1) {
      // Autofill / multi-character input: spread across the boxes from here.
      const next = (value.slice(0, i) + typed).slice(0, OTP_LENGTH);
      set(next);
      focus(next.length >= OTP_LENGTH ? OTP_LENGTH - 1 : next.length);
      return;
    }
    const arr = digits.slice();
    arr[i] = typed;
    set(arr.join('').slice(0, OTP_LENGTH));
    focus(i + 1);
  };

  const onKeyDown = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      e.preventDefault();
      if (digits[i]) {
        const arr = digits.slice();
        arr[i] = '';
        onChange(arr.join(''));
      } else if (i > 0) {
        onChange(digits.slice(0, i - 1).join('') + digits.slice(i).join(''));
        focus(i - 1);
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      focus(i - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      focus(i + 1);
    }
  };

  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = extractOtpDigits(e.clipboardData.getData('text'));
    if (!pasted) return;
    set(pasted);
    focus(pasted.length >= OTP_LENGTH ? OTP_LENGTH - 1 : pasted.length);
  };

  return (
    <div role="group" aria-label="Six-digit verification code" className="flex justify-between gap-2">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          value={d}
          onChange={(e) => onInput(i, e.target.value)}
          onKeyDown={(e) => onKeyDown(i, e)}
          onPaste={onPaste}
          onFocus={(e) => e.target.select()}
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          maxLength={OTP_LENGTH}
          disabled={disabled}
          aria-label={`Digit ${i + 1} of ${OTP_LENGTH}`}
          aria-invalid={invalid}
          className="w-full min-w-0 h-[52px] sm:h-14 text-center text-xl font-semibold rounded-xl bg-white dark:bg-[#0D1117] border border-[#D8DEE8] dark:border-[#2A313D] text-[#11161E] dark:text-[#E8ECF3] focus-visible:outline-2 focus-visible:outline-[#2A45CF] dark:focus-visible:outline-[#8FA2FF] aria-[invalid=true]:border-[#C62828] disabled:opacity-60"
        />
      ))}
    </div>
  );
}

/** Seconds left before "resend" is allowed again. */
export function useCooldown(): [number, (seconds: number) => void] {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (left <= 0) return;
    const t = window.setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [left]);
  return [left, setLeft];
}
