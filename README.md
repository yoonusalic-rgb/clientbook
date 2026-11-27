# ClientBook

Clients, follow-ups and one-tap Call / WhatsApp / Instagram, as an installable PWA.
Everyone registers their own account and sees **only their own clients**.

| Layer | Technology |
|-------|-----------|
| Front end | React + TypeScript + Vite (PWA) |
| Hosting | Vercel (static site + SPA rewrites) |
| Authentication | Supabase Auth (email + password, six-digit email OTP password recovery) |
| Database | Supabase PostgreSQL with Row Level Security |

> **First time here? Follow [`docs/SUPABASE_SETUP.md`](docs/SUPABASE_SETUP.md).** The app cannot sign anyone in until
> you create a Supabase project, run the SQL migration and set two environment variables.

## Environment variables

| Name | Value | Where |
|------|-------|-------|
| `VITE_SUPABASE_URL` | Project URL, `https://xxxx.supabase.co` | Vercel env vars / local `.env` |
| `VITE_SUPABASE_ANON_KEY` | The **publishable** key (`sb_publishable_...`) or legacy **anon** key | Vercel env vars / local `.env` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Optional alias for the key above (wins if both are set) | optional |

Never use the `service_role` / secret key in this project. Anything named `VITE_*` is public in the browser.
Real values live only in Vercel and your local `.env` (git-ignored). `.env.example` has placeholders only.

## Run locally

```bash
cp .env.example .env     # fill in the two values
npm install
npm run dev              # http://localhost:3000
npm run lint             # TypeScript check
npm test                 # unit tests + RLS security tests (real PostgreSQL via PGlite)
npm run build            # production build into dist/
```

## Deploy

Build command `npm run build`, output directory `dist` (already in `vercel.json`, along with the SPA rewrite and cache headers).
Add the two environment variables in Vercel, deploy from Git, then add the site URL to Supabase
**Authentication -> URL Configuration**. Step-by-step: [`docs/SUPABASE_SETUP.md`](docs/SUPABASE_SETUP.md).

## How it works

- **Register**: Full name, Place, WhatsApp, Email, Password go to `supabase.auth.signUp()`. Details travel as user
  metadata and a database trigger creates the `profiles` row. Passwords are never stored by the app or in any table.
- **Log in**: `signInWithPassword()`. The Supabase session is stored by the Supabase client, refreshed automatically,
  restored on refresh and when the PWA is reopened.
- **Forgot password**: email -> `resetPasswordForEmail()` -> Supabase emails a six-digit code (`{{ .Token }}` in the
  Reset Password template) -> the app verifies it with `verifyOtp({ type: 'recovery' })` -> `updateUser({ password })`
  -> the session is ended everywhere -> "Back to Login". The dashboard never opens during the reset.
- **Isolation**: `clients.user_id` + PostgreSQL RLS policies using `auth.uid()`. Even a modified front end cannot read or
  write another user's rows; ownership cannot be re-assigned (trigger + `WITH CHECK`).
- **Offline**: edits save on the device first and upload when the connection returns; each user's local copy is cleared on
  log out.
- **Existing local data**: clients saved in this browser before accounts existed are offered to the first user who signs in
  on that device (**confirmation required**). The original copy is never deleted, a second account on the same device is
  never offered it, and imports are idempotent (no duplicates).
- **Profile**: the person icon in the header edits Full Name, Place and WhatsApp. An email change goes through Supabase's
  confirmation emails.

## Project layout

```
supabase/migrations/        SQL: profiles, clients, triggers, RLS, indexes
docs/SUPABASE_SETUP.md      complete setup + deployment guide (email template, SMTP, redirect URLs)
src/App.tsx                 auth gate
src/Workspace.tsx           the original ClientBook screen
src/context/AuthContext.tsx Supabase session, sign up / in / out, OTP recovery, profile
src/components/AuthScreen.tsx   sign up, log in, forgot password, OTP, new password, success
src/components/ProfileModal.tsx view / edit profile
src/lib/                    supabase client, clients + profile APIs, error messages, offline sync queue
tests/                      logic, auth helper and RLS tests
```
