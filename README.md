# TapTurf app

The TapTurf mobile app for Android and iOS: one Expo (React Native) codebase.
Plan: "TapTurf mobile app: version 1 plan" (Claude Doc).

Release 1 scope: tools, live scoring, games, turfs near me with a Call button.
No payments and no push notifications yet.

## How it talks to TapTurf

The app is a client of the website's backend, the same way the website is:

- **tapturf.in API** (`src/lib/api.ts`): `https://www.tapturf.in/api/...`, JSON,
  and `Authorization: Bearer <token>` once sign-in exists.
- **Supabase** (`src/lib/supabase.ts`): project `tapturf db`, public anon key,
  for public reads only (games, as the website's `lib/queries/games.ts`).
- No service key or other secret is ever in the app. Both values in
  `src/config.ts` are already public in the website's browser code.

This repo never changes the website, its database or its Vercel projects.

## Layout

- `src/app/` routes (Expo Router). `(tabs)/` holds Tools, Live, Games, Turfs.
- `src/lib/` data and logic. `src/components/` shared UI.

## Daily testing in Expo Go

Each session ends with `eas update --branch main`. Open it on a phone
signed in to the `abhis_stuff` Expo account in Expo Go:
expo.dev → project `tapturf` → Updates → latest update on branch `main` → Preview (scan the QR code with the phone).

## Commands

```bash
npm install
npx expo start                      # local dev server
npx tsc --noEmit && npx expo lint   # checks
npx eas-cli@latest update --branch main --message "..."   # publish
```

## Sessions

See `docs/sessions.md`.
