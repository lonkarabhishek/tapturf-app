# Proposed website changes (need Abhishek's approval, one by one)

Nothing here has been changed on tapturf.in, its database or Vercel. Each change is written so it can be approved or turned down on its own. Every permission is checked on the server; the app only shows what the server allows.

## 1. A tagged team owner gets their bid link automatically
Today only the organiser holds each team's bid link and sends it by hand. Tagging an owner shows their profile but gives no bidding.
- Database: one new read function (no new table, no change to existing ones): given the auction code and the signed-in account, return the bid token of the team whose owner tag is that account's username, or nothing.
- Website: a new route, GET /api/auction/[code]/my-team, which checks the sign-in on the server and returns { team, token } only to the tagged owner. The website's auction page gets the same "Bid for my team" button for a signed-in tagged owner.
- App: the "Your team" card's button becomes "Bid for my team" straight away (fetches and keeps the token).
- Desk wording changes from "Bidding still needs the team's link" to "Tagging them also lets them bid for this team from their own TapTurf account."
- Safety: only the organiser can tag; untagging or making a new link (team_token) takes it away at once. Risk: tagging the wrong person lets them bid, which the new wording says plainly.

## 2. Auction notifications after the app is minimised
- Database: a new table auction_follows (auction code, account, phone's push token reference, when, expires after 12 hours), private like the existing push tables.
- Website: POST and DELETE /api/auction/[code]/follow (signed in). The app follows an auction when you open it and turn on "Notify me" (off by default; one tap on the auction page).
- What is sent, from the website's server after a desk change succeeds, through the push setup already live:
  - to a tagged owner: "You were outbid on X", "X joins your squad for 9,000".
  - to followers: each sale, at most one notification every 2 minutes (several sales folded into one: "3 sold: X to Kings for 9,000 and 2 more"), plus paused, back on, finished.
- Not included: the live lock-screen card (iPhone Live Activity / Android live notification). It needs our own app build (now being set up for TestFlight) and more server work. Proposed as a later step.

## 3. Tag a TapTurf profile as a tournament team owner
- Tournament settings already keep owners as team to { name, plays }. Add an optional username: { name, plays, u }.
- Website: the tournament save route checks the username is real and allows tagging (the same rule as auction owner tags) before keeping it. The team's owner line shows @username linking to the profile, with "also plays".
- App: the tournament organiser desk (being built next) gets the same owner tag field as the auction desk.
- No new table; the check is in the existing save path.

## Order and effort (estimate)
1 is small (a function, a route, a button). 3 is small once the app's tournament desk exists. 2 is the largest (a table, two routes, sending rules) [Inference: about a day for 2].
Deploys follow the one-production-deploy-a-day rule.
