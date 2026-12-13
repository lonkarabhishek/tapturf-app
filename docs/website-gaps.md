# Website features the app does not have yet (13 Dec 2026)

From a full comparison of tapturf.in (66 pages, every non-admin API route) with the app. Most missed first. Worked through in batches; each batch is logged in docs/sessions.md.

1. Phone (OTP) sign-in: needs Firebase phone auth in the app (a native module and a development build; Expo Go cannot). Decision needed.
2. DONE 13 Dec (batch 1): booking requests, player side.
3. DONE 13 Dec (batch 1): reviews write, edit, remove, helpful, report. Photos still to do.
4. Running a tournament in the app (results, fixtures, awards, helpers, logo): PATCH /api/tournament/[code] and friends. Large.
5. Host a game: repeat games, confirmed players, tags, "one line in" draft: /api/game-series, /api/games/draft.
6. Ready to Play and game invites: /api/ready, /api/games/[id]/invites.
7. DONE 13 Dec (batch 1): tag answers on the game page (I'm in / Remove me, Did you play?). The Passport's Did you play? card still to do.
8. Profile editing in the app: name, photo, username, find-and-tag switch, email switches, linked accounts.
9. Cricket scorer extras: retire, rename, change overs, tag players, POTM card, saving matches.
10. DONE 13 Dec (batch 1): remove a host update.
11. DONE 13 Dec (batch 1): game activity log.
12. Tournament follower extras: activity, summary, squads, certificates, views.
13. Owner tools: ground sizes, player reports and review removal asks, claiming a turf in the app.
14. Auction desk extras: settings after create, logos, player photos, sheet import, pre-selected, to a tournament; register photo.
15. Turf page extras: all free days, what's on at this turf, ground size, suggest info, "Did you get a slot?".
16. Sport scoreboard extras: rename, rules mid-match, set the clock.
17. Passport extras: WhatsApp switch, CricHeroes import, saved matches.
18. Tools: turf session, cricket tournament scorer, Score this game (left out earlier by your choice: "not now").
19. Send your turf (listing request) from Ask.
20. Corporate requests.
21. Small: game pins on the map, live view counts, toss counter, free-hours line on turf cards.
