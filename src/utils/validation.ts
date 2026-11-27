export interface RegistrationInput {
  fullName: string;
  place: string;
  whatsapp: string;
  email: string;
  password: string;
}

export type RegistrationErrors = Partial<Record<keyof RegistrationInput, string>>;

export const MIN_PASSWORD_LENGTH = 8;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeEmail(email: string): string {
  return (email || '').trim().toLowerCase();
}

/**
 * Keeps digits and one leading "+", dropping spaces, dashes and brackets.
 * "+91 98765-43210" -> "+919876543210"
 */
export function normalizeWhatsapp(value: string): string {
  const trimmed = (value || '').trim();
  const digits = trimmed.replace(/\D+/g, '');
  return trimmed.startsWith('+') ? `+${digits}` : digits;
}

export function isValidWhatsapp(value: string): boolean {
  const digits = normalizeWhatsapp(value).replace(/^\+/, '');
  return digits.length >= 8 && digits.length <= 15;
}

export function validateRegistration(input: RegistrationInput): RegistrationErrors {
  const errors: RegistrationErrors = {};
  const fullName = input.fullName.trim();
  const place = input.place.trim();

  if (!fullName) errors.fullName = 'Enter your full name.';
  else if (fullName.length > 100) errors.fullName = 'Name is too long (100 characters max).';

  if (!place) errors.place = 'Enter your place.';
  else if (place.length > 100) errors.place = 'Place is too long (100 characters max).';

  if (!input.whatsapp.trim()) errors.whatsapp = 'Enter your WhatsApp number.';
  else if (!isValidWhatsapp(input.whatsapp))
    errors.whatsapp = 'Enter a valid number with 8 to 15 digits, e.g. +91 98765 43210.';

  if (!input.email.trim()) errors.email = 'Enter your email address.';
  else if (!EMAIL_RE.test(normalizeEmail(input.email))) errors.email = 'Enter a valid email address.';

  if (!input.password) errors.password = 'Choose a password.';
  else if (input.password.length < MIN_PASSWORD_LENGTH)
    errors.password = `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;

  return errors;
}

export function validateEmail(email: string): string | undefined {
  if (!email.trim()) return 'Enter your email address.';
  if (!EMAIL_RE.test(normalizeEmail(email))) return 'Enter a valid email address.';
  return undefined;
}

export const OTP_LENGTH = 6;

export function isValidOtp(code: string): boolean {
  return new RegExp(`^\\d{${OTP_LENGTH}}$`).test(code);
}

/** Pulls the digits out of pasted text ("123 456", "Code: 123456") and caps the length. */
export function extractOtpDigits(text: string): string {
  return (text || '').replace(/\D+/g, '').slice(0, OTP_LENGTH);
}

export function validateNewPassword(password: string, confirm: string): { password?: string; confirm?: string } {
  const errors: { password?: string; confirm?: string } = {};
  if (!password) errors.password = 'Enter a new password.';
  else if (password.length < MIN_PASSWORD_LENGTH) errors.password = `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (!confirm) errors.confirm = 'Confirm your new password.';
  else if (password !== confirm) errors.confirm = 'The two passwords do not match.';
  return errors;
}

export function validateProfile(v: { fullName: string; place: string; whatsapp: string }): Partial<Record<'fullName' | 'place' | 'whatsapp', string>> {
  const { password: _p, email: _e, ...rest } = validateRegistration({ ...v, email: 'a@b.co', password: '12345678' });
  return rest;
}
