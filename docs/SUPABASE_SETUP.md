# ClientBook: Supabase + Vercel setup

You do these steps once. Nothing here is done for you automatically, because it needs your own accounts.

## 1. Create a Supabase project
1. Sign in at <https://supabase.com> -> **New project**.
2. Choose an organization, a name (e.g. `clientbook`), a strong **database password** (save it somewhere safe; the app never uses it), and the region closest to your users.
3. Wait about two minutes for the project to finish provisioning.

## 2. Find the Project URL and the publishable key
**Project Settings -> API** (newer dashboards: **Settings -> API Keys**).
- **Project URL** -> `VITE_SUPABASE_URL` (looks like `https://abcdefgh.supabase.co`).
- **Publishable key** (`sb_publishable_...`) or the legacy **anon public** key -> `VITE_SUPABASE_ANON_KEY`.
- Do **not** copy the `service_role` / secret key anywhere in this project.

## 3. Run the SQL migration
1. **SQL Editor -> New query**.
2. Paste the whole of `supabase/migrations/20261127000000_clientbook_auth_and_clients.sql` and click **Run**. It is safe to run again.
3. Check **Table Editor**: `profiles` and `clients` exist, both marked **RLS enabled**.

What it creates: the `profiles` table (no password column), the `clients` table with `user_id`, constraints and indexes, a trigger that creates a profile at sign-up, `updated_at` handling, a trigger that keeps the profile email in sync after a confirmed email change, and RLS policies so each user can only create, read, update and delete their own rows.

## 4. Configure email authentication
**Authentication -> Sign In / Providers -> Email**
- Enable **Email** provider.
- **Confirm email**: your choice.
  - **ON** (recommended for production): new users must click a link before logging in. The app shows a "Check your email" screen with a resend button.
  - **OFF**: users are signed in immediately after registering.
- Leave **Secure email change** ON (default).
- Set **Minimum password length** to 8 (or more).

## 5. Make the recovery email show a six-digit code
**Authentication -> Email Templates -> Reset Password**. Replace the body with:

```html
<h2>Reset your ClientBook password</h2>
<p>Enter this code in the app:</p>
<p style="font-size:28px;letter-spacing:6px;font-weight:bold">{{ .Token }}</p>
<p>The code expires in one hour. If you did not ask for this, ignore this email.</p>
```

`{{ .Token }}` is the six-digit code generated and verified by Supabase. The app never creates or checks a code itself.
(If **Authentication -> Sign In / Providers -> Email -> Email OTP Length** is configurable in your dashboard, keep it at **6**.)
Optionally edit **Confirm signup** and **Change Email Address** templates to your branding; keep their `{{ .ConfirmationURL }}`.

## 6. SMTP for reliable delivery (needed for production)
Supabase's built-in email sender is for testing only: very low hourly limits and only to team members' addresses on some plans. Before real users:
1. **Authentication -> Emails -> SMTP Settings** (or **Project Settings -> Authentication -> SMTP**) -> **Enable custom SMTP**.
2. Enter the host, port, username, password and sender address from a provider such as Resend, Brevo, Postmark, Amazon SES or Mailgun. Use a sender on a domain you have verified (SPF/DKIM) so mail does not land in spam.
3. Send yourself a test: use **Forgot Password** in the app and confirm the six-digit code arrives.
4. Review **Authentication -> Rate Limits** (emails per hour, OTP request limits).

## 7. Redirect URLs
**Authentication -> URL Configuration**
- **Site URL**: your production address, e.g. `https://YOUR-PROJECT.vercel.app` (or your custom domain once live).
- **Redirect URLs** (add each):
  - `http://localhost:3000/**` (local development)
  - `https://YOUR-PROJECT.vercel.app/**` (Vercel production; replace with your real address from Vercel)
  - `https://*-YOUR-SCOPE.vercel.app/**` (optional, Vercel preview deployments)
  - `https://your-custom-domain.com/**` (if you use one)

The app sends people back to the site root (`window.location.origin`) after confirming an email or opening a recovery link, so these must be allowed. The six-digit code flow itself does not need a redirect.

## 8. Deploy on Vercel
1. Push this project to GitHub.
2. Vercel -> **Add New... -> Project** -> import the repository. Build settings come from `vercel.json` (`npm run build`, output directory `dist`, SPA rewrite).
3. **Project Settings -> Environment Variables** -> add:
   | Key | Value |
   |-----|-------|
   | `VITE_SUPABASE_URL` | your Project URL |
   | `VITE_SUPABASE_ANON_KEY` | your publishable (or anon) key |
4. **Deploy**. These variables are baked in at build time, so after changing them trigger a **Redeploy** without build cache.
5. Copy the live URL into Supabase step 7 above (Site URL + Redirect URLs).
6. The old custom login system (Netlify Function + Blobs, `SESSION_SECRET`) has been removed. You can delete the `SESSION_SECRET` variable and the old Blobs stores if you previously hosted on Netlify.

## 9. Local development
```bash
cp .env.example .env     # paste your URL and key
npm install
npm run dev              # http://localhost:3000  (must be in the Redirect URLs list)
```

## 10. Moving existing clients into an account
Clients saved in this browser before accounts existed appear as a banner after the first login on that device: **Add to my account**. Nothing moves until the person confirms; the original local copy is never deleted; the server must accept the records before success is shown.
Data that lived in the *old Netlify Blobs* system is not moved automatically. If you have real users there, export from the old site first (Backup & transfer -> Export) and import the file into the new account with the same button.

## Manual checklist
- [ ] Create the Supabase project
- [ ] Run the SQL migration
- [ ] Email provider on; choose Confirm email on/off
- [ ] Reset Password template uses `{{ .Token }}`
- [ ] Custom SMTP configured (production)
- [ ] Site URL + Redirect URLs include your real Vercel/custom domains
- [ ] `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` set in Vercel, redeploy
- [ ] Register two test users and confirm each sees only their own clients
- [ ] Run Forgot Password end to end and confirm the code email arrives
