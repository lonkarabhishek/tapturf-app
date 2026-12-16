# App Store listing drafts (14 Dec 2026; privacy answers, review notes and screenshots redone 15 Dec 2026; description, review notes, support URL and privacy answers corrected 16 Dec 2026)

Keep CricHeroes out of the listing and the screenshots (the site owner, 16 Dec 2026): it is a third party's name; the app shows self-declared CricHeroes numbers, but the store page never names it.

Copy these into App Store Connect. Everything marked [Check] is something only you can confirm. Character limits are Apple's.

## 1. App Information

- **Name** (30): `TapTurf: Turfs, Games, Scores`
- **Subtitle** (30): `Find turfs. Join games. Score.`
- **Category:** Sports. Secondary: Health & Fitness (or none).
- **Privacy Policy URL:** https://www.tapturf.in/privacy
- **Support URL:** https://www.tapturf.in/contact (contact and support page, live 16 Dec 2026: email, reporting, account deletion, turf owners)
- **Marketing URL** (optional): https://www.tapturf.in
- **Copyright:** `2026 TapTurf`

## 2. Promotional text (170)

`Find turfs near you, call them in one tap, join a game tonight, and score your match ball by ball. Free.`

## 3. Description (4000)

```
TapTurf is the free app for people who play on turfs: find a turf near you, join a game, and score it live.

FIND A TURF
• Turfs whose owners run their page on TapTurf, near you on a map or a list, with prices, hours and sports
• Call or WhatsApp the turf in one tap
• See free hours where the owner marks them

JOIN OR HOST A GAME
• Games near you that still need players
• Ask to join with a note, and get a notification when the host answers
• Host your own game and tag your friends

SCORE IT LIVE
• Live cricket scorer: ball by ball, with a full scorecard
• Scoreboards for football, badminton, pickleball and more
• Share a live link so friends follow the score
• Run a tournament with a points table and fixtures
• Run a player auction for your league, with team owners bidding from their phones

FREE TOOLS
• Cricket toss, umpire counter, team generator, NRR calculator, expense splitter

YOUR PROFILE
• Your games, streak and medals
• Players you have played with
• Block or report anyone, any time

TapTurf takes no payments in the app. You contact turfs directly.
```

[Check] Every line above is something the app does today. If you want a line removed before review, say which.

## 4. Keywords (100, comma separated, no spaces needed)

`turf,box cricket,football,cricket scorer,scoreboard,pickleball,badminton,tournament,auction,games`

## 5. App Privacy ("nutrition label")

Tracking: **No**. TapTurf does not track people across other companies' apps or websites, and has no ads.

For each type below: Linked to the person = Yes (it is kept with their account), Used for tracking = No.

| Data type (Apple's name) | Collected? | Purpose to tick | Why |
|---|---|---|---|
| Contact Info: Name | Yes | App Functionality | The account's name, shown on games and profiles |
| Contact Info: Email Address | Yes | App Functionality | Sign in with Apple or Google gives it, and a phone account can add one; game emails. Never shown to other players |
| Contact Info: Phone Number | Yes | App Functionality | The app now has phone sign-in (Continue with phone number: a code by SMS, through Google Firebase Authentication, as on the website), and a Google or Apple account can add a number in Settings. Kept with the account; never shown to other players |
| User Content: Photos or Videos | Yes | App Functionality | Profile photo; turf photos (owners) |
| User Content: Other User Content | Yes | App Functionality | Games, join request notes, game updates, reviews, reports, Ask TapTurf questions; live scorecards (team and player names the scorer types, kept until the scorer turns the link off), tournaments and auctions (names, logos, player photos), self-declared CricHeroes numbers (and the screenshot they are read from) |
| Identifiers: User ID | Yes | App Functionality | The TapTurf account id (and the Supabase or Firebase sign-in id behind it) |
| Identifiers: Device ID | [Check] No | | The push token is used only to send notifications. [Inference] Apple generally counts advertising or vendor IDs here, not push tokens; Expo's docs are the place to confirm |
| Location: Precise Location | Yes | App Functionality | Turfs and games near you, Ask TapTurf "near me". Linked: [Check] choose "Not linked": the position is used for the answer and, as far as I can see in the code, not kept with the account [Inference] |
| Location: Coarse Location | Same as above if you prefer to declare both | | |
| Usage Data: Product Interaction | **Yes** (corrected 16 Dec 2026) | App Functionality | The app does log, with the account: each signed-in use of a free tool (POST /api/tools/use, src/lib/toolUse.ts: medals), and each Call or WhatsApp tap on a turf (log_turf_contact_click with the account id when signed in, src/lib/turfCounts.ts: "Turfs you contacted", owners' counts). Turf page views are counted with no account. Linked: Yes. Tracking: No |
| Diagnostics | No | | No crash or analytics SDK in the app |
| Search History | [Check] No | | The app's search (people, turfs, games) is not stored with the account; Ask TapTurf questions are, and are declared under Other User Content |
| Financial, Health, Contacts, Browsing, Sensitive Info, Purchases | No | | |

**Who processes it for TapTurf (for your own records and Google Play's Data safety form; Apple's form has no field for this):**
- **Google Firebase Authentication:** phone sign-in. It receives the phone number to send the SMS code and checks a reCAPTCHA. Same as the website's phone sign-in.
- **Supabase:** the database and Google and Apple sign-in (hwfsbpzercuoshodmnuf).
- **Vercel:** hosts tapturf.in, whose API every write goes through.
- **Expo (EAS):** app updates and push notifications (the push token and the notification's text pass through Expo's push service).
- **Anthropic:** answers Ask TapTurf questions (the question and what the page shows), and reads a CricHeroes screenshot a player uploads to fill in their self-declared numbers (as the privacy page says).
- **Apple and Google:** Sign in with Apple, Google sign-in, and push delivery (APNs, FCM).
The privacy page (tapturf.in/privacy) already says that a phone sign-in's code is sent and checked by Google Firebase, and it covers the app (checked 15 Dec 2026).

## 6. Age rating questionnaire

- User-generated content: **Yes** (players post games, notes, reviews), with reporting and blocking.
- Unrestricted web access: No (links open specific tapturf.in pages).
- Gambling, contests: No. The auction is a team-picking game for leagues; no money is bid or paid in the app. [Check] Say so in the review notes too (below).
- Everything else (violence, mature themes, and so on): None.
- Expected result: 12+ or 4+ depending on how Apple weighs user-generated content. [Inference]

## 7. App Review Information

- **Sign-in required:** No. "Skip for now" opens everything except posting. For posting, the reviewer can use Sign in with Apple; no demo account needed. [Check] If you'd rather give one, make a Google account just for review.
- **Contact:** your name, phone and email. [Check]
- **Notes (paste):**

```
TapTurf helps people find sports turfs, join local games and score matches. No payments are taken in the app; players contact turfs directly by call or WhatsApp.

No account is needed to look around: on the first screen tap "Explore as a guest". The app then opens straight in for a week.
- Turfs tab: the app lists turfs whose owners run their page on TapTurf (claimed turfs), so it has turfs in some cities only. Pick Nashik, Bangalore or Hyderabad under "Or pick your city" to see them; each turf's page has Call and WhatsApp. Other cities show a link to more turfs on tapturf.in.
- Tools tab: Cricket toss, Live cricket scorer, scoreboards for other sports, team generator. "Live" in Tools lists live scores, tournaments and player auctions.
- The search icon at the top right of Home, Games, Tools and Me finds turfs, games, auctions and tools.

Signed in (Sign in with Apple is quickest): Games tab to ask to join or host a game; Me tab for your profile, games and alerts.

The "auction" is a team draft for amateur cricket leagues: team owners pick players with points (the default; an organiser can choose to show amounts as virtual rupees, which are play money). Nothing is bought, sold or paid, and no money changes hands in the app.

Safety: TapTurf's terms (tapturf.in/terms, linked on the sign-in screen) have zero tolerance for objectionable content and abusive users. On any player's profile, on a join request and on a game page there is "Block or report": a report reaches us at once and we act on it within 24 hours; a block stops both people from reaching each other (no join requests, no tags). Settings > Blocked players to unblock. Live scores, tournaments and auctions have "Report this" at the foot of the page, and a live score has "Remove my name" for anyone named on it.
Account deletion: Me > Settings > Delete my account.
Home-screen widgets (My next game, Quick tools) are optional extras.
```

## 8. Screenshots

6.9-inch iPhone, 1290 x 2796, 3 to 10. Drafts made from the web build on 15 Dec 2026 are in `docs/screenshots/` (see the note there): close to the iPhone but not identical (fonts, the status bar, the tab bar, which the web shows differently). [Check] Best: take them on your iPhone (Pro Max or Plus) from the latest build, on these screens, in this order:
1. The sign-in screen (Night match)
2. Home
3. Turfs near you
4. A turf's page with Call and WhatsApp
5. Live cricket scorer, mid-innings
6. A live player auction
7. Tools
