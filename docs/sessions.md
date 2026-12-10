# Session log

## 2026-12-10: Phase 0 (setup)

Done:
- Expo SDK 58 project (Expo Router, native tabs), TapTurf ids: `in.tapturf.app`, scheme `tapturf`.
- Expo project `@abhis_stuff/tapturf` linked, EAS Update configured (runtime policy `appVersion`), `eas.json` profiles for later builds.
- API client for tapturf.in (Bearer token hook ready for sign-in) and Supabase client (anon key, public reads only).
- Theme with TapTurf colours, Screen / Card / Button / Notice components.
- Tabs: Tools (hub plus a working cricket toss), Live (live and recent results from `/api/live/browse`, polls every 60 s only while on screen), Games (open games from Supabase), Turfs (placeholder).

Not done / decisions:
- Sign-in waits for a development build (Expo Go cannot run native Firebase phone OTP or native Google sign-in).
- Shared lib/ code is not copied yet; the toss uses its own fair coin.
