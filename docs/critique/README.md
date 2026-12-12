# Critique, 12 Dec 2026: four people on the ground

Four review agents each played one person, read the code and tapped through the web build at phone size. No code was changed and nothing was written to real data. Full reports: scorer.md, tournament.md, host.md, newbie.md in this folder. Signed-in screens were judged from code only.

Checked by hand afterwards (true in the code): no push notifications (no expo-notifications); Home game cards miss the day (index.tsx:423); "gamesright now" (games.tsx:340); Share score leaves out the live link (cricket-scorer.tsx:408); tournament managing "coming next, use tapturf.in" ([code].tsx:177); tapturf.in links don't open the app (no associatedDomains or intentFilters).

## Ranked, across all four (S/M/L = effort)

### A. Quick wins (S, about one session for all)
1. Home game cards show the day (index.tsx:423). S
2. Missing space in Games empty state (games.tsx:340). S
3. Share score includes the live link when it's on (cricket-scorer.tsx:408). S
4. Innings break banner: "Tigers need 15 off 36" with Share and Start chase. S
5. Scorer: scroll to top on Start; score 48px; "Undo last ball (1 run)"; "0.3-0-5-0"; plurals ("1 over"). S
6. Wicket in one tap for Bowled/Caught; runs only for run outs; rare kinds under Other. S
7. Game share text with day, time, turf, price, spots; share sheet straight after posting; Share pinned for the host. S/M
8. One sign-in wording everywhere ("Continue with Google"); drop "use your tapturf.in account" text. S
9. Plain words: Turfers, Owner-managed, Haptics -> Vibration, "offline" -> "Works without internet", Ask for a slot says WhatsApp. S
10. Settings: show a version, not the build note; add Help and feedback. S
11. Tournament: honest copy plus a "Manage on tapturf.in" button until managing is in the app; share icon in the header; auto refresh while a match is live; T/NR in the table when needed. S
12. Follower score page: result first when finished, title "Result", drop "Pull down" while it updates by itself; a way back to the app from a deep link. S

### B. Medium (one session each)
13. Scorer quick mode: blank names become "Lions 1..8", one-tap Next batter, rename later. M
14. Live link at the top of the scorer with a status dot ("Live, sent" / "Offline, 3 balls waiting"). M
15. Scorer controls for retire-at-N, overs per bowler, rename/replace, change overs. M
16. Host: "Already coming besides you" on the Players step. M
17. Host: requests inline on the game page with Accept all and "x of 14 in". M
18. Turf picker filtered by sport, sorted by distance, saved and recent turfs first. M
19. Tournament create: teams first, "about X hours on 1 pitch", match times. M
20. One place choice shared by Home, Games and Turfs; km or city on every card. M
21. Auction desk: one-tap "+bid" per team with the screen updating at once; paste a player list. M

### C. Large or needs the website / your decision
22. Run a tournament in the app (results, fixtures, playoffs, awards). L. Needs the website's manage API from the app; reads the website code first.
23. Link a live scorecard to a fixture ("Score this match"). M/L
24. Push notifications (game changes, requests). L. Needs expo-notifications, a store build and the server sending pushes.
25. Links open the app (universal links / app links). M. Needs a file served from tapturf.in (website change) and a store build; Expo Go cannot.
26. New users signing up in the app without tapturf.in first. M. Needs to check what the server does for a new Google account.
27. Players: "Can't make it"; host: remove a player. L. Needs website routes.

## Not taken (you decided otherwise earlier)
- Move paused auctions back to Paused, hide the demo group: you asked for paused in Live and a demo dropdown.
- Default theme to System: you asked for Light by default.
