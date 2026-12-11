# TapTurf app: product roadmap

The product vision from the site owner (11 Dec 2026): TapTurf is the home of someone's whole recreational sporting life, and it stays very simple to use. "Find your game. Find your people. Just play."

This file is the plan we work from across sessions. Update it at the end of every session, next to the entry in docs/sessions.md.

Ground rules (from the owner):
- Do not change the TapTurf website, its database or its Vercel projects.
- Build on what the website already has. No app-only systems, no new infrastructure.
- No fake counts, placeholder stats or unfinished buttons.
- Simple tools work with no sign-in, and offline where that is practical.

Status words used below:
- **Done**: built and in the app.
- **Refine**: built, needs smaller work.
- **Build**: the website has it, the app does not.
- **New**: the website does not have it either.
- **Blocked**: needs something outside the app (a website change, a store build, or the owner's decision).

---

## 1. Review: the app today against the vision

### Navigation
- **Done**: floating native tab bar with Home, Games, Calendar, Turfs and Me. The Me tab shows the user's photo.
- **Decision (recommended)**: change to Home, Games, Tools, Turfs, Me.
  - The calendar moves to a "Next 2 days" card on Home that opens the full calendar.
  - The Mine and Everything calendar views also open from Me.
  - Five tabs is the most a phone's tab bar holds, so Calendar has to give way for Tools.

### Home
- **Done**:
  - Greeting with name and photo.
  - Next 2 days.
  - Streak and the 27 / 17 / 21 tiles (real data from the account APIs; tap opens Your games).
  - Live on TapTurf.
  - Free tools list.
  - Signed-out sign-in card.
- **Refine**: Home is a fixed list of sections. The vision asks for an adaptive Home: one primary card chosen by plain rules, from what the user is doing right now.
- **Build**:
  - City switcher.
  - Notifications bell, reading GET /api/notifications. The app already reads alerts on Me.
  - Quick actions.
  - Nearby games.
  - Favourite tools.
- **New**: Ask TapTurf entry. The website has /api/ask, so this becomes **Build**.

### Games
- **Done**:
  - Open games list with sport, city and near-me (distance) filters.
  - Game page with join and request.
  - Host a game.
  - Host tools: open requests, post an update, call off.
- **Refine**:
  - Split into Discover / My games / Invitations.
  - Date filter, skill filter, "spots left" filter.
  - Clearer cards showing price, spots and progress.
  - Real empty states.
- **Build**:
  - Ready to Play (/api/ready, /api/ready/areas, /api/availability).
  - Invite a ready player.
  - Repeat games (/api/game-series, squad, stop).
  - Players search (/api/players/search).
- **Blocked**: "notify me when a game is up" needs push notifications (see 10).

### Tools
- **Done** (8 tools):
  - Cricket scorer, live on tapturf.in, with resume.
  - Scoreboards: football, badminton and more.
  - Toss, umpire counter, team generator, expense splitter, scorecard maker, NRR calculator.
  - Auctions: follow, bid, run.
  - Host a tournament.
- **Refine**:
  - A Tools tab grouped by intent: Match day / Tournaments and auctions / Calculators.
  - Favourites and recently used.
  - Carry team names and the toss into the scorer.
- **Build**: Turf session (/tools/turf-session) and Tournament Manager (offline), both on the website.
- **New**: none of these exist on the website. Per "only functional tools", none are listed until built.
  - Match timer
  - Batting order generator
  - Target calculator
  - Spin wheel
  - Rules builder
  - Fixture generator (the tournament engine already makes fixtures, so this would be small)
  - Certificates (the website draws them in the tournament, so this would be small)

### Turfs
- **Done**:
  - Near me with distance.
  - Cards with photo, area, price and sports.
  - Call and WhatsApp.
  - Turf page with games there, "Host a game here", favourites and recently viewed.
- **Refine**:
  - Search by name, sport and locality.
  - Price filter and distance sort.
  - City picker that matches Games.
  - Ratings on cards: reviews exist on the website (/api/reviews), so this is a **Build**.
- **Build**:
  - Slot enquiry (/api/slot-ask), which the website already has.
  - Map view: needs react-native-maps, which is in Expo Go. Defer.

### Me
- **Done**:
  - Profile with photo, name and @username, plus View profile (the full website profile in the app).
  - Streak.
  - Your games / Turfers / Medals.
  - Alerts.
  - Sign out.
- **Refine**:
  - Favourite medals (a few, not all).
  - My squads / tournaments / auctions.
  - Saved turfs.
  - Share profile.
  - Settings and privacy.
- **Build**:
  - Career stats from linked scorecards. The website has /api/players and the stats libraries.
  - My tournaments (/api/tournament/mine).
  - My auctions: the app already lists the desks and owner links held on the phone.

### Calendar
- **Done**: Mine / Everything views, games, auctions, tournament fixtures and live matches.
- **Refine**:
  - City and sport filters.
  - Upcoming vs done.
  - Clearer kinds of event.
  - Hide demo, test, cancelled and private events from Everything.
  - Use real timings only.
- **Build**:
  - Add to device calendar: expo-calendar is in Expo Go.
  - Follow a tournament or auction: the website keeps follows, which needs a check.

### Auctions and tournaments
- **Done**:
  - Watch with the arena look, live clock and results summary.
  - Bid as a team owner.
  - Register.
  - Run the auction from the phone (manage).
  - Create an auction.
  - Create a tournament with the AI helper.
  - Follow a tournament (table and matches).
- **Build**:
  - Registration approvals on the phone.
  - Run a tournament: results, fixtures, score live link, awards, helpers.
  - The auction → tournament → scoring hand-offs. The website has all of them.

### Ask TapTurf
- **Build**: the website has /api/ask with its own limits. Put an "Ask TapTurf" box on Home and in the tournament and auction create screens; tournament create already has one.

### Notifications
- **Blocked**, and needs a decision.
  - The website sends Web Push (browser subscriptions). A phone app needs Expo push tokens stored and sent by the server, which is a website change.
  - Remote push also does not work in Expo Go on Android. It needs a development or store build.
- What the app can do now without that:
  - The in-app alerts list (already on Me) and a bell with the unread count on Home.
  - Local reminders the phone schedules itself (expo-notifications local, for "your game starts in 1 hour"). This works without any server.

### Deep links
- The app already has the `tapturf://` scheme.
- Opening tapturf.in links in the app needs universal links (iOS) and app links (Android). Both need files served on tapturf.in (a website change) and a store or development build, not Expo Go.
- **Blocked** until we move off Expo Go.

### Native quality
- **Done**:
  - Native tabs and stack.
  - Pull to refresh with the tennis ball.
  - Safe areas.
  - Dark theme.
  - Sessions persist.
  - Tools like toss, counter and scoreboards work offline.
- **Refine**:
  - Haptics (expo-haptics) on key taps.
  - Skeleton loading.
  - Bigger tap targets for outdoor use.
  - A pass over light mode.
  - Keyboard handling on long forms.
- **Check**: no dev-only controls are shown. A search found none.

---

## 2. Decisions (owner, 11 Dec 2026)

1. **Tabs**: Home, Games, Tools, Turfs, Me. The calendar opens from Home ("Next 2 days") and from Me.
2. **Notifications for release 1**: in-app alerts (a bell with the unread count, from the website's /api/notifications) and local reminders the phone schedules itself. No website change. Real push comes later as a separate, approved website step.
3. **Builds**:
   - Finish Phase 1 on Expo Go.
   - Set up development builds before Phase 2, then TestFlight and Google Play internal testing.
   - Deep links, sign-in and push are tested in those builds.
   - Any change to the production website or backend (for example the universal-link files, or push tokens) is proposed and approved separately.
4. **New tools**:
   - Phase 1 lists only existing, working tools.
   - Match timer, batting order, target calculator, spin wheel and rules builder go to Phase 2.
   - These should eventually be on the website too, not app-only.
   - Offline first for light tools (toss, umpire counter, match timer, spin wheel).
   - They must not delay the first release.

### What the owner needs to provide for builds (before Phase 2)

All of these go into the session's environment as secrets, never into chat.
- **Apple Developer Program membership** (paid yearly), on the Apple ID that will own TapTurf on the App Store.
- **An App Store Connect API key**: Issuer ID, Key ID and the .p8 file, with the App Manager role. EAS uses it to make the certificates and to upload to TestFlight without an interactive Apple sign-in.
- **A Google Play Console developer account** (one-time fee) and the TapTurf app created there.
- **A Google Cloud service account JSON** with access to that Play Console app, for uploading to internal testing.
- **Store bundle ids** to confirm, for example in.tapturf.app for iOS and Android.
- **The Expo account** is already set up (the update token is in the environment).

## 3. Plan

The owner's four phases, reordered slightly around what exists. Each item is one step: build it, test it, publish it, then move on.

### Phase 1: App foundation (now)
1. **Tabs: Tools replaces Calendar.**
   - New Tools tab, grouped by intent, with favourites and recent tools.
   - Calendar opens from Home ("Next 2 days" → full calendar) and from Me.
2. **Adaptive Home.**
   - A rule engine picks one primary card, in priority order:
     - live scoring to resume
     - an auction I run that is live or soon
     - an auction I own a team in
     - a game I host: requests waiting, spots filled
     - a game I joined: time and venue
     - my tournament's next fixture
     - new user: find a game or a turf
   - Then quick actions (Find a game, Host a game, Find a turf, Ready to Play once built).
   - Then the calendar card, favourite tools, nearby games, form and streak.
   - Nothing shows when it has no data.
3. **Games: Discover / My games / Invitations.**
   - Date, skill and spots filters.
   - Clearer cards.
   - Empty states: host the first game, find turfs, and Ready to Play once built.
4. **Turfs refinements**: search, price filter, distance sort, ratings, slot enquiry.
5. **Me and Calendar refinements**: favourite medals, my tournaments and auctions, saved turfs, share profile, calendar filters, upcoming vs done, add to device calendar.

### Before Phase 2: builds
- EAS development builds (iOS and Android).
- Then TestFlight and Play internal testing.
- Test deep links (`tapturf://` first; tapturf.in links need approved website files), sign-in and sessions in a real app.

### Phase 2: Match-day utilities
- New offline tools (also planned for the website): match timer, spin wheel, batting order generator, target calculator, rules builder.
- Tools hub polish.
- Carry team names and the toss into the scorer.
- Resume activity from Home.
- Haptics, skeletons, offline checks.
- Turf session and the Tournament Manager.

### Phase 3: Community and retention
- Ready to Play.
- Invitations and invite ready players.
- Repeat games and regular squads.
- In-app alerts bell.
- Local reminders.
- Follow events.
- (Push and deep links once decisions 2 and 3 are made.)

### Phase 4: Extended ecosystem
- Run a tournament from the phone.
- Registration approvals.
- Auction → tournament → scoring hand-offs.
- Career stats on Me (only from scorecards linked to the player).
- Ask TapTurf on Home.

---

## 4. Progress log
- 11 Dec 2026: roadmap written.
- 11 Dec 2026: Phase 1 step 1 done: Tools tab (favourites, recent, groups); Calendar moved to Home and Me.
- 11 Dec 2026: Phase 1 step 2 done: adaptive Home (main card by rules, quick actions, games you can join).
- Done: Phase 1 step 3, Games (Discover / My games switch, level and spots-open filters, empty states that offer Host a game and Find a turf). Invitations moved to Phase 2 with Ready to Play.
- Done: Phase 1 step 5 for Me (best medals first with See all, Share profile, Saved turfs row, Account and privacy links). Calendar already met step 5 except hiding test events (no website rule for it). Not done: choosing favourite medals (needs a website change, to be approved), My squads.
- Done: Games filters on one line. Phase 1 step 4, Turfs: search, sport, sort (nearest, cheapest, top rated), price, floodlights, Ask for a slot on WhatsApp. Not done: the turf's own hours in Ask for a slot, TapTurf player reviews (no public read for them yet).
- Done: Host a game in five steps; Your stats on Home and a stats page (cricket from the Live Cricket Scorer, games per sport for the rest); medals open a sheet to share one or flaunt all as a story picture.
- Done: haptics across the app with a switch in Me; live matches refresh by themselves; the map (List | Map on Turfs, Popular and Trending layers, On the map from a turf). Not done: open games on the map (owner chose turfs, Popular, Trending first).
- Done: Owners chunk 2a, edit your page in the app (prices, hours, roof, facilities, formats, surface, description, numbers), through owner_update_turf and owner_set_roof.
- Done: Owners chunk 2b, photos in the app (gallery or camera, shrunk on the phone, uploaded to the issued path, cover, remove, checking and held lists). 
- Done: Owners chunk 3, the Calendar tab: each hour Booked or Free (owner_set_slots), confirmed TapTurf requests with name and Call, waiting requests, whole day and All correct. Names and notes on hand-marked hours need a database change (docs/proposals/owner-calendar-names.md, awaiting approval). Next for owners: claim from the app (4).
- Next: Phase 1 wrap-up (a full pass on both phones), then EAS development builds before Phase 2.


## Turf owners: one app, Play and Manage (owner's vision, 11 Dec 2026)

### What exists on the website and works from the app
Every owner action is a security-definer database function; the caller is worked out from the session (public._caller_key: a Google sign-in with amr oauth, as the app has) and the turf checked with _can_manage / turf_owners. Owner tables have RLS on and no grants, so the functions are the only way in.
- My turfs: owner_home (active and pending claims, admin flag). Claim: owner_claim (pending until the admin approves; instant only on the website's phone-code path).
- Numbers: owner_dashboard (views, call taps, WhatsApp taps per day, previous period, reviews, games, edits), owner_slot_asks.
- Edit page: owner_update_turf (prices, hours, closed days, amenities, description, grounds, formats, call and WhatsApp numbers), owner_set_roof, photos (owner_photo_* and the turf-photos bucket), ground sizes (/api/my/ground-sizes with Bearer). Sports are not editable anywhere.
- Free slots: owner_slots, owner_set_slots, owner_confirm_slots (no grounds, no customers).
- Booking requests: owner_booking_requests, owner_answer_booking_request, owner_set_booking_requests (staff refused).
- Roles: turf_owners.role is owner | manager | staff, but only booking requests look at it.

### Does not exist (needs a database or website change, to be approved first)
- Manager invites and per-turf permissions (Phase 2).
- Venue calendar with grounds, manual bookings, maintenance, recurring bookings, conflict checks (Phase 3).
- Admin approval from the app (/api/admin/owner-claims is cookie only).
- Add a venue from the app (/api/listing-request drops requests that do not come from the website's own pages).
- Contact outcomes for owners (only on the emailed report).

### Decisions
- No sign-up question; Manage appears only after TapTurf approves a claim.
- Manage tabs: Home, Requests, Turfs, Me. A Calendar tab waits for Phase 3.
- The admin sees every claimed turf in Manage.
- Editing happens in the app (chunk 2).

### Progress
- Done: chunk 1, Play | Manage switch, owner Home, Requests, Turfs (Manage).
- Next: chunk 2, edit the page in the app (details, prices, hours, contacts, amenities, then photos); chunk 3, free slots in the app; chunk 4, claim a turf from the app and claim status.
