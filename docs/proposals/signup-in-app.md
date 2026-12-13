# Proposal: new people signing up in the app

Status: approved 13 Dec 2026 and built (see docs/sessions.md, 13 Dec).

## What the website does today (read from its code, not run)
- A Bearer token is accepted when it is a Supabase Google sign-in (issuer matches, `amr` has `oauth`, provider google): lib/account/identity.ts:96-114. A profile row is not needed for that check.
- A database trigger makes a `public.users` row for every new Google user, wherever they signed in (supabase/migrations/20261025_auth_mirror_google_only.sql).
- The website calls `POST /api/account/me` with `{}` after every sign-in (components AuthProvider.tsx:430). That route creates the account if missing, gives a username and answers `{profile, created, fresh}` (lib/account/meRoutes.ts:71-93).
- `GET /api/account/me`, which the app uses, never creates anything. With no account it answers 404 `new`; games routes answer 404 `new`; live and auction routes answer 401 `login`.

## What this means
[Inference] Most brand-new people signing in through the app probably work already, because the trigger makes their row. When the trigger did not, the app shows "TapTurf did not accept this sign-in" and sends them to tapturf.in. I cannot verify which case real new users hit without a new Google account signing in.

## Proposed change (app only, no website change)
1. After a Google sign-in in the app, call `POST /api/account/me` with `{}`, exactly as the website does. It creates the account only for the person who just signed in, with their own Google name.
2. If `created` is true, show a one-screen welcome: their name and username, "Change name, photo or username on tapturf.in".
3. Drop the "Open tapturf.in once" text everywhere once step 1 is live.

## Things to decide
- This is a write to the real database (an account row), made by the person signing in. Approve the app calling this existing route?
- One difference from the website: a sign-in through this route is not written to the sign-in log (only the website callback logs). Is that fine, or should the website add logging for it (a website change)?

## Test plan
Stand-ins for the POST in automated tests. One real check by you: sign in on a phone with a Google account that has never used TapTurf.
