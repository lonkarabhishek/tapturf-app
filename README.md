# TapTurf app

The TapTurf mobile app for Android and iOS: one Expo (React Native) codebase.
It talks to the same backend as the website (tapturf.in): the website's API
routes at `https://www.tapturf.in/api/*` and the same Supabase project, with
the public anon key only.

Plan: "TapTurf mobile app: version 1 plan" (Claude Doc). Release 1 scope:
free tools, live scoring, games, turfs near me with a Call button. No
payments and no push notifications yet.

## Stack

- Expo SDK 58, Expo Router (screens in `src/app/`), TypeScript
- `src/lib/config.ts`: API base and Supabase URL and anon key
- `src/lib/api.ts`: calls to tapturf.in, with `Authorization: Bearer <token>` for account routes
- `src/lib/supabase.ts`: one Supabase client, session kept in the secure store
- `src/lib/auth.ts`: which sign-in token to send (Firebase ID token for phone, Supabase token for Google), as on the website

## Daily check on your phones (Expo Go)

Each session ends with `npm run publish:update -- "what changed"`, which
publishes an EAS Update on the `preview` branch. Open it in Expo Go on
iPhone and Android (see the session's end note for the exact steps).

The Expo access token is never stored in this repo. In Claude cloud sessions
it is a network secret on `api.expo.dev` in the `tapturf-app` environment.

## Commands

```bash
npm install
npm start            # dev server (Expo Go on the same network)
npm run check        # typecheck + lint
npm run publish:update -- "message"
```
