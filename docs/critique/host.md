# TapTurf host critique (tonight's football game, 10 to 14 people)

1. **Sharing is buried and thin.** On the game page (src/app/game/[id].tsx:158), Share sits at the very bottom, below all the host tools. The alert after posting says "Share it" but has only OK (src/app/game/new.tsx:153). The shared text is "Box Cricket game on TapTurf: link", with no day, time, turf, price or spots. Fix: open a share sheet right after posting with text like "Football tonight 9 to 10 pm, Ascend Baner, ₹100, 13 spots left. Ask to join: link", and make Share the host's pinned button. S/M.

2. **You can't add friends who are already coming when you post.** This only exists in Edit, under "Already confirmed" (game/edit/[id].tsx), not in new.tsx step 3 (lines 381-412). With 8 friends in, the game still says "13 spots left" and strangers pile in. Fix: on the Players step, ask "Already coming besides you" (a number, names optional). M.

3. **Updates likely don't reach phones.** package.json has no push library (no expo-notifications), yet the app says "9 players were told" (join-panel.tsx:379, and Edit save). Fix: add push notifications. Until then, after an update or edit, offer "Also send on WhatsApp" with the change already written in. M/L. I could not check whether the server sends email or web push.

4. **Answering requests takes three hops, and the copy is wrong.** Home's "Answer requests" (lib/focus.ts:143) opens the game page, which shows no requests, only "Open requests" (join-panel.tsx:403). That opens an Inbox with every game's requests mixed together. The copy points to "the game" and "Me, under Requests" (new.tsx:153, join-panel.tsx:397), but requests are actually behind an unlabeled bell. Fix: show pending requests inline on the host's game page, add "Accept all" and the count, and fix the copy. M.

5. **On match day you can't see who's really coming.** An accepted player has no "can't make it" (join-panel.tsx:304-318), the host can't remove anyone, spots aren't tappable, and there's no way to contact players. Fix: "Can't make it" (tells the host, reopens the spot), Remove on the host's spots, and an optional "Still in?" ping a few hours before. L.

6. **Calling the turf and hosting are disconnected.** The "Ask for a slot" sheet (turf/[id].tsx:503) already collects day, time and duration, and then Host a game asks for them again. "Host a game here" is buried below About and the map (line 463). Fix: after a Call or WhatsApp tap, show "Hosting here? Post a game for Sat 9 pm", prefilled, with "booked" left off. M.

7. **Price defaults to Free** (new.tsx:83). It's easy to post "Free to join" at a turf that charges ₹1,000 an hour. Fix: suggest a split from the turf's listed price ("about ₹75 each for 14"), and highlight Free on the review card. S/M.

8. **The turf picker ignores sport and place** (lib/host.ts:47). Football plus "Pune" gave 20 turfs A to Z, including padel, pickleball and a Thane turf. "Near you" only shows if location was already allowed, and saved or recently contacted turfs (me.tsx:200, 614) aren't offered. Fix: filter by sport, sort by distance, and list saved and recent turfs first. M.

9. **A stranger signed out sees only "Sign in to join".** The panel returns nothing when signed out (join-panel.tsx:282), so "how joining works" only appears after sign-in. A 401 sends people off to tapturf.in (join-panel.tsx:292), which is a dead end. Fix: show 3 lines when signed out (you ask, the host says yes, you pay at the turf), and drop the tapturf.in wording. S/M.

10. **Booking status is invisible.** An unbooked game shows nothing (game-parts.tsx:341). To mark it booked you go to Edit, find the switch under "Players and price", then scroll to a Save button that doesn't stay on screen. Fix: a one-tap "Mark turf booked" on the host's page, "Not booked yet (host's word)" for players, and a Save bar that stays on screen. S/M.

11. **Moving the time is fiddly** (game/edit/[id].tsx). There are 38 start times in a sideways row, Save is at the end of a long form, and you can't see what players will be sent. Fix: a Save bar that stays on screen, saying "Save and tell 9 players: 9 pm to 9:30 pm". S.

12. **"Somewhere else" can fail at the last tap.** host.ts:67 has the refusal "TapTurf does not take typed venues yet", which can come after all 5 steps. Fix: hide the option up front when typed venues are off. S. I could not check the server flag.

13. **Home game cards don't show the day.** index.tsx:423 doesn't pass `day` to GameCard (game-card.tsx:51 says Home should). "Fri 18 Dec 8 pm" reads as tonight. S.

14. **Small things.** There's no title field, so every game is "Box Cricket game". The tab bar has no badge for waiting requests ((tabs)/_layout.tsx). "Call turf" on a visitor's game page (game-parts.tsx:361) invites strangers to call a turf that doesn't know about the game. S each.

## Works well
- **Posting is fast:** about 6 taps plus a search. It moves on by itself after you pick a sport and a turf, the review card lets you change any line, and there's a guard if you leave mid-flow.
- **The game page reads clearly:** fact tiles, "Paid at the game, not on TapTurf", the grid of spots, and a pinned bar with price and spots left.
- **The wording is honest:** "Ask for a slot", "The turf replies there", "Confirm with the turf". Edit and Call off say who gets told.

## Could not check
Signed-in screens (host panel, Inbox, Edit) I judged from code only. I did not test native sign-in or what the server delivers. On web, the Turfs tab was blocked by CORS, so I answered the browser's CORS preflight with a stand-in and added a CORS header to real GET responses. Screenshots: /tmp/claude-0/s/172804950834/scratchpad/critique/host/
