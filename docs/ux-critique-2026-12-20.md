# TapTurf app: UI/UX critique, 20 Dec 2026

Asked for: "run some critique reviews to find any ui ux fixes anything at all. Anything we can add or remove etc. Our target audience is cricket playing indian people who prefer ease of use and clear things", scope the whole phone app, report first, several reviewers, his note: "Maybe showing things could be simpler".

How it was done: 32 screens of the app's web build captured at 390x844 (three scroll positions each, read-only against tapturf.in), then four independent reviewers, each with one lens: a first-time player, simplicity and clutter, the organiser and scorer at the ground, phone quality and trust. They read the screenshots and the code. Their findings were merged here, and the ones marked "checked" were confirmed by hand in the code or screenshots. Nothing in the app was changed.

Not covered: signed-in screens were judged from code only (Me, the desk, passport, inbox); nothing was run on a real phone; the website was not reviewed.

Labels: **S** small (under an hour or two), **M** medium (half a day to a day), **L** large. "checked" = confirmed by hand. "[Inference]" = reasoned, not seen.

## A. Wrong or against our own rules (all small)

1. **"Book" is on player screens.** Game page chip "Turf booked" (components/game-parts.tsx:350), Host a game switch "The turf is already booked" (app/game/new.tsx:486, 509), game updates text (shared/games/activity.ts:78, updates.ts:93, 97). Change to "Turf confirmed" and "I've already fixed the turf with the owner". Owner screens also say "Booked" for slot marks, as the website does: your call. S, checked.
2. **Finished matches shown as LIVE.** Home's live tile always draws a red LIVE (app/(tabs)/index.tsx:305), over "RAMSENA won by 13 runs". The live page shows "BATTING ... TARGET 110" on a result, and Search says an auction is "Live now" while Auctions says none is. One status rule: LIVE red, RESULT grey. S, checked.
3. **Host a game pre-picks Football** (app/game/new.tsx:91). A cricket host taps Next and posts football. Pick nothing until chosen, or Cricket. S, checked.
4. **"Needs Google sign-in"** on Go live, the scorer and auction registration (live-panel.tsx:93, cricket-scorer.tsx:167, register.tsx:131), but phone sign-in works there. Say "Sign in with your phone number or Google". S, checked.
5. **Example values look already typed.** NRR shows 63 / 54 next to a 0.00 result; team generator shows 4 names next to "0 players". Start examples with "e.g.", lighter, no numbers. S, checked in screenshots.
6. **"Demos and tests (59)" is public** on Live and Auctions (app/live/index.tsx:474, app/auctions.tsx:292). The website has no such list. Remove, or show only to their organiser. S, checked.
7. **Game Activity repeats the date**: "Sat 21 Nov · Sat 21 Nov, 12:29 PM" (app/game/[id].tsx:315). S.
8. **Trending**: ranks 10 to 20 wrap as "1/0" (hot-list.tsx:99, 30 px box), and all 20 rows say "Very popular this month". S, checked (20 of 20).
9. **Hard to read colours**: owner banner fades to #00C9B7 under white text (about 2.1:1, app/turf/[id].tsx:400); "Host a game here" white on orange (about 2.6:1); the red label on Delete and Block buttons #E5484D on cream (about 2.6:1, components/button.tsx:6). Use pine with cream text, and the theme red #B33535. S, colours checked, ratios from the reviewer.
10. **Search** shows 24-hour times ("17:00"), no "Today", and lists games that already started (search.tsx:144). S, checked.
11. **"Call for prices"** shows on nearby turfs that have no Call button (turf-card.tsx:109). S, [Inference].

## B. Make it simpler (his "showing things could be simpler")

12. **Home for a guest has three menus before any content**: sign-in card, "Get started" (3 rows), 4 round buttons, and later a 4-tile Free tools grid, all going where the tabs already go. Proposed order: one slim sign-in line; one row of 4 buttons: Find a game, Host a game, Find a turf, Score a match; "Games near you"; "Live now" only when something is live. Remove Get started and the tools grid. M, checked.
13. **Home signed in stacks up to 13 blocks**, with "Your form" and "Your stats" both opening Me, and four different gradients. Merge into one "Next up" card and one form strip ("3-week streak · 12 matches · 240 runs · 9 wkts"). M, [Inference] from code.
14. **Games tab**: the first game starts about 600 px down an 844 px screen; it opens on all of India though the Turfs tab knows the city; cards show "Vesu" with no city; the Ready to Play card says "Kolkata 1 · Nashik 1 · Pune 1", which makes the app look empty; day chips repeat the list's own headings. Default to your city, add the city to cards, remove the day chips, make Ready to Play one line under the list, make Ask a small icon. M, checked.
15. **Turfs tab and turf search are big drawings**: 250 px pictures (turfs.tsx:27) fit 1.3 turfs a screen; 66 turfs is about 27,000 px of scrolling. Compact rows (name · km · area · price · Call), pictures only for real photos. M to L, checked.
16. **"Turfs near you" lists only owner-run turfs**, so a 6.2 km turf sits above a 1.0 km one. This follows your "safe version" choice; only rename it "Turfs you can call". S, checked.
17. **Turf page says everything twice**: sports three times, Floodlights twice, an hours chip plus 7 identical lines, identical weekday and weekend price columns, a 30-word owner card. One line under the name ("★ 5.0 on Google · from ₹599/hr · 6 AM to 10 PM daily"), a small "✓ Owner on TapTurf" chip, "Every day: 6 AM to 10 PM", one price column when equal, bottom bar "Call | WhatsApp | Directions" in words. M, checked.
18. **Game page shows 21 "Open" circles** (two screens) and "21 spots left" three times. Show who joined plus one bar "1 of 22 in · 21 spots left". Button "Sign in to ask to join" with "The host says yes. Pay ₹500 at the ground." S, checked.
19. **Tools tab**: Favourites / Recent / All tabs and stars for about 10 tools, "works without internet" 7 times, both a "Score a match" card and a Cricket scorer tile, sport icons that look tappable. One list with recently used on top, one big "Score cricket" and a small "Other sports". M, checked.
20. **Tournament page**: 5 award cards before the tabs, repeated again as "Award race"; MVP and Player of the tournament are the same person. Tabs first; Home tab: Live now, Up next, Table, Latest results; awards in Stats; MVP off by default. S, checked.
21. **Live and Auctions lists**: "Created just now · updated just now" on every card, rule-like section text ("Auctions with no update for 15 min..."), 7 dark Paused cards before Coming up, a sort toggle. One "Updated 2 min ago", Coming up first, Paused folded. S, checked.
22. **Finished auction page** shows the name twice, the dearest buy twice, squads twice, and downloads, posters and history to every viewer. Results: totals, top 3, "See squads"; downloads and posters for the organiser or behind "More". M, checked.
23. **Public profile** puts 6 big medal rows before cricket numbers, then 16 stat boxes. Medals as one row of coins; 4 batting and 4 bowling numbers; the rest behind "All stats". M, checked.
24. **Settings and the guest Me tab**: Font (Standard / Serif / Mono) and "Small" text size; grey lines that restate the choice; guest Me says the same thing three ways. Remove Font and Small; guest Me becomes one line and the two buttons. (The build line under Settings is how you check which update a phone runs: keep it, or hide it behind a long press.) S, checked.
25. **Long forms repeat themselves**: New auction repeats 4 fields, a 37-word help text and 8 colours for every team; scorer squads repeat help lines. One name per team with "More" for owner and colour, or one box "Team names, one per line (paste from WhatsApp)". M, checked.

## C. Match day (scorer, toss, auctions)

26. **No ball can be scored until three names are typed**, and every wicket needs another; the catcher must be typed before tapping Caught. Add "Skip: Batter 3 / Bowler 2" (auto names, rename later) and fielders as chips after Caught. M, checked.
27. **No Retire button**, though the scoring engine supports retiring and the screen can show "Due to retire"; setup has no "most overs a bowler" or "retire at 25 / 30". Add both. S to M, checked.
28. **Wide and no-ball take two taps** on a thin strip; Wicket is half width next to 5. Pad: • 1 2 3 / 4 6 Wd Nb / OUT full width; byes, leg byes and 5 under "More". M, from code.
29. **The toss result is thrown away**: the scorer asks "Who bats first?" again (cricket-toss.tsx:181-184 passes only names). Pass the toss decision. S, checked.
30. **Going live is buried** under Undo, Swap strike, End innings, Share and Abandon, and the shared text is a bare link. Ask "Let others follow ball by ball?" right after who bats first; share "RAMSENA vs B.S. BOYS · 5 overs · live ball by ball: link". S to M, from code.
31. **Long team names push the run pad down** ("SHREE GANESH STRIKERS 19/0" at 48 px). Score big, name small. S, [Inference].
32. **Scorer setup asks ground type first**, and overs is a ± stepper (6 to 20 is 14 taps). Overs chips 5 / 6 / 8 / 10 / 12 / 20; ground type last and optional. S, checked.
33. **App auction desk with 10 to 12 teams**: Sold and Unsold slide below the screen. Sticky bar "SOLD to X · 40,000 | Unsold | Undo", three-column team tiles over 6 teams. M, [Inference] on the scroll.
34. **No result picture** when a scored match ends (WhatsApp groups run on pictures). "Share result picture" filled from the match. M, add.

## D. Trust, sign-in, small text

35. **Sign-in**: Google first, phone second; nothing says who sees the number; a "picture puzzle" warning; the sheet closes on an outside tap in the middle of the OTP; the sign-in screen never says what TapTurf is (football goal, "Lights on. Game on."). Phone first, "Your number is never shown to players or turfs. Your name shows on games you join.", one line "Find turfs and games near you. Score matches live.", cricket art. M, from code and screenshot.
36. **Call and WhatsApp ask a guest to sign in only after the tap.** This is the website's rule too (taps are counted per account), so keep it, but label the buttons "Sign in to call" so it isn't a surprise. S, checked.
37. **A link opened from WhatsApp may have no way back to Home** (no anchor in app/_layout.tsx). Set the tabs as the anchor or show a Home button. S, [Inference], not tried on a phone.
38. **Text too small**: 9 px for auction "Organised by" and player roles, 11 px tool captions, game date tile cut to "SAT, 26 …". 13 px minimum for facts. M, from code.
39. **Ratings have no source** ("★ 4.8"). Say "Google 4.7 (66)". S.
40. **Words this audience trips on**: "Turfers" → "Players you played with"; "Haptics" → "Vibration" (Settings already says Vibration); "Pickup games looking for players" → "Games that need players"; "Sign in to say you're ready" → "Tell hosts you're free". S.

## E. Things to add

41. **"Tonight near you"**: today's games and turfs whose owner marked hours free today, on Home and as a turf filter. M.
42. **"Can call" filter** on turf search, and **saved turfs on Home** with one-tap Call. S.
43. **"My sport", set once** (Cricket): default for Games, Turfs and Host a game. S.
44. **Hand scoring to another phone** (a code or QR) for a dead battery or the innings break. M to L.
45. **Team generator → "Score these teams"**, and clean pasted WhatsApp lists ("1.", "(c)", ticks). S to M.
46. **Local rules**: runs off per wicket (box cricket), "Out (local rule)" for one-tip-one-hand or hitting the net, 8-ball overs. M, how common is [Inference].
47. **Expense splitter with cricket defaults**: Turf, Balls, Tape, Umpire, Snacks, Trophy, 11 to 16 players. S.
48. **Offline**: keep the last lists on the phone and show "Offline, showing saved". M.
49. **Hindi, then Marathi**: a first slice of about 300 lines (tabs, game card and page, join, sign-in, turf page, toss and scorer buttons) is M; the whole app is L (about 3,600 lines written into screens, no translation library yet). Shorten long helper sentences first.

## F. Things to remove

50. "Demos and tests" (see 6); the app tour (5 screens that name the 5 tabs); Tools favourites and stars; "Very popular this month"; Settings Font and Small text; repeated "works without internet"; public counts under about 10 ("Kolkata 1 · Nashik 1 · Pune 1").

## Where reviewers' ideas meet your earlier decisions

- Turfs near you showing only owner-run turfs (16) was your "safe version". Only the label is proposed.
- Ready to Play (14) and the app tour (50) were your asks: shrinking or removing them is your call.
- Call needing sign-in (36) matches the website rule.
- The build line in Settings (24) is how you check updates.
