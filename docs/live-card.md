# Lock-screen live card (iPhone Live Activity)

Asked for by Abhishek (13 Dec): a live card on the lock screen and Dynamic Island for an auction, a live score or a tournament he was just viewing or put the app away from; iPhone first.

## Built in the app (needs our own build: not in Expo Go)
- expo-live-activity (Software Mansion): its start/update code; its lock-screen layout lives in the one widget target (targets/widget/LA_*.swift) because its own setup step clashed with the widgets'; Info.plist keys (NSSupportsLiveActivities, its push switch) set in app.json; a 72 px TapTurf logo in assets/liveActivity.
- src/lib/liveCard.ts: one card at a time; appears when you leave the screen or put the app away while the event is live; follows every change the screen sees while TapTurf runs; ends with the event or after 4 hours; tapping it opens the screen.
- Auction: "<Player> on the block", "<Team> lead · 9,000 pts · <auction>", and the lot's countdown (it keeps counting by itself). Paused, sold and finished lines too.
- Live score: the score line ("Titans 87/3 (11.2) · need 40 off 22"), the two sides and the tournament.
- Tournament: its live match's score line.

## Not yet: the card moving while the app is closed (needs a website change and a key from Abhishek)
iPhone pauses an app in the background, so the card can only change then if our server pushes each update to Apple (APNs, push type liveactivity, to the card's own push token, which the app already receives and keeps).
- Website: a route where the app hands over the card's token and what it follows (auction or live code); a small table of active cards (token, what, until; ended after 8 hours); sending an update to Apple when the auction's events happen (the same trigger as the auction notifications) and when a live score is sent (throttled, Apple limits how often); an end message when the event ends. Needs Abhishek's yes by name.
- A key: Apple Developer site, Certificates, Identifiers & Profiles, Keys, +, name "TapTurf Live Activity", tick Apple Push Notifications service (APNs), Continue, Register, Download the .p8 (once only). Then in Vercel, project tapturf-next, Settings, Environment Variables, add APNS_KEY (the .p8 file's whole text), APNS_KEY_ID (the key's ID), APNS_TEAM_ID 2RJ5NHFKPZ, for Production. Never in chat.
