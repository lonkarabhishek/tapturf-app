# Proposal: push notifications on phones

Status: approved 13 Dec 2026 and built (see docs/sessions.md, 13 Dec).

## What exists today (read from the website's code, not run)
- Every alert lands in `public.notifications` (game requests, accepted or declined, game changed, time or venue changed, cancelled, reminders, tags, bookings, turf claims, tournament helpers and more).
- Web push already exists for browsers: routes `app/api/push/{subscribe,unsubscribe,status,test,dispatch}`, tables `private.push_subscriptions` and `private.push_sends`, and a trigger that calls `/api/push/dispatch` after each new notification (supabase/migrations/20261102_web_push.sql).
- Nothing for phones: no Expo push tokens, APNs or Firebase anywhere. Subscriptions accept browser endpoints only.

## Plan (needs your approval at each step marked "website")
1. App: add expo-notifications, ask permission only when it helps (after joining or hosting a game: "Tell me when the host replies?"), get the Expo push token.
2. Website: a route to save and remove a phone's token for the signed-in user (a new private table, `private.expo_push_tokens`). Website + database change.
3. Website: `/api/push/dispatch` also sends to the user's Expo tokens through Expo's push service, with the same text it sends browsers. Drops a token when Expo says it is no longer valid. Website change.
4. App: tapping a push opens the right screen (game, inbox, tournament).
5. Settings: a switch per kind (games, requests, tournaments), stored on the phone first.

## Limits to know
- [Unverified] Push in Expo Go is limited (Android dropped it in recent SDKs). Real testing needs a development or store build (EAS Build), which also needs your Apple and Google developer accounts.
- Pushes say what the server knows (a request, a change). They never claim a booking or payment.

## Things to decide
- Approve the website and database parts (steps 2 and 3) on a separate branch, like the profile route?
- Which kinds first? Suggested: join requests and replies, game changes and cancellations, game reminders.
- Are you ready to make a development build (needs Apple Developer, about USD 99 a year, and Google Play, one-time USD 25)? [Unverified] prices from memory; check the official sites.
