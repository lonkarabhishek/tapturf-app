# TapTurf: first-time user critique (newbie, India)

Web build, 390x844, 360x740 and dark, signed out, real read-only data. Screenshots: /tmp/claude-0/s/172804950834/scratchpad/critique/newbie/.

## Top issues, worst first

1. **A new user may not be able to sign up in the app.** lib/auth.ts:34, live-panel.tsx:46, me.tsx:277-311, index.tsx:550-560. Every sign-in prompt says "Use the Google account you use on tapturf.in". If the account is refused, the app says "Log in once on tapturf.in". A new user has none. After 5 steps of Host a game, "Sign in and post" sends them to a website. Fix: create the account on first Google sign-in, and remove tapturf.in from all sign-in text. M (server) / S (text).

2. **The friend's link does not open the app, and the score screen has no way out.** app.json has only `scheme: tapturf` (no associatedDomains or intentFilters); live/[code].tsx:273-274; _layout.tsx has no initialRouteName. tapturf.in/live/... opens in the browser. A deep link into the app lands on "Live score" with no back or Home. A bad code shows only "This is not a live link". Fix: add universal and app links, anchor the stack at (tabs), and add "Open TapTurf" or "More live matches" on the score and error screens. M.

3. **Live is hidden, and when nothing is live it shows auctions.** live/index.tsx:359-450, index.tsx:640. There is no Live tab, and on Home live is the last section. On the Live list, "Live 9" holds 9 auctions, each badged "PAUSED", while "Paused" says 0. The 18 real match results are folded shut under "Finished". "Demos and tests 32" is public. Fix: lead with recent results when nothing is live, move paused auctions to Paused, hide demos, and put Live near the top of Home. M.

4. **Home never says what TapTurf is.** index.tsx:531-555. You see "TapTurf", then "Your games, streak and awards, here". Fix: one line such as "Find a turf, join a game tonight, follow live scores", with sign-in lower down. S.

5. **Home game cards have no day.** index.tsx:423 does not pass `day` to GameCard. A card says "11 am to 1 pm" when the game is tomorrow, and "8 pm" when it is Friday. Fix: pass `day={dayTitle(g.date, today)}`. S.

6. **Games are not near you, and you give your city twice.** games.tsx:79 defaults to all cities; lib/nearby.ts:45. A user in Pune sees "Games you can join" in Amritsar and Deoghar, and the cards show no city or km. Fix: ask once, share it across Home, Games and Turfs, and show km or city on every card. M.

7. **An empty-state title is missing a space.** games.tsx:340. It reads "No beginner gamesright now" or "No open gameswithin 10 km". Fix: add the space. S.

8. **Seven different wordings for sign-in.** "Sign in with Google", "Sign in", "Go to sign in" (passport.tsx:70, which only sends you to Me), "Sign in to join", "Sign in and post", "Log in once on tapturf.in" and "Sign-in did not come back". Fix: use one button, "Continue with Google", the same everywhere and opened in place. S.

9. **Jargon.** "Turfers" (index.tsx:597, me.tsx:383), "Owner-managed" (turfs.tsx:163), "offline" (lib/tools.ts, which reads like "broken"), "NRR", "Haptics" (me.tsx:134). "Ask for a slot" (turf/[id].tsx:503) opens WhatsApp without saying so. Fix: "Players you played with", "Booked via TapTurf", "Works without internet", "Vibration", and "WhatsApp for a slot" with its icon. S.

10. **The Home "Calendar" shortcut is a dead end when signed out.** index.tsx:377. It opens a list of strangers' auctions ("0 players"). Me calls the same screen "What's on". Fix: for visitors, show "Live scores" in that slot, and use one name for the screen. S.

11. **Quick action labels are cut off at 360 px.** index.tsx:405. They read "Find a ga..." and "Host a ga...". Fix: allow 2 lines, or use shorter labels: Join, Host, Turfs, Live. S.

12. **Tools hero shows 7 sport icons with no labels.** tools.tsx:59 (ScoreMatchCard). Fix: label the icons, or drop them. S.

13. **Settings shows a dev note and has no help.** build.ts:2, settings.tsx:72,115. The footer says "12 Dec · stats in Me". The theme line says "Light, whatever your phone uses", and the app stays light even on a dark phone. There is no Help or Contact. Fix: show only the version, add "Help and feedback" (WhatsApp), and default the theme to System. S.

14. **The turf city search looks already filled.** turfs.tsx:268. The placeholder "Pune" looks like a typed value. Fix: "Type your city". S.

15. **The finished score puts awards before the result.** live/[code].tsx. "Player of the match" comes before who won, and the header says "Live score" on a finished match. Fix: show the result card first, and title the screen "Result" when the match is done. S.

## What already works well

- The turf page has a sticky Call button and a clear address, hours and rating. Calling a turf takes 3 taps once your city is set.
- The game page is clear: day, time, price ("Paid at the game, not on TapTurf"), spots left, and a pinned join bar.
- Tools are free with no sign-in; Toss and Team generator are one screen, one big button. Dark mode is consistent.

## What I could not check

I did not check real Google sign-in or account creation, the native tab bar (on web it sits at the top), haptics, the location prompt on a phone, or whether links open the app on a phone.
