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

## 2026-12-10 (continued): simple tools

Done:
- Umpire counter (taps, undo, rules, free hit, activity log, share, haptics, keep screen on, saved on the phone).
- NRR calculator, team generator (random or balanced with ratings), expense splitter (who pays whom, share, saved draft).
- The logic is the website's own code, copied unchanged into `src/shared/` (umpire, overs, NRR, teams, expenses).

Not yet: live cricket scorer, turf session, sport scoreboards, scorecard maker, arcade.

## 2026-12-10 (continued): turfs near me

Done:
- Turfs tab: uses the phone's location if allowed (asked only after a tap), else a city picked from the website's city list (remembered on the phone). Nearest list from `GET /api/turfs/near`.
- Turf page: photos, sports, prices (weekday and weekend), hours, amenities, about, and a bottom bar with Call, WhatsApp and Directions (Apple Maps on iPhone, maps chooser on Android).
- Call and WhatsApp numbers are chosen by the website's own rules (`src/shared/utils/contact.ts`, `phone.ts`).
- The turf page reads one row of the public turfs table with the anon key. The plan's backend item 3 (a cached `/api/turf/[slug]` route) would replace this later.

Not yet: saved turfs, filters by sport.

## 2026-12-10 (continued): follow a live match

Done:
- Live list cards open the match: `GET /api/live/<code>` (CDN-served), rebuilt through the website's own whitelist (`sanitizeLive`) and drawn from the website's engines (`derive` for cricket, `deriveBoard` for other sports), copied unchanged into `src/shared/`.
- Cricket: score, chase or result, batters at the crease and bowler, this over, awards, both scorecards, ball by ball.
- Other sports: big score (current game points for racquet sports), sets, scorers, stats.
- Updates on pull-down, not by itself: the website lets a signed-out follower see the score but keeps it updating only after a login. Auto-refresh comes with sign-in.

Tested: a real finished cricket match, and a badminton board built with the engine (no public board was live to test with).
Not yet: watcher count (Supabase Realtime presence), view counts, tournament banner, opening tapturf.in/live links in the app.

## 2026-12-10 (continued): game details

Done:
- Games list cards open the game: sport, level, host's first name, day and time, venue (turf or typed venue) with Directions, players with a fill bar, price, and the host's updates (the website's `updatesList`).
- Never reads `host_phone`: the website shows it only to signed-in players in the game.
- Asking to join needs sign-in, so "Ask to join on tapturf.in" opens the game on the website for now.

Not yet: join requests in the app (needs sign-in), sport and skill filters, hiding games whose start time has passed today (the website's filterNonExpiredGames).

## 2026-12-10 (continued): games list fix, sport scoreboards

Done:
- Games list drops a game 30 minutes after it starts (the website's rule, `src/shared/games/expiry.ts`), and has sport filter chips.
- Sport scoreboards: football, basketball, volleyball, badminton, pickleball, tennis, table tennis, padel, other. Setup with the engine's own presets, the engine's pad for each side, running clock, serve marker, undo, timeline, share score, saved on the phone, screen kept on. Ending, abandoning or a retirement asks to confirm.

Not yet: live link for a scoreboard (needs sign-in), naming who scored, changing rules mid-match, setting the clock by hand.

### Cricket scorer (local)
- New tool: Cricket scorer. Score a match ball by ball on the phone with the website's cricket engine (copied into src/shared/cricket). Setup, striker/non-striker/bowler pickers, extras, wickets, undo, swap strike, end innings, share score, scorecards. Saved on the phone so it survives closing the app.
- Not yet: syncing a scored match to tapturf.in (needs sign-in, which needs a development build).
- Checked in the browser: played 5 balls with a wide and a bowled wicket; totals and bowler figures match by hand (14/1).

### Live scoring (cricket)
- Branch rebased onto main so it can merge through a normal pull request.
- Cricket scorer: "Go live" sends every ball to a tapturf.in live link anyone can follow, the way the website's scorer does (POST /api/live/new, then PUT /api/live/<code> with a secret made on the phone and a rising rev, at most every 2.5 s, at once on an innings or match end; Stop live is DELETE with the secret). Share link, sign in again, and clearing the match stops its link.
- Google sign-in through the website's Supabase project (PKCE, session kept on the phone).
- Not verified end to end: Supabase must list the app's return address as an allowed redirect URL, and I cannot see that list. Checked: the Go live button opens Google sign-in; tapturf.in answers 401 login to an unsigned request.
- Website rule: the Google account must already have a TapTurf account (log in once on tapturf.in).

### Tournaments (follow)
- Live tab lists the tournaments tapturf.in's Live page lists; a tournament screen shows the name, format, dates, venue, champion, a points table (P W L Pts NRR) and the matches by day or round, with live scores and results. Matches scored live open their scorecard. Share sends the tapturf.in link.
- Works out the table with the website's own code (src/shared/tournament, copied from lib/tournament at 9f93c54).
- Checked in the browser with two real tournaments (TapTurf Tri-Series, finished; Intellinum Premier League, upcoming).
- Not yet: making or running a tournament from the app (organisers use tapturf.in); awards and the activity log.

### Live scoring for sport scoreboards; sign-in help
- Sport scoreboards (football, badminton and the rest) get Go live too: each point goes to a tapturf.in live link, the board stamped with sentAt at send so followers' clocks tick, as the website's Live Scoreboard does.
- The live panel is shared (src/components/live-panel.tsx). When Google sign-in does not come back to the app it says why and shows the exact return address to add in Supabase (Authentication, URL Configuration, Redirect URLs). Owner reported: sign-in ends on the website, so that address is not allowed yet.
- Fix: a live link is reloaded after the app restarts (it was read before the match was, so it was lost); one saved link per tool.
- Checked in the browser against stand-in servers (nothing sent to tapturf.in): new link, PUT with sign-in and sentAt, a resend after a goal, link back after reload.

### Scorecard maker
- New tool, as the website's: two scores, who batted first, the result worked out with the website's describeResult (or typed), optional player of the match, top scorer, best bowler and venue, and a square result card in the website's design. Share picture saves the card as a 1080 px PNG (react-native-view-shot) and opens the share sheet (expo-sharing); Share as text too.
- Checked in the browser (120/5 vs 118/8 gives "Lions won by 2 runs"); iPhone bundle builds. The picture capture itself only runs on a phone: not tested here.

### Auctions
- Tools → Auctions: the public list (Live, Soon, Done), auctions this phone runs or this account keeps, open any auction link (follow, owner bid link, registration), Start an auction.
- Follow (/auction/<code>): player on the block with bid, leading team and clock (server's clock), teams' purses and max bids, latest bids and sales, players (upcoming, sold, unsold), squads. Kept current like the website: Realtime "rev" notes cause a read; poll 3 s without the channel, 12 s with it; settle asked when the clock runs out.
- Owner bid room (/auction/<code>/bid#t=token): no sign-in; quick bid buttons and own amount, checked with the website's bidCheck before sending.
- Register (sign-in): name, role, matches, runs, wickets, a line. No photo yet.
- New auction (sign-in): name, teams with owners and colours, purse, unit, base price (bid steps follow it), squad sizes, room or phones, clocks, auto sell, registration. The phone makes and keeps the desk secret.
- Organiser desk (/auction/<code>/manage): start, draw or pick the next player, record a bid for a team, sold, unsold, +10 s, pause/resume, undo, finish; add players, approve or turn away registrations, remove players; share follow, registration and each owner's bid link, make a new owner link. Taking over on another phone: sign in and claim, as on the website.
- Logic copied from the website: lib/auction (types, rules, read, browse, draft, when, host, tags, squads, quota), lib/tournament/host.ts, lib/profile (medals, playerBadge); components/auction/api.ts adapted as src/lib/auctionApi.ts.
- On tapturf.in only for now: settings after creating, logos and photos, sheet import, pre-selected players, the projector screen, results posters, auction history and reports, sounds.
- Checked in the browser: the real public list and a real live auction (read only); the desk and owner bidding against a stand-in auction in the test (nothing written to tapturf.in): start, open, bid, sold, approve, add player, draw, owner bid. Create and register need Google sign-in: not tested end to end.

### Auction sounds
- Sound on/off switch on the follow, owner bid and organiser screens (off until tapped, kept on the phone), as the website's. Gavel when turned on; a bid, a player coming up, sold, unsold, and a tick in each of the last five seconds, played when the auction changes (website useStageSounds).
- The website makes the sounds in the browser; the app plays the same recipes rendered to WAV files by scripts/make-auction-sounds.py (assets/sounds), with expo-audio. Plays even with the iPhone's silent switch on, once turned on.
- Checked in the browser: the desk played gavel, open, bid, sold, open in that order, and the owner screen played bid. The last-five-seconds tick was not reached in the test. Not heard on a real phone yet.

### Games by day
- Games tab grouped by day (Today, Tomorrow, then "Sat, 12 Dec" by India's calendar), each day with its count, and a day picker under the sport filter. Cards show the start and end time in a block, the sport with an icon, skill, title, venue, a filled bar with spots left (red at 2 or fewer, "Full" when full) and the price.
- Checked in the browser with the real open games (10 games over 10 days).

### Calendar tab
- New Calendar tab, laid out like a phone calendar's schedule view: month headings, the day on the left (today circled), its items on the right in time order, a "now" line on today. Shows open games, tournament matches with a day (up to 8 listed tournaments), auctions with an auction day, and what is live now (matches, running auctions: filled, at the top of today). Filter: All, Games, Tournaments, Auctions, Live. Times are India's.
- Tap an item: Open (the game, tournament, auction or live page), Add to Google Calendar (Google's own "new event" page, filled in: title, time, place, and the tapturf.in link), Add to phone calendar (the phone's own new-event screen, filled in; nothing is saved until the person saves; expo-calendar legacy dialog, which Expo Go supports).
- Durations TapTurf does not record are estimates: a game without an end time 2 hours, a tournament match about 8 minutes an over, an auction 3 hours.
- Checked in the browser with real data (33 items over the coming weeks). The Google link could not be opened here (calendar.google.com is not allowed in this environment), and the phone calendar only runs on a phone: neither is tested.

### User dashboard (Me)

- New Me screen (`src/app/me.tsx`, data in `src/lib/me.ts`), opened from the first card on the Tools tab. It mirrors the website's /dashboard: profile card (photo, name, username, streak, games played, Turfers, sports, best medals), then Games (upcoming and recent, hosting or playing), Requests (accept or decline players waiting on you, take back your own), Matches (live matches you score or are tagged in, tournaments, auctions, turfs you contacted) and Alerts (with Mark all read). Sign out at the bottom.
- Reads the same routes the website uses: /api/account/me, /api/me/played, /api/me/home, /api/game-requests, /api/notifications, and the games and game_participants tables with the anon key. The profile's phone and email are never shown.
- Tested in a browser against stand-in servers only: all tabs render, Accept, Take back and Mark all read send the right calls. Not tested with a real account: Google sign-in still does not return to the app until the Supabase redirect URLs are added.
- Not in the app yet: editing the profile, the passport, turf booking requests.

### Games list: no repeated names

- A game saved without its own title is stored as "Cricket Game", so cards said the sport twice. The card now shows the host's title only when it says more than the sport (`ownTitle` in `src/lib/games.ts`); otherwise the sport is the headline, with the level beside it. "all" now reads "All levels".

### Calendar: your own calendar when signed in

- Signed in, the Calendar opens on **Mine**: games you host or play in, games you asked to join (still waiting), auctions you run, own a team in or play in, matches of the tournaments you run, and matches you score or are tagged in that are live now (`loadMyCalendar` in `src/lib/calendar.ts`, the same reads as the Me screen). **Everything** shows the whole of TapTurf, as before.
- Signed out: Everything, with a Sign in card at the top.
- Auction titles no longer say "auction" twice; public game titles drop the repeated "Cricket Game".
- Tested in a browser against stand-in servers only. Not tested with a real account (Google sign-in still has to come back to the app).

### Calendar: the last 12 months

- Both views now go back a year, behind a "Show earlier (N in the last 12 months)" button above today, so the Calendar still opens on today. Past items are dimmed.
- Mine: games you hosted or played (and cancelled ones, marked), finished auctions (on their auction day, or the day they last changed), tournament matches with their results, and matches you scored or were tagged in (on the day they finished).
- Everything: past games on TapTurf (`fetchPastGames`, up to 200, cancelled left out), played tournament matches with results, and finished auctions.
- Tested: Everything against real public reads (79 past items back to December 2025); Mine against stand-in servers only.

### Polish pass 1: Me in the tab bar, a real Home

- Tabs are now Home, Games, Calendar, Turfs, Me (five, the most a phone's tab bar holds; the website's phone nav is Home, Turfs, Games, Host, Me).
- Home (`src/app/(tabs)/index.tsx`): greeting, a Live now strip (swipe sideways; See all opens the full Live page), and the tools as a two-column grid with icons; tools not built yet sit last, dimmed.
- Live is a full page at `/live` (`src/app/live/index.tsx`), opened from Home.
- Me (`src/app/(tabs)/me.tsx`): a welcome card when signed out (what you get, Sign in with Google; the return address now only shows if sign-in fails), one even row of section tabs with count badges.
- The game page and Me no longer repeat the sport ("Cricket · All" over "Cricket Game").

### Polish pass 2: Ask to join in the app

- The game page's "Ask to join on tapturf.in" (with "sign-in comes soon") is replaced by `src/components/join-panel.tsx`: signed out, Sign in to ask to join; signed in, an optional note and Ask to join (POST /api/games/<id>/requests, the website's route), then Request sent with Take back, You're in, or The host said no. A host sees Open requests (Me). A full game says so.
- `src/lib/api.ts` now passes the API's refusal reason through, so refusals read as the website words them ("This game is full.").
- The game page's header says "Game" instead of repeating the big title.
- Tested in a browser against stand-in servers only (ask, take back, ask again). Not tested on real games: it would send real requests to real hosts.

### Me redesign

- Profile header: a teal gradient card with a ringed photo, name with a verified badge, @username, a streak pill and the three numbers (games, Turfers, sports) in a strip.
- Medals: a sideways strip of coloured medal badges (tone and glyph from the website's medal art) instead of a line of names.
- Section tabs: underline tabs with count pills.
- Games: upcoming games as cards with a date tile (filled teal when you host), sport icon, time, venue and a players bar; recent games as one grouped list (5, then Show all).
- Requests: player avatar, their note as a bubble, Accept and Decline; requests you sent as rows with a status pill and Take back.
- Matches: icon rows (live, tournaments, auctions, turfs contacted). Alerts: one grouped list with unread dots.
- Empty states with an icon; Sign out is a quiet red link at the bottom.
- Added expo-linear-gradient (in Expo Go). Checked in dark and light mode against stand-in data.

### Home made personal

- Home (`src/app/(tabs)/index.tsx`), signed in, top to bottom: greeting with your name and photo (taps to Me); **Next 2 days** (your games, requests, auctions, tournament matches and live matches from today to the day after tomorrow, from `loadMyCalendar`); **Your form** (streak card with best and the last 12 weeks, then Games, Turfers, Medals); **Awards** (winners named in your tournaments, yours first in gold, and how many times you were player of the match; if you run no tournament, the ones on TapTurf); **Live on TapTurf**; **Free tools** folded into one row that opens a grid.
- Signed out: a Sign in card, live, and the tools open.
- Awards (`src/lib/home.ts`): TapTurf keeps winners as typed names, so "You" means the name equals your profile name. Checked on real tournaments: none has named a winner yet, so the section stays hidden for now.
- Me: past games are folded into one "Past games" row instead of shown upfront.
- Sport names stored with underscores ("box_cricket") now read "Box cricket".

### Auction player cards

- Tapping a player in an auction's Players or Squads list (follow page) or in your squad (team owner's bid page) opens their card (`src/components/player-card.tsx`), as the website's components/auction/PlayerCard.tsx: big photo, role and set, where they stand (on the block, sold to a team for a price, pre-selected, unsold, still to come), the note and matches, runs and wickets, and for a player tagged with a public TapTurf profile their best medal, medal count and a Profile link (opens tapturf.in/u/<username>). Tags come from GET /api/auction/<code>/tags, read once and every 5 minutes.
- The organiser's desk is unchanged: there a tap still puts the player on the block.
- Medal coins moved to `src/components/medal.tsx`, shared with Me.
- Tested in a browser with a stand-in auction only: tapturf.in now answers this sandbox's scripted requests with a Vercel bot check, so the real auction could not be read from here.

### Fix: page tops hidden under the header (iPhone)

- On iOS the stack header is see-through and pages ran under it, so their first lines were hidden (seen on Auctions). `src/components/screen.tsx` now tells a pushed page (one with a header, from HeaderHeightContext) to take the header's height as its scroll inset (`contentInsetAdjustmentBehavior="automatic"`) and drops its own status-bar padding; tab pages keep clearing the status bar themselves. The turf page's scroll view gets the same inset.
- Cannot be seen in the browser check (the web header is solid); check on the iPhone.

### Tennis ball loader and tappable Home numbers
- The loading circle is now a bouncing, spinning tennis ball (src/components/tennis-ball.tsx), on loading screens and inside busy buttons. The pull-to-refresh spinner is the phone's own and stays.
- The Games, Turfers and Medals tiles on Home open a new page (src/app/passport.tsx, reading GET /api/me/passport): Games (numbers, sports, turfs played at, cities), Turfers (people played with; tap one with a public profile to open it; WhatsApp numbers are never read), Medals (earned with dates, and still to earn with progress bars).
- Checked: tsc, lint, web and iOS bundles, web test with stand-in data (no real reads or writes).

### No "Register as a player" button; organisers delete live scores
- The auction page no longer has "Register as a player". Players register only through the link the organiser shares (Run auction > Share registration link). Opening that link from the Auctions page still works.
- A live score page shows "Delete live score" (with a confirm) on the phone that started it. TapTurf only lets the phone holding the link's secret stop it, so the app now keeps the secret of every live link this phone starts (src/lib/liveSend.ts ownedSecret, deleteLive). Links started before this update can be deleted only if they are the one a scorer tool still has open.
- Checked: tsc, lint, web and iOS bundles; web test: the button shows for the owner phone only. On web the confirm box cannot be pressed, so the delete call itself was not run in a test.

### Tennis ball pull to refresh
- iPhone: the system pull-to-refresh spinner is hidden (transparent tint) and a tennis ball is drawn in its place (src/components/screen.tsx): it fades in and grows as the page is pulled, and bounces while refreshing.
- Android cannot hide its spinner, so it is coloured as a ball: a yellow circle with a white arc going round.
- Checked: tsc, lint, iOS, Android and web bundles. Pull to refresh does not exist on web, so the look was not seen here; it needs checking on the phones.

### Profiles in the app
- New page src/app/u/[username].tsx: a player's public profile (photo, name, verified tick, @username, joined month) read from the profile_get database function with the public key, as the website does. Dressed in their top medal's colours when known, with "You played N games together" from the Turfers list. "Full profile on TapTurf" opens the website for numbers, every medal and cricket stats (those are worked out on the website's server, not readable from the app without changing the website). Share profile.
- Opened from: Turfers list, auction player cards, and your own @username on the Me tab.
- Checked: tsc, lint, iOS and web bundles, web test with stand-ins (profile found, profile missing).

### Full profile inside the app
- Why not native: the website builds the full profile (numbers, every medal, cricket stats) on its server; looking up whose games are whose needs profile_owner, which takes a server-only key the app must never hold. A fully native page would need a small public JSON route on the website (a website change, not done).
- So /u/<username> now shows the website's own profile page in a WebView (react-native-webview, added with expo install), with the site's top bar, bottom bar, Ask button and footer hidden by injected CSS. Links that leave the profile open in the browser sheet. If the page fails to load (and on web) the app's own summary shows.
- Checked: tsc, lint, iOS, Android and web bundles, web fallback test. The WebView itself was not seen (tapturf.in is blocked from this sandbox); check on the phones.

### Games: city and near-me filters
- A place row on Games: Near me, All cities, and a chip per city that has games (with counts, most first). City comes from the game's turf, else the venue city typed in, matched to TapTurf's city list (Bengaluru counts as Bangalore, and so on).
- Near me asks for location on tap; then Within 5 / 10 / 25 / 50 km, nearest first in each day, distance on each card. Games at a venue without a map pin cannot be placed: a line says how many are hidden. The choice is remembered (Near me comes back only if location is already allowed).
- The list now reads up to 200 open games (was 50) so a city has its games. Location helpers moved to src/lib/location.ts (shared with Turfs).
- Checked: tsc, lint, iOS and web bundles, web test with stand-in games and a set location.

### Fix: pull-to-refresh ball under the notch
- On the tab pages the ball was placed at the very top of the screen (an absolute child ignores the safe-area padding), so it sat behind the notch / Dynamic Island. It now starts below the safe area (useSafeAreaInsets) and moves down with the pull, staying in the middle of the gap.

### Host a game
- New screen src/app/game/new.tsx (the website's /game/create): sport (the website's 8, each with its default player count), where (a TapTurf turf found by name or address, or nearby when location is already allowed; or a venue typed in with name, address, area, city), day (next 14 days), start time (every half hour, past times hidden today), length, players 2 to 50, level, price each, "turf already booked", notes. Needs sign-in; sends POST /api/games with the same body the website sends (src/lib/host.ts), the host's WhatsApp number left empty. Opens the new game afterwards.
- Opened from a "Host a game" button on Games and "Host a game here" on each turf page (turf filled in).
- Not in the app yet: repeating games, adding already-confirmed friends, the host's WhatsApp number.
- Checked: tsc, lint, iOS and web bundles; web test with stand-ins captured the exact body and Bearer header; nothing real was written.

### Favourite and recently viewed turfs
- A heart in each turf page's header saves it; the Turfs tab shows "Your favourites" and "Recently viewed" (last 12, with Clear) as photo tiles. Kept on this phone only, like the website's (lib/myTurfs/store.ts): no account, nothing sent. src/lib/myTurfs.ts, src/components/my-turfs.tsx.
- Checked: tsc, lint, iOS and web bundles, web test with a stand-in turf.

### Turf pages: games here; Home: host one
- Each turf page lists its open games still to come ("Games here", up to 5, spots left) above "Host a game here". Sport tags are capitalised.
- Home's empty "Next 2 days" offers "Host one ›" next to "Find a game ›".
- Checked: tsc, lint, iOS and web bundles, web test with a stand-in turf and game.

### Host tools on your own game
- The host's panel on a game page now has "Post an update" (1 to 300 characters; POST /api/games/<id>/updates, players and waiting requests are told, the page refreshes) and "Call off this game" (confirm, POST /api/games/<id>/cancel). A called-off game says so.
- Not in the app yet: editing a game, deleting one, taking an update back.
- Checked: tsc, lint, iOS and web bundles; web test with stand-ins recorded exactly the update text and the cancel call.

### Auction room restyled like the website
- The auction page now has the website's arena look (src/components/auction-arena.tsx, from app/globals.css .auction-arena and components/auction/ui.tsx): deep navy with a gold glow, glassy panels, a Live pill, big stat tiles, gold pill tabs.
- The player on the block: photo with a glow in the leading team's colour, uppercase lot label, gold glowing bid that pops on each new bid, a countdown ring (react-native-svg, added with expo install; orange under 10 s, red and pulsing in the last 5), a "Leading" bar tinted in the team's colour with its round mark, "Next bid from". When the hammer falls, a SOLD stamp in gold on the team's colour (or UNSOLD) for 5.5 seconds, as the website's useMoment.
- Teams: round marks (logo or letters), LEADING pill, a purse-used bar in the team colour, players and what each can still bid. Latest: coloured dots, team names in their colours, gold sale amounts. Players and squads lists in the same style.
- The bid and run-auction pages use the same stage, teams and feed panels.
- Checked: tsc, lint, iOS, Android and web bundles; web screenshots with a stand-in auction (bid leading, no bid yet, SOLD moment, squads).

### Auction clock runs live
- The auction countdown ring now ticks down every 0.2 s on the auction page, Bid and Manage screens. Cause: screens read the time with a call that the React Compiler cached, so the number only changed when new data arrived. The hook now keeps the server time in state and updates it while a lot or a break is running.
- Checked: tsc, lint (0 errors), web bundle, iOS bundle, stand-in browser test (clock read 12, 9, 7 over about 4 s).

### Pull-to-refresh ball stuck on iPhone
- Report: after a pull to refresh on Home, the tennis ball stayed on screen. Cause: while refreshing, the ball's pull-linked style was swapped off, and swapping it back did not take effect on iOS until the next scroll. The ball's style now stays tied to the pull at all times; iOS holds the page open while refreshing, so it still shows then. Home's refresh also always ends now, even if a read fails.
- Checked: tsc, lint (0 errors), iOS and Android bundles. Not checked on a real iPhone from here.

### Finished auction: results summary
- When an auction is finished, its first tab is now "Results" (src/components/auction-results.tsx, after the website's Results): a gold hero with sold / unsold / spent in all and the dearest buy (photo, team, amount, "x times base"); the top 5 buys ranked; every squad as a card in its team colour (players, roles, pre-selected, prices, spent and left with a purse bar, "Share squad" as text); unsold players folded away. Tapping a player opens their card. Live auctions are unchanged.
- Not ported from the website: posters, downloads, the history list, the "take these teams into a tournament" step.
- Checked: tsc, lint (0 errors), web / iOS / Android bundles, stand-in browser test of a finished auction (no page errors, screenshot reviewed).

### Tournaments, part 1: host a tournament
- New screen src/app/tournament/new.tsx ("Host a tournament" in Free tools), a port of tapturf.in/tournament/new (components/tournament/TournamentCreate.tsx): the AI setup helper ("Describe it, and it is set up": POST /api/tournament/draft with the signed-in user's id; set chips, the plan preview, choices still to pick, Undo), then name, format (League / League + playoffs / Bilateral / Tri-series), matches per team or series length, playoffs (semis / IPL / final), teams with short codes, overs, awards, venue (TapTurf turf search), start and end day, points, Public or Private, and the plan summary.
- Create: POST /api/tournament with the sign-in and a 64-hex secret made on the phone (expo-crypto); fixtures made on the phone with the website's makeFixtures. The secret is kept in AsyncStorage under the website's key and shape (tapturf_tournaments_v1). Then the tournament page opens with a "Your tournament is live / Share the link" card; a phone that holds the secret sees "You organise this tournament".
- Copied from the website at 9f93c54 into src/shared/tournament: about, activity, assist, draft, owners, payload, plan, and types (now with the activity type). src/lib/tournamentHost.ts holds the store, create, draft and venue search.
- Not yet: running a tournament from the app (results, fixture edits, live score links, awards, helpers), My tournaments list, the follower extras (stats, summary, awards, activity).
- Checked: tsc, lint (0 errors), web / iOS / Android bundles, stand-in browser test (draft request carries uid and text; create sent with Bearer, 64-char secret, 6 teams, league each 4 + IPL = 16 fixtures, venue; page moved to /tournament/<code>?new=1; secret kept). Not checked against the real server.

### Me tab shows your photo
- The Me tab's icon is now the signed-in person's photo (TapTurf profile photo, else the Google one), round, with a teal ring when the tab is selected. A tab icon must be an image file, so src/components/me-tab-photo.tsx draws the photo off screen and saves it with react-native-view-shot (28 pt at 3x), then the tabs layout passes the two PNGs to NativeTabs.Trigger.Icon (renderingMode original). Signed out, no photo, or until it is drawn: the person icon. Web keeps the person icon.
- Checked: tsc, lint (0 errors), web / iOS / Android bundles, web smoke test (no page errors). The icon itself is native only and was not seen from here.

### Product vision, roadmap, and Phase 1 step 1: Tools tab
- The owner's product vision and the review of the app against it are in docs/roadmap.md, with the decisions taken (tabs, notifications, builds, new tools) and the phased plan. Keep it up to date each session.
- Tabs are now Home, Games, Tools, Turfs, Me. Calendar moved from a tab to a page (src/app/calendar.tsx), opened from Home ("Next 2 days", Calendar ›) and from Me ("Your calendar"; signed out "What's on").
- New Tools tab (src/app/(tabs)/tools.tsx): favourites, used lately, then Match day / Tournaments and auctions / Calculators. Star any tool (haptic tap) to keep it on Home. src/lib/tools.ts is the one list of working tools, with favourites and recents in AsyncStorage. Home's folded "Free tools" grid became "Your tools" (favourites, else recent, else the most used four) with "All tools ›".
- Checked: tsc, lint (0 errors), web / iOS / Android bundles, browser test (tabs, starring, recent noted, Home tiles, All tools, calendar link; no page errors).

### Phase 1 step 2: adaptive Home
- Home now leads with one main card picked by fixed rules (src/lib/focus.ts, no AI), in this order: a cricket match being scored on this phone (Resume scoring); an auction you run that is live or set for today (Resume auction / Open the desk when this phone holds the desk, else Open auction); an auction you own a team in (squad and purse left; Bid now when this phone holds the team link); a game you host in the next 2 days (players in, requests waiting, Answer requests); a game you joined in the next 2 days (day, time, venue); your tournament with a match live or matches to play; a new user with no games (Find a game / Find a turf). Nothing shows when no rule has data.
- Then quick actions (Find a game, Host a game, Find a turf, Calendar), Next 2 days (the main card's item left out; hidden when the main card is the only thing on), Your form, "Games you can join" (up to 3 open games with spots, where the Games tab was last set: near me if location is already allowed, a city, or anywhere; src/lib/nearby.ts), Your tools, awards from your own tournaments only, and Live on TapTurf only while something is live (always for a visitor).
- The game card moved to src/components/game-card.tsx (shared by Games and Home), with an optional day label.
- Haptic taps on the main card and quick actions.
- Checked: tsc, lint (0 errors), web / iOS / Android bundles, stand-in browser tests for hosting (2 requests waiting), a live auction you run, and a new user (right card, right button, no page errors); Tools tests re-run. The Resume scoring card was not tested in the browser.

### Phase 1 step 3: Games
- The Games tab now has a Discover / My games switch under Host a game.
- My games (src/components/my-games.tsx): games you host (with "n waiting" when requests are pending), games you play in, and games you asked to join (Waiting), each with day, time, venue and players in. Signed out: a sign-in card. Nothing coming up: "No games coming up" with Host a game. Pull to refresh reloads it too.
- Discover has two new filters: level (Beginner / Intermediate / Advanced; a game for all levels shows under every level) and Spots open (hides full games).
- Empty results are no longer a plain notice: a card says why (no games, none within the distance, none in the city, none for the filters) and offers Host a game and Find a turf near you.
- Invitations wait for Ready to Play (Phase 2); no placeholder was added.
- Checked: tsc, lint (0 errors), web / iOS / Android bundles, stand-in browser tests (level and spots filters pick the right games; empty card shows; signed-in My games shows all three groups; signed out shows the sign-in card; no page errors).

### Phase 1 step 5 (part): Me
- Done ahead of Turfs at the owner's request.
- Medals: the best four first, in the website's order (bestFirst: a playing medal before a tool medal), then a "+n / See all" coin that shows the rest. Picking your own favourite medals is not built: the website has no such setting, and adding one needs a website and database change, which needs the owner's approval first.
- Share profile button on the profile card (the www.tapturf.in/u/<username> link through the phone's share sheet).
- Saved turfs: the turfs hearted on this phone (the same list as the Turfs tab, kept the website's way on the phone only), as a short row of tiles with "All n ›". With none saved, a line says how to save one.
- Account and privacy: Edit your name, photo or username (opens tapturf.in/dashboard), Privacy policy (it says how to get a copy of your data or delete your account), Terms. The app version under Sign out.
- Calendar: already had type filters, Mine / Everything, past events behind "Show earlier", cancelled games labelled, and add to phone or Google Calendar. Hiding test events was not done: the website has no rule for what a test event is, and guessing by name could hide real ones.
- Not done: My squads (game series), app settings (none needed yet).
- Checked: tsc, lint (0 errors), web / iOS / Android bundles, stand-in browser test (4 of 7 medals, then all 7 and Show fewer; Share profile, Saved turfs with 2 tiles, Account and privacy, version shown; no page errors). Sharing and the website links were not opened from here.

### Games filters on one line
- The Games filters are now one row that scrolls sideways (src/components/filter-bar.tsx, shared with Turfs): Where ▾ (near me within 5 / 10 / 25 / 50 km, All cities, or a city with its count), Sport ▾, Level ▾, Spots open, and Clear when anything is set. Each ▾ opens a small sheet from the bottom. A chip is filled when it narrows the list. The day strip stays below, a little smaller.
- Checked: stand-in browser test (city, level, spots and sport pick the right games; Clear brings all back; no page errors).

### Phase 1 step 4: Turfs
- Search by name or area, and one row of filters: Where ▾ (Near me or any city; replaces the old Change link), Sport ▾ (from the turfs loaded), Sort ▾ (Nearest, Cheapest by the lowest listed price, Top rated by Google rating), Price ▾ (up to ₹800 / 1,200 / 1,600 / 2,000, lowest listed price), Floodlights, Clear. The list asks for the nearest 24 (the website's most). When filters leave nothing: a card with Clear filters (and a hint that prices go up in the evening and at weekends).
- Ask for a slot (src/components/slot-ask-sheet.tsx) replaces the WhatsApp button on a turf's page, as on the website: day (today and 6 more), start time, how long (1, 1.5, 2, 3 h), sport, players (optional), then WhatsApp opens with the website's own message (copied: src/shared/slotAsk/message.ts and copy.ts). "Just message them" keeps the plain chat. Nothing is booked or paid.
- Not yet as the website: the start times are the usual ones (5 AM to 1 AM), not the turf's own opening hours, and the owner's Free marks are not shown. The website also counts each ask (POST /api/slot-ask), but that route only takes asks from its own pages, so the app sends none.
- Not done: TapTurf player reviews. The website's GET /api/reviews returns only your own review, not other players', so a list needs another read; the app shows the Google rating as before.
- Sport names show "Box cricket", not "box_cricket", on turf cards and in the sheet.
- Checked: tsc, lint (0 errors), web / iOS / Android bundles, stand-in browser test (search, sport, cheapest, price, floodlights, empty card, top rated; the WhatsApp message read back word for word; no writes to the API or database; no page errors).

### Owners, Phase 1 chunk 1: Play | Manage
- Review of the website's owner system (myTapTurf) is in docs/roadmap.md, "Turf owners". In short: every owner action is a database function that checks the caller from the session (public._caller_key reads the Google sign-in, amr oauth, which the app's sign-in also has) and the turf's ownership on the server (turf_owners, _can_manage). The app calls the same functions with p_token null. Nothing in the app grants access.
- src/lib/owner.ts: ownerRpc; owner_home (approved and pending claims); for the admin, every claimed turf (turfs.claimed, a public column); owner_dashboard, owner_slot_asks, owner_booking_requests, owner_answer_booking_request, owner_set_booking_requests; Play or Manage and the picked turf kept on the phone.
- Play | Manage switch at the top of Home (src/components/mode-switch.tsx), shown only to an account with at least one turf it may manage. Nothing is asked at sign-up: access comes only from TapTurf approving a claim (owner's decision, 11 Dec 2026).
- Manage tabs: Home, Requests, Turfs, Me (owner's choice). The Play tabs are hidden in Manage and the owner tabs in Play (NativeTabs.Trigger hidden).
- Owner Home (src/components/owner-home.tsx): turf picker; what needs attention (booking requests waiting, gaps in the page, the next confirmed booking); page views, call taps, WhatsApp taps and slot asks for 7 or 30 days against the period before, with a daily bar; quick actions (see page, share, edit and free slots on tapturf.in for now); lately (reviews, page edits, games coming up). Taps are never called bookings.
- Requests tab: real booking requests per own turf, Confirm / Decline / Cancel with a confirm step, Call the player (the number they gave with the request), and the Take booking requests switch.
- Turfs tab (Manage): each turf with photo, place, Owner or Admin view, how complete its page is, last 7 days, Manage and See page; claims waiting for TapTurf; Claim another turf (tapturf.in/my).
- The admin's look at other owners' turfs shows numbers and the page, but cannot answer requests or change slots: the database only lets a turf's own approved owner do that.
- Checked: tsc, lint (0 errors), web / iOS / Android bundles; stand-in browser tests: a player sees no switch; an owner sees it, Manage shows the owner Home and tabs, Confirm sent owner_answer_booking_request with the request id, the Turfs tab lists both turfs, Manage is remembered after a reload; every owner call went with p_token null; no page errors. Not checked with a real owner account: the first real check is the owner signing in on a phone.

### Owner access shown on Me, build label
- The owner said the Play | Manage switch did not show on their phone. Not yet known why: an update not yet loaded, or the owner check answering nothing.
- Me now has an Owner access line: Manage your turfs (n turfs, admin view) for an approved owner; Turf claim waiting; or, when the check found nothing because of a problem, why (the session was not taken as a Google sign-in, or the call failed, with its message). A player with no turfs sees nothing.
- Under Sign out: "TapTurf app 1.0.0 · 11 Dec · owners 2" (src/build.ts, changed with every publish), so a phone shows which update it runs.
- Checked: tsc, lint, web / iOS / Android bundles, owner browser test re-run.

### Hosting made simple, stats everywhere, medals you can share
- Host a game (src/app/game/new.tsx) is now five short steps with a progress bar: Sport (big tiles, moves on by itself), Where (the picked turf, search, turfs near you, or Somewhere else), When (day pills, start times grouped Morning / Afternoon / Evening / Night, how long), Players and cost (sensible defaults, price chips or a typed amount, booked switch, a note only if you want one), then a review card where any line can be changed. Next says what is missing. What is sent is the same as before (POST /api/games, host_phone empty).
- Your stats on Home (src/components/my-stats.tsx), under Your form, for a signed-in player: your cricket (matches, runs, wickets, last results, batting / bowling / fielding lines, player of the match) and games per sport from the passport. "All" opens a new Your stats page (src/app/stats.tsx): full cricket tiles, every match (opens the live page while it is kept), the CricHeroes numbers you brought (labelled as your own word), and every sport you played with hosted, turfs, cities and Turfers.
- Honest limit: cricket numbers count only matches scored on TapTurf's Live Cricket Scorer with the live link on, where you were tagged with your profile (GET /api/me/stats, the website's rule; src/shared/stats copied from the website). Other sports have no scoring numbers on the website, so they show games played per sport only.
- Medals open a sheet (src/components/medal-sheet.tsx) from Me and from the passport's Medals tab: the medal big, what it is, when earned (or what it still takes, with progress), Share this medal (a line and your profile link), and Flaunt all my medals (the website's story picture, GET /api/og/medals/<username>, saved to the app's cache and handed to the share sheet). Without a username it says to pick one on tapturf.in.
- Fix: the passport page now waits for the saved sign-in before asking, so a cold open no longer shows "Sign in to see this".
- Checked: tsc, lint (0 errors), web / iOS / Android bundles; stand-in browser test (Home stats card and the stats page with three stand-in matches; the medal sheet from Me, earned, and from the passport, locked; a full host flow posted the expected body to a stand-in, the only write; no page errors). Not checked here: the story picture download and the share sheet on a real phone.

### Haptics across the app, with a switch
- One helper (src/lib/haptics.ts) for every haptic, so "Vibration and haptics" on Me (On this phone, on by default, kept on the phone) turns them all off; the phone's own setting still applies. Kinds: tap, select, bump, success / warning / error, celebrate (heavy, heavy, success), wicket (two hard knocks), countdown.
- Where: a six celebrates, a four bumps, a wicket knocks, on the Cricket scorer and while following a live match; the umpire counter's wicket knocks; a scoreboard's clock reaching its time; the toss landing; teams made; asking to join (success or error) and the host saying yes while you watch the game (celebrate); answering a join request; posting a game (celebrate); auctions you watch or bid in: a new bid taps, a player sold celebrates (to your team, or anyone when just watching) or bumps, unsold warns, outbid warns; the organiser's Sold celebrates; booking requests confirmed (success) or declined (warning); asking for a slot; pull to refresh; opening a medal.
- Following a live match (src/app/live/[code].tsx) now refreshes by itself, by the website's follower rules (shared/live/follow.ts nextPoll: every 10 s while live, slower when quiet or done), only while the screen is open and the app in front. Before, it changed only on pull to refresh.

### Map, step 1: List | Map on Turfs
- Native maps (react-native-maps: Apple Maps on iPhone, Google Maps on Android; in Expo Go now. A store build for Android will need a Google Maps key, to be added in the environment settings when we get there).
- Data: the website's own public map routes, read only (src/lib/map.ts): GET /api/map/turfs (4,312 turfs, about 1.5 MB, once per run), /api/map/heat (Popular), /api/map/trending. The app sends no map view counts.
- Pins grouped into bubbles with Supercluster as on the website (src/lib/mapClusters.ts), each with its count and the average hourly price of the turfs in it that list one (src/shared/map/clusters.ts, copied). Tap a bubble to zoom in, a pin for a card (photo, place, rating, price, sports; See turf · Call and Directions). Names on pins from street zoom.
- Layers, off until turned on: 🔥 Popular (warm rings on bubbles and pins, and a glow around each popular turf from city zoom; levels 1 to 5, never counts) and 📈 Trending (coral #1 to #10 pins, a strip of the ten, "Most viewed · last 7 days"; nothing when the website has fewer than five).
- The Turfs tab's search, Sport and Price filters narrow the pins; Where moves the map. Sort and Floodlights show only on the list (the map data has no floodlights).
- A turf's page has "On the map" (src/app/map.tsx): the map opened on it with its card.
- On the web build the map is a link to tapturf.in/map.
- Checked: tsc, lint, web / iOS / Android bundles; the clustering on the real 4,312 turfs (India in 19 bubbles, all turfs counted, index built in about 50 ms; Pune and Wakad zooms; sport and search filters); stand-in browser test (List | Map switch, list-only filters hidden on the map, On the map opens /map with the turf, the haptics switch saves, the live page polled 3 times in 23 s; no writes; no page errors). Not checked here: how the map and the haptics feel on a real phone, and whether the bottom card clears the tab bar on both phones.

### Owners, Phase 1 chunk 2a: edit your page in the app
- Edit your page (src/app/edit-turf/[id].tsx), from owner Home ("Edit your page", and "Finish your page" unless only photos are missing) and from each turf on the Manage Turfs tab (Edit).
- The website's editor (myTapturf, components/my/EditListing.tsx) field for field, with its rules: prices per hour (weekday and weekend, morning / afternoon / evening), opening hours (24 hours, opens and closes every half hour, closed days), roof over the ground (Covered, Partly, Open air, Not sure), facilities (Yes / No / Not sure), formats, number of grounds, surface, description (1,500), the call number and the WhatsApp number (src/shared/my/numbers.ts copied from the website at 0423709, with its words for every refusal).
- Saves through the same database functions as the website: owner_update_turf (only the fields that changed) and owner_set_roof, with p_token null for the Google sign-in. The database checks the sign-in may manage the turf and every value; a refusal is shown in the website's words (a number not valid, numbers held for two weeks after getting in, at least one number kept), with "Undo number change". Leaving with unsaved changes asks first.
- The website's turf page refreshes by itself within a minute of an owner save (the database's cache queue marks owner saves urgent, 20261020_cache_queue.sql); the app's own turf page reads the database directly. The website's own /api/my/revalidate only takes its browser sign-in, so the app does not call it.
- Not in the app yet: photos (next step) and free slots. The editor's last card opens them on tapturf.in.
- Fix found while testing: a facility with no answer now shows Not sure, not no choice.
- Checked: tsc, lint, web / iOS / Android bundles; stand-in browser test (7 changes counted; the save sent exactly the 6 changed fields to owner_update_turf and the roof to owner_set_roof, p_token null; Saved shown and no changes left; a 5-digit WhatsApp number stopped in the app with the website's words, nothing sent; a held number shows the hold and Undo number change; the earlier owner test still passes; no page errors). Not checked with the real database: the first real save is the owner's on a phone.

### Owners, Phase 1 chunk 2b: photos in the app
- Photos (src/app/turf-photos/[id].tsx), from owner Home (Photos, and "Finish your page" when only photos are missing: Add photos), and from Edit your page (Manage photos).
- Add from the gallery (up to 10 at a time, 20 of your own in all) or take one with the camera. Each photo is shrunk on the phone (1600 on the long side, plus a 640 card), saved again as JPEG so the location details are left behind, uploaded to the turf-photos bucket at the path the database issued, and handed over with owner_photo_finish (src/lib/photos.ts, the website's lib/my/photos.ts with the phone's image tools). A photo under 600 on its short side is stopped on the phone with the website's words. The same photo twice is caught (first 16 bytes of its SHA-256, as on the website).
- The grid shows what is on your page, the Cover, and the ones you added (Yours). Tap one: Make it the cover (owner_photo_cover), or Remove from my page for your own (owner_photo_remove, then its files, best effort). Being checked, Kept off your page (with TapTurf's reason) and Hidden by TapTurf are listed below.
- Honest limit: the app does not run TapTurf's photo check itself (the website's /api/my/photos/check takes its browser sign-in only). The database's minute job checks new photos, so they show on the page within a few minutes if they pass. The screen says so. No backend change.
- The database decides everything: who may add (owner_photo_start), where a file may go (storage takes a file only at an open ticket's path), and whether the files are the ones promised (finish checks owner, type and size).
- Copied from the website at 0423709: src/shared/my/photoTypes.ts (whole), src/shared/my/photoMath.ts (limits, sizes and words).
- New Expo Go modules: expo-image-picker, expo-image-manipulator.
- Checked: tsc, lint, web / iOS / Android bundles; stand-in browser test with real JPEGs (two 3000 and 2400 wide photos went up as JPEG, full and card, at the issued paths with upsert off and a one-year cache; the sizes sent to finish match the uploaded bytes, each card under its photo, at least 1,000 bytes and under 3 MB, as the database requires; a 500 x 400 photo stopped on the phone; the same photo again was reported as already added with nothing uploaded; the 20-photo cap shows the website's words; Make it the cover and Remove sent the right calls, p_token null; the earlier owner and edit tests still pass; no page errors). Not checked here: the picker, camera and resizing on a real iPhone and Android phone, and a real upload (the first is the owner's).

### Owners: Calendar tab (free slots in the app)
- Manage mode's tabs are now Home, Calendar, Requests, Turfs, Me. Calendar (src/app/(tabs)/schedule.tsx) shows one turf's hours, Today plus 6 days (and last night's after-midnight hours while they last), one row per hour of its opening hours. A turf picker shows when you run more than one.
- Each hour is one of: Booked on TapTurf (a player's request you confirmed: their name, and a sheet with their note, Call and Cancel this booking; the database shows the name and number to the turf's people only, until the hours end), Booked (marked by you), Free with "<name> asked" (a request waiting on Requests), or Free.
- Tap an hour to mark it Booked or Free; it saves at once through the website's own Free slots functions (owner_slots, owner_set_slots, owner_confirm_slots, 20261105_turf_availability.sql), one batch at a time; a failed save puts the taps back and says why. Mark whole day booked / free with Undo, and All correct, as on myTapturf. Freeing a TapTurf booking goes through Cancel this booking (the player is told), never a silent tap.
- The status line is the website's: players see your free hours on your page for 24 hours after your last tap or All correct.
- Copied from the website at f04fb67: src/shared/availability/slots.ts and queue.ts, src/shared/utils/hours.ts.
- Owner Home's Free slots action is now Calendar; Edit your page links to it.
- Honest limits: the database keeps no name for an hour you mark yourself, and the window is 8 days (the website's). Names, notes and a longer range need a database change: written up for your approval in docs/proposals/owner-calendar-names.md. Not built.
- Checked: tsc, lint (0 errors), web / iOS / Android bundles; stand-in browser test (Calendar tab shows only in Manage; tomorrow's rows: a marked hour, two hours of a confirmed request with the name, a waiting request; a tap sent one change and showed Booked; a TapTurf booking opened its sheet and sent no slot change; Cancel this booking sent the cancel; whole day sent 15 changes, Undo 15 back; a refused save put the tap back with the website's words; All correct called owner_confirm_slots; p_token null throughout; the owner, edit and photo tests still pass; no page errors). Not checked here: real phones, and a real owner's turf.

### Fix: Host a game's progress bar under the iPhone notch
- Reported on a real iPhone: the step bar at the top of Host a game sat above the notch. Cause: iOS draws the native header over the screen; scroll views move their content below it by themselves, but the step bar is a plain view above the scroll view, so it started at the top of the screen.
- Fix: src/hooks/use-below-header.ts measures where such a view lands and moves it down by however much the header covers (nothing on Android and the web). Used for the step bar (src/app/game/new.tsx) and for the map opened from a turf page (src/app/map.tsx), whose chips sit at its top in the same way.
- Checked: tsc, lint, iOS / Android bundles; on the web the bar sits where it did (no added gap) and the full host flow still posts the expected body to a stand-in. Not checked here: the iPhone itself (the fix measures the real position on the phone, so it should hold whatever the header's height) [Unverified until seen on the phone].

### Turfs tab and turf page redesign
- Asked for: make the Turfs tab and the turf page "crazy sexy". Decided with the user: big photo cards, a Trending carousel, a hero-and-one-scroll turf page, and new content on it (reviews, free hours today, badges and trend, turfs nearby).
- Turf card (src/components/turf-card.tsx): the photo big, a dark fade with the name, place and rating on it, a Trending #n chip for the top 10 most viewed, a heart that saves it on the phone, and under it the price pill, sports, floodlights and distance. No photo: a teal gradient with the sport.
- Turfs tab: "Trending near you" (the most viewed of the last 7 days within 60 km; when fewer than 2 are that close, "Trending across India"), a swipeable row of cards, then the list. Data: GET /api/map/trending, cards read from the public turfs table by slug.
- Turf page (src/app/turf/[id].tsx): photos full width under a see-through header (they stretch when pulled down, drift when scrolled, show 1 / n, and open full screen); the header fades in with the name as they scroll away; share and save on the photo. Then badges (Owner-managed for a claimed turf, Trending #n, Free hours today), the name, address and distance, Google and TapTurf ratings, sport tiles, quick facts (floodlights, roof, hours, grounds, surface, formats), Free today (the owner's free hours while fresh, tap to Ask for a slot), prices, Players say (average, 5-star bars, the share who would play again, per-aspect bars in the website's words, the latest reviews, Google ones labelled), games here, hours, amenities with icons, about, the map and Host a game as gradient cards, and Turfs nearby. Call / Ask for a slot / Directions stay pinned.
- Data, all public and read only, the same the website's turf page reads: turf_page (reviews, stats, aspects, claimed), turf_availability (free hours), the turfs row (now with roof, formats, grounds, surface, hours), /api/map/trending, /api/turfs/near. src/shared/reviews/catalog.ts copied from the website at f04fb67. Writing a review stays on tapturf.in (a link).
- Checked: tsc, lint (0 errors), web / iOS / Android bundles; stand-in browser test with photos, reviews, free hours and trending (no writes, no page errors); screenshots reviewed and fixed (carousel header alignment, compact card row, share icon on the solid header, Directions button width). Not checked here: real phones (the stretch and drift of the photos, the see-through header over the notch, dark mode), and real reviews across many turfs.

### Games tab: Host a game floats
- Asked for: the full-width Host a game button at the very top of Games did not look good; move it or make it float.
- Now a floating "＋ Host a game" pill at the bottom right of the Games tab (Discover and My games), with a shadow and a tap buzz. It sits above the tab bar and the home indicator through a native safe area view, so it does not cover the bar. The list already ends with enough space that the last card scrolls clear of it.
- The Host a game buttons in the empty states (no games, no games of yours) stay where they are.
- Checked: tsc, lint (0 errors), web / iOS / Android bundles; stand-in browser test (the button shows at the bottom right while scrolling, the last card scrolls clear, a tap opens /game/new, no writes, no page errors). Not checked here: where it lands above the native tab bar on a real iPhone and Android phone [Unverified until seen on the phones].

### Turfs tab: every turf, Trending near you, clock and heart, owner-managed turfs
- Asked for: Recently viewed behind a clock icon (not at the top), a Trending near you list, all turfs instead of 24, and claimed turfs shown "amazingly well". Decided with the user: clock and heart buttons by the title, a ranked list of 5, 10 turfs at a time loading more on scroll with search over all turfs, and for claimed turfs a premium card, an Owner-managed filter and a banner on the turf page.
- Why only 24 before: the website's GET /api/turfs/near stops at 24 (MAX_LIMIT). The website is unchanged. The tab now also reads GET /api/map/turfs (every active turf with a location, public listing fields only, the map's own list; about 4,300 today, read once and kept) and sorts and filters it on the phone (src/lib/turfList.ts). The first 24 still come from /api/turfs/near, so the list shows fast; a turf from that answer keeps its fuller data.
- The list shows 10, and 10 more as you near the end (Screen's new onNearEnd), with a Show more button as a fallback. Search looks through every turf in India, nearest first. Sport, price, sort and the new Owner-managed filter work on all of them. Floodlights is not in the map's list: turning it on reads the keys of lit turfs once from the public turfs table (id and slug only).
- Trending near you: a numbered list of up to 5. First any of India's top 10 most viewed (last 7 days, /api/map/trending) within 60 km, then the most viewed nearby over 30 days (the map's Popular levels 5 then 4, /api/map/heat, within 25 km). Nothing far away is called near: with none close, the section is hidden. Replaces the carousel. Real data on 12 Dec: Pune 90 popular turfs within 25 km, Mumbai 108, Indore 7.
- 🕘 and ❤️ beside the Turfs title (and on the Map view) open Recently viewed and Your favourites as sheets, with counts. The strips at the top are gone.
- Owner-managed (claimed) turfs: a teal glowing border, a "✓ Owner-managed" seal on the photo and a "Run by the owner on TapTurf" strip on the card; a ✓ in Trending near you; on the turf page a banner: the turf's own team runs the page and can update prices, hours and photos and mark free hours (nothing about bookings or payments).
- Cards from the map's list carry the turf's slug: a tap looks up its id (public column), as the map already does.
- Known limit: the heart on a card from the map's list (past the first 24) shows empty even when that turf is a favourite, because favourites are kept by id. Tapping it still works.
- Checked: tsc, lint (0 errors), web / iOS / Android bundles; stand-in browser test with 60 turfs (10 at start, all 60 after scrolling; a search found a far turf; Owner-managed showed the 2 claimed; Floodlights 30; Trending near you ranked a top-10 turf first, then the popular ones; a claimed turf's page showed the banner; Recently viewed opened from the clock; reads only, no writes, no page errors); the earlier turf page and Games tests pass. Not checked here: real phones (scrolling feel with many cards, the clock and heart beside the title on iPhone and Android).

### Trending page
- Asked for: tapping Trending on a turf page opens a Trending page with trending near you and a switch to India.
- New page src/app/trending.tsx, with a Near you | India switch. Near you: up to 20, India's top 10 of the week within 60 km first, then the most viewed within 25 km over 30 days (the same rule as the Turfs tab's list, hotNear). India: the 10 most viewed turf pages of the last 7 days (/api/map/trending), with the distance from you when known. "Near" is the city the Turfs tab passes in, else the phone's location if already allowed (no prompt), else the city last picked on Turfs; with none, a Use my location button.
- Opened from the "🔥 Trending #n ›" badge on a turf page and from "See all ›" on Trending near you on the Turfs tab. The numbered list is now one component (src/components/hot-list.tsx) used by both.
- Checked: tsc, lint (0 errors), web / iOS / Android bundles; stand-in browser tests (See all opened /trending with the near list in the right order; India listed the top ones by rank; ?view=india opens on India; the turf page badge opens /trending; with the turf list unavailable the page says so; the Turfs tab tests still pass; no writes, no page errors). Not checked here: real phones.

### Turfs: Explore and search, in the style of the screenshots the user sent
- Asked for: turf discovery laid out like the two screenshots (an Explore page with rows; a search result with a map and a list sheet). Decided with the user: both screens; rows Trending near you, Turfs in your area, Owner-managed; sport chips on Explore and sport plus feature chips on search; photo-first tiles with text under the photo. TapTurf's own colours and words, no copied branding.
- Explore (src/app/(tabs)/turfs.tsx): a search pill ("Find a turf"), 🕘 and ❤️, sport chips (the sports at the most turfs within 25 km), "📍 Showing turfs near you · Change", then rows that scroll sideways: 🔥 Trending (up to 10, the Trending near you rule; → opens the Trending page), ✓ Owner-managed (claimed within 100 km; hidden when none), and "Turfs in <area>" for the up to 4 areas with the most turfs within 12 km (at least 3 each). A sport chip narrows every row. "Show all N turfs on the map" at the end. The old List | Map switch and long list are replaced.
- Search (src/app/turf-search.tsx, no stack header): the map under a floating header (back, a search box with where and sport under it, a filters button), sport chips, and feature chips (Owner-managed, Floodlights, Under ₹1,000/hr, Top rated, Open 24x7). The results are in a sheet dragged between three heights (peek with the count, half, full; tap the handle to step), 10 tiles at a time and more as you scroll; at full a "🗺️ Map" button brings the map back. The map shows only the results' pins (TurfMap's new keys and topInset). Filters sheet: Where, Sort, Price. No search: turfs within 25 km (100 km when fewer than 10 are that close); a search looks through all of India.
- New pieces: src/components/turf-tile.tsx (the tile; an owner-managed turf gets a teal ring and chip), sport-chip.tsx, where-sheet.tsx, src/lib/turfPlace.ts (where, shared by both screens), turfList.ts areaRows / ownersNear / sportsNear.
- Checked: tsc, lint (0 errors), web / iOS / Android bundles; stand-in browser test with 60 turfs (Explore rows: Trending with ranks and badges, Owner-managed, Turfs in Baner and Wakad; Cricket narrowed the rows; a row's → opened search for "Baner" with 30 results; 31 within 25 km without a query; Owner-managed 2; the sheet went to full and showed the Map button; Cheapest sorted by price; reads only, no writes, no page errors); the Trending page and turf page badge tests still pass. The web build has no native map (a link to tapturf.in in its place), so not checked here: the map with the sheet over it, dragging the sheet, and pins on real phones.

### Turfs: Trending as the last chip
- Asked for: on the Turfs tab only, Trending near you as a filter at the end, asking whether to see trending near you or in India; keep the Trending page.
- The Trending row on Explore is gone. "🔥 Trending" is the last chip after the sports; it opens a sheet with two choices (📍 Trending near you / in <city>, 🇮🇳 Trending in India) that open the Trending page on that view (/trending?view=near|india). The Trending page, the turf page badge and everything else are unchanged.
- Also in this build: text below 11 pt raised to 11 (UX audit, first fix).
- Checked: tsc, lint, web / iOS / Android bundles; stand-in browser test (row gone, chip asks, both choices open the right view; no writes, no page errors). Not checked here: real phones.

### UX audit against the Laws of UX
- Asked for: make sure the app follows the Laws of UX; audit the whole app, fix the clear ones, write it up in docs/ux-audit.md.
- Fixed: typed numbers (250.50 no longer becomes 25050; overs with a comma), leave-without-posting guard on Host a game, confirms before declining a request / marking a bid lot unsold / signing out, no double taps on Confirm/Cancel, red Wicket and red cancel buttons, a next step on empty screens, free hour tap preselects the time in the ask sheet, Open requests opens Me on Requests, bigger tap areas on small buttons and chips, auction clock label at least 11, developer sign-in text hidden outside development.
- Needs the user's decision (in docs/ux-audit.md): the brand teal and pink contrast, Home gradient contrast.
- Checked: tsc, lint (0 errors), web / iOS / Android bundles; stand-in browser tests (Explore/search, Trending chip, turf page badge, Host button, join panel, the new leave guard: back after picking a sport asks and Stay keeps the step, nothing posted; no writes, no page errors). Two old test scripts (the old turf list and the single-page host form) no longer match the screens and were not used. Not checked here: real phones, the native Alert dialogs (the web build uses the browser's confirm box).

### Me: Requests and Alerts behind a bell
- Asked for: move Requests and Alerts off Me to a bell at the top right, to give Me room. Decided with the user: the bell opens its own page with a Requests | Alerts switch; the badge is open requests plus unread alerts; Me keeps a Games | Matches switch.
- Me now has the title "Me" with a 🔔 button (44 pt) and a red number. Tapping it opens /inbox ("Requests and alerts"), which opens on Requests, or on Alerts when only alerts are new; ?tab=requests|alerts picks the tab. "Open requests" on a game page goes there. Coming back to Me reads again so the number is right.
- Moved code: src/components/me-parts.tsx (Section, Empty, Line, TabBar, ask) and src/components/me-inbox.tsx (loading, the counts, the Requests and Alerts lists). The lists, buttons and confirms are the same as before.
- Badge count: requests waiting on you for a game not over yet plus your own pending requests, plus unread alerts. The old Requests tab count also counted requests for games already over; the bell does not.
- Checked: tsc, lint (0 errors), web / iOS / Android bundles; stand-in browser test (Me shows Games and Matches only, bell says 3 new, the Inbox lists Ravi's request and yours, Alerts tab and ?tab=alerts work; no writes, no page errors). Not checked here: real phones (on web the top tab bar covers the bell row, a web-only layout).

### Switches: a tennis ball on grass
- Asked for: switches like the TapTurf "Weekend Mode: ON" post, everywhere the app has a switch, with haptics. Decided with the user: a tennis ball everywhere; a dark track off, grass on; a light haptic and a rolling ball.
- New src/components/ball-switch.tsx (60 x 34, drawn with react-native-svg: a felt ball with two white seams, a grass gradient with blades). The ball rolls across with a small overshoot; every flip gives haptic.select(), which the Me "Vibration and haptics" switch still turns off. Screen readers get role switch and its on/off state.
- Used by SwitchRow (host a game, auction setup, edit turf, scorecard maker, umpire counter, cricket scorer, Me haptics) and the owner "Take booking requests" switch. No phone Switch is left in the app.
- Checked: tsc, lint (0 errors), web / iOS / Android bundles; browser check in light and dark (3 switches on the cricket scorer, a tap flips the state, no page errors; screenshots looked right). Not checked here: the roll animation and the haptic on real phones.

### New colours (Pine, Oatmeal, Lilac) and a stadium-style live score
- Asked for: live scores and tournaments styled like the user's reference scoreboard, in our colours; the app's colours to be Pine Green and Oatmeal first, with Soft Lilac on main buttons. Decided with the user: Pine #2A3B30 (matched by eye; the reference hid the exact hex), whole app now, Oatmeal light mode and Pine dark mode, lilac on main buttons and highlights, red kept for danger, wickets and LIVE; all four scoreboard parts; tournament tabs Home, Matches, Table; other sports restyled too.
- Theme (src/constants/theme.ts): light = oatmeal background, cream cards, pine text and fills; dark = deep pine background, oatmeal text, a lighter pine for fills. New tokens danger (all the old pink uses: errors, wickets, live) and onAccent. Button primary is lilac with pine text; Host a game is lilac. Teal and pink gradients in Home, Me, turf tiles, inbox and others are pine now.
- Live score (src/components/live-board.tsx, used by /live/[code]): a pine stage card with the match, TARGET chip, LIVE chip, batting team and big lilac score, the other innings, target and run rates, a lilac "NEED 28 RUNS from 15 balls" bar (the result when done), batters with SR, the bowler, partnership, and THIS OVER circles (4 lilac, 6 oatmeal, W red, extras amber ring). Under it: runs per over bars with bowler names (wicket overs red, overs to come as dashes) and the latest 12 balls. Scorecards below as before. Other sports: the same stage with two big scores, serving, notices, and a "What happened" list.
- Tournament (/tournament/[code]): a pine stage with format, name, date and venue, Played / To play / Live now, a lilac champions bar; tabs Home (live now, up next, latest results, top 4 of the table), Matches, Table.
- Not changed: the website (still teal), the map's pin colours (src/shared/map, with its own contrast tests), the app icon and splash (native settings; changing them needs a store build, not an update).
- Checked: tsc, lint (0 errors), web / iOS / Android bundles; stand-in browser tests: a cricket chase built with the app's own scoring code (all parts shown, light and dark), a football board, a public tournament read as a saved copy (tabs work); the bell, Explore, switch, Host button and leave-guard tests still pass; no writes, no page errors. Not checked here: real phones.

### Tools: soft clay tiles
- Asked for: the Tools tab in the style of the user's reference (pastel tiles), as it looked bland. Decided with the user: pastels tuned to our palette, two-across soft 3D tiles with group headings, bigger emoji, favourites and recent as a sideways strip.
- src/components/tool-tiles.tsx: ToolTile (a pale wash per tool: sage, lilac, oatmeal, sky or peach; a light top edge and a soft pine shadow in light mode, deeper tints in dark; the emoji in a white bubble; name and a short line; a star in the corner), ToolTiles (two across, also used on Home) and ToolStrip (small clay chips that scroll sideways). A press sinks the tile with a light haptic. Each tool's tint is in src/lib/tools.ts.
- Tools tab: ★ Your favourites and Used lately as strips, then Match day, Tournaments and auctions, Calculators as tile grids.
- Checked: tsc, lint (0 errors), web / iOS / Android bundles; browser test in light and dark (11 tiles, starring adds to favourites, a tile opens its tool, no page errors). First try put the icon beside the name and long names broke mid-word, so tiles now stack icon over name. Not checked here: real phones (the press sink and haptic).

### Me tidied, Settings page, Live search
- Asked for: a cleaner Me (a medal link next to the week streak opening all medals; saved turfs as a list; the Matches tab renamed; settings and profile in one list); "Live" instead of "Live matches"; on Live, recent results in a dropdown and a search. Decided with the user: the chip shows the best medal (the Me data has no earned dates, so the most recent cannot be known) and the count; a Settings and profile page; the tab is Activity; saved turfs show 3 then See all.
- Me: the profile card shows @username, the 🔥 streak and a medal chip ("Turf Veteran · 8 ›") that opens a sheet of every medal (tap one for its share sheet). The Medals row, the Share profile button and View profile link moved off the card. Below: Games | Activity, owner access, Saved turfs (3 rows with photo, name, area; See all N opens the favourites sheet), and More (Your calendar, Settings and profile). ?tab=activity also opens Activity.
- New src/app/settings.tsx ("Settings and profile"): View your public profile, Share your profile, Edit name, photo or username (tapturf.in), Vibration and haptics (the ball switch), Privacy policy, Terms, Sign out (asks first), the build line. Signed out, Me shows a Settings row instead of the haptics block.
- Tools: "Live matches" is now "Live". Live page: a search box (teams, result line, tournament, sport; tournaments by name and venue), Recent results folded into a dropdown with its count, opened by itself while searching.
- Checked: tsc, lint (0 errors), web / iOS / Android bundles; stand-in browser tests (Me: Activity tab, old sections gone, medal chip opens 8 medals, 5 saved turfs show 3 and See all lists 5; Settings lists every item; Live: results folded, tap opens, "kothrud" finds the live match and one result, no-match message; no writes, no page errors). Not checked here: real phones.

### Tournament on the live score, award cards, almost no emoji
- Asked for: a live score that belongs to a tournament shows the tournament and its table; finished matches and tournaments show their awards at the top; far fewer emoji. Decided with the user: find the tournament both ways (the tournament page and the Live list pass it; a shared link looks the match up in the Live list); a banner over the score and the table under it; lilac award cards; "Almost none" for emoji (only medals keep theirs).
- New src/components/tournament-parts.tsx: TournamentStrip (lilac bar, "TOURNAMENT", name and match number, opens the tournament), PointsTable (the two teams playing are highlighted), AwardCards (the first award large on lilac, the rest two across, "To be named" when nobody is named yet).
- /live/[code]: the banner above the score; "Match awards" (player of the match, top scorer, best bowler, with team and figures) at the top once the match is done; the tournament table under the ball by ball. /tournament/[code]: award cards above the tabs once there is a champion or a named winner. Only awards the organiser named show a name: the tournament data the app reads has no award leaders.
- Emoji: new src/components/icons.tsx draws about 50 small line icons (react-native-svg). Tool tiles, Home quick actions and focus card, Me lines and bell, Settings, owner home, the host flow, saved turfs, hearts and the search, map and filter buttons use them; text prefixes (pins, fires, flags, sport emoji in titles and chips) are gone. Medals keep their emoji. Stars for ratings, ticks and arrows stay as plain characters.
- Checked: tsc, lint (0 errors), web / iOS / Android bundles; stand-in browser tests: a finished match whose code is in a stand-in tournament (banner, table with both teams, three award cards above the score, both with ?t= and by lookup); a public tournament read from a saved copy (four "To be named" cards under the champion); the tools, Me, bell, live, board, tournament, Live list, Home and turf page tests still pass with no writes and no page errors. Not checked here: real phones; a shared link only finds its tournament while the match is in the Live list (live now or finished in the last week).

### Calendar chip on Me
- Asked for: a calendar icon next to the medals on Me (Home already has one). Decided with the user: a chip after the medal chip; the "Your calendar" row under More removed.
- Me profile card: a round calendar chip (icon only, screen readers hear "Your calendar") after the streak and medal chips; it opens /calendar. The chips were tightened (the medal chip lost its ›) so all three fit one line on a 390-pixel-wide phone; a long medal name wraps to a second line.
- Checked: tsc, lint (0 errors), web / iOS / Android bundles; stand-in browser test (chip present, opens the calendar, old row gone, medal sheet and settings still work, no writes, no page errors). Not checked here: real phones.

### Auctions in our design, the gavel, a new Auctions page
- Asked for: the auction screens to follow the app's design; a hammer that falls when a player is sold and knocks twice when the next player comes up; a redesigned Auctions page. Decided with the user: pine stage cards, lilac for bids, gold kept only for SOLD and sold prices; one heavy fall for a sale, two fast knocks for the next player, nothing for unsold; on the follow, bid and run screens; the Auctions page laid out like the Live page.
- Room (src/components/auction-arena.tsx, auction.tsx, auction-results.tsx): the navy room is gone; the page is the app's oatmeal (light) or deep pine (dark), and every card is a pine stage like the live score. Bids and the clock ring are lilac; SOLD, sold prices and the results' spending stay gold. Tabs are a pine pill on a soft track; the sound switch is a lilac chip when on. The follow page's header is a pine hero (LIVE pill, sound, "PLAYER AUCTION", name, teams / players / in squads).
- Gavel (new src/components/auction-hammer.tsx, drawn with react-native-svg): on a sale the gavel falls onto a wooden block with a heavy haptic and a gold flash, then the SOLD stamp lands. When a new player comes up, a "NEXT PLAYER" overlay on the card shows two quick knocks with two haptics, then fades. Both only play when seen as it happens (within 2.5 s of the sale or the lot opening), so opening a page mid-lot shows nothing and a sale opened late shows the gavel resting. Sounds are as before (the room's own sold and open sounds, when sound is on).
- Auctions page (src/app/auctions.tsx): a pine hero (Start an auction, paste any auction link with an Open button), Yours (run here or kept with your account), a search by auction or organiser, Live now as stage cards with the player on the block and the highest bid (read from up to 4 live auctions' public views), Coming up as rows with the auction day, Finished folded into a dropdown (opens by itself while searching).
- Checked: tsc, lint (0 errors), web / iOS / Android bundles; stand-in browser tests in light and dark: follow page on the block, a fresh lot (NEXT PLAYER overlay), a fresh sale (gavel and SOLD) and the squads tab; the Auctions page (hero, live card with the player on the block, coming up, finished folded and opening, search, a bad link message); no writes, no page errors. Not checked here: the bid and run screens by eye (they use the same restyled parts), the animation timing and haptics on real phones.

## 2026-12-12: sport tiles and tournament strip

Done:
- Live score: the tournament link now sits right under the score card (awards stay on top when the match is finished).
- Tools tab: new "Live scoring" group at the top with the cricket scorer plus one tile per sport (football, basketball, volleyball, badminton, pickleball, tennis, table tennis, padel, other). Each opens the scoreboard with that sport already picked.
- Live tab: "Score a match live" button opens a sport picker (also offered when nothing is live).
- New line icons for football, basketball, volleyball, shuttle, racket and paddle.

Not done / notes:
- Website's Turf session and Cricket tournament scorer: not now (user's choice).
- If a match is already in progress on the phone, tapping another sport's tile reopens that match, not a new one.
- Sharing a live link still needs sign-in.
- Checked on web with stand-ins and iOS/Android bundles only, not on real phones.

## 2026-12-12: Leave button fix

Done:
- Host a game and Edit your turf page: tapping Leave on the "leave without posting / saving" box now leaves. Before, the box kept blocking the back step (the Expo Router leave guard must be turned off before the back step is repeated). Works for the header back arrow and the swipe back.
- The iPhone system box is kept as it is (user's choice).

Checked: web test with stand-ins (old code loops on the box, new code leaves), tsc, lint, iOS and Android bundles. Not checked on real phones.

## 2026-12-12: Game page redesign

Done:
- Hero: the turf's photo under a pine fade, or (no photo) a drawn pitch or court for the sport (cricket, football, basketball, volleyball, net courts, table tennis, other). Sport badge, title, host, and a countdown ("Starts in 1 h 49 min", "Tomorrow", "In 8 days", "Playing now", "Finished"; "Called off" in red).
- Fact tiles: Day, Time, Each player (or Free, "paid at the game, not on TapTurf"), Level.
- Who is playing: one circle a spot (host with a star, players, names the host added, "+" players with the host, dashed open spots) and the spots left in big type.
- Place card: turf photo, name, address, Turf booked, rating, floodlights, surface, covered; tap opens the turf page. Small still map (iPhone and Android only), Directions, Call turf (the turf's public number by the website's rules, only when it has one). A non-turf venue shows its name, address and Directions from the host's maps link.
- Host updates with a lilac rule. Add to calendar (phone calendar or Google Calendar; you check and save) and Share.
- Pinned join bar: price and spots left, plus Sign in to join / Ask to join / Request sent / You're in / Game full / Open requests (host). The note for the host stays in the panel above.

Not checked: the small map and Call turf on real phones (web has no map). Spots left counts host-added names and extras on top of current_players when they are more; whether current_players already includes them is not verified.

## 2026-12-12: Score a match, scoreboard setup

Done:
- Tools tab: a big pine "Score a match" card at the very top opens a sport picker (icon grid: cricket plus the nine scoreboard sports). The Live page's "Score a match live" uses the same picker.
- Scoreboard setup: a pine preview card at the top ("Eagles 0 : 0 Sharks" with the sport and the rules picked), sport cards with icons, a Swap button between the two sides, rules grouped under "Rules", and a "Start badminton" style button.
- The names and rules used last for each sport come back next time (kept on this phone only).
- The note under Start was wrong (it said live links come later); it now says the live link can be turned on once the match starts, when signed in.
- The header now names the sport (set with navigation options; the in-page title did not show on the user's iPhone).

Not checked on real phones. The header fix is my best guess at why the iPhone showed "Scoreboard".

## 2026-12-12: Live page grouped, auctions on Live

Done:
- Tabs at the top of Live: All, Matches, Tournaments, Auctions, with counts of what is on.
- All: Live now (live matches and live auctions together), Tournaments (running and upcoming only), Auctions coming up (with All auctions link), then a folded Finished.
- Finished tournaments (every match played, none live, nothing next) moved out of Tournaments into Finished, with the week's results and finished auctions. Search opens Finished.
- Auction cards are the Auctions page's own (player on the block and the bid for live ones), now shared in components/auction-cards.tsx.
- Match cards: sport icon, both teams, the score line, red LIVE pill, tournament or sport above. Tournament cards: trophy, venue, progress bar of matches played, next match, LIVE pill.

Notes: the live list has no per-team score fields, so the score is the one line the server sends. "Finished tournament" is worked out from played/total/live/next; not checked against the website's own rule. Tested on web with stand-ins only (the real API refuses the local test page's origin).

## 2026-12-12: Tournament awards from the scorecards, floating Score button

Done:
- Tournament page awards now read GET /api/tournament/<code>/awards (the public read the website's tournament page makes), so MVP, best batter, bowler and fielder show the scorecard leaders with their numbers ("270 points: 130 runs, 5 wickets and 5 catches") and "Top of the scorecards" (or "Leading" while matches remain). An organiser's own named winner still wins. If the read fails, the cards fall back to "To be named".
- Live: "Score a match live" is now a floating button at the bottom right (same style as Host a game on Games), opening the sport picker.

Checked on web with the real Tri-Series data saved as stand-ins (read-only GETs). Not checked on real phones.

## 2026-12-12: Tools tabs with a bat slider

Done:
- Tools: Score a match card on top, then three tabs: Favourites, Recent, All tools (with counts). A small drawn cricket bat lies under the picked tab and slides across with a little swing when you switch.
- Opens on the tab picked last (kept on the phone); with none picked, Favourites if any, else Recent if any, else All tools. Empty Favourites and Recent say how to fill them.
- The nine per-sport tiles and the Live scoring group are gone from All tools (Score a match covers them). Cricket scorer moved into Match day. Tools starred or opened before (including Scoreboards) still show in Favourites and Recent until they drop off.

Checked on web (light and dark) with screenshots of each tab and mid-slide. Not checked on real phones.

### 12 Dec · ball toggle
- Games: the Discover / My games switch is now a pill with a grass patch and a tennis ball that rolls across to the picked side (same look as the tennis ball switch).
- Row order is now: switch, then the day strip, then the filter chips (city, sport, level).
- The Spots open filter is gone. Clear now shows when a sport or level is picked.

Checked on web (light and dark) with stand-in games, including a mid-roll screenshot; no page errors, no writes. iOS and Android bundles build. Not checked on real phones.

### 12 Dec · time left
- Games tab (Discover): each game card shows the time left under its start and end time, e.g. "in 41 min" or "in 2 h 21 min", and "Playing now" once it has started. It updates every 30 seconds.
- Only for games today (or starting within 6 hours, e.g. just after midnight). Games on later days show nothing extra, since the day header already says Tomorrow or the date. Home and Me lists are unchanged.

Checked on web (light and dark) with stand-in games at 41 min, 2 h 21 min, started 20 min ago and tomorrow; no page errors, no writes. iOS and Android bundles build. Not checked on real phones.

### 12 Dec · live groups
- Live is now four dropdowns: Live (open on arrival), Paused, Coming up, Finished, each with a count. Search opens all four. The All / Matches / Tournaments / Auctions tabs still narrow them.
  - Live: matches being scored, auctions running, tournaments with a match on.
  - Paused: paused auctions, and live matches with no score for 30 min (my cut-off; the app cannot tell a break from a scorer who left).
  - Coming up: auctions not started, tournaments between matches. All auctions link at the end.
  - Finished: the week's results, finished tournaments and auctions.
- Every card shows "Created 10 min ago"; live and paused ones add "updated 2 min ago". Matches use their start time as created. Tournaments and auctions use the created and updated times the lists send.
- The live list's updatedAt for a match always equals its start time, so the app reads each live match's own page (GET /api/live/<code>, read-only, at most 12) for its real last update. A match whose page fails stays under Live without an updated time.

Checked on web (light and dark) with stand-ins for every group; no page errors, no writes. iOS and Android bundles build. Not checked on real phones or with real live data (the site's bot check blocked my read of the live list today; the field names come from a copy saved earlier today).

### 12 Dec · polish (review fixes)
- Turf photos: the turf's own owner uploads (paths under turf-photos/owner/) now come first on turf cards, the turf page and the game page; other photos follow. The data does not say what a photo shows, so this is a likelihood, not a check. Read-only look at 20 claimed turfs: 8 have owner photos, and in 7 of them an outside photo was first before this change. If an owner picked an outside photo as cover on purpose, their own uploads now show before it.
- Bottom bar: still the phone's own bar. iPhone (iOS 26+) shrinks it while a page scrolls down; Android labels 12 to 11. Apple fixes its height and icon size otherwise.
- Game cards: each sport has its own soft colour behind the time and a small sport icon (Games, and Home and Me, which share the card).
- Discover / My games toggle: grass is now muted brand pine instead of bright green; same rolling ball.
- Host a game: shrinks to a round + while the list scrolls down, back to the words on scroll up. The list already has room at its end.
- Typography: one scale in constants/theme.ts (Type: pageTitle, section, feature, cardTitle, body, secondary, caption, label, stat). Applied to tab titles and the section headings, hero titles, stats and small labels on Home, Games, Tools, Turfs, Me and Live. Other screens still use their own sizes.
- Admin wording: still admin-only; "Admin view" now reads "TapTurf team" or "All claimed turfs".

Checked on web (light and dark) with stand-ins: toggle, card colours, Host button shrink and return, owner photo first on a turf page, screenshots of Home, Tools, Me and Live. No page errors; the only non-read was the turf page's existing turf_page call (a POST that reads), sent to the stand-in. iOS and Android bundles build. Not checked on real phones: the iPhone bar shrink and Android label size only show on phones.

### 12 Dec · dark lift (dark mode review)
- Background lifted from near-black #111915 to forest charcoal #17211C; cards #222E27, selected #2F4236, borders #34443A, so layers separate. The profile page's fade now ends on the new background.
- Quick action tiles (Home): 1 px outline a step brighter (#46584C) with a faint light top edge, so they read as raised. Light mode unchanged.
- Section headings (Home, Games day headers, Tools groups, Me sections): a new heading colour, near-white #FBF8F1 in dark (light mode unchanged).
- Bottom bar in dark: the active tab is cream instead of green; the Android highlight is a faint neutral. iPhone draws its own glass; only its colour is set.
- Play / Manage switch: inactive label is text colour at 78% instead of grey, outline a step brighter.

Checked on web in dark (Home, Games, Tools, Me) and light (Home) with stand-ins; no page errors, no writes. iOS and Android bundles build. Not checked: the phone tab bar (native only), the Play / Manage switch and Your form (need an owner or signed-in account).

### 12 Dec · edit game
- The host panel on a game page now has "Edit game" (src/app/game/edit/[id].tsx), the website's Edit game sheet (tapturf-next components/game/GameDetailClient.tsx, read from lonkarabhishek/turfer, not changed):
  - Day (next 14 days), start time (opens at the game's own time) and length, players (never below the people in), price, level, turf booked.
  - Move to another venue: another TapTurf turf, or a typed ground. Turf booked goes off on a move, as on the website.
  - Already confirmed: add or remove names (the website's name rules: letters only, no numbers or links), people without names, tag TapTurf players (GET /api/players/search), untag waiting tags (GET /api/games/<id>/tags).
  - One save: PATCH /api/games/<id>. The server checks the host and every field and tells the players and waiting requests; the app shows how many were told. Refusals in plain words (started or called off, too few players, venue, tag limits).
  - The first note is not edited (the host posts an update), as on the website. A started, over or called-off game shows only Delete.
  - Leaving with unsaved changes asks first.
- Delete game at the bottom: GET /api/games/<id>/removal first (who would be told, or that it can't go because other players were in it), a confirm box, then DELETE /api/games/<id>. Back to Games after.
- The game page now reads confirmed_tagged (the count of tagged players still to answer) to work out who is in.

Checked on web with stand-ins signed in as the host: edit, bad name refused, untag, tag, price, length, level, move, a refused save (closed), a good save (exact PATCH body checked), delete (removal check, confirm, DELETE). No writes to real data, no page errors. iOS and Android bundles build. Not checked on phones or against the real server: the real server may refuse a change the stand-ins took.

### 12 Dec · theme choice
- Settings, On this phone: Theme with Light, Dark and System. Light is the default for everyone (before, the app followed the phone). Kept on this phone (src/lib/themePref.ts, key tapturf_app_theme_v1).
- Every light or dark check now goes through hooks/use-color-scheme (the root layout, the tab bar and the owner calendar read React Native's directly before). On iOS and Android the choice also goes to Appearance.setColorScheme, so the phone's own parts (tab bar, alert boxes, pickers) follow it.
- Someone who picked Dark or System sees Light for a moment at launch while the choice is read.

Checked on web with the browser in dark: opens Light, Dark and System switch to dark, Light back, the choice survives a reload and applies on other tabs. No page errors. iOS and Android bundles build. Not checked on phones: whether Expo Go's tab bar and alert boxes follow the override.

### 12 Dec · native profile
- A player's profile (src/app/u/[username].tsx) is now drawn by the app. The website page inside the app (WebView) is gone.
- Always shown (profile_get, public key): photo, name, verified tick, @username, joined month, the top medal's colours when the opening page knew it, "You played N games together" from the Turfers list, Share.
- Games, Turfers, medals, streak, founding badge, hosted/turfs/cities/sports/reviews/best streak, cricket stats, CricHeroes numbers (labelled self-declared) and turfs reviewed: read from GET /api/profile/<username>. That route does not exist on the website yet. It is proposed in docs/proposals/profile-api.md and needs your approval. Until then the app shows "These are on tapturf.in for now" with a link to the full profile.
- Every field from that route is checked in src/lib/profile.ts (fetchProfileExtras); anything else in the answer (for example a phone or email) is never read.

Checked on web with stand-ins: the route answering 404 (header plus link) and answering in full (every section, no phone or email shown even when the stand-in sent one). Only profile_get and the GET were called, no page errors. iOS and Android bundles build. Not checked on phones or against the real server.

### 12 Dec · auction groups
- Live page: a started auction is in Live even when its organiser has paused it, with an amber Paused tag on its card. The Paused dropdown now holds only matches with no score for 30 min.
- Inside a dropdown that mixes kinds, each kind has its own heading: Matches, Tournaments, Auctions.
- New closed dropdown at the bottom, "Demos and tests" (src/lib/auctionDemo.ts). The list has no demo flag, so this is a guess. An auction goes there when its name says demo, test, trial, sample, practice, dummy, abc or xyz, or is one generic word ("Cricket"), or is 3 letters or fewer with under 10 players; or it has under 6 players or under 2 teams; or it is an older copy of an auction with the same name by the same organiser. It still opens normally.
- Auction logos (GET /api/auction/<code>/logo?v=, as the website shows them) on live cards beside the name, and in place of the icon on coming up, finished and demo cards.

Checked on web with the real public auction list (a read-only GET) served by a stand-in: of 49 auctions, 20 stay real and 29 go to Demos and tests. Paused auctions show in Live, headings show, the demo dropdown opens, the Auctions tab hides matches, logos are asked for. No writes, no page errors. iOS and Android bundles build. Known catch: a real auction just set up with under 6 players registered (e.g. "SPL SEASON6", 0 players) is filed under Demos and tests until more players register.

### 12 Dec · profile route written (website branch, not live)
- You approved the profile route. It is written on the website repo's branch claude/profile-api-1797081408 (commit 275c950): app/api/profile/[username]/route.ts, lib/profile/profileApi.ts and its tests, plus a CLAUDE.md entry. It uses the page's own four reads, so it shows nothing the public page doesn't. No migration, nothing stored.
- `claude/**` branches make no Vercel deployment (vercel.json), so nothing is live. It goes live only when merged into main.
- Checked: the website's profile tests (55 pass, 6 new), eslint on the new files. Not run: the route against the real database (needs the server's keys), and next build.

### 12 Dec · court rows
- Turfs tab (Explore): after the area rows, one row per court sport, each with the round → arrow that opens the search screen on that sport: Badminton courts, Pickleball courts, Basketball courts, Volleyball courts, Futsal courts, Table tennis, Padel courts, Tennis courts, Swimming pools ("in Pune", or "near you" with location). Venues that list the sport within 25 km, nearest first, 12 a row; a sport with fewer than 3 has no row (src/lib/turfList.ts courtRows).
- With a sport chip picked the court rows hide, since every row is already that sport.

Checked on web with the real public turf list (a read-only GET) served by a stand-in: Pune shows all 8 court rows except swimming; Nashik shows Badminton and Volleyball. → opens search on that sport with its chip on. No writes, no page errors. iOS and Android bundles build. Not checked on phones. A venue counts as a court for a sport only if its listing names that sport, so a turf that lists badminton beside football shows in both.

### 12 Dec · stats in Me
- Me has a Stats tab (Games, Stats, Activity): everything the old Your stats screen had, cricket (big numbers, last 5, batting, bowling, fielding, every match), the CricHeroes numbers apart and labelled, and every sport played with hosted, turfs, cities and Turfers (src/components/stats-body.tsx). Pull to refresh on Me reads it again.
- Home's Your stats is now one slim card: "6 matches · 201 runs · 12 wkts" with the last-5 dots (or the CricHeroes numbers, labelled), "14 games · Football 8, Cricket 4, Badminton 2", and See all in Me. Tapping it, or Me › beside the heading, opens Me on Stats.
- The /stats screen is gone; its address now opens Me on the Stats tab, so old links still work.

Checked on web with stand-ins signed in: the Home card's lines, Me's Stats tab (cricket, every sport), and /stats landing on Me's Stats. No page errors; the only POSTs are the existing owner_home read, to a stand-in. iOS and Android bundles build. Not checked on phones.

### 12 Dec · quick wins (critique list A, all 12)
1. Home game cards show the day ("Today", "Fri, 18 Dec").
2. Games empty state: "games right now" (the space was missing).
3. Share score adds the live link when it is on ("Live score: https://www.tapturf.in/live/...").
4. Innings break card in the scorer: "Team B need 45 off 36 balls", a Share the target button, and "Pick the openers and bowler below to start the chase."
5. Scorer: opens at the top after Start; score is 48px; Undo says "Undo last ball (four)" / "(1 run)" / "(wicket)"; bowler line is overs-maidens-runs-wickets ("0.2-0-5-0"); "1 over" not "1 overs"; on the scorecard only the striker has the *.
6. Wicket: Bowled, Caught, LBW and Stumped are one tap each (the catcher's or keeper's name is optional and typed first). Run out asks who, runs and fielder. Hit wicket and Obstructing sit under Other. On a free hit or a no-ball only Run out and Other show.
7. Games: Share game sends day, time, place, price and spots with the join link. After posting, the game page opens the share sheet once, and the host sees a "Your game is up" card with Share with players at the top.
8. Sign-in wording: every button says "Continue with Google". A refused sign-in says "Open tapturf.in once and continue with the same Google account, then try again." (That step is still needed; whether the app can sign up new people itself is the sign-up proposal.)
9. Plain words: "Owner on TapTurf" for claimed turfs, "Vibration" in Settings, "works without internet" on tools, "WhatsApp for a slot" on the turf page, Turfers explained on the Turfers tab.
10. Settings: Help and feedback opens an email to info@tapturf.in with the app version and build filled in. The version line and the BUILD label stay.
11. Tournament: organisers get a card with Manage on tapturf.in; a share icon in the header; the page reads again every 20 seconds while a match is live; T and NR columns show only when some team has a tie or no result.
12. Live score: when finished the title is "Result" and the result shows above the awards; "Pull down to refresh" is now "Updates by itself"; opened from a link with nothing behind it, an Open TapTurf home button.

Checked on web, stand-ins for anything not a public read: the scorer (one-tap Bowled, Undo wording, bowler figures, wicket panel screenshot), a real game's share text (via a captured share sheet), the Home day labels, Settings, Tools, a real tournament (header share, table), a bad live link (home button). No writes. React #418 (a web-only hydration warning) shows on the scorer page before and after today's change, so it is not new. iOS and Android bundles build. Not checked on phones; the host card and auto share after posting were not run end to end (posting a real game is a write).

### 13 Dec · login screen, sign-up, paused, profile route live, push (website part on a branch)
- First start: a sign-in screen over everything (TapTurf logo, Continue with Google, "New to TapTurf? The same button makes your account.", a small Skip for now, Terms and Privacy links). Shown once per phone; signed in already or skipped, never again. Opened from a link, the link's page is there underneath after sign-in or Skip. (src/components/login-gate.tsx, src/app/_layout.tsx)
- Sign-up from the app: after a Google sign-in the app calls POST /api/account/me with {} (the website's own call after every sign-in), which makes the TapTurf account if there is none. A brand-new account gets "Welcome to TapTurf, <first name>". Me also does it when the account read answers 404 new. The "open tapturf.in once" text is gone everywhere.
- Live: paused auctions are back under Paused (with quiet matches, each under its own heading), as the critique said.
- Website: the profile route (GET /api/profile/<username>) is merged and live (main 9c08f21, the day's one deploy). Checked live: a real profile answers JSON, an unknown one 404, noindex, no phone or email. The app's profile screen now shows games, medals and stats from it.
- Push notifications: the website part is written on branch claude/expo-push-1797133053 (not merged, database file NOT applied): token routes, a second notification trigger, sending through Expo, 38 database checks and 3 tests passing. The app has a Notifications switch in Settings (signed in), removes this phone's token on sign-out, and opens the game or the inbox when a notification is tapped. Until the branch is deployed and its file applied the switch says "Coming soon"; in Expo Go it says notifications need the store app.
- Apple sign-in: a plan with the steps only you can do (docs/proposals/apple-sign-in.md). Found: the website's API accepts Google sign-ins only, so Apple needs a website change too.

Checked on web with stand-ins: the first-start screen, Skip, reload, a deep link under it, a signed-in phone skipping it, the account made on a 404 (GET, POST, GET), the Paused fold with the real auction list (read-only), the profile screen with the live route, the Settings switch. No real writes. iOS and Android bundles build. Not checked on phones; a real Google sign-in of a brand-new account was not run (it writes a real account).
- Decided 13 Dec (your word, through the other session): the push branch claude/expo-push-1797133053 is held. It is not merged on its own; it goes out in the same website deploy as account deletion once that is ready, with the privacy page line, and its database file is applied after that deploy is READY.

### 13 Dec · who bats first
- Cricket scorer: "Batting first" is gone from the setup form. Start match opens a popup, "Who bats first?", with one big button per team (Cancel to go back).
- Until the first ball, the scorer shows "<team> bat first · Change". Change opens the same popup with the side batting now marked. Openers or a bowler already picked stay as players of their own team, so their names are there to pick again. After the first ball (or a retirement or innings end) the row goes. (src/app/tools/cricket-scorer.tsx: BatFirstSheet, flipBattingFirst)
- Known: the change is not an Undo step. To go back, tap Change again.

Checked on web: the popup, picking Tigers, changing to Lions with Tigers' openers already typed (they came back as Tigers players and bowled), the row gone after the first ball, no writes. iOS and Android bundles build. Not checked on phones.

### 13 Dec · picked up note, new match at the bottom
- Cricket scorer: "Start a new match instead" (the small red link under the scoring buttons) is gone. "Start a new match" is now one button at the very bottom of the page, under the scorecards, live or finished (the finished match's "New match" next to Share moved there too).
- Scoreboard and Umpire counter: "New match" moved to the very bottom the same way. Expense splitter's "Start over" was already at the bottom.
- All four tools, when they open on what was kept from last time, say so at the top: "Picked up where you left off", what it is ("Lions vs Tigers"), when it last changed ("last change 2 h ago") and "To start fresh, tap Start a new match at the bottom." The note goes after the first tap on this visit. (src/components/resumed-note.tsx)

Checked on web: each tool used, then reloaded: the note shows with the right words, it goes after a tap, nothing shows on a first visit, and the page ends with the new-match button. No writes. iOS and Android bundles build. Not checked on phones.

### 13 Dec · Auctions page: sort, last updated, groups
- Auctions page (Live › Auctions): a "Last updated: Newest first / Oldest first" switch over the list (newest first to start), applied inside every group.
- Every card says "Created 3 days ago · updated 47 min ago" (the server's own times, corrected for a phone clock that is off).
- Groups as on the Live tab: Live now, Paused (open, "Started, on a break right now"), Coming up, Finished (closed), Demos and tests (closed, the same guessed rules as the Live tab). Paused auctions are no longer mixed into Live now.

Checked on web with the real auction list (a read-only GET): 9 paused, 7 finished, 32 demos and tests, the stamps and both sort orders. No writes. iOS and Android bundles build. Not checked on phones.

### 13 Dec · auction page: action first
- An auction's page now opens on the action: a slim dark bar with the status (Live, Paused, Starting soon, Finished) and Sound, then the Now / Players / Squads tabs and what is happening (the player on the block or starting soon, teams, the feed). The details card (name, teams, players, in squads, auction day) is under it, above Share.

Checked on web with a real auction (a read-only GET): the order and the look. No writes. iOS and Android bundles build. Not checked on phones.

### 13 Dec · Me figures tappable, auction page brought up to the website
- Me card: Games, Turfers and Sports are buttons (Games and Turfers open those lists, Sports opens the Stats tab). Under them a row of every sport played with its games ("Football 8, Cricket 4"), most first, scrolling sideways; a tap opens Stats.
- Auction page, gaps found by comparing with the website's follower page, now filled:
  - The auction's logo (top bar, details card, Results header with the auction's name).
  - Team logos were already drawn when a team has one; Selenda's four teams have none uploaded, so those show initials, as on the website.
  - Organised by: photo, best medal, name, tick, opens their profile. The tournament it is for is a link.
  - Bids on the player on the block, newest first, with team logos.
  - Team rows: owner with @handle and "also plays", pre-selected names (★), tap to open Squads.
  - Squads: team logo, "N/max players · spent X · Y left", owner line.
  - Players: an All filter and "Find a player"; rows show set and stats, the medal on the photo, and ON THE BLOCK.
  - Results: Top buys is 10 (was 5) with team logos, role and "at base price".
  - Player card: the team's logo on the "sold to" line.
- Not done yet (website only for now): team and squad posters, Copy squad, Excel/CSV downloads, the whole history list, the recent sales list, "N not put up" in Unsold, the big screen link.

Checked on web with real auctions (read-only GETs: Gulipathar, live with logos; Magnetic Premier League, finished): logos and photos asked for (99 image requests), organiser, owners, All 85, search, squads, results. No writes. iOS and Android bundles build. Not checked on phones.

### 13 Dec · auction: every website extra on the app
- Recent sales (40 newest sales, pre-selections and unsold calls, with photos and team logos): under the feed while live, under the results when finished.
- The whole history: every bid, sale, pause and undo with India time and who did it (Desk, Owner's phone, Clock), "reversed" struck through, oldest or newest first, 100 at a time. Read only when opened.
- Download the reports: one Excel file (Summary, Squads, Players, Top buys, Unsold, History) or any one sheet as CSV, built on the phone from the website's own report code (copied to src/shared/auction/report.ts, xlsx.ts, csv.ts), handed to the share sheet (Save to Files, WhatsApp, Drive).
- Posters: All teams, or one team's squad, drawn on the phone and saved as a 1080 x 1350 picture to share. Drawn by the app, not the website's exact canvas design.
- Copy squad (the website's squad text) beside Share squad on each team in the results.
- "N players were not put up" (or "still to come") under Unsold.
- Big screen: opens the website's big screen view (for a TV or projector) in the browser.

Checked: the Excel file built from a real finished auction (Magnetic Premier League) opens as a valid workbook with its 5 sheets (openpyxl); on web, the buttons, Copy squad, 982 history entries read, both posters. Not checked on phones: saving and sharing files and pictures (the web build cannot do it). No writes. iOS and Android bundles build.

### 13 Dec · Ask TapTurf (AI) in the app
- The website's AI (GET /api/ask on tapturf.in, the same call the website's chat makes) is in the app on four screens:
  - Turf page: "Ask about <turf>" under the address (about the turf: parking, prices, what players say).
  - Turfs tab: "Ask TapTurf: turfs, prices, free hours" under the search (finding turfs, games, tools; "Use my location" when it needs it).
  - Live score: "Ask about this match" (score, batting, bowling, run rate).
  - Tournament: "Ask about this tournament" (table, top scorers, wickets, next match).
- The chat: first questions to tap, the answer, turf cards and games that open in the app, a tool link (opens the app's own tool), follow-up questions, and the last 3 turns sent back so follow-ups make sense. "Answers are written by AI ... and can be wrong."
- Who asks: the TapTurf account id when signed in, else a random id kept on the phone; the website gives 3 free answers a day without signing in, then "Continue with Google". Live scores and tournaments need a sign-in (the website's rule).
- Turf rows in answers are read for name, address, sports, rating and distance only: never owner names or numbers.

Checked on web with a stand-in answer server (no real questions sent, since each one is logged on the website and uses the AI): the turf chat, its card, no owner name or number shown even when the answer carries them, follow-ups with history, and the sign-in prompt on a live score. Not checked: real answers from the website's AI, and on phones. iOS and Android bundles build.

### 13 Dec · account deletion in the app; push is live on the website
- The website session says: account deletion and app push are live on tapturf.in (main 087aae0 / 1169cd6), both database files applied. The push routes on main are the ones the app already calls (POST and DELETE /api/push/expo); only the database file changed a little. The Notifications switch in Settings should now save the phone's token instead of saying "Coming soon" (needs a development or store build: Expo Go cannot get a push token on Android).
- Settings › Delete my account (signed in) opens the app's own screen, using the website's three calls and words (copied to src/shared/account/close.ts): it first shows what deleting this account would do (games called off and players told, games joined, tournaments), then a tick and Delete my account. Asking turns this phone's notifications off first (DELETE /api/push/expo, while the sign-in still works), sends { via: "app" }, signs the phone out and says the day it will be erased.
- Signing in during the 7 days: the Me tab shows only "Your account is set to be deleted", Keep my account or Log out, and turns this phone's notifications off.
- Signing out already turned this phone's notifications off (since the push switch was added).

Checked on web with stand-ins (nothing real deleted): the effects lines, the button off until the tick, the POST body, signed out after, the Keep screen and Keep. Live routes: POST /api/push/expo and GET /api/account/deletion answer "sign in" without a token, so both are deployed. Note: quick bursts of requests from this cloud machine sometimes get Vercel's "Security Checkpoint" page instead of an answer (on any route, including old ones); that is Vercel's bot check on this server's address. Not checked on phones.

### 13 Dec · website gaps, batch 1: bookings, reviews, game page
- docs/website-gaps.md: the full list of what tapturf.in has that the app does not (21 items, most missed first), from a comparison of every page and route. Worked through in batches.
- Booking requests (player side): on a turf that takes requests, a free hour opens "Request this time": how long (1 to 3 hours while free), a note, Send; "Request sent", Tell the turf on WhatsApp, See your requests. The Me tab's Games has "Turf requests" with each request's state and Cancel. The website's words and rules (copied to src/shared/booking). Catch: the website only lets accounts with a verified phone send requests, and the app has Google sign-in only, so most app users will see "Add your phone number first" (adding it opens tapturf.in) until phone sign-in comes to the app.
- Reviews: Write a review in the app (stars, sport, when you played, would you play again, a tip), edit or remove your own, "Helpful" on others' reviews, Report with the website's five reasons. Photos on reviews are not in the app yet.
- Game page: "<host> added you to this game" with Yes, I'm in / Remove me (after the game: Did you play? / Yes, I played), Remove on the host's own updates, and the Activity log at the bottom (worked out on the phone with the website's code, src/shared/games/activity.ts).

Checked on web with a real turf and a real game (read-only), fake answers for every write: the request sheet and its POST body, the Me list, the review POST body, the tag answer, the activity log. No real writes. iOS and Android bundles build. Not checked on phones.

### 13 Dec · Ask TapTurf rebuilt like the website's
- Your feedback (through the website session): the app's AI was plain next to the website's, it didn't keep the chat, and the keyboard covered the text box.
- The chat now draws what the website draws under an answer (src/components/ask-panel.tsx, src/lib/askAnswer.ts): turf cards with photos, rating, distance, price (the sport's own when asked) and "Free today: 6 PM, 7 PM", in the answer's headed rows ("Closest in Pune"); a price chart; a side-by-side comparison; a small map with numbered pins and you; tournament tiles, bars and tables; a "Host this game" draft; a turf owner's numbered steps and buttons; games and tools as rows. A "thinking" line while it works, and the reply types in.
- Each page keeps its own chat on this phone (30 turns: Turfs, each turf, each live score, each tournament), so it is there when you come back; New chat clears it. Follow-up questions are chips.
- Keyboard: the chat is now a full-screen window and the text box rides up with the keyboard on iPhone and Android (KeyboardAvoidingView, "height" on Android); focusing it scrolls to the latest answer.

Checked on web with a fake answer carrying every picture (no real questions sent): each picture drawn, no owner name or number shown, the chat kept after closing and reopening, New chat. Not checked: the keyboard (the web build has none), real answers, phones. iOS and Android bundles build.

### 13 Dec · auction details on Now only
- The auction's details card (name, teams, players, in squads, organiser, tournament) shows only on the Now (or Results) tab, under what is happening; Players and Squads no longer show it. Checked on web with a real auction (read-only).

### 13 Dec · auction highlights
- Every auction with a sale has "Watch the highlights" (finished: "How the auction went, start to finish") or "Highlights so far" (live: "How the auction has gone till now") on its Now / Results tab. It plays full screen like a story: progress bars, tap right for next, left for back, hold to pause, Sound on/off, and "Share this" saves the slide as a picture for WhatsApp or Instagram.
- The slides come from the auction and its whole history (src/lib/auctionHighlights.ts; a moment the data can't back is left out, never guessed): intro (THE FULL STORY / THE STORY SO FAR), by the numbers (spent counting up, sold, pre-selected, teams, bids, how long it ran), the first hammer, the top three counted down (photo in the team's colour, the gavel, "40x the base price"), the bidding war (the lot with the most bids, the teams that fought, and what that lot came to: won, or won and then reversed, and where the player went after), steal of the auction (bought at base price, best known by runs and wickets), the team that never stopped bidding, the biggest spenders, every team's squad, unsold / still to come, and a finale (That's a wrap / To be continued).
- It is a story played in the app, not a video file: making an MP4 to post needs a video encoder that Expo Go does not have (a development build, or a renderer on the website).

Checked on web with a real finished auction (Magnetic Premier League, read-only): every slide in order, the bidding war's reversed sale told as it happened (checked against the history: 29 bids between two teams, the 9 L sale reversed, sold later for 10,000), no errors. Not checked on phones (sound, sharing a slide). iOS and Android bundles build.

### 13 Dec · paddles up
- "Bids on this player" is replaced by a grid of every team while a player is on the block: the price on top ("Paddle up at 2 L pts", and the number of bids), each team as a tile with its logo and name; the team with the latest bid is lit in its colour with a bat raised over its logo (it springs up each time the lead changes) and its bid on a pill; teams that bid on this player show their last bid; teams that haven't are dimmed.
- Highlights banner: on a live auction it now sits under the teams and sales (the action stays first); on a finished one it stays at the top of Results.

Checked on web with a real auction's data turned into a live lot on this machine only (nothing sent): the grid, the leader's bat and pill, last bids, the old list gone. Not checked on phones. iOS and Android bundles build.

### 13 Dec · auction details compact, on top
- The auction's details card is now at the top of Now / Results (under the tabs), compact: logo, "PLAYER AUCTION" and the name; "Organised by" as a small chip in the top-right corner (photo, medal, name, tick; opens their profile); one line "8 teams · 90 players · 90 in squads · <auction day>"; the tournament as a small link. Still on Now only. Checked on web with a real auction (read-only) and a stand-in organiser.

### 13 Dec · paused but active, Active, tournament line
- A paused auction moves to Paused only after 15 minutes paused (its last change, the pause, 15 minutes or more ago by the server's clock; src/lib/auctionDemo.ts longPaused). Until then it stays with the active ones, its pill saying "Paused but active". The same on the Live tab, the Auctions page and the auction's own page.
- "Live" groups are now "Active": the Live tab's first dropdown ("Being scored or run right now, or on a short break") and the Auctions page's "Active now". The Live tab's own name is unchanged.
- The auction page's details card: the tournament it is for as a link (or "Its tournament ›" when its name can't be read), else "No tournament created yet for this auction."

Checked on web with the real auction list (read-only; in a local copy every paused auction was marked as paused 5 minutes ago): they showed under Active as "Paused but active", the rest stayed in Paused; Gulipathar says no tournament yet; Magnetic Premier League links its tournament. iOS and Android bundles build. Not checked on phones.

### 13 Dec · one card at the top of an auction
- The separate status bar is gone: the status pill (Live, Paused but active, Paused, Finished, Starting soon) and Sound now sit in the auction's name card, which is at the very top above the tabs, on every tab, with the logo, name and "Organised by". Its numbers line and the tournament line show on Now only. Checked on web with a real auction (read-only).

### 13 Dec · big screen and the 15 minute rule
- A "Big screen" button sits next to Sound in the auction's top card (and in the actions row). It opens a sheet with two options: "Cast to a TV" opens the website's big screen page (tapturf.in/auction/<code>/screen) in the phone's browser, with steps for Screen Mirroring on iPhone or Chrome's Cast on Android; "Share the big screen link" shows the link with Copy and Share, so someone can open it on a laptop or smart TV. Expo Go has no casting module, so the app cannot cast directly.
- Any live auction with no update for 15 minutes now moves to Paused, paused or not. Its pill says "Quiet 15 min" if it was never paused. Under 15 minutes a paused auction stays under Active as "Paused but active".
- Checked on web with a real finished auction (read-only): the sheet shows both options and the right link; the Live tab shows Active and Paused groups. iOS and Android bundles build. Not checked on phones.

### 13 Dec · tag owners when creating an auction
- Each team on "New auction" now has "Tag the owner's TapTurf profile": search by name or @username (only people who let others find them show up, GET /api/players/search), pick one, and it shows as a chip with Remove. Picking fills the owner's name if it is empty. One profile can't be tagged on two teams. Each team also has "The owner also plays" (needs an owner's name or tag first).
- After the auction is created, the app saves each tag and "also plays" as its own change with the organiser's secret (ops team_tag and team_owner_plays, the same calls the website's desk makes); the server checks the secret and that the profile is public. Anything it refuses shows in a message after the desk opens.
- Checked on web with stand-ins only (no real auction created): the search, the chip, the duplicate block, the "needs a name" message, and the create sending team_tag for team 1 and team_owner_plays for team 2. iOS and Android bundles build. Not checked on phones.

### 13 Dec · clear warning for team names on New auction
- The faint grey line above "Create auction" is now a red box, "Can't create yet", that names the problem: "Team 1 and Team 3 have the same name, “Strikers”. Give each team its own name." or "Team 3 needs a name." Names are compared ignoring capitals and extra spaces, as the website does.
- The clashing teams' name boxes get a red border and a line under them ("Same name as Team 1..." / "Team 3 has this name too."). A fresh form shows no errors; empty names are flagged only once some team has a name.
- Checked on web (no writes). iOS and Android bundles build. Not checked on phones.

### 13 Dec · take an auction down, and "Your team" for tagged owners
- The desk (Run auction, "Teams & links" tab) now ends with a red "Take this auction down" card, as on the website's Settings. "Take it down" asks first, then sends op remove with the organiser's secret (the server checks it), forgets the desk on this phone and goes back to Auctions.
- A signed-in person tagged as a team's owner sees a "Your team · you are tagged as its owner" card right under the auction's name card: the team's mark, squad size and money left, "leading the bid now" when it is. With the team's bid link saved on this phone the button is "Bid for my team"; without it, "See my squad" and how to get the link. Which team is read from GET /api/me/home (the website's own read for the signed-in account).
- Not done, needs the website: giving a tagged owner their bid link automatically (the owner's link is a secret only the organiser holds today), and live notifications after the app is minimised. Both asked about.
- Checked on web with stand-ins (no real auction changed): the card shows for a tagged team; take down sends op=remove with the right secret, forgets the desk and lands on Auctions. iOS and Android bundles build. Not checked on phones.

### 13 Dec · why the app's Ask felt weaker than the website's, and fixes
Both call the same website AI (GET /api/ask), so the model and its prompt are the same. The difference was what the app sent and showed:
- Where you are: the website sends its city and, once known, your location with every question. The app sent the location only for the one question after "Use my location", and on the Turfs tab in "near you" mode it sent neither city nor location, so the AI had to guess or ask where. Now every question carries the Turfs tab's place (its city, or your location), and a location found in the chat is kept for the rest of it.
- City names: a turf page sent its city as a label ("Navi Mumbai"); the website expects an id ("navi-mumbai") and drops anything else. Now turned into the id.
- The website's line under an answer was missing: "7 matches, after widening price.", "Nothing matched that. Try fewer conditions.", "I couldn't find "X" in our listings." Now shown.
- Ask is now also on the Games tab ("find a game to join"), as the website's chat is on every page.
- Checked on web with a stand-in answer (no real question sent to the AI): the question went out with lat/lng from the phone's place; the line shows. iOS and Android bundles build. Not checked on phones; whether answers now feel as good as the website's needs your eye on real questions.

### 13 Dec · auction desk: teams, owner tags, player tags, Public/Private; register profile; full gap list
- Full website vs app comparison redone; the list is in docs/website-gaps.md (what is done, what is missing, sizes, build order, and what needs a website change).
- Desk, "Teams & links": each team has "Edit team, owner and tag" (name, short name, colour, owner's name, tag the owner's TapTurf profile, "The owner also plays", purse, remove the team) and there is "Add a team". Saved as the website's desk does: team_add / team_edit, then team_tag and team_owner_plays, each checked by the server with the organiser's secret. The owner line now shows the tag and "also plays".
- Desk, "Who can find it": Public (on the Auctions page) or Private (link only), POST /api/auction/[code]/listed.
- Desk, Players: "Tag their TapTurf profile" when adding a player (player_add username).
- Register: "Show my TapTurf profile and medals on my player card" for someone whose profile can be tagged (profile: true), as on the website.
- Checked on web with stand-ins only: team_edit, team_tag and team_owner_plays sent for an edit; the purse-too-low message; Public to Private; player_add with the username; register with profile: true. iOS and Android bundles build. Not checked on phones.

### 13 Dec · tag TapTurf players in the cricket scorer and sport scoreboards
- Cricket scorer: when picking who is on strike, the non-striker or the bowler, "Or tag a TapTurf player" searches profiles; picking one brings them in under their profile name with the tag (setBatter / setBowler with tag, the engine's own events, sent on the live link as before). Tagged players show @username in the batter list. Someone already tagged in the match can't be picked twice.
- Sport scoreboards: for singles in badminton, pickleball, tennis, table tennis and padel (where the website offers it), each side can be a tagged TapTurf player (setup.tags). Swap swaps the tags too.
- Checked on web with stand-ins: the stored event carries tag {u: rahul_k}; the board's setup carries both tags with doubles off. iOS and Android bundles build. Not checked on phones.

### 13 Dec · Home hides your own games; the toss looks like the website's
- Home, "Games you can join": games you host and games you are already in are left out (creator_id, game_participants; the open-games read now includes creator_id).
- Cricket toss rebuilt to match tapturf.in/tools/cricket-toss: the TapTurf coin (the website's own heads and tails pictures, copied into assets/images/toss), "Call it: heads or tails?" (and "Call it first" if you flip without calling), Heads / Tails, a dark "Flip coin", Match Mode (two team names and who calls, kept on this phone), "It's heads." with who won, Bat / Bowl and the decision line, Share result, New toss, and "Score this match live" (in Match Mode "Start scoring A vs B", which opens the scorer with both team names filled in). The flight: the coin turns end over end, rises and falls with a soft shadow, and lands on the result. Not ported: coin colour styles, coin sound, the shareable picture.
- Checked on web: own hosted game hidden, someone else's shown (stand-ins); toss nudge, flight, landed lines, Bat choice, Match Mode result and the scorer prefill. iOS and Android bundles build. Not checked on phones.

### 13 Dec · Take down is easier to find
- Run auction now has a Settings tab (Live, Players, Teams, Settings), as the website's desk does: "Who can find it" (Public / Private) and the red "Take this auction down". Both moved there from the bottom of the long Teams tab.
- The auction page shows "Run this auction" when the signed-in account started it (GET /api/me/home organiser), even if this phone has no organiser key yet (an auction made on the website or another phone). The desk then offers "Sign in and run it here" (claim), after which Settings and Take down are there.
- Checked on web with stand-ins: Settings tab shows both; take down sends op=remove; the Run button shows for the organiser's account with no key on the phone. iOS and Android bundles build. Not checked on phones.

### 13 Dec · "Run" in the auction's top card
- Finished auctions can be taken down: the server's remove has no finished check (only an auction already taken down is refused), and the app shows Take down in any state. What hid it was the "Run this auction" button at the very bottom of a finished auction's page, under results, reports and history. The organiser (this phone's key, or the account that started it) now has a "Run" button in the top card next to Big screen and Sound; it opens the desk, whose Settings tab has Take down.
- Checked on web with stand-ins on a finished auction: Run opens the desk, Settings shows Take down, remove is sent. iOS and Android bundles build. Not checked on phones.

### 13 Dec · Turfs nearby moved up on a turf's page
- The "Turfs nearby" row (turfs near this turf, from GET /api/turfs/near) moved from the very bottom of the page to right under the green "The owner is on TapTurf" banner, or that same spot on a turf with no banner (your choice when asked). It scrolls edge to edge as before.
- Checked on web with a real turf (read-only; the owner banner switched on in the test): banner, then Turfs nearby, then the rest. iOS and Android bundles build. Not checked on phones.

### 13 Dec · loading placeholders instead of a lone spinner
- Every loading spot (33 of them) showed one bouncing tennis ball on an empty screen. Now they show grey shapes of what is coming, pulsing gently (components/skeleton.tsx), shaped per screen: turf rows on Turfs and Trending, game cards on Games and My games, a turf page, an auction stage on auctions and live scores, a page for Me, Passport, profiles, tournaments, game pages and the owner's screens, and list cards elsewhere. Home shows placeholders for "Next 2 days" and "Games you can join" while they load. After 4 seconds: "Still loading… a slow connection can take a few seconds." No pulse when the phone asks for reduced motion.
- Checked on web with the network held back on purpose: Turfs, Games, a turf page and an auction page show their shapes; the slow line appears. iOS and Android bundles build. Not checked on phones.

### 13 Dec · first iOS build: waiting on Apple credentials
- Bundle ID was already in.tapturf.app (iOS and Android); unchanged.
- Added ios.infoPlist.ITSAppUsesNonExemptEncryption = false (the app uses only standard HTTPS), so TestFlight builds don't stop on the export-compliance question.
- EAS created the "production" channel for store builds; it now points at branch main, where the daily updates go, so TestFlight builds get them too. iOS buildNumber starts at 1 (kept on EAS, auto-increments).
- First build attempt stopped: no iOS distribution certificate or provisioning profile yet, and EAS can't create them without signing in to Apple (two-step code), which a cloud session can't do. Needs Abhishek: set up the credentials once from a computer, plus an App Store Connect API key on expo.dev for sending builds to TestFlight. Nothing reached TestFlight yet.

### 13 Dec · the three website changes (approved by name: "Go ahead with all")
Website (branch claude/owner-link-1797177597 on lonkarabhishek/turfer, not deployed yet: the site already had today's deploy; two database files to apply after tomorrow's deploy is READY):
1. Tagged owner gets their bid link: 20270105_auction_owner_link.sql (one read-only function, 39 database checks), GET /api/auction/<code>/my-team (signed-in, the server checks the tag), the website's bid page uses it; desk hint and privacy page updated.
2. Auction notifications: 20270106_auction_alerts.sql (follows table, throttle table, a trigger on the auction's events that writes ordinary notifications, so the push already live carries them to phones; 129 database checks), /api/auction/<code>/follow, Notify me on the watch page, Alerts open the auction, privacy page updated. Tagged owners: outbid (1 a minute) and won-a-player. Followers (Notify me, 12 hours): sales (1 every 2 minutes, the rest folded in), paused, back on, finished.
3. Tournament owner tags: settings.owners u, checked on every read by the live tags check (no database change); organiser's team sheet search; @username on the owners list; privacy page updated.
App (this build):
- The "Your team" card and the bid screen ask TapTurf for a tagged owner's bid link, keep it, and show "Bid for my team".
- Notify me (bell) in the auction's top card: on for 12 hours, turns the phone's notifications on, says what you'll get; hidden for a finished auction and until the website has it.
- Alerts in the inbox open their auction (or game); tapping an auction notification on the phone opens the auction.
- The app's own tournament screens show and edit owner tags once its tournament desk is built (next).
Checked on web with stand-ins only: the my-team link saved and "Bid for my team" shown; Notify me reads, turns on and explains; an auction alert opens the auction. Until the website deploy, the app hides Notify me and asks for no link (both answer "not there"). iOS and Android bundles build. Not checked on phones.

### 13 Dec · sign-in: Google diagnosed, Sign in with Apple built (off until ready)
- Google: the code works; Supabase's allowed return addresses don't include the app's (exp:// in Expo Go, tapturf:// in a build), so it never comes back. Steps for Abhishek in docs/sign-in.md (two entries in Supabase, Authentication, URL Configuration).
- Sign in with Apple built in the app (expo-apple-authentication, Supabase signInWithIdToken with a nonce, the name Apple gives kept on the first sign-in): iPhone sign-in prompts offer Apple or Google, the first screen shows Apple's button; app.json has usesAppleSignIn and the plugin for the TestFlight build. Switched off (APPLE_SIGN_IN_READY) until Supabase's Apple provider is on (Abhishek, docs/sign-in.md) and the website and database accept Apple sign-ins (they accept Google only today; proposal in docs/sign-in.md, needs his yes by name).
- A cancelled sign-in no longer shows "did not come back". iOS and Android bundles build. Not checked on phones (Apple's sheet can't run on web).

### 13 Dec · first iOS build sent to TestFlight
- EAS build e5f475bd (version 1.0.0, build number 2, production profile, channel production which follows branch main) FINISHED at 16:55 UTC; the submission to App Store Connect (app id 6846764214, with the EAS-held App Store Connect API key) FINISHED at 16:54 UTC with no error. Apple then processes it before it shows in TestFlight.
- Skipped: making a TestFlight tester group (this session can't reach Apple's API). Abhishek adds himself under Internal Testing.
- Includes Sign in with Apple (switched off) and push; Google sign-in needs the Supabase redirect URLs first (docs/sign-in.md).

### 13 Dec · Find a turf opens without the keyboard
- The Turfs tab's "Find a turf" opened the map screen with the search box focused, so the keyboard covered the map. It now opens on the map; the keyboard comes up only when you tap the search box. (The "Search turfs" button shown when nothing is close by still opens the keyboard, since it means typing.)
- Checked on web: /turf-search opens with nothing focused, /turf-search?focus=1 still focuses the box. iOS and Android bundles build.

### 13 Dec · new app icon
- The TapTurf logo icon Abhishek sent (white "Tap", green "Turf", green swoosh, dark green) is now the app icon. The black corners of the picture were left out: the logo was lifted off and put on a full-square dark green gradient, as iOS wants (iOS rounds the corners itself). Files: assets/images/icon.png (1024, iOS and the default), Android's adaptive icon as its background (the gradient) and foreground (the logo inside the safe zone, so round and squircle masks don't cut it), and the monochrome layer for Android's themed icons. app.json's iOS icon now points at icon.png (it was the Expo template's icon file).
- An icon changes only with a new build (not an update in Expo Go): a new iOS build was started for TestFlight.
- Splash screen too (Abhishek: "Yes"): the new logo, 240 wide, on the icon's dark green (#03200F), in place of the old logo on teal (assets/images/splash-icon.png, expo-splash-screen in app.json). Build 3 (icon only) was cancelled and build 4 started with both.

### 13 Dec · "Turfs nearby" on a turf's page, made sturdier
- Abhishek saw no nearby row on a turf's page. On web it showed on every real turf tried (7), and only 4 of 4,312 active turfs have no location, so the cause isn't certain. Made sturdier: it no longer waits for the turf's full details (it measures from the turf, else the card it was opened from, else its city's centre), a placeholder row shows while it loads so the section is visibly there, and the turf itself is left out by id or slug. Hidden only when nothing comes back.
- iOS and Android bundles build. Not checked on phones; asked which turf it was.

### 13 Dec · why the join request's push didn't arrive, and the fix
- Read from production (counts and statuses only, no tokens): one phone was ever registered for push, an iPhone, at 10:45 UTC; it was switched off at 16:55 UTC ("off": the app's sign-out step), so the game_request notification at 17:48 UTC was written (it is in the Alerts) but had no phone to go to. No push has been sent yet (expo_push_sends is empty). No Android phone has registered: Expo Go on Android can't get a push token, so Android pushes need our own Android build.
- The bug: signing out stopped the phone's pushes (right: the next person to sign in mustn't get them) but also forgot the person's choice, so signing back in left them off. Now signing out keeps the choice and signing in turns them back on by itself (resumePush, at start and on every sign-in). With no choice made yet on a phone, the app asks once after sign-in ("Turn on notifications?"). The Settings switch and an account waiting to be deleted still turn it off for good.
- iOS and Android bundles build. Not checked on phones: needs a real sign-in on the iPhone, then another join request to test.

### 13 Dec · lock-screen live card (iPhone), app part
- Abhishek: lock-screen live card for auctions, live scores and tournaments he was viewing or put away; iPhone first. Built the app part with expo-live-activity (docs/live-card.md): appears on leaving the screen or putting the app away while live, follows changes while TapTurf runs, ends with the event, opens the screen when tapped. Does nothing in Expo Go and on Android.
- Moving the card while the app is closed needs a website change (APNs live activity pushes) and a new Apple key in Vercel; written up in docs/live-card.md for his yes.
- Native check: expo prebuild adds the LiveActivity target (in.tapturf.app.LiveActivity). iOS, Android and web bundles build. Not checked on a phone: needs a new TestFlight build.
- Build for the live card: this session's environment now allows api.appstoreconnect.apple.com (Abhishek approved). EAS registered the extension's bundle id in.tapturf.app.LiveActivity, but won't make its provisioning profile without an interactive Apple sign-in. Needs Abhishek once, on his computer, in a checkout of this repo: npm install, then npx eas-cli@latest build --platform ios --profile production --auto-submit (sign in to Apple when asked); that sets up the profile and sends the build to TestFlight.

### 13 Dec · tapping a notification opens Requests and alerts
- Push works now: production shows 2 notifications sent to Abhishek's iPhone (18:00 and 18:02 UTC, 1 target each, 0 failed), after the sign-in fix.
- Tapping one opened the game's page (the notification carries only the game's link). Now a tap opens Requests and alerts (Requests when someone waits for an answer, else Alerts); auction alerts still open their auction. A tap that launches the app from closed works too (read once at start, remembered by the notification's id so it doesn't reopen on every launch).
- iOS and Android bundles build. Not checked on a phone.

### 13 Dec · iPhone widgets: My next game and Quick tools
- Built for tomorrow's build (docs/widgets.md): My next game (home small and medium, lock screen rectangular, inline, circular) fed by the app on every Home load through the App Group group.in.tapturf.app, and Quick tools (home medium: Toss, Score, Find turf, Games). One widget target (in.tapturf.app.widget) by @bacons/apple-targets, which also holds the live card's layout: expo-live-activity's own setup step was dropped because it clashed (the widget plugin took its target for its own and prebuild failed); its Info.plist keys are in app.json.
- Checked: expo prebuild succeeds with one extension target, the App Group on app and widget, colours and the card's image. iOS and Android bundles build. The Swift is unbuilt until tomorrow's EAS build (no Mac here).
- Tomorrow, once, by Abhishek on his computer: clone, npm install, npx eas-cli@latest build --platform ios --profile production --auto-submit (Apple sign-in), which registers the widget id and the App Group and sends build 5 to TestFlight.

### 13 Dec · iPhone's sign-in sheet says tapturf.in (after tomorrow's deploy)
- iPhone's "TapTurf Wants to Use ... to Sign In" names the first address the app opens, which was Supabase's (hwfsbpzercuoshodmnuf.supabase.co). The website branch now has GET /api/auth/app, which forwards only to this project's Google or Apple sign-in with a return address back into the app (tests in the website's account suite). The app opens it once the website has it (checked once per run: the page answers 400 "bad" with nothing to forward; today it is 404, so sign-in works as before), so the sheet will say tapturf.in.
- iOS and Android bundles build. Not checked on a phone.

### 14 Dec · website deployed early; database files applied; Apple sign-in switched on
- Abhishek asked to deploy now (not 10:40). Website main = claude/owner-link-1797177597 plus the website session's 3 waiting commits (claude/local-setup-67g3z1: "A Google sign-in ended from another device sends the person to log in again", no database change), merged together so both use today's one deploy. Before: test suites account 154, auction 84, tournament 280, my 68, push 39, consent 88, live 138, matches 40, profile 55, build 54, ui 16, seo 143, all passing; the PGlite checks owner link 39, alerts 129, apple 20, owner plays 52, owner tags 64; tsc clean. Deployment dpl_HJwkfXE8qS7YCJCXGPXw7aEhx8wG (7497aea) READY at 03:44 UTC.
- Then applied, one by one with /api/health between: 20270105_auction_owner_link, 20270106_auction_alerts, 20270107_apple_sign_in. Production fingerprints before matched the guards (push_url 7194c64e..., _caller_key 2ab91047...) and after are the new bodies (f589149b..., c0853fe3...).
- Smoke tests: /api/auction/<code>/my-team and /follow answer 401 login (the functions are there); /api/auth/app answers 400 bad, and forwards a Google sign-in link with a tapturf:// return (302).
- Supabase's Apple provider is on (its public settings say apple: true), so APPLE_SIGN_IN_READY is now true: iPhone sign-in offers Apple or Google; the first screen shows Apple's button. Not yet tried on a phone.

### 14 Dec · edit your profile and an auction's settings in the app
- Abhishek: "can we also edit names, etc etc which we currently ask user to do on website, on app itself". Every hand-off to tapturf.in was listed; the ones the website's routes already allow are now in the app, with no website or database change.
- Settings and profile, Edit profile (new screen): photo (choose one from the phone, cropped square and shrunk to 512 px JPEG, checked by TapTurf before it shows; use my Google photo; remove), name, username with the live "Available" check and the website's rules and refusals, "Let others find and tag me", and the email switches (join requests, game changes, reminders; the two turf ones for owners). The email address itself is never shown. Through PATCH /api/account/me, /api/account/username, /api/account/photo and /api/account/emails as the signed-in person; the server checks everything again.
- Auction desk, Settings: name, starting purse (and "give every team this purse"), base price, suggested bid steps, squad sizes, both clocks, auto close, how bids arrive, next player, registration open or closed, saved whole with the website's settings op. The day, linked tournament and logo still go to tapturf.in.
- The medal sheet's "pick a username on tapturf.in" and the welcome note now point to Edit profile.
- Still on tapturf.in (needs a website change or Firebase phone OTP in the app): adding a phone number, WhatsApp sharing, an auction's logo and day, tournament management, claiming another turf.
- Web test with stand-ins (no real tapturf.in writes): taken, bad and free usernames, save, switch, email switch, Google photo, remove photo, auction settings refusing a 0 base price then saving with the day and tournament kept. iOS and Android bundles build. Not checked on a phone.

### 14 Dec · new sign-in screen, and signing out goes back to it
- Abhishek: "once logged out, take the user to login page" and "make the log in sexier". The sign-in screen is now a night turf: dark pine with mowed stripes, the halfway line and a softly glowing centre circle, the logo, "YOUR GAME STARTS HERE" over a line that turns (find a turf, join a game, score it, run an auction), then Continue with Apple (white, iPhone) and Continue with Google, Skip for now, Terms and Privacy. Motion stops with Reduce Motion. Sign-in itself is unchanged.
- Signing out (from Settings, the live panel or Me) now closes the open screens and shows the sign-in screen. Asking to delete the account first says when it will be erased, then signs out.
- Also fixed: the last commit had run prettier without the project's flags; the files are back in the project's style.
- Web check with stand-ins: the screen, Skip, and sign out bringing it back. iOS and Android bundles build. Not checked on a phone.

### 14 Dec · block and report a player (works once the website update is deployed)
- Abhishek said yes to adding a way to block another player before the App Store review (Apple asks for it where players can reach each other).
- App: "Block or report" on a player's profile and on each join request waiting for you. Block asks once; Report picks a reason (abusive, spam, fake, unsafe, something else), takes an optional note and blocks too unless switched off. Settings has Blocked players, with Unblock. Games hosted by someone you block, and their join requests, are left out of the app's lists. A refused request says "You can't ask to join this game."
- Website branch claude/user-blocks (pushed, not merged, not deployed): database file 20270112_user_blocks.sql (NOT applied), routes /api/account/blocks and /api/account/report, a check before a join request, a privacy page section. The database enforces a block both ways: no join request (a trigger) and no tag (the tagging function made again with one line, guarded by its production fingerprint). Reports go to the site owner's own accounts as an in-app notice. Checks: database 44, account 156, consent 88, tournament 280, games 119 all pass.
- Until the website is deployed and the file applied, the app says "Blocking and reporting arrive with the next TapTurf website update" and hides nothing.
- Web test with stand-ins: the request's Block or report, a report with block, the request gone, the Blocked players list and Unblock. iOS and Android bundles build. Not checked on a phone.

### 14 Dec · App Store drafts
- docs/app-store-listing.md: name, subtitle, promotional text, description, keywords, App Privacy answers (each with why, and [Check] where only Abhishek can confirm), age rating, review notes for Apple. docs/screenshots: 5 drafts from the web build (sign-in, Home, Tools, Toss, Games); iPhone screenshots from build 8 are better.
- Wording: Home's sign-in card and two hints said "the same Google account"; with Apple sign-in on, they now say "Sign in" and "the same account".

### 14 Dec · build 9; the sign-in screen again, after Abhishek's reference
- Build 1.0.0 (9) made in the cloud (no Mac needed: EAS had the app, widget and App Group signing from build 8) and sent to TestFlight automatically. It carries everything up to "14 Dec · sign-in wording"; later changes reach it as updates.
- Abhishek: "I dont like the app screen still tho / Very bad rn bro / Something like this can we? / Dont copy the color, use our app colors / Sign-in screen only", with a fitness app concept. Redone in that layout and TapTurf's colours (pine, oatmeal, cream, lilac): a full-bleed picture of a turf at night under floodlights (stumps struck, a bail flying, a white ball with a lilac trail; drawn in the app, so no photo rights needed) fading into pine; "TapTurf" in white at the top left; a frosted sheet (layered colour, no blur module, so no new build) with "Your turf. Your game.", one line, Continue with Apple (iPhone), a Google pill with a round arrow, Skip for now, Terms and Privacy. Sign-in itself unchanged.
- Web check at 390 and 375 px. iOS and Android bundles build. Not checked on a phone.

### 14 Dec · the tab bar stays
- Abhishek: "the liquid glass nav bar which gets hidden, no need to hide it". The iPhone's glass tab bar no longer shrinks when a page scrolls down (minimizeBehavior "never"); it is the same JavaScript setting, so it reaches build 9 as an update. iOS and Android bundles build. Not checked on a phone.

### 14 Dec · sign-in screen as Abhishek's mock-up
- Abhishek: "Can you make the login screen like this instead pls", with a mock-up. Rebuilt top to bottom as it: forest green and cream; "TapTurf" and "Explore" at the top; a rounded picture card of a floodlit five-a-side turf at night with net fencing, lines and both goals (components/login-turf.tsx, drawn in the app, because the mock-up's photo is labelled with another company's name); "BUILT FOR THE LOVE OF PLAY"; "Life's better on the turf."; "Find your game. Meet your people. Make every match count."; Continue with Apple (iPhone, Apple's own button); Continue with Google with Google's G (outlined on iPhone, cream where it is the only button); "Explore as a guest"; the Terms and Privacy Policy line. Sign-in itself unchanged. The picture card shrinks on small phones and the screen scrolls if it must.
- Web check at 390 and 375 px. iOS and Android bundles build. Not checked on a phone.

### 14 Dec · product audit, batch 1
- A reviewer's full audit brief, relayed with Abhishek's Allow. docs/mobile-product-audit.md lists every feature with status, priority, files, tests and honest evidence words; it is updated after each batch.
- Batch 1 (P0, app only): a crash screen (root ErrorBoundary: Try again, Go to Home); "Block or report <host>" on a game page; website game links (/game/<words>-<code>) now open the right game in the app (id-range read, checked once read-only against production).
- Web run with stand-ins. iOS and Android bundles build. Not checked on a phone.
- Batch 2: the Me tab shows how many alerts are unread plus requests waiting for an answer (lib/unread.ts). Proposals for universal links, waitlist, looking to play, Founding Player and Wrapped are in the audit doc for Abhishek's yes. Web run; iOS and Android bundles build.
- Batch 3: Abhishek holds the App Store submission until P0 to P2 are done, wants the first experience excellent, and says recurring games, availability and notifications already exist on the website (reuse them). Host a game now has Repeat (weekly on chosen days, every 1 to 4 weeks, monthly; keeps going or 4, 8, 12 games), sent to the website's POST /api/game-series with the website's own repeat rules copied into src/shared/games/repeat.ts. Web run with a stand-in; iOS and Android bundles build.
- Batch 4: My games shows running repeats with Next game and Stop; a past hosted game has Host again (form filled in). Web run; iOS and Android bundles build.
- Universal links (Abhishek: yes): the website file is on claude/user-blocks for tomorrow's deploy; app.json has associatedDomains (build 10); /turf/<slug> links open the right turf (real read-only check). iOS and Android bundles build.
- Waitlist (Abhishek: yes): website file and routes on claude/user-blocks (not applied, 31 database checks, games 120); app shows Join the waitlist, place and Leave on a full game; a full game no longer says Joining is closed. Web run; iOS and Android bundles build.
- Widgets (Abhishek: add the reviewer's widgets): 9 new widgets and 2 new lock-screen live cards (docs/widgets.md); app side published as an update; the Swift needs build 10. iOS and Android bundles build; web smoke run.
- Abhishek: "Instead of one line per player, give a nice add player ability with tagging ability here? For any scoring". The cricket scorer's setup now has a Players box per team (components/roster-field.tsx): add a name, or tag a TapTurf player; rows in batting order with up, down and remove; at most Players a side. They go into the match as added players in that order, tags kept (checked against the scoring engine). The team generator keeps its paste box: a list pasted from WhatsApp is its point, and it has no tags. The other scoreboards take no player names. Web run; iOS and Android bundles build.
- Weather on Home (Abhishek): built (lib/weather.ts, components/weather-layer.tsx) with MET Norway's free forecast (Open-Meteo's free tier is non-commercial only), only when location is already allowed, rounded to about 1 km, kept 30 minutes. Switched off (WEATHER_ON false) until the privacy page line on claude/user-blocks is live after the 15 Dec deploy.
- Build 10 failed on signing: its provisioning profile lacks Associated Domains (universal links). Rebuilt as build 11 without associatedDomains; universal links come back once Associated Domains is on for the App ID.
- Weather now goes through tapturf.in's /api/weather (MET Norway's terms ask apps to use a caching server); credit shown in Settings once on. Still off until after the 15 Dec deploy.
- Abhishek (screenshot): the Me tab showed a red "0". The tab library sends the badge's number even when hidden is set, so a 0 was drawn; now the badge is left out at 0. iOS and Android bundles build.

### 14 Dec 2026, second website deploy and weather on

- Website: claude/user-blocks went to main (fcdaa27), production deploy READY. Checked on the deploy: the Apple app link file, /api/weather (answers clearsky_day for Nashik), /api/account/blocks and /api/games/<id>/waitlist (both 401 sign_in when signed out).
- Database: 20270112_user_blocks.sql applied (private.game_tags_add md5 was 994da5fd... before, 04742bcf... after, as the file expects; 8 functions and the request trigger are there) and then 20270113_game_waitlist.sql (6 functions, 2 triggers).
- App: WEATHER_ON is now true (the privacy page's #weather line is live). Build string "14 Dec · weather, block, waitlist live".
- Not device tested: blocking, reporting and the waitlist against the live server; weather on a real phone.

### 14 Dec 2026, P1/P2 batch ("Start P1/P2 now")

- First run: Home's Get started card (three real steps, ticked when they happen). What's New sheet after updates. Help and feedback form (opens the email app; an in-app send needs a website route and his yes).
- Dark mode and contrast: measured every theme colour pair; new `link` and `warning` tokens; dark primary, light danger and secondary text changed; fixed red error lines and LIVE pills.
- Accessibility: headings for VoiceOver and TalkBack, text size caps by size (2x, 1.5x, 1.25x).
- Live score: sends unsent edits as soon as the app is back in front.
- Checks: tsc, eslint (0 errors, 2 warnings as before), iOS and Android bundles, web run in light and dark. Not device tested.
- Left out on purpose: Looking to play (waiting for his answer).

### 14 Dec 2026, auction desk like the website's (his asks, relayed with his words)

- Organiser's desk: "ORGANISER'S DESK" header, an updates pill, Watch page and Big screen buttons, tabs Live, Players, Teams, Settings, Share.
- Live tab before the start: "Before you start" checklist (teams, players, registrations waiting, auction day, registration link, owners' links, big screen), the dark note and Start the auction, as on tapturf.in.
- Share tab: Public or Private, then Watch page, Big screen and Player registration cards, each with the address, Open, Copy link, Share and a QR code (react-native-qrcode-svg, JS only). The registration card shows open or closed, "N waiting for your yes" and his warning: "Share it responsibly: anyone who has the link can apply." Team owners' links point to Teams.
- The auction's own page has "Send registration link" for the organiser (opens the desk on Share). Approving and saying no to registrations was already on Players, one by one or all at once.
- Lock-screen live card: no logo picture; the line under the title starts with "TapTurf · ". Applies to every live card (score, umpire, auction, next game).
- Checks: tsc, eslint (0 errors, 2 warnings as before), iOS and Android bundles, web run with a stand-in auction (approve sent for both waiting). Not device tested.

### 14 Dec 2026, website parity: first fixes and Ready to Play

- Compared the app against the website's feature inventory (docs/parity/). Fixed: auction registration from the app (the website takes registrations only from its own pages; the app now says it is tapturf.in), tool medals (tool uses logged while signed in), a "book" line on the turf page, and sign-out no longer signs the account out everywhere.
- Ready to Play on the Games tab (the website's own feature, which is his "looking to play"): the real counts, "I'm ready to play", the sheet (city, up to 3 sports, days, times of day, up to 3 localities, the website's privacy line), "You're ready to play" with Change and Turn off. Rules and words copied from the website (src/shared/ready).
- Next: host invites on the game page (Fill your open spots, Invite, the invited player's I'm in or Can't make it), invite alerts, regulars.
- Checks: tsc, eslint, iOS and Android bundles, web run with stand-ins. Not device tested.
- Host invites on the game page: "Fill your N open spots" (Find players reads the lists only when tapped; ready players by first name and timings, players from earlier games; Invite; the website's refusal lines; who was invited and their answer). The invited player sees "You're invited" with I'm in and Can't make it.
- Alerts: tapping one marks it read, and every type opens its page as the website's notificationLink does (game, auction, auction desk, tournament, live score, Passport, stats, profile, a booking's Me tab).
- Not yet: regulars of a repeat, answer buttons on the alert rows themselves.
- Home: "Pick up where you left off", the one live score, tournament or auction viewed last (kept on the phone, 3 days), above Next 2 days.
- App turf views and Call / WhatsApp taps now count, through the same public database functions the website's browser calls (log_turf_view, log_turf_contact_click; checked read-only that both exist and take the public key). His yes, 14 Dec.
- Tournament trophies on profiles: not built. Awards are typed names, not accounts, and the website has no such read; proposal sent.
- App requests now count on the website's own-page routes without a website change: the app says it is tapturf.in (Origin) on slot asks (/api/slot-ask, from the Ask for a slot sheet) and on live score and tournament views (/api/live|tournament/<code>/views; unique once per phone per link). Map views and "Did you get a slot?" are not in the app yet.
- Turf page: "Turfs nearby" moved from under the owner card to the bottom of the page, under Host a game here (his ask). Same list as before.

### 14 Dec 2026, phone sign-in ("Yes, all three")

- Phone (OTP) sign-in as the website does it: Firebase Phone Auth on the website's Firebase project, Google's reCAPTCHA in a small in-app page (src/components/recaptcha-sheet.tsx), then POST /api/account/me with the Firebase token, so a number used on tapturf.in opens the same account. New numbers are asked for a name. "Continue with phone number" on the sign-in screen and in every Sign in prompt.
- One sign-in model for the whole app: src/lib/auth.ts currentAuth() (Supabase session, else the phone sign-in and the account the website gave it), useSession() and onAuthChange() cover both; every place that read the Supabase session directly now asks currentAuth().
- After a Google or Apple sign-in, asked once to add a phone number (OTP on a throwaway Firebase instance, POST /api/account/phone, the website's route); "No thanks" shows "Complete your profile" on Home (hide for a week). Settings shows the phone number (only to its owner) and the email, with Add phone number.
- Email for phone accounts: the ask waits for the app's add-Google route on the website (task on a branch, for his review); until then nothing is offered that cannot be finished.
- Checks: tsc, eslint, iOS (Firebase's React Native build is in the bundle), Android, web run of the sheet and Settings. NOT tested: a real OTP (needs a real number and Google's check on a phone). Risks: [Unverified] the Firebase web key may be restricted to tapturf.in, which would refuse the app; Firebase may need its reCAPTCHA settings to allow the page's origin (tapturf.firebaseapp.com, an authorised domain by default).
- Me tab, signed out: Continue with Apple (iPhone), Continue with Google, Continue with phone number; "Phone sign-in comes later" is gone. Other "Continue with Google" buttons now say "Sign in" (they offer all three).
- Calling or WhatsApping a turf takes a sign-in (his rule, 14 Dec; the website does the same): the turf page's Call, a game's "Call turf", and the Ask for a slot sheet's WhatsApp buttons ask to sign in first.
- Me tab sign-in card: Apple, Google and phone stacked full width (they were in one row, so Apple pushed the others off the screen).

### 15 Dec 2026, scoring a tournament's matches in the app ("Yes, build it")

- On a tournament this phone runs (organiser, manager or scorer: the tournament's secret on the phone): an "Up next" desk at the top with Score live, and Score live on every match that can be started (both teams known, no result, no scorecard yet). The website's own rules (src/shared/tournament/scoring.ts, copied).
- Score live opens the Live Cricket Scorer with the two teams and the tournament's overs filled in and a line saying which match it is. Starting the match turns its live link on by itself (signed in), and once the link has a code the match is linked to the tournament (PATCH op live_link with the secret, the playoff's teams pinned where they came from the table). The website then shows the score on the tournament page and copies the result onto the match when the scorecard finishes.
- If the phone already holds another match, it asks first; the old match stops here and its live link keeps its last score (never deleted).
- Checked in a browser with a stand-in tournament: the desk, the filled-in scorer, the live link and the link request (live_link, id 6, the link's code). Not tested on a phone or against the real tournament.
- Not yet in the app (still on tapturf.in): typing a result by hand, "Start again with a new scorecard", putting an existing scorecard on a match, Toss from a match, editing or moving matches, settings, helpers, awards.
- Auction desk: "Who raised?" grid above Record a bid: one big tile per team (colour, purse left, the next bid); one tap records that team's bid at the next step. Leading team and teams that can't bid are greyed with the reason. Web run with a stand-in: the tap sent bid team=2 at the next amount.
- Tournament page, for whoever runs it on this phone: "More" on every match opens its sheet (the website's MatchActionsSheet): Score live, Enter / Edit / Correct the result by hand (runs, wickets, overs and all out per team, batted first, From the scores / a team won / Tie / No result; filled in from the live scorecard when there is one), Clear the result or Use the live scorecard's result, Take the scorecard off this match (asks first), and Play this next / Move up / Move down (not for a scorer). The "Manage on tapturf.in" button is gone. Web run with a stand-in: result and fixture_order sent as the website sends them.
- Still to bring over (his ask: everything the website has): Toss from a match, Start again with a new scorecard, use an existing scorecard, add and edit matches (teams, day, time), settings, team names, helpers, awards, logo, public or private, take down.
- Tournament: "Manage the tournament" sheet (organiser and managers): name, overs, points for a win / tie / no result, first and last day, public or private, team names and codes, add a match (any two teams, at the end), and take it down (organiser only, asks first). A match's More now also has "Day and time" (14 day chips and a 24-hour time). Web run with a stand-in: settings, team, fixture_add and fixture_edit sent as the website sends them.
- Home's resume cards drop what was removed (his ask, 15 Dec): deleting a live scorecard hides its scorer match from "Resume scoring" and clears it from "Pick up where you left off"; taking a tournament or auction down clears it too; and Home checks the remembered live score, tournament or auction with TapTurf each time and drops it once it is gone (deleted, turned off, taken down, or no longer found). Web run: an auction the server says is gone is dropped; one still there stays.
- Auction desk, Settings tab: a Tournament card. Not linked: "Start a tournament with these teams" (opens Host a tournament with the auction's name and teams filled in, 2 teams a series, 3 a tri-series, more a league with playoffs; once created, the auction is linked to it) and "Link one you run" (this phone's tournaments) or "Or its code". Linked: Open the tournament and Unlink. All through the auction's own op link; no website change. Web run: link sent with the code, the form opens filled from the auction.
- Weather taken out of the app (his ask, 15 Dec: "remove the weather thing, dont like it"): no sun, cloud or rain on Home, no location read or request for it, no credit in Settings, no What's New line. src/lib/weather.ts and src/components/weather-layer.tsx deleted. The website's /api/weather route and its privacy page's weather paragraph are unchanged (website change needs his word).
- Resume scoring on Home (his report: a match he took down long ago still showed): Home now asks TapTurf about the match's live scorecard and drops the card when it was deleted or turned off anywhere; and the card has "Remove from Home" for a match the phone can't tell about (one whose scorecard was deleted before this, when the phone forgot which link it had). The match itself stays in the scorer. Web run: shown, removed, still gone after a reload.
- Link another account (his ask, 15 Dec: "If they have a number and email and they confirm both from Settings then link those accounts", and his yes to the plan). Settings has "Link another account" only when the website says this account may (GET /api/account/merge/preview { open }); until the website deploy, the migration and his word to open it, only the site owner's own accounts see it. The screen: 1. confirm this account again (OTP, or Google or Apple), 2. sign in to the other one, both on throwaway sign-ins so this phone's own sign-in never changes; then both accounts side by side, which one stays (the older), pick whose name, photo and username, a tick, Link. Website branch claude/account-link (not deployed, migration 20270114_account_merge.sql not applied, 45 test-database checks pass). Web run: the row is hidden before the website has it and when not open, shown when open; step 1 and 2 render; no merge call is made. Not tested: a real OTP, Google or Apple proof, the preview and the merge itself (need the website deploy and the migration).
- Live notifications off (his words, 15 Dec: "lets just not give live notifications, I'll tell you when to enable"): the iPhone lock-screen live card (Live Activity and Dynamic Island) for auctions, live scores and tournament matches is not started or moved on any more; one switch, LIVE_CARD_ON in src/lib/liveCard.ts, brings it back. Push notifications (join requests, replies, game changes, auction alerts) are unchanged. A card already on a lock screen goes when its 4 hours are up.
- Turf requests on the Me tab grouped by state (his ask: "clubbed into expired, sent, etc"): Waiting, Confirmed, Expired, Declined, Cancelled, each with its count; Waiting and Confirmed open, the finished ones folded (Show/Hide). Web run with 6 stand-in requests: every group and count right, the folded ones hidden.
- Text size and font in Settings (his ask: "a setting for font size and font type, not many, 3-4 options"): Text size Small, Standard, Large, Largest (0.9x to 1.25x; big display text of 28 pt and up grows half as much); Font Standard, Rounded (iPhone only: Android has no rounded system font), Serif, Mono, all the phone's own. Every Text in the app now comes from src/components/app-text.tsx (33 files switched), plus the screen header's title. Not covered: the tab bar's labels and what is typed in boxes. Web run at Largest + Serif: Settings, Me, the cricket scorer and the auction desk, no screen wider than the phone, no errors; the phone's own fonts can only be seen on a phone.
- Sign-in screen: "Continue with Google" now goes straight into Google sign-in (his report: it opened a second "Sign in to TapTurf" chooser with Apple, Google and phone again). Apple and phone already went straight in.
- Me tab, phone sign-ins (his report: a new number showed "Turf tools could not confirm this sign-in ... sign in with Google again"): the turf owner calls now send a phone sign-in's Firebase token as p_token, as the website does, so the database knows who is asking; Google and Apple sign-ins send nothing, as before. The warning, if it ever shows, no longer mentions Google. No website or database change.
- Welcome (his ask: "a nice welcome animation ... show gratitude that the user is here", for everyone on their first sign-in in the app, from tapturf.in too): once per account on this phone, a full-screen moment in the sign-in screen's colours: the floodlit turf comes up, a ball drops in and settles, then "Hey Asha, we're glad you're here." and "Thank you for joining ...", one button, "Let's play". Skip from the first frame; Reduce Motion shows it all at once. The notifications and add-number questions after a sign-in now wait until it is over. src/components/welcome.tsx, src/lib/welcome.ts.
- Get started is per account now and for every account's first time in the app (it used to be per phone, and hidden from regular players): Add a photo of you ("Players feel easier joining a game when they can see who's coming.", signed in only), Join or host a game, Find a turf near you, Try a free tool (any tool now counts). Already done on tapturf.in is ticked: a photo on the account, a game played, joined or hosted. Closing it is per account.
- Pick up where you left off is per account (his report: a brand-new account showed the other account's auction): each one is kept with the account that viewed it and shown only to that account.
- Web run: welcome with the name, Skip closes it, not again after a reload; a second account on the same phone gets its own welcome and its photo pre-ticked (1 of 4); another account's live item not shown; no errors. Not seen on a phone: the animation's timing and the bounce.
- Me tab, Matches: Tournaments grouped (Live now, In progress, Not started open; Finished folded) and Auctions grouped (Live now, Paused, Not started open; Finished folded), each with its count; Turfs you contacted folds (closed at first, with its count). One Fold component in src/components/me-parts.tsx.
- Bid screen "Your squad" (his screenshot: names nearly invisible, pale prices, the team name on every row): redrawn in the app's own colours, so it reads on light and dark: the team's colour dot, "12 of 12", Spent and Left, then each player with photo, name, role and set, and the price, or "Pre-selected" for a pre-selected player at no price. Player photos everywhere in auctions now keep their initial underneath, so a photo that fails to load leaves no empty hole. Web run in light and dark: readable, no errors.
- Toss sound (his ask: "toss, why doesnt it has sound"): a flick as the coin goes up and a clink as it lands (made by scripts/make-toss-sounds.py, no recording), with a Sound on/off button on the toss screen, on by default and kept on the phone. Unlike the auction's opt-in sounds (which play even with the iPhone's silent switch on), the toss follows the silent switch: with silent on, it is quiet. The app's audio mode is now set per sound (audioMode in src/lib/auctionSound.ts) so neither changes the other.
- Start another auction with these players (his ask): the desk's Settings tab has "Start another with these players", which opens New auction filled from this one: name with the next number, teams with colours and owner names, purse, squad sizes, base price, bid steps, timers, how bids come in, auto sell and next, registration. Once created, its players are added through players_add (100 at a time), all unsold; sales, prices, pre-selections, photos, owner profile tags and the auction day do not come across; the first auction is not changed. Web run: 8 of 8 teams, same purse and steps, 90 of 90 players sent.
- Sign-in screen, three looks to pick from (his ask: "redesign the home login screen again, I'm not getting the wow factor"), with a "Look 1 2 3" switcher at the top until he picks one (kept on the phone): 1 Night match (the floodlit turf full screen, beams sweeping, a ball rolling to the centre spot, a huge TapTurf wordmark, "Lights on. Game on."), 2 Pulse (forest to pine, "Play. Score. Bid." landing one word at a time, a card cycling through five things you can do here, no made-up scores or names), 3 Calm (cream, the turf picture with room and a soft shadow, "Your game, well played.", frosted glass buttons). All three: Apple (iPhone), Google and phone straight in, Explore as a guest, the terms; still with Reduce Motion. src/components/login-looks.tsx. Web run: all three, the switcher, no errors, no sideways scroll.
- Sign-in look 4, Real turfs (his ask: real turf photos owners uploaded, a slow crossfade of a few of the best, each credited with the turf's name and area): of the 8 turfs with owner photos, 16 looked at by eye; only one is a night shot (Popz turf under floodlights). Three used: Popz turf (Malaipatti, Tiruchirappalli; night), Arena Seven (Pitthuwala, Dehradun; stumps on the pitch), Crease 11 Cricket Turf and Arena (Gangur, Vijayawada). Left out: photos with people up close, a collage, a trophy, a dark crowd shot, and a wide one that looks soft cropped to a phone. Loaded from TapTurf's storage (not bundled); 5 s each with a slow zoom, the credit fades with the photo. Terms: tapturf.in's terms let TapTurf show a posted photo "on TapTurf" and say venue photos belong to the venues; owners are told their photos "show on your page". For his own test until he decides (asking the three owners, or a terms change, which needs his word).
- Sign-in screen: his pick, Look 1 Night match ("look 1 easily"), is now the only one; the switcher and looks 2, 3 and 4 (with the owners' photos) are gone, so no owner photo is used. His changes: the TapTurf wordmark bigger (76 pt from 64), the lighting more cinematic (each floodlight a real cone from its lamp, a warm core inside a faint haze fading with distance, a soft flare at each lamp that brightens as its beam swings in, the night closing in at the top and sides), "Lights on. Game on." kept. src/components/login-night.tsx. Web run: one screen, no errors, no sideways scroll.
- Auction owner notifications (his "Yes to all 3", database only, 20270116_auction_owner_alerts.sql applied): no "You were outbid"; new "<auction> has started" to tagged owners and followers; paused and back on to tagged owners too. The app needed nothing: those alerts open the auction already.
- Auctions paused for a long time (website deploy 740df13 READY, then 20270117_auction_pause_watch.sql applied): the desk shows a note on a paused auction (quiet: when the reminder would come; after the warning: "This auction will be marked finished" with the date), with Resume and Keep paused (the 24 hours start again). The two new organiser notifications open the desk. Web run with a stand-in: warned banner, Keep paused, quiet banner after. At the time of applying, 21 auctions were paused for over a day (16 for over two): their organisers get the warning at the first hourly run, and each is marked finished only 24 hours after its warning.
- Add Google or Apple to a phone account (website route /api/account/link/google/app): Settings' Email row on a phone account is "Add Google or Apple"; the one-time ask after a phone sign-in now offers it; Complete your profile on Home has the row. Google or Apple signs in on a throwaway session, so the phone stays signed in with its number; if the phone sign-in is not fresh, an OTP to the same number confirms it first. A Google account that has a TapTurf account of its own is refused with a pointer to Link another account.
- First time in the app, per account (his asks: welcome back for people from tapturf.in, a shareable story card, no founder note; "show them around, can be skippable ... not too long"): the welcome; for an account made over a day before its first time in the app it is "Welcome back, Rohan." with "You've been with us since October 2026: 12 games and 34 Turfers. Thank you for being here from the start." (real numbers, a 0 left out) and "Share my TapTurf story"; then a five-stop tour (Home, Games, Tools, Turfs, Me), one sentence each, Skip on every stop, Back and Next, an arrow at the tab on a phone. One at a time; the questions after a sign-in wait for all of it. An account that already saw today's welcome gets just the tour. Story card (src/components/story-card.tsx): a picture with the name, since when, games, Turfers, medals and tapturf.in/u/<username>, shared through the phone's share sheet; also in Settings, "Share your TapTurf story". Web run: welcome back with the numbers, the card, all five stops, nothing again after a reload, no errors. The Early Turfer badge is planned, not built (it needs his yes on the date and a website change).
- Adding a number that already has an account (his report: a friend signed in with Apple on TestFlight, was asked for his number, verified it, and was told it is already linked): the sheet now asks "+91 ... already has a TapTurf account. Is it yours, the one you signed up with on tapturf.in?" Yes takes the OTP just entered to Link another account, so the number needs no second OTP: if this phone's Apple or Google sign-in is fresh the side-by-side comes straight up, else it asks for that sign-in once; then the usual picks and Link (the older account, the tapturf.in one, stays; the new Apple account's few things move into it and Apple then opens it). No: "Then this number can't be added here: it opens someone else's account." The server still decides: while linking is open only to testers and the site owner, anyone else gets "isn't open to everyone yet".
- 15 Dec: first start holds the splash up to 6 s to fetch and apply the latest update, so a fresh install never shows old screens; link-account lint fix.
- 15 Dec: sign-in screen fun: a finger in the floodlights casts a shadow from each lamp; tap the ball to bounce it and keep it up (count shows from 2). Also restored the project prettier style on _layout and link-account after a default-style run in 3374ada.
- 15 Dec: finger shadows tied to the beams: a lamp's shadow and glow show only while its sweeping beam crosses the finger (full near the beam's middle, gone past its edge), fading as it moves off.
- 15 Dec: sign-in screen at every cold start when signed out (guests too; guest link kept; first-start update check still first start only); tennis ball rolls on with its momentum and slows with grass friction; white ball removed from the sign-in picture (kept on welcome and story card).
- 15 Dec: 'Yours' inside tools, as Player auctions has: Your tournaments on Host a tournament; Your scores (matches you score, live open, finished folded) in the cricket scorer and the scoreboards, from GET /api/me/home (signed in only). Tournament groups moved to components/yours-box for Me and the tool.
- 15 Dec: each of your tournaments (Host a tournament and Me, Activity) shows who created it and its newest update with when, from the tournament's own GET (host, activity log, shared activityLines).
- 15 Dec: toss sounds re-rendered from the website's own recipe (components/tools/tossSound.ts: flick click 5200 Hz; landing tings at 0, 0.2, 0.32 s), checked against Chromium's Web Audio render (RMS within 0.3%); landing sound now plays at first touchdown.
- 15 Dec: global search (search icon top right on Home, Games, Tools, Me; /search): tools (local list), people (GET /api/players/search, signed in, findable people only), turfs (website's turf search), upcoming open games and listed auctions (read once, matched on the phone). No website or DB change.
- 15 Dec: sign-in fixes from his phone: beams no longer jump at each sweep (the loop reset the value to its made-with midpoint; now starts at 0, resetBeforeIteration false; web check: biggest step 0.5 deg vs 8); the ball no longer spins on its own (TennisBall spin prop), it turns only as it rolls.
- 15 Dec: match invites: production check (counts only) found 16 invites in 30 days to 11 people, none with phone notifications on, so no push could go; the push path works (12 of 12 app pushes this week delivered). App: a tapped invite push opens its game (screenFor by url + the website's title); after saving Ready to play, asks once per 14 days to turn notifications on; Requests and alerts shows a Turn on line while they are off. No website or DB change.
- 15 Dec: Google sign-in on Android: straight to Supabase (no tapturf.in start hop, which is for the iPhone sheet's label), Custom Tabs warmed up while the sign-in screen is open, the iPhone's site check done when the screen opens, and the account call after the return waited for 2.5 s at most (it carries on in the background).
- 15 Dec: Android tab bar always shows names (labelVisibilityMode labeled); Turfs tab icon a court (sf sportscourt, md stadium) not a map pin; the app's turf icon redrawn as a pitch (venue shape), old building kept as roof for the covered chip; Find a turf and the get-started step use it.
- 15 Dec: store prep A, B, C on his word: App Privacy answers (phone number collected, processors listed incl. Firebase), review notes rewritten (Explore as a guest, Live in Tools, search, no live card), Android notes (Play Console exists, made 13 Dec), screenshot drafts redone (8, 1290x2796, real public data read-only). Fix found on the way: a turf's hours now list Monday to Sunday (they came in the data's order).
- 15 Dec: on his 'Do all three': after Explore as a guest, the sign-in screen is skipped at fresh opens for 7 days (a sign-in forgets it); review notes say zero tolerance, report from profile, request or game page, acted on within 24 hours. Website (same evening): terms zero-tolerance line, admin Reported players fold.
- 15 Dec: Live and Auctions: a resumed auction showed as paused for up to ~90 s (the shared list is kept 30 s and served 60 s more while refetched). The 8 auctions the list calls paused or quiet, changed last first, are re-read from their own state (kept 1 s) and their status, pause and last change taken from it (freshenPaused in components/auction-cards.tsx). Web test with a real auction set resumed: it shows under Live at once.
- 15 Dec: App Review pass: a live auction's page and the bidding screen now say it is a team draft with points or play money, nothing paid, bought or won. Checked: Sign in with Apple wherever Google is offered (gate, Me, the sign-in prompt, linking); account deletion; block and report on profile, request and game page; permission wording; no reachable placeholder text; in-app tapturf.in links load; 28 screens in the web build with real public data, 0 errors, none blank.
- 16 Dec: on his ask ("while scoring, ask what scoring is this for ... Ask this for Tournaments too ... once players are scored show that difference") and "I know it will need database change and web changes so go ahead": the cricket scorer and Host a tournament ask the ground (Open ground, Turf (box cricket), Gully cricket), then the ball (Tennis or Cork) or the bowling (Underarm, Overarm, Proper bowling). Optional, starts from the last choice on the phone. A tournament's type is set once and a fixture scored from it shows it locked. The label shows on the live score header and the tournament masthead; stats show "By type of cricket" (own stats and public profiles). Shared files copied from the website at 22cb11c (src/shared/cricket/kind.ts new). Needs the website deploy and migrations 20270119, 20270120 before stats split; not published by EAS yet.
- 16 Dec (later): on his "Lets just do it now, make changes on app as well and push 15th build": website deployed (22cb11c, READY), then 20270119 and 20270120 applied (all 96 Tri-Series stat lines now box-overarm; tapturf.in/api/profile shows the breakdown). EAS update b6ae6eef published; iOS build 15 (5dc581ef, commit 5a7e767) finished and sent to TestFlight.
- 16 Dec (evening): Content Rights before App Review (his "Yes, send it" to: show photos only for turfs whose owners uploaded them). The app now shows a turf photo only when it is one an owner uploaded on myTapturf (src/lib/turfPhotos.ts: turf-photos/owner/<turf>/<hex>, at Supabase or tapturf.in/photos/turf/), on cards, tiles, the map, Hot list, favourites, the turf page and its viewer, game pages, Ask cards and the owner's own lists; every other turf shows its pitch placeholder. Nothing deleted, no database or website change. Production: 8 turfs have live owner photos (Arena Seven, STRIKERS PITCH ARENA, Crease 11, Turf Rush, SideOut Social, V TURF, Popz turf, Dribble Den); Cricket Crest has none. List tiles come from the map's one cover photo, so an owner turf whose cover is a scraped copy shows the placeholder there (its page shows its owner photos). Web test with real data: no non-owner turf image on Home, Turfs, Cricket Crest; Arena Seven shows its 10.
- 16 Dec (night): scorer overwrite (his report: a cork ball match was gone after scoring a tennis one). Cause: the scorer kept one match (tapturf_app_match_v1), and "Start a new match" cleared it from the phone and turned its live link off, which clears the scorecard online too (live_match_stop sets match null). Production, test account: 3 earlier links stopped with no scorecard left; their player stat lines survived. Not recoverable. Fix: src/lib/matchShelf.ts keeps every match on the phone (index + one key each, 100 at most, with a copy of its live link record); a new match puts the old one away with its live link left on; "Your matches" under the setup lists them (Finished / Not finished, type, when, and where it is saved: "Saved on this phone only" or "Saved on this phone, and online with its live link"), opens one again (its live link carries on) or deletes it from the phone. Web test: two matches kept, the first reopened, survives a reload. Also fixed: unused imports from the photo change.
- 16 Dec (night): on his "in the turfs section on the app, only show which are claimed": the app's turf browsing (Turfs tab, map, Trending, turf search, the global search's turfs, a turf page's Turfs nearby) lists claimed turfs only (src/lib/map.ts loadMapTurfs; searchTurfs(q, true)); picking a game's venue still searches every turf. 21 claimed active turfs in 18 cities on 16 Dec; Cricket Crest is not one. Their tiles show the first owner-uploaded photo (one read of the claimed turfs' photos), else the placeholder. Nothing deleted; website unchanged. Also: the Live Scoreboard's New match no longer turns its live link off (followers keep the score), and says where it is kept; "Show this turf on the map" for one turf.
- 16 Dec (night): Me's profile box shows Matches, Runs, Wickets (0 when none) and Turfers, in place of Games and Sports (his "stats ... on the profile box instead of games played ... wickets, runs and matches"); with two or more types of cricket played, a row of chips picks which type the box shows (All cricket first; kept on this phone). The Stats tab already lists By type of cricket. Press and hold to start (his "slow button press ... with nice haptics"): src/components/hold-button.tsx (0.9 s fill, haptic taps at a third and two thirds, celebrate on fill; let go early and it says keep holding; a screen reader's activate starts it at once) on Start match (cricket scorer), Start <sport> (Live Scoreboard), Create and get the link (tournament), Create auction, and Start the auction on the desk (which no longer asks in an alert). Web test: a quick tap only shows the hint; a full hold opens Who bats first. The profile box was not tested on a screen (needs a sign-in).
- 16 Dec (night): tagged player stats (his "when a player is tagged in an auction or score or tournament, show a nice stats ... cricheroes ... self declaration"): src/components/player-stats-sheet.tsx, opened with openPlayerStats(username) and drawn by PlayerStatsHost in the root layout. Shows what the public profile shows: Scored on TapTurf (matches, runs, wickets, best score, strike rate, best bowling, By type of cricket) and, apart in a dashed box marked Self-declared, From CricHeroes with "entered these from their CricHeroes profile. TapTurf did not score or check them."; Open full profile. Opens from a tagged batter or bowler on any scorecard (underlined, src/components/cricket.tsx Row) and from an auction player card's profile row. A profile that is not public shows nothing. Web test with a real tagged match (u13w1r7nwtjp): two tagged names, the sheet showed 2 matches, 110 runs, 4 wickets and both types. Not on tournament pages yet (they show no player names to tag).
- 16 Dec (late): his "No chuck it, say to find more turfs and give the link. Website is fine no changes there": the Turfs tab ends in "Find more turfs on tapturf.in" (the city's page, else /turfs), and a city with none says "No turfs on the app here yet" with the same link; opened in the in-app browser (expo-web-browser), which never hands a tapturf.in link back to the app (the app has no Associated Domains today either). A turf page for an unclaimed turf (from a game, Ask, an old favourite or a link) shows "<name> isn't on the app yet" with Open on tapturf.in, no Call or details (turfs.claimed now read with the page). Tagged players in scores: award cards (player of the match, top scorer, best bowler) open the stats sheet too, with "@user ›". Live screen search placeholder shortened to "Search teams, auctions, places" (his iPhone showed the long one spaced out and cut; [Inference] iOS mis-draws a single-line placeholder wider than the box, not reproduced here); the global search's to "Players, turfs, games, tools". Web test: link opens tapturf.in/nashik; Cricket Crest shows the not-on-app note; Turf Rush opens; 5 tappable tagged names on the test match.
- 16 Dec (late): his "Keep forever": website cbe8734 deployed (READY) and 20270121_live_keep_scorecards.sql applied (live-matches-expire now only clears network hashes; scorecards are kept until the scorer turns the link off); terms and privacy say so, plus the photo wording he OK'd ("Publish"): terms For venue owners #owner-photos, privacy's claim section. The app opens those website pages, and the photo screen now says "By adding photos you confirm you have the right to share them and let TapTurf show them (Terms)". Your matches: the note says scorecards are kept and that Delete only takes a match off this phone. "Owner-managed" gone from the app (Turfs tab row is "Turfs in <city>" or "Turfs near you", card pill and strip and border, tile chip, turf page badge, search filter). Stats filter: KindChips (src/components/kind-chips.tsx) replace the By type list on Me's Stats tab (same pick as the profile box, kept on this phone), public profiles and the tagged player sheet; the last two need the website's careerByKind (6751ede, on claude/keep-scorecards, not deployed: auto mode stopped a second deploy today), and show no chips until then. Search: before typing, recent searches (this phone only, 8, Clear), auctions on now and coming up, games coming up, turfs on TapTurf (claimed), tools; the Live screen shows its recent searches too.
- 16 Dec (late): his "Publish, ask to confirm": website 1db3cdb deployed (READY; it also carries careerByKind for the public stats filter) and 20270122_owner_photo_rights.sql applied (rights_confirmed_at, owner_photo_rights and owner_photo_rights_confirm, one in-app notice to each of the 8 accounts with photos added before 16 Dec 16:30 UTC, claimed off phones). myTapturf's Photos and the app's photo screen show "Confirm your photos" while any wait; their photos keep showing. Your scores now lists matches you were tagged in ("You played in"). Independent review (subagent) fixes, app only: a turned-off link no longer shows as online on a kept match (shelve keeps the link record as it is now); the 100-match limit no longer blanks a match still listed; Start a new match warns when balls are not online yet, and the scoreboard's New match too; Delete in Your matches can also take the scorecard offline (deleteLive, this phone's link only); shorter note; recent searches merge with storage; the auction card opens the stats sheet after it closes (iOS modal); Me's box shows a dash when stats could not be read; the not-on-app turf page shows the address and Directions; Report this (email) on live scores, tournaments and auctions; docs/app-store-listing.md privacy answers corrected (Product Interaction is collected and linked; Other User Content lists scorecards, tournaments, auctions, CricHeroes; Anthropic reads CricHeroes screenshots).
- 16 Dec (late): his answers to the review ("Agree with", "All"): Remove my name (an email to info@tapturf.in with the scorecard's link) beside Report this on live scores; sign-out (Settings) asks "Clear this phone too?" and clears kept matches, the open match and scoreboard, their link records and recent searches (clearPhoneMatches); auctions already default to points (shared defaultSettings unit "points"), nothing to change; listing draft: description no longer promises photos for every turf, review notes say the app lists claimed turfs and to pick Nashik, Bangalore or Hyderabad, auctions in points by default, Report this and Remove my name, support URL tapturf.in/contact, CricHeroes kept out of the listing. Website 8abe295: /contact page, privacy says a closed account's scorecards go offline and how to ask for a name off; 20270123_account_close_scorecards.sql (check: 11 passed) applied once that deploy is READY. Point 4 (unconfirmed photos) left as is, awaiting his answer.
- 16 Dec (late): his "Do both": (1) tournaments played in: 20270124_tournaments_played.sql (public.tournaments_played_mine, keyed as tournament_mine: tournaments with a not-hidden stat line of the player from one of their fixtures, not run by them) read by the website's /api/me/home as playedIn (website 4bc7337); the app's Your tournaments has "You played in". 16 players qualify today (the Tri-Series). (2) other sports keep every match: src/lib/matchShelf.ts is one shelf made twice (cricketShelf on the first version's keys, boardShelf: tapturf_app_boards_v1); the Live Scoreboard's New match puts the board away (link left on, warns when not synced), Your matches under its setup reopens or deletes; sign-out's clear covers both. Web test: two football boards kept, the first reopened.
- 17 Dec (overnight): his scores asks. Every name on a scorecard is tappable: a profile-linked name (underlined, with ›) opens /u/<username>; any other name opens a sheet with what this scorecard says. Tournament scorecards scored without tags (the TapTurf Tri-Series) now link players through the tournament's auction (src/lib/squadLinks.ts: GET /api/auction/for/<code>, readAuction, readAuctionTags, squadProfiles, withSquadTags; read only). Live cricket view: result hero, match awards with the player's photo or a default initial picture, an innings switch (one card at a time, like a search-page scorecard) and folded drops for Ball by ball, Runs per over and Points table (src/components/drop.tsx). Tournament page: award winners link through the auction (one exact name match only) with photos; on Matches, rounds of more than one match fold, open while a match is left. Public profile top card: Matches, Runs, Wickets (0 when none) and Turfers, following the cricket filter chips, which always show (All cricket plus each type played). Scorer: "who bats first", striker, bowler pickers are big buttons; the full scorecard is a drop. docs/his-asks.md lists every ask with its status. Web tests: Tri-Series match 0o24pmqmn7np (11 linked names, Rushab opens /u/rushab, untagged opens the sheet), tournament 6zu4w3m1eouc (karanmore and gaurav_doshi awards linked, rounds), /u/rushab (6 matches, 20 runs, 3 wickets, chips). iOS and Android exports pass.
- 17 Dec (overnight, second update): his "Put them in one screen and have a button to score another ... Same for auctions, same for live scores": mine first. The cricket scorer and the Live Scoreboard open on Your matches and Your scores, then Score a new match, which opens setup (setup shows at once when there is nothing of yours, and straight after New match). Host a tournament opens on Your tournaments, then Start a new tournament (the form) and See other tournaments (the Live page on its Tournaments tab, new ?tab= param). Auctions show Yours above the Start an auction hero. Web test: two football boards kept, reload shows the list and the button with setup hidden, the button opens setup. Host a tournament and Auctions with your own items were not driven in the web test (they need a signed-in account or a desk on the phone). Delete online (matches, tournaments, auctions, with stats) and "Scored by" need website and database changes: proposal sent, waiting on his yes.
- 17 Dec (overnight, third update): his "Go with all five". Website 5233203 deployed (READY), then 20270125_delete_and_scorer.sql applied (6 functions, private.scorer_names; nothing else changed: 33 tournaments, 109 auctions, 99 stat lines before and after). Delete: the scorer of a match and the organiser of a tournament or auction delete it from the mine-first lists (Your scores, Your matches "From TapTurf too", Your tournaments on Host a tournament, Yours on Auctions): the server says what goes, Continue, then Delete must be typed before the last button works (checked again on the server); the match's players' stats go with it, a tournament takes its matches and their stats, at once, no undo. The database decides whose it is (the phone's secret or the account that made it; a helper's or team owner's is refused). Scored by: under the score on live scorecards (app and tapturf.in), the scorer's public profile only, tappable; the switch "Show my name on scorecards I score" in Settings and on the website's Profile. Privacy and terms updated. Checks: PGlite 1181 checks (each break I tried was caught), website test:live 143 and every suite reading the policy pages pass, production reads after applying; web test of the whole delete flow against a stand-in server (nothing sent before Delete is typed, the row and the phone's desk go), Scored by on real scorecard u13w1r7nwtjp opens /u/turfer15. Not checked against production: a non-owner's refused delete (auto mode blocked sending one; PGlite covers it).
- 17 Dec: his screenshot of /u/turfer15 ("Cricket Stats filter lives at the top! Over medals ... redesign it nicely"). The row of chips between the profile card and Medals is gone. In its place one control inside the card it changes (src/components/kind-chips.tsx KindSelect): a pill right above Matches, Runs, Wickets says what is shown ("All cricket ⌄"); a tap opens "Show stats for" with All cricket and each type played, each with its matches, the one shown ticked. The same pill heads the Cricket stats section lower down (one shared pick), sits inside the Me tab's green box above its numbers, heads the Stats tab, and opens in place inside the player stats sheet. Web test on /u/turfer15 and /u/rushab: the pill is in the card, the sheet lists All cricket (2 matches), Open ground · Cork ball (1), Turf (box cricket) · Overarm (1), picking one changes the card to 1 match, 61 runs, 2 wickets. The Me box, Stats tab and player sheet were type-checked and bundled but not seen (they need a sign-in).
- 17 Dec: three asks relayed. (1) Point 4, his "Hide until confirmed": the app shows an owner's photo only when public.owner_photos_cleared lists its id (confirmed by whoever added it, or added under the terms); that read is written (website 7d15877, 20270126_owner_photos_cleared.sql, PGlite 7 checks) but NOT applied, so today no owner photo shows anywhere in the app (all 37 live ones, on 8 turfs, are unconfirmed anyway). Web test: the turf list asks for no owner photo. Applying the read needs his yes; until then a photo an owner confirms still stays hidden. (2) "when a tournament is Running ... show Awards leaderboards. And also show other stats leaderboard": the tournament page has a Stats tab (Leaderboards: most runs, wickets, highest score, best bowling, sixes, fours, strike rate 12+ balls, economy 12+ balls, catches, worked out on the phone from the tournament's live scorecards, top 3 then top 5, every name opens the player) and, while a tournament runs, an Award race on Home and Stats (each award's race from GET /api/tournament/<code>/awards). Web test on the Tri-Series: Most runs Rahul Tambuskar 153, Most wickets Pratik Luniya 8 (6 ov, 37 runs), the same as the official awards; the award race checked with the final made unplayed in the test only. (3) "Your matches in the me tab can be a drop down": Me's Matches has Live now (open) and Finished (folded, with the latest named) dropdowns, Matches you are tagged in folded, and Delete on matches you scored. Not seen (needs a sign-in).
- 17 Dec: five asks relayed. (1) "For tournament organisers, no need of Rounds and all. Only matches": the app's copy of the website's lib/tournament/format.ts was from before the website dropped rounds (10 Dec); brought in step, so the Matches tab lists the league as one "Matches" list, the playoffs after it, no byes. (2) "fixtures should be able to share on WhatsApp just like the webapp": Share fixtures (Matches tab and beside Share) draws the website's own fixtures picture (src/shared/tournament/fixturesImage.ts, copied) as a view, 1080 wide and as tall as the matches need, and hands it to the share sheet (react-native-view-shot, expo-sharing). (3) "adding or deleting a match should be easy": Add a match on the Matches tab for the organiser and managers (tap two teams, Add), and Delete this match in a league match's More (fixture_remove, with a confirm saying the result and table change); the server checks the role. (4) "Can we add an option there to mail us for more limits?": Start an auction shows the month's count with "Email us for more", and a card with the button when none are left or a create is refused for the month; it opens an email to info@tapturf.in (tapturf.in/contact's address) with the username, as the website's QuotaNote already does. (5) "If turf photos arent available can we show lovely art": src/components/sport-scene.tsx, original SVG scenes (box cricket in a netted box with stumps, bat and ball; open ground; gully wall with chalk stumps; football goal; badminton, pickleball, tennis, basketball, volleyball, table tennis; a plain turf), on the game page hero, turf cards and tiles and the turf page when there is no owner photo. Web test: no "Round" on the Tri-Series, the fixtures picture lists all 9 with the final, a Nashik turf card shows the football scene. Not driven: Add a match and Delete (need the organiser's phone), the auction email (needs a sign-in), the share sheet itself (web has none).
- 17 Dec: his "Yes, add it": 20270126_owner_photos_cleared.sql applied to production (read only; answers 0 ids today, none of the 37 live owner photos is confirmed yet), so an owner's photo shows in the app as soon as its owner confirms it. His next three: (1) "when clicked on create a new tournament or new score match it just opens in the same page, i want it to be next": Score a new match (scorer and scoreboard) and Start a new tournament now open as their own screen (?fresh=1, ?form=1, "New tournament"), Back returns to the list, which reads the phone's matches again on focus; Start an auction already opened its own screen. (2) "the name of this coild back to score a match": the scorer's title is "Score a match". (3) "Tournament should have an organiser tag": "Organised by <name> ›" with their photo and tick in the tournament's top card, opening their profile, from the tournament_host read the website already uses (only when they started it signed in and their profile is public; the privacy page already says this under Live tournaments, and "Let others find and tag me" is the switch). Web test: scoreboard new match at /tools/sport-scoreboard?fresh=1, Back to the list; Tri-Series shows "Organised by Abhishek", opening /u/abhishek; scorer title "Score a match".
- 17 Dec morning: his "Finish the rest". Finished tournament leads Home with "The final" (not repeated in Latest results); an auction's Results fold (top buys 3 then all, each squad folds when there are more than 2 teams), its Squads tab folds per team and its Players list shows 20 then Show all; Me's upcoming games show 3 then Show all; a profile's Matches, Runs and Wickets open their breakdown in a sheet (batting, bowling, record with types and fielding). Web test drove the scorer from setup through Who bats first to the big striker, other end and bowler buttons (68 px), and checked /u/rushab's Runs breakdown, the Tri-Series final card and IDPL's folded squads. Me lists not seen (need a sign-in).
- 17 Dec: his bug "I started a tournament from my account in android phone and then tried to manage it from Iphone. It shows my tournaments but doesnt let me manage". Cause: the app only knew the tournament key kept on the phone that made it, and never asked the server for access, as the website does (POST /api/tournament/<code>/claim with a new secret and the sign-in). Now a tournament listed under the signed-in account's own tournaments, opened on a phone without its key, asks once and keeps the new key, so Manage, Add a match and Delete appear (lib/tournamentHost.ts claimTournamentHere); a manager or scorer the organiser added gets "Get access on this phone". Auctions already did this (the manage screen claims with the account). Scores: a match is kept on the phone that scored it, so it is continued there; from another phone it can be deleted by the account. Not tested signed in (no test account sign-in in the web test); the claim route is the website's, unchanged. His "Just app is fine for now": no website Delete buttons.
- 17 Dec: his "on user profiles, we havent added tournaments awards yet. Those are importance pls add them". Profiles have a "Tournament awards" section under the top card (each award or Champions title with its tournament, opening it), from GET /api/profile/<u>/trophies: built on the website branch (149546f: lib/profile/trophies.ts, trophies.server.ts, the route, a privacy line; test:profile 58 and every suite reading the privacy page pass; no database change: tournaments_played_mine for the public profile's account, then each finished tournament's own award leaders, its scorecards' tags and its auction's tags). NOT deployed: it waits for his yes on one website deploy. Until then the app hides the section (web test: shown with a stand-in answer for @karanmore, MVP of the Tri-Series, opening it; hidden for the real 404).
- 17 Dec: his "Yes, deploy it": website de29da0 deployed (READY; GET /api/profile/<u>/trophies, privacy line, CLAUDE.md entry; no database change). Real answers: karanmore MVP and gaurav_doshi Best fielder of the TapTurf Tri-Series; rushab and abhishek none. The app's Tournament awards section shows it (web test, real route). His "Once everything is done, send a fresh build": iOS build 16 (version 1.0.0, EAS 2a7648ac, production channel serving the main branch) with the TestFlight upload scheduled (submission a5d1f36d); App Review submission stays paused.
- 17 Dec: relayed "Do both" (its question not visible, asked again). Prepared, not published: Ask TapTurf permission card naming Anthropic, photo upload prompts, Settings switch (src/lib/aiConsent.ts); web test 8 of 8. Website branch claude/text-filter 62763b8: abusive words filter in routes and database triggers (20270127, not applied), 119 PGlite checks, website suites pass.
- 17 Dec: his full yes arrived. Published EAS update e9060d51 (Ask TapTurf permission, BUILD "17 Dec · AI permission"); iOS build 17 started (EAS 2c2cec10, auto-upload to TestFlight, not submitted for review). The website deploy of the word filter was blocked by the auto mode permission check; the database file waits on it.
- 17 Dec: his "Yes, deploy the website abusive words filter and apply the database file": website 62763b8 READY on tapturf.in, 20270127_abuse_filter.sql applied (11 function md5s match PGlite, 16 triggers on, 37 cases same). iOS build 17 finished 08:03 UTC and uploaded (submission 66c1abc5 finished, no error); not submitted for review.
- 17 Dec: his two Ask wording fixes (stray comma; footer per screen: match, tournament, turfs). Web test on 0o24pmqmn7np, 6zu4w3m1eouc and Turfs; tsc, eslint (baseline), iOS and Android exports. BUILD '17 Dec · Ask wording'. Text-only EAS update, no build.
- 17 Dec 11:50 UTC: HOLD. Build 17 (1.0.0) was submitted to App Review at 5:18 PM IST (Waiting for Review). His words: "tell sessions to hold off any deployments anywhere now". No EAS updates, no new builds, no website deploys and no database changes until he says otherwise.
- 18 Dec: his "Yes, build Android" (the hold lifted for this one build only). Android production build EAS 3a981f7d finished 17:16 UTC: .aab, package in.tapturf.app, 1.0.0, versionCode 2, commit 2381446; new upload keystore made and kept by Expo. He uploads it to Play himself (internal testing, and a closed test for the 14 days). Nothing else built, published or deployed.
- 18 Dec 19:11 UTC: HOLD LIFTED (his "Lift the deploy hold"). Relayed: Apple approved iOS 1.0 (build 17) and he released it on the App Store. EAS updates, builds, website deploys and database changes are back under his usual rules.
- 18 Dec: universal links and App Links in code (app.json associatedDomains applinks:www.tapturf.in, Android autoVerify filter for six paths, src/app/+native-intent.tsx with src/lib/appLink.ts, 13 link cases pass, expo config shows the entitlement and the manifest filter, iOS and Android bundles build). Website branch claude/app-links 151151c: assetlinks.json with the upload key SHA-256 (from Expo's credentials API, fingerprint only). Not deployed, not built.
- 19 Dec: his "Yes please for the new builds": iOS version 1.0.1 (ios.version), Android stays 1.0.0, runtimeVersion pinned to "1.0.0" so one update reaches build 17 and the new builds. BUILD '19 Dec · app links'.
- 19 Dec: his "Do the safe version": all turfs in the app, unclaimed ones listing-only (src/lib/map.ts listingOnly, src/components/unclaimed-turf.tsx, turf tile shows sports not 'Call for prices'). iOS build 18 (1.0.1, EAS ca9c51c6) finished and uploaded to App Store Connect (submission b8ec174c finished, no error; not submitted for review). BUILD '19 Dec · all turfs'. Not published: waiting for his OK.
- 19 Dec: his "when searching, its not pulling user pics": People rows in Search now show the player's photo (or initial). Web test with a stand-in session and answer. BUILD '19 Dec · turfs, people photos'. Not published.
- 19 Dec: his "Pratik Luniya ... doesnt look tagged and also his profile doesnt show the award": playing tagged team owners now count by name for awards (app src/lib/squadLinks.ts tagForName; website branch claude/owner-awards f7d7f14 for profile awards). Web test on the Tri-Series. BUILD '19 Dec · turfs, photos, owner awards'. Not published, not deployed.
- 19 Dec: Android versionCode 3 (1.0.0, EAS 66490772) finished 03:57 UTC: https://expo.dev/artifacts/eas/FEsXT5-nW1syibF3OInwLtNHgiz81tXIYnRilY9-l90.aab (App Links in the manifest; same upload key).
- 19 Dec 05:59 UTC: on his Allow (card), removed the 400 junk players from KPL season 8 mini auction (7hsxkkawt9cc) in one guarded transaction (exactly 400 matched), rev 2 to 3. Auction, its 6 teams and settings, and the empty sg9kfabv0op8 untouched. Organiser not contacted (he emails her).
- 19 Dec 06:0x UTC: his "Push it all live": published EAS update group 7d8972d5 (runtime 1.0.0; all turfs listing-only for unclaimed, search photos, owner awards; BUILD '19 Dec · turfs, photos, owner awards'). Website branches claude/import-guard 8cf1bd1 and claude/owner-awards f7d7f14 left to the website session's combined deploy.
- 19 Dec: his "Allow 30 teams to be in an auction asap" and "Atleast 500 players should be able to add": shared auction files copied from website ecb07d7 (MAX_TEAMS 30, MAX_IMPORT 500, 30 colours); web test with stand-in 30-team live and finished auctions (all 30 teams shown, no sideways overflow, no errors). BUILD '19 Dec · 30 teams, 500 players'.
- 19 Dec: 30 teams live everywhere. Website ecb07d7 deployed (dpl_FgEYosMrfhe8ggkiFzxWrHPW122r, READY); database file 20270128_auction_30_teams.sql applied after READY on his words (production: auction_act 2c9040ff, auction_create b215fc6b, auction_team_tag 9b10ab4e, auction_team_owner_plays e73a24cc, grants and search_path unchanged, team id check 1 to 30). Read-only browser check of tapturf.in with a stand-in 30-team auction answered locally: watch page, big screen at 1920 and 1280 (three rows of 10), results and the all-teams poster (three columns) all fit, no errors. EAS update group e83fa938-c0aa-4d0f-8991-7e7baf93bfb7 (iOS 01a28dc4-b817-7515-bf01-67e7ab43e65f, Android 01a28dc4-b817-7e9b-b04d-5b6ba8fc1be0), commit 29ceba1.
- 19 Dec: his "Do many testings / He should not be able to see any problems": full 30-team, 500-player end-to-end on a test copy of the auction database (PGlite, all 16 auction files; 69 of 70 auction functions md5-equal to production, auction_delete not loaded) behind the real website running locally, and the app's web build pointed at it. Website: create with 30 teams in the form (31 refused), 500 players from CSV and from Excel (505 rows: 500 in, 5 named as over), 501st and a 31st team refused, desk start, team 30 bid, sold, unsold, undo, team 30 owner room bidding and outbid, watch, big screen, results, all-teams and team posters, Excel and four CSVs (500 players, 30 teams). App: desk (30 of 30, hold to start, bid pad of 30, sold, unsold, undo), team 30 owner bid, watch, finished squads. Found and fixed on the website: big screen at 1280x720 with 30 teams cut the player's name (team cards now two lines over 16 teams; phones and tablets scroll one row), commit 748b4d3, deploy dpl_7S5NFF5bKZYtFrMSzRi17KaT28hr READY, checked read-only on tapturf.in. No app change.
- 20 Dec: his "Ask for a Slot option make it very clear when user taps that this is just enquiry and not availability of turfs. Give a good popup before they see. Do this on priority": the turf page's WhatsApp for a slot now opens on a notice first, "Just a question to the turf" (asks on WhatsApp; does not hold or confirm the slot; the times are just times to ask about, not a sign the turf is free; yours only when the turf says yes), OK, ask the turf or Cancel, every time it opens (src/components/slot-ask-sheet.tsx; words in src/shared/slotAsk/copy.ts, copied from website branch claude/slot-ask-notice 09cb816). Web test on a real claimed turf (reads only, writes blocked): notice first, Cancel closes, shown again on the next tap, OK opens the form. iOS and Android exports pass. BUILD '20 Dec · Ask for a slot notice'. Not published: waiting for his yes.
- 20 Dec: his "across turf pages which are not claimed, mention that the data here is used which was available on public ... If you want to report, report the turf": the app's unclaimed turf page now has an "About this listing" card (the website's words: public sources like Google Maps; the owner hasn't claimed it, so TapTurf can't check them and isn't responsible for them; confirm with the turf) with Report this turf inside (the existing sheet: something wrong / I own it: take it off), Claim this turf below. Website branch claude/slot-ask-notice 088ecda has the same notice and the privacy page's #turf-listings. Web test: notice and report sheet on a real unclaimed turf, none on a claimed one; iOS and Android exports pass. BUILD '20 Dec · slot and listing notices'. Also his check of whether his own phone numbers show on TapTurf (read only): reported to him, nothing changed. Not published: waiting for his yes.
- 20 Dec: on his "Deploy the website part asap" (and his ask for a bigger Ask for a slot prompt and picker wording), the website went live: commit 7985c1d on main, deploy dpl_CeU6SxTVXJ3BD5AQWDngisNpj7es READY. Big Ask for a slot prompt ("You're only asking the turf", "This is not slot availability."), the picker's line "You're only asking if this time is open. These are not available slots.", "Time to ask about", "Ask the turf on WhatsApp"; the unclaimed turf notice; privacy #turf-listings (dated 20 Dec). Checked on www.tapturf.in read-only. The app update is on hold (his words: the app has no numbers on unclaimed turfs); when it goes, copy lib/slotAsk/copy.ts at 7985c1d into src/shared/slotAsk/copy.ts first, the app still has the first prompt's words.
- 20 Dec: on his "Yes, include the fix" and "Deploy asap", the website session's safety switch fix (2677fd7, lib/supabase/guard.ts: a late timeout is not counted, a read goes out once more, waitUntil keeps the instance up) went live as eb868c8 on top of 7985c1d, deploy dpl_BFRoXL7VCRbng9jMVkemXis3SZZR READY 09:45 UTC (a second website deploy that day: his include-it came after the first had gone). Tests on the combined code all pass (cache 130, slotask 32, turf 152, consent 89, live 143, tournament 291, auction 104, outcome 34). Error read after 14 minutes: no circuit-open errors (403 between 09:00 and 09:45 before it), one timeout on the new deploy (a live score's cache refresh), five on the old deploy's last instances.
- 20 Dec: on his Allow ("Deploy the footer change ... now, as today's third website deploy. Keep the Made with care in Nashik line"), the website's credit line ("This site was developed by studio.workwithabhi.online", home page only) is off: e572fb2 (CREDIT_SHOWN false in lib/credit.ts), deploy dpl_3Ta1jAQz2mFFXA7CDxySQG3LTwtC READY. Checked on www.tapturf.in: gone at 390 and 1280 px; Made with care in Nashik kept. The app never had such a credit.
- 20 Dec: his "null vs null" bug on the Live tab's tournament card (a final whose teams are not set yet). Fixed in the app (nextMatchLine in src/lib/tournament.ts: "Next: Final · teams not set yet"; playoff names as the tournament page has them; league lines unchanged). The website already had it right (scorecard.ts nextLine, turfEvents.ts nextWords) and is unchanged. Same commit: src/shared/slotAsk/copy.ts copied from the website at 7985c1d, and the app's Ask for a slot sheet now has the big "This is not slot availability." box and the picker's "You're only asking if this time is open. These are not available slots." line, as the website. BUILD "20 Dec · next match line, slot notice words". tsc 0, eslint 0 errors 2 warnings (baseline), iOS and Android exports OK, web tests on real data read-only (Live: no null; Ask for a slot: prompt first, Cancel, again, OK then the form). Not published: the app update waits for his yes.
- 21 Dec: his "adding Apple or Google to a phone account is broken" (relayed). Read only in production: account_link_intents 40 and 42 (19 and 20 Dec, the app's one-request flow) were Apple accounts refused at the attach step as 'bad' by private.google_link_problem (Google provider only); the app showed "Couldn't reach TapTurf". Website migration 20270129_link_apple.sql on branch claude/link-apple (94a71ad), not applied, with scripts/sql-tests/link_apple.check.mjs. App: addError says 'bad' plainly, has_account names Link another account only when it is open, ADD_WAY_BODY (emails with Google only). BUILD "21 Dec · add Apple messages, next match line". tsc 0, eslint 0 errors 2 warnings, iOS and Android exports OK. Not published.
- 21 Dec: his screenshots (Me card error; Link another account). Ways to log in (Settings, and on Link another account): app/sign-ins.tsx, components/sign-in-ways.tsx, accountLink.ts proveSelf, removeGoogleFromPhone, removeNumber; auth.ts sessionWays; phone-sign-in add retries with self on reauth; Me owner card reworded; Apple 'unverified' says the Apple ID shares no email. Website branch claude/link-apple 7952b94: POST and DELETE /api/account/phone take `self` (test:account 176). BUILD "21 Dec · ways to log in, add Apple". tsc 0, eslint 0 errors 2 warnings, iOS and Android exports OK, web test ways-test.js all lines true. Not published.
- 21 Dec: on his direct "Go ahead with all three: database fix, website deploy, app update": website main 4fa83b1 (dpl_D6S2YYu3Hihn8xXj39KFEtNMBk4r READY; phone routes take self; migration file on main), then 20270129_link_apple.sql applied to production (md5 7a85b618504cf51166045a454c039276 and e36fee1b2b4ba0782eda3266da25dad5, settings and grants unchanged; account_link_intents 40 and 42 now pass, Google 38 and 39 still pass). Back from links (his "Fix it as well pls"): unstable_settings initialRouteName '(tabs)', Home fallback, tabs titled Home. BUILD "21 Dec · back from links, ways to log in".
- 22 Dec: dark mode per his answers (default light; black background; green sections only; pure black): constants/theme.ts Colors.dark, green text to theme.link (17 places, cricket toss), Apple button's dark check uses Colors.dark.background. BUILD "22 Dec · black dark mode". tsc 0, eslint 0 errors 2 warnings, iOS and Android exports OK, web screenshots dark and light. Not published.
- 22 Dec: on his "Publish it" (relayed with the question it answered), the dark mode update went out over the air: update group a127cc95-6c30-4f91-878a-fb300fcebb26, runtime 1.0.0, both platforms.
- 22 Dec: toss count (his ask): components/toss-total.tsx over the toss card, shared/tools/tossTotal.ts from the website at 4fa83b1. BUILD "22 Dec · toss count". tsc 0, eslint 0 errors 2 warnings, iOS and Android exports OK, web test light and dark. Not published.
- 22 Dec: on his "Publish it" (relayed with the question it answered), the toss count update went out over the air: update group 0a80bdc8-9f87-405e-87c6-1da3e5f5d75c, runtime 1.0.0, both platforms.
- 22 Dec: finished tournament on Live (his report): app tournamentDone takes finished (lib/tournament.ts BrowseTournament.finished); website 20270130_live_finished.sql on claude/link-apple 8066e10. BUILD "22 Dec · finished tournaments". tsc 0, eslint 0 errors 2 warnings, iOS and Android exports OK, web test (today: Coming up with Next; with finished: under Finished). Not published, not applied.
- 22 Dec: Live Archived fold (his ask, 3 days): app/live/index.tsx tournamentArchived, ARCHIVE_AFTER_MS. BUILD "22 Dec · Live archived, finished tournaments". tsc 0, eslint 0 errors 2 warnings, iOS and Android exports OK, web test against the real list. Not published.
- 22 Dec: match and tournament page redesign (his ask): scroll-tabs, over-cards, info-row; live/[code].tsx tabs and header pill; tournament/[code].tsx tabs Overview, Matches, Points table, Leaderboard, Stats, Teams, About, compact header off Overview; BallDot six and extras colours; header tint link; CricketHero FINAL SCORE when done; awards and fixtures say the tournament is over once there is a champion. Two review agents (design, code), their fixes applied. Also: toss-total's render-time write moved to an effect (my earlier "eslint 0 errors" for the toss count was wrong: I had read only the last two lines of eslint's output). BUILD "22 Dec · new match and tournament pages". tsc 0, eslint 0 errors 2 warnings, web screenshots light and dark with no page errors, iOS and Android exports. Not published.
- 22 Dec: on his "Yes" (to publishing the new match and tournament pages, with Archived and finished tournaments), published over the air: update group 3e6c3f35-4ea2-459a-8f8b-53f8d7f4c913, runtime 1.0.0, both platforms.
- 22 Dec: on his "Apply the database fix" (relayed with his words), applied 20270130_live_finished.sql; production md5s match the file. The website's /api/live/browse dropped the new finished field, so NPL S3 has no next now but the app still lists it under Coming up; the website fix is on claude/link-apple b512154, waiting for a deploy yes.
- 22 Dec: his batch (relayed with his words): tabs keep the page still (tournament and match), finished match Summary with details under awards and no Info tab, no Latest 8 balls card, live awards marked Leading, TV style final score. tsc 0, eslint 0 errors (2 warnings, baseline), web test light and dark on MPL 5 (all 7 tabs SAME), iOS and Android exports OK. Not published. Profile ask needs a DB read and a website deploy: asked first.
- 22 Dec: on his "Deploy with Archived" (relayed with his words): website deploy f9b6623 (finished passed on, Archived fold on /live), READY. Checked on tapturf.in (reads only): Archived (5); NPL S3 finished true; the app files it under Finished. Also in the app (not published): TV summary with top batter and the other side's best bowler (3268ac1).
- 22 Dec: on his "Publish the batch" (relayed with his words), published over the air: update group 4bb714ab-4e92-4f73-b312-8f71df2c7c9a, runtime 1.0.0, both platforms (steady tabs, finished Summary, no last 8 balls, live awards Leading, TV style score with top batter and bowler).
- 22 Dec: profiles show what a player runs (his ask + "Keep scoring now"): website branch claude/profile-activity c04118c (DB read 20270131, not applied; route; /u section; privacy line; PGlite 220; test:profile 61, test:consent 89, test:seo 143), app section on the profile (web check light and dark with sample data, real site shows nothing until deployed). Nothing applied, deployed or published.
- 22 Dec: on his "Do it today" (relayed with his words): website deploy 5875c02 READY (second today, his call); 20270131_profile_activity.sql applied, md5 matches; app published, update group b395a213-73f9-4bb7-966c-5a741983d22a, runtime 1.0.0. Real public profile checked on the site and in the app (read only).
- 22 Dec: Me tab Share profile + Share stats (picture card), his ask relayed by another session. Not published.
- 22 Dec: on his Allow (a card from another chat), published Share profile and Share stats: update group af33166e-8122-4ca4-b7fb-f322d0068941, runtime 1.0.0, both platforms.

## 24 Dec 2026 (evening)
- Website: tournament highlights reel deployed (c63c30b, dpl_3AcUT6kFdbufDmGScqayxwSUAS1g); checked live, read only, on two real tournaments.
- App: "Make a highlights video" on finished auctions, published as update group bc375cf8-befa-4089-ab34-e1cb6f4d2865 ("24 Dec · highlights video link").
- Next: the same button for tournaments in the app (ask before publishing); the cut format chip on the tournament page at 390 px (website change, needs his word).

## 25 Dec 2026
- His "Can we not open turf pages in the app please?" (relayed), then "Keep app page + link" (asked here) and "Yes please" to deploy and publish.
- Website: /turf/* out of Apple's link file (claude/turf-links-web, 0be2c16, pushed to main).
- App: "Open on tapturf.in" on the turf page and the unclaimed turf page (in-app browser, which hands no link back to the app); review fallback opens the same way; app.json drops the Android /turf/ filter (next store build). BUILD '25 Dec · turf pages on the web'.
- 25 Dec (later): his "Full Safari" (asked here) and "Yes" to publish (relayed, its question visible): "Open on tapturf.in" and the turf page's review link open the phone's own browser (c4f8827). BUILD '25 Dec · turf pages in Safari'.

## 26 Dec 2026
- TapTurf Minis (his own cartoon design, his file): samples on website branch claude/minis (the six from the real scorecard, every kind of ball, a whole match with sound).
- His "PLEASE ADD SOUND AS WELL" and "AND ADD THE BUTTONS LINK IN THE APP TOO" (relayed): website "Make a Mini" with sound on branch claude/minis-button (41887ea, not deployed); app row "Make a Mini" on a finished match's Summary opening www.tapturf.in/video/match/<code> (not published). Both wait for his word.
- His "DEPLOY THE AI FIX, videos and everything once" and "Make sure to add it on the app too plej" (relayed): website deployed in one go (662c0f4, Ask fixes + Make a Mini with TapTurf's sounds, the chase line and the match type); app update with the Make a Mini row and Ask's /auctions card opening the app's Auctions screen. BUILD '26 Dec · Make a Mini, Ask fixes'.

## 28 Dec 2026
- His "hide Turf Tab if person is outside of India ... show our boost Padel scoring or any other sports scoring" (relayed): branch claude/abroad-score-tab, a Score tab in Turfs' place outside India (phone time zone, no permission), Padel first. Tested in the web build with India, London and UTC time zones. Not published.
- Published on his go-ahead ("Can go out", Score tab only): this build is d662df2 plus the build label, nothing of the personalised part, photo view or claimed turf details. Update group 38a1cac9-ad0a-45e0-aabc-767e1bf23d33 (Android 01a2bbc3-6613-786b-b21e-d150e4ba4211, iOS 01a2bbc3-6613-7ce4-b0bd-282d67295742), commit 8e45b07, runtime 1.0.0.
- Second update on his card (the three named parts and the test switch): personalised Score tab, profile photo viewer, claimed turf details, his India / outside India switch. Not the turf list view. Update group 7bd2cee3-67ce-4b87-8bb6-34bf2f63a8d0 (Android 01a2bbdb-9c25-7550-b186-9fd753ac67ff, iOS 01a2bbdb-9c25-7990-ba53-73c63d81640a), commit 68ab6f3, runtime 1.0.0.

## 1 Jan 2027
- Published on his card (the turf list and map switch, and the unique views; nothing else): claude/turf-list-view
  (7d389a5) and claude/live-views (d4ec4df) merged onto the live 28 Dec (2) build (68ab6f3). Make a Mini in the app,
  the owner reminder and the rest stay on their branches. Update group 7d374954-5dec-426b-b296-0508bac39937 (Android 01a2cf75-6e51-7fa2-94df-f877e56ab65b, iOS
  01a2cf75-6e51-7b2a-95c0-b634c8f0cde5), commit a95d44c, runtime 1.0.0.
- Second update on his card ("Publish for everyone": Make a Mini inside the app): claude/mini-in-app (385e53a) merged
  onto the live 1 Jan build (a95d44c), which keeps the turf list and the views. Not the owner reminder, not the football
  and padel Minis, no website or database change. Update group 1991ac08-629b-4ae5-9caa-18d8b8247529 (Android
  01a2cf7b-c504-7894-bc79-048e153247ea, iOS 01a2cf7b-c504-73d6-aad9-43f8747c16c4), commit 438d57e, runtime 1.0.0.
- Third update on his word ("Publish auction views"): auction views, "N views" on an auction's page and its Live and
  Paused cards, the website's page views of /auction/<code> since 5 Dec 2026. First the database file
  20270203_auction_views.sql (website branch claude/auction-views, 1419768) was applied to the live database, then
  claude/auction-views-app (4808994) went out on top of the live 1 Jan (2) build (438d57e), which keeps everything
  already live. Not the football, padel or other sports' Minis, not the owner reminder, no website deploy. Update group
  7dd6b60c-a2a0-43ca-96d4-a888b68f10b4 (Android 01a2cf9c-4877-7bc2-a934-945565a3f442, iOS
  01a2cf9c-4877-731c-8833-53c605bbfde3), commit f5210db, runtime 1.0.0.
