# Plan: Sign in with Apple

Status: plan only. 13 Dec 2026. Needed before an App Store release, not for Expo Go.

## Why
[Unverified, from memory of Apple's App Review Guidelines 4.8] An iPhone app that offers Google sign-in must also offer Sign in with Apple (or another sign-in that meets Apple's privacy rules). Check the current guideline on developer.apple.com before the store release.

## What blocks it today (checked in the website's code)
- The website's API accepts only a Google sign-in: `googleIdentity` in lib/account/identity.ts:96-114 refuses a user whose `app_metadata.providers` has no "google", and needs an `oauth` entry in the token's `amr`. An Apple user would be refused by every signed-in route (Me, joining games, live links, auctions). So the website needs a change before Apple sign-in can work. That is a website change and needs your approval.
- The website's accounts, usernames and emails are all built around Google identities (`account_resolve` has a Google branch). An Apple identity needs its own branch, and Apple may hide the email (private relay address).

## Steps for you (I am not allowed to change Supabase auth settings)
1. Apple Developer account (paid). Create an App ID with "Sign in with Apple", a Services ID, and a key (.p8). [Unverified] exact screens may differ.
2. Supabase dashboard, Authentication, Providers, Apple: turn it on and enter the Services ID, Team ID, Key ID and key. Add the iOS bundle id as an allowed client id.
3. Tell me when done. Never paste the key in chat.

## Steps for me after that
1. Website branch (your approval first): accept an Apple identity in `identity.ts`, add the Apple branch to `account_resolve` (a migration), test with stand-ins, not merged until you say.
2. App: expo-apple-authentication (native button, iOS only) and `signInWithIdToken({ provider: 'apple' })`, then the same POST /api/account/me as Google.
3. Needs a development build (Expo Go's bundle id is not yours, so Apple's token would not match). [Unverified]

## Not decided
- Whether one person can link Apple and Google to the same TapTurf account (the website already links phone and Google; Apple would be a third).
