# TapTurf mobile product audit

Started 14 Dec 2026 from the reviewer's brief (relayed with Abhishek's Allow). Updated after each batch.

**Status words:** complete · needs work · partial · missing · blocked (needs a website or database change, a native build, or Abhishek) · deferred.
**Evidence words, used honestly:** *implemented* (code written) · *build verified* (iOS and Android bundles export, tsc and lint clean) · *tested* (web run with stand-ins, or unit and database checks) · *device tested* (seen on a phone; only Abhishek can do this today).

**Ground rules kept:** five tabs (Home, Games, Tools, Turfs, Me); cream and forest green; multisport; no fake data, ads, paywalls or auction-limit changes; the website stays the one source of truth (the app writes nothing to the database itself: every write goes through a tapturf.in route that checks the signed-in person). Ask first before production deploys, database changes, store submission, messages to real users, paid services or removing features. One website deploy a day.

## Summary

| Priority | Open items | Notes |
|---|---|---|
| P0 | 0 open | Block and report live (15 Dec); report actions and suspend live (20270118, 15 Dec) |
| P1 | 2 open of 11 (15 Dec, checked against the code) | Universal links (Associated Domains capability and a new build; Android assetlinks after its first build); accessibility not device tested (VoiceOver, largest text) |
| P2 | 3 open of 9 (15 Dec) | Connections (no follow or friends); in-app support sending (needs a website route); private attendance (his decision). Waitlist, Ready to Play (looking to play) and repeating games are done |
| P3 | 4 | Wrapped and the Founding Player badge need real data sources first |

## P0: security, data integrity, crashes, store requirements

| Feature | Status | Notes, bugs, concerns | Files | Tests | Evidence |
|---|---|---|---|---|---|
| Writes go through server routes | complete | The app makes no direct insert, update or delete on Supabase. Reads use the anon key under row level security. Four read RPCs: profile_get, turf_page, turf_availability, turf_takes_requests. The service key is never in the app. | src/lib/*.ts, src/config.ts | grep of every write | tested (code search) |
| Owner and manager permissions | complete | Owner screens (edit turf, photos, slots, booking requests) call website routes and database functions that check the claim server side (private.slots_guard, booking_guard). Hiding the Manage tabs is only a convenience. | src/lib/owner.ts, src/lib/photos.ts | website test suites | tested (website suites) |
| Account deletion | complete | Settings > Delete my account. The account is erased 7 days later unless kept. Asking now says the date, then signs out. | src/app/delete-account.tsx | web run | tested |
| Block a user | complete (live 15 Dec) | App: profile and join requests, Blocked players list. Server: no join request or tag either way (trigger plus guarded function change). Not covered: names on auctions, tournaments and live scores. | src/lib/blocks.ts, src/components/block-sheet.tsx, website lib/account/blocks.ts, 20270112_user_blocks.sql | 44 database checks, account 156, web run | tested; not device tested |
| Report a user | complete (live 15 Dec; admin can mark and suspend) | Five reasons, note, optional block; the site owner is told in the app. No admin screen yet (admin_user_reports exists). | same | same | tested |
| Report from a game page | complete (batch 1) | "Block or report <host>" at the foot of a game page, for a signed-in player who isn't the host; uses the same sheet and routes (live with the 15 Dec deploy). | src/app/game/[id].tsx | web run | implemented, build verified, tested |
| Reviews: report | complete | Reviews can be flagged (website /api/reviews/flag). | src/lib/reviews.ts | | tested earlier |
| Crash screen | complete (batch 1) | Root ErrorBoundary: "Something went wrong", Try again, Go to Home; says matches on the phone are safe. | src/app/_layout.tsx | not triggered in a test | implemented, build verified |
| Debug overlays in production | complete | No console logging, no LogBox or dev menu code in src. "Demo" auctions are a label on real rows, not fake data. | | grep | tested (code search) |
| Permission wording | complete in build 9 | Location, photos and camera worded per use; no microphone. | app.json | | build verified; device test pending |
| Privacy policy | complete | tapturf.in/privacy; blocking and reporting section added on the website branch (goes live 15 Dec). | website app/privacy | consent 88 | tested |
| Sign in with Apple | complete | Next to Google; works on build 8 (Abhishek). | src/lib/auth.ts | | device tested (Abhishek) |
| Website game links open the right game | complete (batch 1) | /game/<words>-<code> and /game/<words>-<uuid> are turned into the id (an id-range read, checked against production) and the screen reopens with it; a link that matches nothing says "Game not found". Two games sharing a code: the newest is taken (the website picks by words). | src/app/game/[id].tsx, src/lib/games.ts | web run, one read-only production query | implemented, build verified, tested |
| Data integrity: no overbooking | complete | Game capacity, requests and tags are counted in the database (private.game_in); the app shows what it reads. | website | website games suite | tested |

## P1

| Feature | Status | Notes | Files |
|---|---|---|---|
| Deep links (tapturf://) | partial | Expo Router opens tapturf://turf/<id>, /u/<name>, /live/<code>, /tournament/<code>, /auction/<code>; games need the code fix above. | app.json scheme |
| Universal links (https://www.tapturf.in/...) | partial (Abhishek said yes, 14 Dec) | Website: /.well-known/apple-app-site-association on branch claude/user-blocks (served as JSON, checked on a local server; goes live with the 15 Dec deploy). App: associatedDomains www.tapturf.in and tapturf.in in app.json (needs build 10), and website turf links by slug now open the right turf (checked against real data, read-only). Android app links wait for the first Android build (its signing fingerprint). | app.json, src/app/turf/[id].tsx, src/lib/turfs.ts, website lib/appLinks/aasa.ts |
| Notification centre | complete | Requests and alerts screen with mark all read; alerts open their game or auction. Batch 2: the Me tab shows a number (unread alerts plus requests waiting for an answer), read at start, on return to the app, every 2 minutes and whenever the inbox reloads. Push on/off and email switches exist (Settings, Edit profile). Implemented, build verified, tested (web run). | src/app/inbox.tsx, src/components/me-inbox.tsx, src/lib/unread.ts |
| Contextual permission asks | complete | Location only from Turfs near you; photos only when adding one; notifications asked once after sign-in. | |
| First-run onboarding | complete (14 Dec) | Sign-in screen with Explore as a guest, then Home's "Get started" card: find a turf, join or host a game, score a match, each ticked only when it really happens (a turf page opened, a request sent or a game hosted or one on the account, a match started); hidden once done, closed, or for an account with 3 or more games. Implemented, build verified, tested (web run, light and dark). Not device tested. | src/components/get-started.tsx, src/lib/started.ts |
| Guest access | complete | Tools, scorer, turfs, live scores without an account. | |
| Loading, empty, error states | complete | Skeletons, a 4 second "Still loading" line, Notice with Try again. | src/components/skeleton.tsx, notice.tsx |
| Dark mode contrast | complete (14 Dec) | Measured every theme text colour on every background. Fixed: green text in dark mode was 3.5:1 (new `link` token, 6.8:1; 82 uses moved), dark green buttons with cream text 3.5:1 (now 5.1:1), red text in light mode 3.6:1 (now 5.0:1), secondary text on selected chips 3.9:1 (now 4.6:1), amber "waiting" 3.0:1 (new `warning` token), LIVE pills with white text 4.4:1 (now 6.0:1), error lines with a fixed red (now the theme's). Some fixed decorative colours (chart bars, medal art, ball chips) were not changed. Implemented, build verified, tested (web run). | src/constants/theme.ts |
| Accessibility | partial (14 Dec) | Every button without visible words has a label (checked by a script over all screens). Page titles, section titles and sheet titles are now headings for VoiceOver and TalkBack. Text follows the phone's text size up to 2x for body text, 1.5x from 20 pt and 1.25x from 28 pt so scores and titles keep their shape (ThemedText; the 375 places using plain Text are not capped). Not device tested with VoiceOver or the largest text sizes. | src/components/themed-text.tsx |
| Offline tools | complete | Toss, umpire counter, team generator, NRR, expense split, scorecard maker work offline. | |
| Live score recovery | complete (14 Dec) | Reviewed: every send carries the whole match, so nothing is lost offline; unsent edits are saved with the link and sent when the match is opened again; retries back off 2 s to 30 s; a closed link stops and says so. Fixed: coming back to the app now sends unsent edits at once (it could wait up to 30 s) and tries again after a sign-in ran out. Not device tested offline. | src/lib/liveSend.ts |

## P2 (most need website and database work: proposal first)

| Feature | Status | Notes |
|---|---|---|
| Game waitlist without overbooking | complete in the app (live 15 Dec; the website's own game page has no waitlist button yet) | Website branch claude/user-blocks: 20270113_game_waitlist.sql (NOT applied; 31 database checks), /api/games/<id>/waitlist, privacy line. A freed spot tells the next in line in the app (one per spot, 2 hours each); they then ask to join as usual, so the host still decides and a game can't be overbooked. App: "Join the waitlist", your place, Leave, on a full game (web run with a stand-in). Also fixed: a game with status full showed "Joining is closed" instead of Full. Goes live with the 15 Dec deploy. | src/lib/waitlist.ts, src/components/join-panel.tsx, website lib/games/waitlist.ts |
| Recurring games and rehost | complete | Batch 3: Host a game has Repeat (just this once, every week on chosen days every 1 to 4 weeks, every month; keeps going or 4, 8, 12 games), with the website's own rules (src/shared/games/repeat.ts copied from lib/games/repeat.ts) and POST /api/game-series; the website keeps games 4 weeks ahead. Implemented, build verified, tested (web run with a stand-in). Batch 4: Games, My games has "Repeating" with each running repeat, how many are coming up, Next game and Stop (stop new games, or stop and call off the ones not started; GET /api/game-series and /stop). A past game you hosted has "Host again", which opens Host a game with the turf, sport, players, price, level, start time and length filled in. Implemented, build verified, tested (web run). |
| Looking-to-play availability | complete as Ready to Play (players say they're ready; hosts invite them) | Abhishek (14 Dec): availability is on the website already; that is turf free hours, which the app shows on a turf page. Player "looking to play" does not exist on the website; to confirm with him whether he wants it. |
| Expense split | complete | Tool exists, no payments. |
| Private attendance | partial | "Did you play?" and Passport are the player's own; lineups are public by design. To review with Abhishek. |
| Connections | partial | "Played with" (Turfers) exists; no follow or friend list. |
| Owner Play/Manage checks | complete | Mode switch shown only to approved owners; server checks every owner action. |
| In-app support and report forms | partial (14 Dec) | Settings, Help and feedback opens a form: topic, message (10 to 1000 characters), optional app details; Write the email opens the email app filled in to info@tapturf.in, or copies it if there is none. Sending from the app itself needs a website route (proposal: POST /api/support, kept like listing requests) and his yes. |
| What's New | complete (14 Dec) | A sheet once per entry after an update (src/lib/whatsNew.ts), never on a first install. Implemented, build verified, tested (web run: shows once, not after reload, not on a new install). |

## P3

| Feature | Status | Notes |
|---|---|---|
| TapTurf Wrapped | missing | Must use real data only (Passport, stats). Needs a design and the year's numbers route. |
| Achievements review | partial | 27 medals exist on the website and app; review wording and thresholds with Abhishek. |
| Founding Player badge | blocked | Needs a verified waitlist source and a database flag. Proposal needed. |
| Shortcuts and widgets | partial | Widgets (My next game, Quick tools) in build 8 and 9. Home-screen quick actions (long press icon) missing. |

## Batches

- **Batch 1 (14 Dec, done):** crash screen, report or block a game's host from the game page, website game links open in the app. App only, no database change. Published as "14 Dec · audit batch 1".
- **Batch 2 (14 Dec, done):** unread number on the Me tab. Published as "14 Dec · audit batch 2".
- **Next (app only, no approval needed):** rehost (Host again from a past game), What's New after an update, home-screen quick actions, dark mode contrast pass, accessibility pass. Website and database items wait for the proposals above.

## Proposals waiting for Abhishek's yes

1. **Universal links** (P1). Website: add `/.well-known/apple-app-site-association` (app 2RJ5NHFKPZ.in.tapturf.app; paths /turf/*, /game/*, /u/*, /live/*, /tournament/*, /auction/*) and `/.well-known/assetlinks.json` (the Android signing fingerprint from EAS), served as JSON with no redirect. App: `ios.associatedDomains` (applinks:www.tapturf.in, applinks:tapturf.in) and Android intent filters with autoVerify; then a new native build (10). Effect: a tapturf.in link for those pages opens the app for people who have it, the website for everyone else. The app already opens all six kinds (games since batch 1). No database change.
2. **Game waitlist** (P2). A table of waiting players per game and functions that move the first one in when a spot frees, never past max players; the host and player are told in the app. Database and website routes; then app screens.
3. **Looking to play** (P2). A player marks "free to play" for a sport and a city or area for up to 24 hours (no exact location); others nearby see a short list; blocked people never see each other. Database and website routes.
4. **Founding Player badge** (P3). Needs the list it would come from (a verified waitlist) and a flag in the database. Tell me which list counts.
5. **TapTurf Wrapped** (P3). A year card from Passport and stats only (games, Turfers, turfs, medals, streak), made in the app; no new data. Can be app-only.
