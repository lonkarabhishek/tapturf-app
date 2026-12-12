# TapTurf tournament + auction UX critique (organiser on the ground)

Screenshots: /tmp/claude-0/s/172804950834/scratchpad/critique/tournament/

## Top issues, worst first

1. **The app cannot run a tournament after creating it.** Where: tournament page, src/app/tournament/[code].tsx:175-179 and :262; src/lib/tournament.ts:10 ("Making or running a tournament is not in the app yet"). The organiser opening their tournament gets a grey line, "Entering results and editing fixtures from the app is coming next; until then, use tapturf.in", and it is not a link. You can't enter or fix a result, swap a fixture, withdraw a team, draw the playoffs or name award winners. Yet the create screen promises "Change, move or add any of them later" (new.tsx:382), "manage it from any phone" (shared/tournament/draft.ts:54) and "under Manage, Awards" (awards copy, seen in 01-new). Fix: a Manage mode on the same page (tap a fixture, then a result sheet with the winner and two scores; edit, move or delete a fixture; withdraw a team; draw the playoffs). Stopgap: a "Manage on tapturf.in" button and honest copy. Effort: L (stopgap S).
2. **You can't link a live scorecard to a fixture.** Where: src/app/tools/cricket-scorer.tsx:56-86 takes free-text teams and overs, no fixture picker. Fix: a "Score this match" button on each fixture that opens the scorer with teams and overs filled in and links it. M.
3. **The format is set before the teams, and there is no sense of time.** Where: new.tsx:220-294. Adding 8 teams quietly gives "Everyone once (7)", so 31 matches (05-new-bottom). That is about 18 hours or more on one turf, with no warning. Fix: ask for teams first. Show "about X hours at Y min a match on 1 pitch" and suggest a number that fits. M.
4. **No match times.** Where: new.tsx:337-354 only has start and end dates. Followers see "To be played" on every card (13-upcoming-home). Fix: first-match time and minutes per match, then times filled in automatically. S/M.
5. **The follower page does not update by itself.** Where: [code].tsx has no polling, only "Pull down for the latest" (:262). Fix: poll every 15-30 s while the screen is open and any match is live. S.
6. **No way to filter matches by team.** Where: Matches tab, [code].tsx:240-256. 31 cards in a flat list. Fix: team filter chips. M.
7. **The points table hides ties and no results.** Where: src/components/tournament-parts.tsx:52-63. The columns are P W L Pts NRR only, so after a washout P is not W+L. Fix: T/NR column when needed, a qualification cut line. S.
8. **Share is buried.** Where: [code].tsx:258-260. It sits under every match card, with no copy-link and no table share. Fix: header share icon, "Share table" for WhatsApp. S.
9. **Getting back to your tournament is slow, and it depends on the phone.** Where: Me > Activity, the fourth section, below "Matches you score" (src/app/(tabs)/me.tsx:564). It lands on the read-only page. Host status is a secret kept on this phone ([code].tsx:71-78), so on a new phone the "You organise this tournament" line disappears. Fix: a pinned "Your tournament" card at the top of Home/Me, role from the account. S/M.
10. **The setup helper needs sign-in before it reads a sentence, then makes you tap again.** Where: new.tsx:561-566 ("Signed in. Tap 'Set it up' again."). Fix: continue automatically after sign-in. S.
11. **Typing teams is tedious and easy to get wrong.** Where: new.tsx:246-294. There is one field per team and no paste-a-list. The ✕ removes a team with no confirm or undo, and its tap target is 31 px wide (measured). The "Titans/Strikers" placeholders look filled in. Fix: paste a list, undo, 44 px targets. S.
12. **Confusing copy.** Where: shared/tournament/plan.ts:50. "With 5 teams it is an even number, so every team plays the same." reads as wrong (08-each-note). Fix: "With 5 teams, pick an even number so everyone plays the same." S.
13. **The auction desk is slow in a loud room.** Where: src/app/auction/[code]/manage.tsx:107-124, 234-258. Each bid is two taps (team, then amount), and every tap waits for the server with all buttons disabled. Fix: optimistic updates, one "+bid" per team. M.
14. **Auction setup and edits are thin in the app.** Where: manage.tsx:375-404, 464. Players are added one at a time. Remove is a hidden long-press, there is no edit, and team and purse changes are "on tapturf.in". A raw "2000000000000" showed on a team line (24-auction-live). Fix: paste a list, tap menu per player, in-app team edits. M.
15. **Companion tools don't connect.** The auction's teams can't become the tournament's teams (auction/new.tsx:30), so you type them twice. Team generator caps at 4 teams (team-generator.tsx:81-86). The NRR calculator is for one match and can't answer "what do we need to qualify?" Fix: "Make tournament from this auction", 8-team generator, NRR what-if in the tournament. M.

## What already works well
- The setup form has good defaults and a live plan summary ("13 matches in all: 10 in the league, then 2 semi-finals and the final").
- The follower page is clean and readable outdoors: played / to play / live counts, a champion banner, awards with real stats, and a points table with NRR.
- The auction desk has strong safety nets: Undo last, a confirm before Unsold drops a bid, keep-awake while live, "Add all" for registrations, and "Sign in and run it here" to take over from another phone.

## Could not check
Signed-in creation and what happens after it (sign-in is blocked here), the Me tab when signed in, a real auction desk session, native sounds and haptics, and Home's focus card for organisers.
