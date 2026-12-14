# Gaps: website Parts 5, 6 and 7 against the Expo app

Checked 14 Dec 2026 against `/home/user/tapturf-app` (screens `src/app`, components `src/components`, logic `src/lib`, copies `src/shared`), with `docs/mobile-product-audit.md` and `docs/website-gaps.md` as the record of what was done. Each verdict comes from a grep plus a read of the file named. Part 5 and Part 7 entries have no numbers in the inventory, so they are numbered here in the order they appear.

Key: **APP-ONLY** means it can be built in the app using website routes or public functions that exist today. **NEEDS-WEB** means it needs a website route change or a database change. Sizes: S (under a day), M (1 to 3 days), L (more).

Cross-cutting findings:
- Several website write routes (`/api/slot-ask`, `/api/contact-outcome`, `/api/listing-request`, `/api/corporate-request`, `/api/map/views`, `/api/traffic`, `/api/app-waitlist`) store a request only if it comes from the site's own page. Anything the app sends to them is dropped, so the matching features are NEEDS-WEB.
- The app never calls `log_turf_view` or `log_turf_contact_click`, which are anon Supabase functions. Turf views and Call/WhatsApp taps made in the app are therefore missing from the owner's Analytics, the map's Popular and Trending layers, and the player's own "Turfs you contacted". The app could call them as the website does, but the audit's rule says "the app writes nothing to the database itself", so whether to call these counters directly is a policy decision.
- The app has no phone (Firebase OTP) sign-in. That blocks phone sign-in, adding a phone to a Google account (needed for booking requests), and claiming a turf by code.

## Part 5: Turfs, search, the map and Ask TapTurf

| # Entry | Status | What is missing | APP-ONLY / NEEDS-WEB | Size | App files |
|---|---|---|---|---|---|
| 5.1 Home page (signed-out, city home) | PRESENT | Laid out differently on purpose: Home has games, tools and live; turfs by area, owner-managed and court rows are on the Turfs tab. No "Every city on TapTurf" list, which is fine for an app. | - | - | src/app/(tabs)/index.tsx, src/app/(tabs)/turfs.tsx |
| 5.2 City handling (live list, detection, pick) | PARTIAL | Uses the static 97-city copy `src/shared/cities.ts` with no counts. Does not call `GET /api/cities` (live list, biggest first) or `GET /api/geo` (IP guess offered as a one-tap default). There is no "Make <City> my city" equivalent beyond the picker. | APP-ONLY | S | src/lib/turfPlace.ts, src/components/where-sheet.tsx, src/app/(tabs)/turfs.tsx |
| 5.3 Turf listing (search, chips, sorts, Show more) | PARTIAL | The list is built on the phone from `/api/map/turfs`, not `/api/turfs/list`. Sorts are only near, cheap and rated: "Most reviewed" and "Price: High to Low" are missing. "Rated" ignores the website's `compareTopRated` rule (15+ reviews first). The weekly trending pick does not lead the list. Cards have no "Free today: …" line. With a sport chip on, cards do not show that sport's own price. | APP-ONLY | M | src/lib/turfList.ts, src/app/turf-search.tsx, src/components/turf-tile.tsx |
| 5.4 Filters sheet | PARTIAL | Has price cap, owner-managed (claimed), floodlights and open 24 hours. Missing: Free hours marked, Open now, Covered, Parking, Washroom, Changing room, Equipment, Coaching, Rated 4.5+, Surface, and the per-choice counts (`/api/turfs/list?f=…&counts=1` gives all of these). | APP-ONLY | M | src/app/turf-search.tsx, src/lib/turfList.ts |
| 5.5 Nearest first and location | PRESENT | GPS only when allowed, distances shown, nearest sort. | - | - | src/lib/location.ts, src/lib/turfPlace.ts |
| 5.6 City pages and city+sport pages | WEB-ONLY-OK | SEO landing pages. The Turfs tab's city and sport chip cover the use. | - | - | - |
| 5.7 Sport pages | WEB-ONLY-OK | SEO pages. Covered by the sport chip and the court rows. | - | - | - |
| 5.8 Near-me pages | PRESENT | Turfs tab "near you" with court rows; `/api/turfs/near` is used for "Turfs nearby" on a turf page. | - | - | src/app/(tabs)/turfs.tsx, src/lib/turfs.ts |
| 5.9 Turf page: layout and data | PARTIAL | Views are not counted (`log_turf_view` never called; see cross-cutting). No members' club note, no "Managed by", and no weekly-pick gold line (in the `turf_page` data, not parsed). Research text is not scrubbed of booking-app names (`scrubBookingApps`). | APP-ONLY (counter: policy call) | S | src/app/turf/[id].tsx, src/lib/turfExtras.ts |
| 5.10 Photos gallery | PRESENT | Swipe carousel and full-screen viewer. | - | - | src/app/turf/[id].tsx |
| 5.11 Pricing table and price bands | PARTIAL | Only the weekday/weekend table. Missing: Table B price bands, reported prices ("~₹1,000 /hr, reported"), "from the owner (last set …)", the empty states and "Played here? Share the rate". When there are no prices the section is simply hidden. | APP-ONLY | S | src/app/turf/[id].tsx (Prices) |
| 5.12 Amenities, details, opening hours, roof | PARTIAL | Roof and floodlights show. Amenities come only from the `amenities` list; the column flags (parking, washroom, changing room, water, cafe, coaching, equipment) are not drawn. Hours are raw lines: no seven-day table, no "Today" mark, no start/end fallback. Details are missing: dimensions, landmark, grass, boundary nets, website/Instagram, and the "good to know" notes. | APP-ONLY | S | src/app/turf/[id].tsx, src/lib/turfs.ts |
| 5.13 Ground sizes and benchmark sentence | MISSING | Searched "ground_sizes", "Ground size": nothing. Sizes are in `turfs.ground_sizes`. The benchmark needs peers across India; if the column is not readable with the anon key, it needs a small JSON route. | APP-ONLY (NEEDS-WEB if the column is not public) | M | src/app/turf/[id].tsx, src/lib/turfs.ts |
| 5.14 Map embed, Share location, on the map | PARTIAL | Directions and "See it on the map" are present. "Share location" (place-only message with a Maps link, `lib/utils/shareLocation.ts`) is missing; there is only "Share this turf" (a page link). | APP-ONLY | S | src/app/turf/[id].tsx |
| 5.15 Claimed, "Managed by", verified, claim prompts | PARTIAL | Has the "Owner on TapTurf" badge and panel. Missing: "Managed by @name" (public RPC `turf_managers`) and the unclaimed-turf invite "Is this your turf? Claim this turf" (claim flow missing; see 7.2). | APP-ONLY | S | src/app/turf/[id].tsx |
| 5.16 Trending: weekly pick and by views | PARTIAL | By-views trending is present (page chip, trending screen, map layer). The weekly gold pick (`trending_turfs`, in `turf_page` and as `hot` on list items) is not shown anywhere. | APP-ONLY | S | src/lib/turfExtras.ts, src/app/trending.tsx |
| 5.17 Games at this turf; "On at this turf" | PARTIAL | "Games here" lists at most 5 with no "Show all". "On at this turf" (live tournaments, `GET /api/turf-events`) is missing. | APP-ONLY | S | src/app/turf/[id].tsx |
| 5.18 "From players" suggested info, "I know the number" | MISSING | Searched "suggestion", "I know the number": nothing. Reading is possible today (`get_turf_suggestions`, anon). Writing uses `save_turf_suggestion`, which trusts a client `p_user_id`; that breaks the app's writes-through-routes rule, so it needs a Bearer route. | NEEDS-WEB (write); APP-ONLY (read) | M | src/app/turf/[id].tsx |
| 5.19 Contacting a turf: Call, WhatsApp, gate, counts | PARTIAL | Call and WhatsApp work; WhatsApp opens the slot sheet. Taps are not counted (`log_turf_contact_click`), so owners' Call/WhatsApp numbers and "Turfs you contacted" miss app users. There is no sign-in gate, which is a product choice. There is no plain "Just message them" WhatsApp text from the bar. | APP-ONLY (counter: policy call) | S | src/app/turf/[id].tsx, src/lib/turfs.ts |
| 5.20 "Ask for a slot" | PARTIAL | The sheet works and WhatsApp opens. The ask is not stored because `/api/slot-ask` only counts the site's own page, so owners' "Slot asks" undercount. The sheet only appears when the turf has WhatsApp. | NEEDS-WEB | S | src/components/slot-ask-sheet.tsx |
| 5.21 Free slots card | PARTIAL | Shows the first day with free hours only (at most 12 times). Missing: day chips for 7 days, the after-midnight group, and "Updated N h ago by the owner". With no WhatsApp and no requests, times are disabled instead of calling. Reads the `turf_availability` RPC rather than `/api/availability/<id>` (fine). | APP-ONLY | S | src/app/turf/[id].tsx, src/lib/turfExtras.ts |
| 5.22 Free hours nearby | MISSING | Searched "availability/free", "Free hours marked": nothing. No free-hours list, filter or card line (`GET /api/availability/free/<city>`). | APP-ONLY | M | src/lib/turfList.ts, src/app/turf-search.tsx |
| 5.23 Booking requests (player side) | PRESENT | Request sheet, Me tab list, cancel with `expect`. Catch: a Google account with no phone gets `no_phone` and cannot add a number in the app (see 6.8). | - | - | src/components/request-sheet.tsx, src/components/my-bookings.tsx, src/lib/bookings.ts |
| 5.24 "Did you get a slot?" card | MISSING | Searched "contact-outcome", "Did you get a slot": nothing. `/api/contact-outcome` only counts the site's own page. | NEEDS-WEB | M | (new) src/components, src/app/_layout.tsx |
| 5.25 Favourites and recently viewed | PRESENT | Heart on the page and on tiles; lists in Me and "Your turfs" with Clear. | - | - | src/lib/myTurfs.ts, src/components/my-turfs.tsx |
| 5.26 Reviews: reading, Helpful, Report | PARTIAL | List, aspect bars, Helpful and Report are present. Missing: review photos, the "Played here (verified)" badge, and the flag's optional note (`detail` is sent as null). | APP-ONLY | S | src/app/turf/[id].tsx, src/lib/reviews.ts |
| 5.27 Writing a review, with photos | PARTIAL | Stars, sport, when, play again, tip, edit and remove work. Missing: the per-part scorecard (`aspects` with chips), price paid, the private note to the owner, photos (`/api/reviews/photos`), and the daily-limit hint from `GET /api/reviews`. | APP-ONLY | M | src/components/review-sheet.tsx, src/lib/reviews.ts |
| 5.28 The map | PARTIAL | Turf pins, price pills, clusters, Popular, Trending, locate and sport filter are present. Missing: the games layer (`GET /api/map/games`). Map use is not counted (`/api/map/views` takes only the site's own page). | APP-ONLY (games layer); NEEDS-WEB (counts) | S | src/components/turf-map.tsx, src/lib/map.ts |
| 5.29 Ask TapTurf (chat) | PRESENT | Same route with uid/aid, ctx, history, chips and rich answers. | - | - | src/lib/ask.ts, src/lib/askAnswer.ts, src/components/ask-panel.tsx |
| 5.30 Ask: owner help and "Send your turf's details" | PARTIAL | Owner steps, notes and links show. The listing form is missing, and `/api/listing-request` only takes the site's own page. | NEEDS-WEB | S | src/components/ask-panel.tsx |
| 5.31 Corporate turf request form | MISSING | Searched "corporate": nothing. Low value in the app; a link out to `/corporate-turf-booking` would do. A native form would need the route to accept the app. | APP-ONLY (link) / NEEDS-WEB (native form) | S | src/app/settings.tsx |
| 5.32 Copy rule (never "book") | PARTIAL | The player-facing free-slots hint says "Call to book them." (src/app/turf/[id].tsx:441). The approved line "For bookings, contact the turf directly." is not shown over the turf page's bar. | APP-ONLY | S | src/app/turf/[id].tsx |
| 5.33 Cookie consent | WEB-ONLY-OK | The app has no analytics SDK (package.json checked). | - | - | - |
| 5.34 Traffic counter | WEB-ONLY-OK | Web page counter (same-origin only). It would need a website change if app screens should count. | - | - | - |
| 5.35 Blog | MISSING | No blog link in the app (searched "/blog"). A link out from Settings or Home would do. | APP-ONLY | S | src/app/settings.tsx |
| 5.36 Infrastructure routes | WEB-ONLY-OK | Health, revalidate and list parts are not for the app. | - | - | - |
| 5.37 Found outside the list | n/a | Covered above: map/games 5.28, turf-events 5.17, Supabase counters 5.9 and 5.19, suggestions 5.18. | - | - | - |

## Part 6: Sign-in, accounts, the Me section, profiles and notifications

| # Entry | Status | What is missing | APP-ONLY / NEEDS-WEB | Size | App files |
|---|---|---|---|---|---|
| 1 How API calls prove who is calling | PRESENT | Bearer Supabase token on every auth call. | - | - | src/lib/api.ts, src/lib/auth.ts |
| 2 Phone sign-in (Firebase OTP) | MISSING | No Firebase in src or package.json. Needs a native Firebase phone-auth module (own build, not Expo Go). The website side is ready (`POST /api/account/me` with a Firebase token). | APP-ONLY (native build) | L | src/lib/auth.ts, src/components/login-gate.tsx |
| 3 Google sign-in | PARTIAL | Sign-in and `POST /api/account/me` work. A 409 `linking` or `replaced` is ignored (`ensureAccount` drops errors), which leaves a Supabase session with no TapTurf account and no explanation. | APP-ONLY | S | src/lib/auth.ts |
| 4 Sign in with Apple | PRESENT | Works on build 8 per the audit. | - | - | src/lib/auth.ts |
| 5 Session state, tokens, sign-in ended elsewhere | PARTIAL | On a 401 the app does not ask Supabase `getUser()` before treating the session as over. The "This Google login now opens your TapTurf account" notices are missing. Sign-out uses global scope (see 26). | APP-ONLY | S | src/lib/auth.ts, src/app/_layout.tsx |
| 6 Account model and `/api/account/me` | PRESENT | GET, POST and PATCH (name, username, taggable); `closing` read. | - | - | src/lib/me.ts, src/lib/profileEdit.ts |
| 7 Adding Google to a phone account | MISSING | Not relevant until phone sign-in exists. The flow depends on website cookies and a redirect. | NEEDS-WEB | L | - |
| 8 A phone number on a Google account | MISSING | Searched "account/phone", "Add phone": nothing. Google users cannot add a verified number, so booking requests end at `no_phone`. Needs a Firebase OTP proof (same native module as 2). | APP-ONLY (native build) | M (after 2) | src/app/edit-profile.tsx, src/components/request-sheet.tsx |
| 9 Profile editing (name, email, verified tick, one-time asks) | PARTIAL | Name, username, switch and email switches are present. Missing: the verify card (phone and email confirmed rows) and the one-time asks (add email, add phone). | APP-ONLY (display); needs 8 for actions | S | src/app/edit-profile.tsx |
| 10 Profile photo | PARTIAL | Upload, Google photo and remove are present. The 23 drawn sports avatars (`PATCH /api/account/photo {preset}`) are missing; searched "preset": nothing. | APP-ONLY | S | src/app/edit-profile.tsx, src/lib/profileEdit.ts, src/components/me-tab-photo.tsx |
| 11 Usernames and "Let others find and tag me" | PARTIAL | Changing the username and the switch work. The given-username card ("Your username is @x · Keep it / Change", `GET ?suggest=1`, `POST {keep:true}`) is missing; searched "suggest=1", "keep: true": nothing. | APP-ONLY | S | src/app/(tabs)/me.tsx, src/lib/profileEdit.ts |
| 12 The Me section and its tabs | PRESENT | Me tab (Games, Stats, Activity), /inbox (Requests, Alerts), /passport, Edit profile. Gaps: no city button on the Me card, and website `/dashboard?tab=…#…` links are not mapped to app screens. | APP-ONLY | S | src/app/(tabs)/me.tsx, src/app/inbox.tsx |
| 13 Alerts tab and notification types | PARTIAL | List (50), unread number and "Mark all read" are present. Missing: tapping a row does not mark it read (`POST {read:id}` never sent). Only game and auction alerts link anywhere; booking, claim, username, stats, tournament and live types are dead rows. There are no inline "Yes, I'm in / Not me" or invite buttons, and no "Show more" to 100. | APP-ONLY | M | src/lib/me.ts, src/components/me-inbox.tsx |
| 14 Web Push | WEB-ONLY-OK | The app uses Expo push. | - | - | - |
| 15 Expo push | PARTIAL | Register and DELETE on sign-out or off work. A tapped game push (`/game/<id>`) opens /inbox instead of the game; only auctions route directly. | APP-ONLY | S | src/lib/push.ts |
| 16 Emails (switches) | PRESENT | All five switches, including the owner's slots and bookings, are in Edit profile. | - | - | src/app/edit-profile.tsx, src/lib/profileEdit.ts |
| 17 The Passport | PARTIAL | Numbers, stamps (turfs, cities, sports), Turfers and medals are present. Missing: the "Did you play?" list (only per game page), the 12-week streak strip and streak nudge on the Passport, "Turfs you reviewed" / "Review more", the WhatsApp sharing switch (`PATCH /api/me/whatsapp`) and WhatsApp buttons on Played-with rows. | APP-ONLY | M | src/app/passport.tsx, src/lib/passport.ts |
| 18 Medals (27) | PRESENT | | - | - | src/components/medal.tsx, src/components/medal-sheet.tsx |
| 19 "Flaunt my medals" image | PRESENT | Uses `/api/og/medals`. | - | - | src/components/medal-sheet.tsx |
| 20 Public profile `/u/<username>` | PRESENT | Includes moved usernames, verified, Founding, cricket, reviewed turfs and share. | - | - | src/app/u/[username].tsx, src/lib/profile.ts |
| 21 Cricket stats for tagged players | PARTIAL | Stats show. "Not me" / "Count it" (`POST /api/me/stats {hide}`) is missing; searched "Count it", "hide:": nothing. | APP-ONLY | S | src/components/stats-body.tsx, src/lib/stats.ts |
| 22 Bringing numbers from CricHeroes | PARTIAL | A saved set shows as self-declared. Adding, changing, taking off and screenshot reading (`PUT/DELETE /api/me/stats/import`, `POST …/read`) are missing. | APP-ONLY | M | src/components/stats-body.tsx, src/lib/stats.ts |
| 23 Signed-in home | PRESENT | Next 2 days, form, stats, games, awards, live; "Turfs you contacted" is on the Me tab. It stays empty for app taps (5.19). The username card is missing (11). | - | - | src/app/(tabs)/index.tsx |
| 24 "What's new" guide | PRESENT | The app has its own. | - | - | src/lib/whatsNew.ts, src/components/whats-new.tsx |
| 25 Deleting your own account | PRESENT | `via: app`. The Keep gate covers only the Me tab, not every screen. | - | - | src/app/delete-account.tsx, src/lib/deletion.ts |
| 26 Log out | PARTIAL | `supabase().auth.signOut()` has no `scope: 'local'`, so logging out of the app ends the account's web sessions too. The inventory says the app should use local scope. | APP-ONLY | S | src/lib/auth.ts |
| Outside: `GET /api/players/verified` | MISSING | The tick on other people (lineups, players) is not read; searched "players/verified": nothing. | APP-ONLY | S | src/components/player-card.tsx |
| Outside: `/email/off` | WEB-ONLY-OK | | - | - | - |

## Part 7: Turf owners (myTapturf), the admin, the app page, site-wide parts

| # Entry | Status | What is missing | APP-ONLY / NEEDS-WEB | Size | App files |
|---|---|---|---|---|---|
| 7.1 How owner calls work (database functions) | PRESENT | `ownerRpc` with `p_token` null (Google/Apple only; a phone token would need Firebase). | - | - | src/lib/owner.ts |
| 7.2 myTapturf home and claiming a turf | PARTIAL | Owner home with active and waiting turfs is present. Claiming is missing: search a turf, role chips, "Turfs that list your number" (`owner_home.matches`), the manual claim (`owner_claim`), and the code to the listed number (`owner_claim_info`, `owner_phone_listed`, `owner_claim_verified`). Searched "owner_claim": nothing. | APP-ONLY (manual claim M); code path needs native Firebase (L) | M | src/components/owner-home.tsx, src/lib/owner.ts |
| 7.3 Claim roles and approve/reject notice | PARTIAL | The notices arrive, but `owner_claim_approved` / `_rejected` alerts link nowhere (13). | APP-ONLY | S | src/lib/me.ts |
| 7.4 A turf's three tabs (Slots, Your page, Analytics) | PRESENT | Manage mode: Home dashboard, Calendar, Requests, Edit, Photos. Two caveats: `POST /api/my/revalidate` is never called (the route reads a cookie for Google, so NEEDS-WEB; probably covered by the database's own revalidate queue on turf row changes, which is not confirmed), and `/my/turf/<id>` links are not mapped. | NEEDS-WEB (revalidate, if needed) | S | src/components/owner-home.tsx, src/app/(tabs)/venues.tsx |
| 7.5 Slots tab: Free slots editor | PRESENT | Tap to flip, All correct, whole day, undo, statuses. A turf with no hours is sent to Edit your page instead of the in-place hours picker. The reminder-email line under the editor is missing (the switch is in Edit profile). | - | - | src/app/(tabs)/schedule.tsx |
| 7.6 Slots tab: booking requests | PRESENT | Switch, confirm, decline with reason, cancel. | - | - | src/app/(tabs)/requests.tsx, src/lib/owner.ts |
| 7.7 Site owner's read-only slots view | WEB-ONLY-OK | Admin. | - | - | - |
| 7.8 Your page: listing edits, numbers, hours, roof | PRESENT | Prices, hours, closed days, facilities, roof, formats, grounds, surface, description, numbers, `held`; completeness checklist. | - | - | src/app/edit-turf/[id].tsx, src/app/(tabs)/venues.tsx |
| 7.9 Your page: photos and check | PRESENT | Add, cover, remove, "Kept off". `/api/my/photos/check` is not called (website sign-ins only), so photos wait for the database's minute job. | - | - | src/app/turf-photos/[id].tsx, src/lib/photos.ts |
| 7.10 Your page: ground sizes | MISSING | Searched "ground-sizes": nothing. `GET/POST /api/my/ground-sizes` take a Bearer token. | APP-ONLY | M | src/app/edit-turf/[id].tsx |
| 7.11 Your page: player reports and removal ask | PARTIAL | Owner home shows the 3 latest reports. Missing: the 90-day breakdown (fix first, aspects, what players love, private notes) and "Ask TapTurf to remove" (`owner_review_removals`, `owner_review_removal_ask`). | APP-ONLY | M | src/components/owner-home.tsx, src/lib/owner.ts |
| 7.12 "Managed by @username" note to owners | MISSING | Searched "Managed by", "turf_managers": nothing (owner side and player side). | APP-ONLY | S | src/components/owner-home.tsx |
| 7.13 Analytics tab | PARTIAL | Has 7/30/90 pills, views, calls and WhatsApp with comparison, a views bar chart and the slot asks count. Missing: "Shown in Ask TapTurf" (`dash.ask`, already in the type), the most-asked start hours (`owner_slot_asks.hours`), the Calls/WhatsApp daily chart, the Google rating tile and "N coming up" games. | APP-ONLY | S | src/components/owner-home.tsx, src/lib/owner.ts |
| 7.14 Emails to owners (switches) | PRESENT | Slots and bookings switches in Edit profile. | - | - | src/app/edit-profile.tsx |
| 7.15 Owner's report link `/report/<token>` | WEB-ONLY-OK | Must stay in the browser. | - | - | - |
| 7.16 Admin: who the site owner is | WEB-ONLY-OK | | - | - | - |
| 7.17 Admin home folds | WEB-ONLY-OK | | - | - | - |
| 7.18 Admin: people, contacts, bookings, auctions | WEB-ONLY-OK | | - | - | - |
| 7.19 Admin: claims queue | WEB-ONLY-OK | The owner-facing part is the notice (7.3). | - | - | - |
| 7.20 Admin: owner photos, reported reviews, removal requests | WEB-ONLY-OK | | - | - | - |
| 7.21 Admin: Emails card | WEB-ONLY-OK | | - | - | - |
| 7.22 Admin: Owner outreach | WEB-ONLY-OK | | - | - | - |
| 7.23 Admin: "Did you get a slot?" totals | WEB-ONLY-OK | | - | - | - |
| 7.24 Admin: turfs sent in, corporate, ready to play, deleting | WEB-ONLY-OK | | - | - | - |
| 7.25 Admin: app waitlist fold | WEB-ONLY-OK | | - | - | - |
| 7.26 Admin: AI tools, suggestions, Ask digest, take-down | WEB-ONLY-OK | | - | - | - |
| 7.27 Admin detail views and `/admin/tools` | WEB-ONLY-OK | | - | - | - |
| 7.28 The app page `/app` | WEB-ONLY-OK | | - | - | - |
| 7.29 App waitlist | WEB-ONLY-OK | | - | - | - |
| 7.30 Launch email and `/app/off` | WEB-ONLY-OK | The `app_launch` alert ("Get the app") is not hidden in the app's Alerts; searched "app_launch": nothing. Small APP-ONLY fix. | APP-ONLY | S | src/lib/me.ts |
| 7.31 Site-wide app announcement bar | WEB-ONLY-OK | | - | - | - |
| 7.32 Navigation | PRESENT | Five tabs by the app's own rule (Home, Games, Tools, Turfs, Me); the Me badge stands in for the bell. | - | - | src/app/(tabs)/_layout.tsx |
| 7.33 Cookie consent | WEB-ONLY-OK | No third-party analytics in the app. | - | - | - |
| 7.34 "What's new" guide | PRESENT | | - | - | src/lib/whatsNew.ts |
| 7.35 Privacy and Terms | PRESENT | Linked from Settings and the sign-in screen. | - | - | src/app/settings.tsx, src/components/login-gate.tsx |
| 7.36 Manifest and service workers | PARTIAL | Widgets exist. The home-screen long-press quick actions matching the manifest shortcuts (Cricket Toss, Find a game, Host a game) are missing (the audit agrees). | APP-ONLY | S | app.json, src/app/_layout.tsx |
| 7.37 Found outside the list | WEB-ONLY-OK | | - | - | - |

## Top 10 gaps by value to a player or turf owner

1. **Claiming a turf in the app (7.2, 7.3).** Owners cannot get into myTapturf from the app at all. The manual claim is APP-ONLY (M); the code to the listed number needs native Firebase (L).
2. **App Call/WhatsApp taps and turf views are not counted (5.9, 5.19).** Owners' Analytics, Popular and Trending, and players' "Turfs you contacted" all leave out app users. APP-ONLY S via the anon counters, but it needs a policy yes.
3. **Phone OTP sign-in plus adding a phone to a Google account (6.2, 6.8).** Without it, Google/Apple users hit `no_phone` on booking requests and phone-only accounts cannot sign in. APP-ONLY with a native Firebase build (L).
4. **Turf filters and sorts (5.3, 5.4, 5.22).** Missing: free hours marked, open now, parking, washroom, covered, rated 4.5+, surface, most reviewed. APP-ONLY M via `/api/turfs/list` and `/api/availability/free`.
5. **Free slots card shows one day only (5.21).** Needs the 7-day chips and after-midnight hours so players see all marked free hours. APP-ONLY S.
6. **Alerts that work (6.13, 6.15).** Tapping a row should mark it read; booking, claim, stats and tournament alerts should open their screens; tag and invite buttons should be inline; game pushes should open the game. APP-ONLY M.
7. **Full review writing (5.27, 5.26).** Per-part scorecard, price paid, private note to the owner, review photos, and the verified badge. APP-ONLY M.
8. **Owner reports and removal asks, ground sizes, and fuller analytics (7.11, 7.10, 7.13).** APP-ONLY, each S to M.
9. **Turf page completeness (5.11, 5.12, 5.13, 5.15, 5.17).** Reported prices and price bands, all facility flags, a seven-day hours table with Today, the ground-size card, "Managed by", and "On at this turf" tournaments. APP-ONLY, mostly S.
10. **Passport and stats actions (6.17, 6.21, 6.22).** The "Did you play?" list, the streak strip, "Review more", the WhatsApp sharing switch, "Not me / Count it", and adding CricHeroes numbers. APP-ONLY M.

Quick fixes worth doing with these: change "Call to book them." to approved copy (5.32), sign out with `scope: 'local'` (6.26), handle `linking`/`replaced` on sign-in (6.3), add avatar presets and the username "Keep it" card (6.10, 6.11).
