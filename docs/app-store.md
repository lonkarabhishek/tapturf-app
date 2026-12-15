# Before App Store review (as of 14 Dec 2026)

## Done in the app
- Bundle id in.tapturf.app, version 1.0.0, export compliance declared (standard encryption only).
- Sign in with Apple (required next to Google) on; Supabase's Apple provider is on; the website accepts Apple sign-ins.
- Account deletion in the app (Settings, Delete my account), as Apple requires.
- Reviews and photos can be reported; no payments; no ads in the app.
- Permission wording: location (turfs near you), photos and camera (only when you add a photo); no microphone. Photo/camera wording and the microphone removal are in the next build (build 8).
- iPhone only (no iPad screenshots needed).
- New icon and splash; widgets and the lock-screen live card in build 7.

## Left: needs a new build (I start it, after Abhishek's check of build 7)
- Build 8: the permission wording above. Builds can now run from the cloud session again.

## Left: only Abhishek can do (App Store Connect / phone)
1. Test build 7 on the iPhone: sign in with Apple and with Google, push notifications, widgets (My next game, Quick tools), the lock-screen card, the icon and splash. Tell me anything broken.
2. Google sign-in return addresses in Supabase (Authentication, URL Configuration, Redirect URLs): exp://** and tapturf://** (if not added yet; without them Google sign-in doesn't come back to the app).
3. App Store Connect, TapTurf, App Information: category Sports (secondary: Lifestyle or Health and Fitness), age rating questionnaire (user-generated content: yes; no gambling), privacy policy URL https://www.tapturf.in/privacy, support URL (e.g. https://www.tapturf.in/contact or a mail link).
4. App Privacy (the "nutrition label"): data linked to the person: name, email, phone (phone sign-in on the website only, not the app), user id, photos they add, reviews and games they post, coarse and precise location (only while using Turfs near you; not stored), push token, crash/usage if any. Not used for tracking. I can draft the exact answers to copy in.
5. Version 1.0 page: screenshots for the 6.9-inch iPhone (1320 x 2868 or 1290 x 2796; 3 to 10), promotional text, description, keywords, support and marketing URLs, copyright ("2026 TapTurf"). I can draft the words and make screenshots from the app if wanted.
6. App Review Information: a contact (name, phone, email) and notes; no demo account needed if the reviewer can use Sign in with Apple, but a note saying what to try helps (find a turf, toss, scorer, a sample live auction link).
7. Pick the build (8) for the version and press Submit for Review.

## Review risks to know [Inference]
- Guideline 1.2 (user-generated content): reviews can be reported, but there's no "block this user" in the app; Apple sometimes asks for it with games and requests between users.
- Guideline 4.2: fine (real app, not a website wrapper), as long as the first screen isn't only a sign-in wall: "Skip for now" is there.
- Live Activities and widgets must work on the reviewer's phone; if one shows nothing it can be questioned.

## Android and Google Play (as of 15 Dec 2026)

- **Play Console:** a personal Google Play Console account already exists (made 13 Dec 2026, developer name TapTurf).
- **No Android build yet.** I start one (EAS, an .aab for Play) when Abhishek says so; its signing fingerprint then goes into tapturf.in's `/.well-known/assetlinks.json` (404 today) for app links.
- [Unverified] Google asks personal developer accounts made after November 2023 to run a closed test with at least 12 testers for 14 days in a row before the app can go to production. The account is new and personal, so plan for this: the 14 days start once the closed test has its testers.
- **Push on Android** needs FCM credentials (a Firebase service account key) uploaded to EAS by Abhishek; without them Android notifications don't arrive.
- **Play's forms:** Data safety (the same facts as the App Privacy answers in app-store-listing.md section 5, with the processors listed there), content rating questionnaire, privacy policy URL, target audience (not for children), store listing and phone screenshots.
