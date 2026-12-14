# App Store listing drafts (14 Dec 2026)

Copy these into App Store Connect. Everything marked [Check] is something only you can confirm. Character limits are Apple's.

## 1. App Information

- **Name** (30): `TapTurf: Turfs, Games, Scores`
- **Subtitle** (30): `Find turfs. Join games. Score.`
- **Category:** Sports. Secondary: Health & Fitness (or none).
- **Privacy Policy URL:** https://www.tapturf.in/privacy
- **Support URL:** https://www.tapturf.in/privacy (it shows info@tapturf.in). [Check] Apple wants a page with a way to reach you; a contact page would be better if you have one.
- **Marketing URL** (optional): https://www.tapturf.in
- **Copyright:** `2026 TapTurf`

## 2. Promotional text (170)

`Find turfs near you, call them in one tap, join a game tonight, and score your match ball by ball. Free.`

## 3. Description (4000)

```
TapTurf is the free app for people who play on turfs: find a turf near you, join a game, and score it live.

FIND A TURF
• Turfs near you on a map or a list, with photos, prices, hours, sports and ratings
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
| Contact Info: Email Address | Yes | App Functionality | Sign in with Apple or Google gives it; game emails |
| Contact Info: Phone Number | No | | [Check] The app never asks for one. Accounts made by phone on the website have one, but the app does not collect it |
| User Content: Photos or Videos | Yes | App Functionality | Profile photo; turf photos (owners) |
| User Content: Other User Content | Yes | App Functionality | Games, join request notes, game updates, reviews, reports, Ask TapTurf questions |
| Identifiers: User ID | Yes | App Functionality | The TapTurf account id |
| Identifiers: Device ID | [Check] No | | The push token is used only to send notifications. [Inference] Apple generally counts advertising or vendor IDs here, not push tokens; Expo's docs are the place to confirm |
| Location: Precise Location | Yes | App Functionality | Turfs and games near you, Ask TapTurf "near me". Linked: [Check] choose "Not linked": the position is used for the answer and, as far as I can see in the code, not kept with the account [Inference] |
| Location: Coarse Location | Same as above if you prefer to declare both | | |
| Usage Data: Product Interaction | [Check] No from the app | | The app sends no analytics. The website counts signed-in tool uses and contact taps, but the app does not log those |
| Diagnostics | No | | No crash or analytics SDK in the app |
| Financial, Health, Contacts, Browsing, Search History, Sensitive Info, Purchases | No | | |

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
TapTurf helps people find sports turfs, join local games and score matches. No payments are taken in the app; players contact turfs directly.

To try it without an account, tap "Skip for now":
- Turfs tab: turfs near you, Call and WhatsApp buttons.
- Tools tab: Cricket toss, Live cricket scorer, scoreboards.
- Live tab: live scores, tournaments and player auctions.

With Sign in with Apple: Games tab to ask to join or host a game; Me tab for your profile.
The "auction" is a draft for amateur cricket leagues: team owners pick players with points or play money. Nothing is bought, sold or paid.
Blocking and reporting: on any player's profile ("Block or report"), and on a join request. Settings > Blocked players to unblock.
Account deletion: Me > Settings > Delete my account.
Widgets (My next game, Quick tools) and the lock-screen live card for scores and auctions are optional extras.
```

## 8. Screenshots

6.9-inch iPhone, 1290 x 2796, 3 to 10. Drafts made from the web build of the app are in `docs/screenshots/` (see the note there). They are close to the iPhone but not identical (fonts, the map, the status bar). [Check] Best: take them on your iPhone 16/17 Pro Max (or Plus) from build 8, on these screens, in this order:
1. The sign-in screen (night turf)
2. Home with games near you
3. Turfs near you (map or list)
4. A turf's page with Call and WhatsApp
5. Live cricket scorer, mid-innings
6. A live auction
7. Tools tab
