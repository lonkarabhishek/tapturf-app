# What he has asked for (16 Dec 2026, evening and night)

One list, kept up to date (his ask, 16 Dec 2026: "Yes, make that list"). Each ask is in his words where we have them,
then Done, Partly done or Not done. Done means checked on every screen it applies to (his own Me, other people's
profiles, the tagged player sheet, scorecards, tournaments; the website where relevant), not only built.

Status is filled in at the end of the night's work; see the bottom section for how each was checked.

## Scores, players, tournaments

1. "if user comes and sees a score, and wants to see the player, he should be able to click and see": every player
   name on every scorecard, live score, batting and bowling table and award card can be tapped. A player with a
   TapTurf profile (tagged in the scorecard, or linked through the tournament's auction) opens their profile; anyone
   else opens what this match says about them, with a note that they are not on TapTurf yet.
2. "not even tagged are opening ... Triseries tapturf tournament": checked on the Tri-Series scorecards.
3. "show awards nicely, show user picture if available else show dummy profile pic": award cards with the player's
   photo or a default picture, tappable.
4. "Ball by ball can be a drop down": ball by ball collapsed by default on every scorecard.
5. "Score cards can be nicely shown with switch, instead of scrolling to the end. Think about how google and all show
   cricket scores": result at the top, a switch between the two innings, each with batting and bowling.
6. "Who is the batter bowler etc can be like who bats first type thing": picking the striker, non-striker and bowler
   in the scorer with big tap-to-pick choices, as the "Who bats first?" sheet.
7. "Everything u think is big can be made a drop down" and "important things should be obvious to see ... For atleast
   scoring": long sections collapse; the result, score and top performers are at the top.
8. "Hope scoring and tournaments are showing tournaments and scores the user has": Your scores (scored and played in)
   and Your tournaments (run and played in).
9. "saving matches for sports other than cricket" (his "Do both").
10. "Think things like that and make it AWESOME": look at how good score apps present scores, players, awards and
    tournaments, and fix the gaps without being told each one.

## Stats and profiles

11. "there is no filter for cricket stats yet": the type-of-cricket filter on Me (box and Stats tab), public profiles
    and the tagged player sheet, shown even when a player has played one type.
12. "No user profile has the stats at the top card": Matches, Runs, Wickets in the top card of every profile (his
    own Me and anyone's public profile), 0 when none.

## Earlier tonight

13. Search box placeholder spaced out on iPhone; recommendations before typing; recent searches on the phone.
14. App lists claimed turfs only, "Find more turfs" link to the website; unclaimed turf pages not shown in the app.
15. "Owner managed" removed from the app.
16. Owner photo wording published (terms, privacy, upload line); the 8 owners asked to confirm.
17. Linked scorecards kept forever; Delete in Your matches only takes a match off the phone.
18. The six review answers: Remove my name, a closed account's scorecards offline, sign-out offers to clear the phone,
    auctions in points, CricHeroes out of the listing, contact page.
19. Critiques after updates, thinking about privacy and user experience fully.
20. Point 4 (photos waiting for their owner's confirmation: keep showing or hide): waiting on him.

## Added 16 Dec 2026, 17:37 to 17:44 UTC

21. "Finished scores, tournament or auctions can be shown nicely too!!": a results view for a finished match,
    tournament (winner, final, awards, table) and auction (squads, top buys), the result obvious at the top, photos,
    tappable players.
22. "Things which are big can be clickable as well": a big item can be a card that opens its own screen, besides
    dropdowns.
23. "Put them in one screen and have a button to score another. Like if i click on Host a tournament show my
    tournaments first below that Start a new tournament button and then the rest. Same for auctions, same for live
    scores etc": each tool opens on my items, then a Start new button, then the rest.
24. "For scores, show who is the scorer on the scorecard".
25. "Give option to delete matches, tournaments etc for the scorer, organiser", "As well in the same first screen",
    "confirm twice and thrice with way like type Delete to confirm delete", "Update privacy accordingly", and his
    answer "Delete stats too": the deleted match's player stats go too. Needs website and database changes; proposal
    sent for his yes before anything is built on the server.

## Added 17 Dec 2026

26. "Cricket Stats filter lives at the top! Over medals. Bro this is bad redesign it nicely pls" (his screenshot of
    /u/turfer15). Done on public profiles (web test: the pill inside the card, the choices with their matches, the
    numbers change). Same control on the Me box, Stats tab and player sheet: built, not seen (needs a sign-in).
27. "when a tournament is Running (and a tournament can last days) show Awards leaderboards. And also show other
    stats leaderboard as well". Done: Stats tab with nine leaderboards and an Award race while running (web test on
    the Tri-Series; numbers match the official awards; the running state checked with a stand-in).
28. "Your matches in the me tab can be a drop down as well". Done: Live now open, Finished and Tagged in folded, with
    Delete on your own. Built, not seen (needs a sign-in).
29. "For tournament organisers, no need of Rounds and all. Only matches". Done: one Matches list (web test).
30. "fixtures should be able to share on WhatsApp just like the webapp". Done: Share fixtures picture (web test of
    the picture; the share sheet itself only on a phone).
31. "adding or deleting a match should be easy in tournaments". Done: Add a match on the Matches tab, Delete this
    match in its More. Not driven in a test (needs the organiser's phone).
32. "Can we add an option there to mail us for more limits?". Done in the app (the website already had it). Not
    seen (needs a sign-in).
33. "If turf photos arent available can we show lovely art ... Similar for other games as well". Done: original
    drawn scenes for 11 kinds, on games, turf cards, tiles and turf pages (web test).
34. "when clicked on create a new tournament or new score match it just opens in the same page, i want it to be
    next". Done: their own screens with Back to the list (web test on the scoreboard; the scorer and tournament use
    the same way).
35. "the name of this coild back to score a match". Done: "Score a match" (web test).
36. "Tournament should have an organiser tag". Done: "Organised by <name> ›" (web test on the Tri-Series).

## Added 17 Dec 2026, morning

37. "Just app is fine for now" (website Delete buttons): nothing on the website.
38. Bug: "I started a tournament from my account in android phone and then tried to manage it from Iphone. It shows my
    tournaments but doesnt let me manage". Fixed: the app now asks the server for this phone's access, as the website
    does. Not tested signed in.
39. "on user profiles, we havent added tournaments awards yet. Those are importance pls add them". Done (his "Yes,
    deploy it"): website de29da0 READY, no database change. Real data: @karanmore shows MVP of the TapTurf Tri-Series,
    @gaurav_doshi Best fielder; the app shows it under the profile's top card and opens the tournament (web test
    without a stand-in). Gap: a tournament the player runs themselves is not counted.
40. "Once everything is done, send a fresh build". Done: iOS build 16 (1.0.0) finished and uploaded to TestFlight (submission a5d1f36d finished, no error); App Review not submitted.

## Added 17 Dec 2026, App Review

41. "Do a final review before we submit today" / "Check everything apple needs and see if we have it" / "Or follow
    their guidelines". Done: docs/app-review-check.md (review only, nothing submitted).
42. "Do both", then confirmed in full: "Yes to both items from the final review ... App Store submission stays
    paused".
    a. Ask TapTurf's permission step (Apple 5.1.2(i)). Done: published (EAS update group e9060d51) and in iOS build
       17 (EAS 2c2cec10, finished 08:03 UTC, uploaded to App Store Connect, submission 66c1abc5 finished with no
       error; not submitted for review). A card before the first
       question names Claude by Anthropic and what is sent, Allow or Not now; the profile photo and turf photo
       uploads ask the same once; Settings, Privacy and terms has "Use Anthropic's AI" to take it back. Web test:
       card shows, nothing sent before Allow, Not now closes, Allow lets a question go, the switch off brings the
       card back. Not seen on a phone; the photo prompts need a sign-in, not run.
    b. The abusive words filter (Apple 1.2). Done (his "Yes, deploy the website abusive words filter and apply the
       database file"): website 62763b8 deployed to tapturf.in (READY), then 20270127_abuse_filter.sql applied; in
       production every function's md5 matches the tested copy, 16 triggers are on, the 37 shared cases answer the
       same, and the Terms line is live. Not run for real: a refused post on production (that would write real data). Checked: 7 unit tests, 119 PGlite checks, every
       website suite; every public text in production read first: only one trips it, an account named "Bsdk".
43. (17 Dec, from his iPhone on "Ask about this match") "Remove the stray comma" in "To answer, your question" and
    the footer "Check with the turf before you go" reads oddly on a match screen. Done: the card says "To answer your
    question, the last few questions in this chat (this one too), ..." (kept "this one too" so it still says the
    question itself is sent); the line under the chat now fits its screen: a match ("from this match's scorecard ...
    The scorecard itself has the final word."), a tournament ("from this tournament's table and scorecards ... The
    table itself has the final word."), turfs and games keep the turf line. The app has no Ask on auction screens,
    so nothing changed there. Web test on the Tri-Series match and tournament and the Turfs tab. Text only, as an
    update; no new build.
44. (18 Dec) "Yes, start on it": tapturf.in links open the app when it is installed (iPhone universal links,
    Android App Links). Done in code, not live: app.json claims www.tapturf.in (associatedDomains; an Android
    verified link filter for /turf, /game, /u, /live, /tournament, /auction); src/lib/appLink.ts turns the three
    website-only pages into the nearest screen (Host a game, an auction's big screen, an owner's bid link with its
    token); website branch claude/app-links adds /.well-known/assetlinks.json (upload key; the Play key to add).
    Waiting on him: the Associated Domains tick for in.tapturf.app, the Play App Signing SHA-256, his yes to the
    website deploy, and to new builds (iOS needs one more Apple review).
45. (19 Dec) "Bro tell me if we show all turfs now on the app. Will it be a problem?", then "Do the safe version".
    Done, published 19 Dec (update 7d8972d5): the Turfs tab, search, map, trending and nearby lists show every
    active turf (4,333 on 19 Dec, 21 claimed). Claimed turfs are as before (cleared owner photos). Unclaimed turfs
    show only name, area, address, sports and a map pin, drawn with their sport; their copied rating, prices and
    photo are dropped in one place (src/lib/map.ts listingOnly), and their page (src/components/unclaimed-turf.tsx)
    has Claim this turf (the website's claim flow) and Report or remove this listing (an email to info@tapturf.in
    with the turf filled in: "Something here is wrong" or "I own it: take it off TapTurf"). Web test: Pune tab with
    unclaimed turfs and no rating or price on them, no image anywhere that is not an owner's, the unclaimed page,
    the claim link (/my?claim=<id>&owner=1), the report sheet, and a claimed turf's full page unchanged.
46. (19 Dec, his iPhone screenshot) "when searching, its not pulling user pics. I know Pratik Luniya has pic".
    Cause: Search's People rows always drew the plain person icon; the search answer already carried each
    player's photo. Fixed: the row shows the photo, or the player's initial when there is none (src/app/search.tsx,
    a lead picture on me-parts Line). Web test with a stand-in sign-in and a stand-in answer (photo shown, initial
    shown). Published 19 Dec (update 7d8972d5).
47. (19 Dec) "Pratik Luniya was an owner of a team in this tournament and he was also best bowler. He doesnt look
    tagged and also his profile doesnt show the award". Cause: award names were matched to profiles through the
    auction's players only, never its team owners (the app's tagForName, and the website's profile awards,
    lib/profile/trophies.server.ts namesIn); the stats already counted playing owners. All three Tri-Series owners
    (Pratik Luniya, Ravindra Parate, Maulik Vadnere) are tagged and marked as playing. Fixed in both: a team owner
    who is tagged and plays counts by that name. App: web test on the real Tri-Series, Best Bowler now shows
    @pratikluniya with his photo; MVP and Best Fielder unchanged. Website: branch claude/owner-awards f7d7f14, suites
    pass; his profile's award shows once it is deployed (cached up to 10 minutes). Nothing published or deployed.
48. (19 Dec) "Broo check this auction. Players doesnt look right" (KPL season 8 mini auction, 7hsxkkawt9cc). Cause:
    the website's player import read any file that wasn't an Excel workbook as CSV text, so a picture (most likely
    an AI-made image with content-credential data inside) became 400 junk "players" (353 with broken characters or
    markup). Not the app (it has no import). Fixed on website branch claude/import-guard (2e19709, 8cf1bd1):
    pictures and PDFs refused before reading, picture-like text refused, junk rows skipped, and the server refuses
    such names. Auction suite 104 pass. Not deployed; the auction's data untouched (his call: organiser redoes it, or
    a database clean-up on his word).
49. (19 Dec) "Allow 30 teams to be in an auction asap / On every platform", "Deploy asap", "Yes, the migration can
    drop and re-add auction_teams_id_check to allow 30 teams", "Also adding players shouldnt have problems /
    Atleast 500 players should be able to add". Website commit ecb07d7 (MAX_TEAMS 30, sheet 500, desk route 200 KB,
    big screen strip three rows over 16, poster three columns), database file 20270128_auction_30_teams.sql (team
    id check 1 to 30; four functions with only their numbers changed, md5-guarded; PGlite 82 checks). App: shared
    auction files copied (30 teams, 500 a sheet); app lists stack, so 30 teams fit (web test with a stand-in
    30-team auction, no sideways overflow). Unchanged: 500 players in all, 300 waiting registrations. Tournaments
    still take 16 teams. Live 19 Dec: website deployed, database file applied and checked, app update e83fa938.

50. (20 Dec, relayed) "Ask for a Slot option make it very clear when user taps that this is just enquiry and not
    availability of turfs. Give a good popup before they see. Do this on priority". Done on website branch
    claude/slot-ask-notice (09cb816) and in the app (notice before the form, every tap). Tested in a browser on both.
    Not deployed or published yet: waiting for his yes.

51. (20 Dec, relayed) "across turf pages which are not claimed, mention that the data here is used which was available
    on public. If the turf is not claimed, we aren't responsible for things. If you want to report, report the turf",
    "Update privacy accordingly if necessary". Website 088ecda (notice under the name, Report this turf, privacy
    #turf-listings) and the app's unclaimed page. Not deployed or published yet: waiting for his yes.
52. (20 Dec, relayed) Whether his own phone numbers show anywhere on TapTurf, and to remove them if so. Checked read
    only and reported to him (the numbers are deliberately not written here: this repo is public). Nothing changed yet.
53. (20 Dec, relayed) "Bro see this bug where if next match is not fixed yet, it shows null vs null" (with a
    screenshot of Nashik Premier League S3 on the Live tab). Fixed in the app, not published yet (waits for his yes):
    the tournament card's Next line is built by nextMatchLine in src/lib/tournament.ts and never prints a missing
    team: "Next: Final · teams not set yet" while a playoff place is not filled, "Next: Qualifier 1 · A vs B" once it
    is, "Next: Csk vs Mi" for a league match as before. Checked in the web build against real tapturf.in data, read
    only: no "null" anywhere on Live. The website did not have the bug (its line already says "Next: Final", and it
    hides the Next line while a match of the tournament is live), so no website change and no deploy.
54. (21 Dec, relayed) "I think confirming account with Apple and google is broken when someone logs in through phone
    and wants to add apple or gmail / Fix it asap / On app". Cause found in the database, read only: adding Apple was
    refused for every Apple account (private.google_link_problem said 'bad' unless the sign-in was Google), and the app
    then said "Couldn't reach TapTurf". Both app attempts on 19 and 20 Dec were Apple, both refused this way. Adding
    Google was not refused anywhere (one linked on the website on 20 Dec; no app attempt with Google reached the
    server). Fix: website repo, branch claude/link-apple, supabase/migrations/20270129_link_apple.sql (takes Apple;
    md5-guarded; PGlite check link_apple 42 checks, and account_links 420 with it layered). NOT applied: waits for his
    yes. It needs no website deploy and no app update: the published app already sends Apple the right way. App commit:
    honest messages (a refusal no longer says "Couldn't reach TapTurf"; "Link another account" is named only when
    Settings shows it) and the prompt no longer promises emails to an Apple address (only Google gets TapTurf emails).
    Not checked on a phone: Google or Apple cannot be signed in to from here.
55. (21 Dec, relayed, with two screenshots) "Tried but shows error like in first photo / In second can we show all
    linked emails and accounts and give an option to remove if necessary?" The first photo is the Me tab card "Turf
    tools could not confirm this sign-in". Read only in production: the Apple sign-in just before his message (04:45
    UTC) is an Apple ID that shares no email with TapTurf; the database keys a Google or Apple session by its email, so
    it matches that sign-in to no account for turf owner tools (and an Apple ID like that can't be added to a phone
    account: no email). Done in the app (not published): Settings has "Ways to log in" (app/sign-ins.tsx,
    components/sign-in-ways.tsx), also at the top of Link another account: every way in and its email, the one this
    phone uses marked, Remove only on the way that was added (never the account's own, so never the last), asked first
    and confirmed with an OTP or Google or Apple again. Adding a number to a Google or Apple account, or removing it, no
    longer says "log out and log in again": the app confirms Google or Apple on a throwaway session and the website
    takes it as `self` (website branch claude/link-apple, 7952b94, test:account 176; needs a website deploy, his yes).
    The Me card now says owner tools are not open with this sign-in and what to log in with. Checked in the web build
    against a stand-in (Google account with a number: list, Remove asked first, DELETE sent, number gone; the list on
    Link another account). Not checked: a phone account removing Google or Apple (needs a real phone sign-in), any of it
    on a phone. Not done: making an email-less Apple ID work with owner tools (a bigger database change).
56. (21 Dec, relayed) "Also if link is opened in the app we dont get any back option on the app", "No way to come out
    from tournament like to go to home or any other tab! Not even hamburger menu or profile or bottom menu displayed",
    then to me directly: "Fix it as well pls". Cause: a link that opens the app cold put its screen alone in the stack,
    with nothing under it. Fix: app/_layout.tsx unstable_settings initialRouteName '(tabs)' (Home is always under a
    linked screen, so the header's back arrow is there and leads to the tabs), a Home button where the back arrow would
    be if a screen still has nothing under it, and the tabs' screen is named Home (the arrow read "(tabs), back").
    Checked in the web build, opened cold on a tournament, a live score and a turf: the arrow is there and leads to Home
    with the tabs. Not checked on a phone.
57. (22 Dec, relayed, app only) Dark mode: "1. Rn its default is light so leave it / 2. Only sections rest goes green,
    like the bg should be black / 3. Pure black". Done in the app, not published: Colors.dark is a pure black page
    (#000000), the sections and cards pine (#2A3B30), chips and selected states a lighter pine (#3B5244), text colours
    raised so each reads at 4.5:1 or more on the pine sections. Light stays the default and is unchanged (green text now
    uses theme.link, the same colour as before in light; 17 places and the cricket toss). Checked in the web build, dark
    and light: Home, Games, Live, Tools, Turfs, Me, Settings, a tournament, a turf, the cricket toss and umpire counter.
    Over the air, no store build (the splash screen and other native colours are unchanged). Not checked on a phone.
58. (22 Dec, relayed) "In app, can we also add toss counts like on the web?" Done in the app, published 22 Dec on his
    "Publish it" (update group 0a80bdc8-9f87-405e-87c6-1da3e5f5d75c): over the
    Cricket toss card, "1,570 tosses flipped on TapTurf since Oct 2026", the website's own line and number
    (shared/tools/tossTotal.ts copied from the website, GET /api/tools/toss-total, components/toss-total.tsx), counting
    up on arrival, nothing shown under 100 or without an answer. A toss finished on the screen adds one only while signed
    in, since the app counts a toss only then (a guest's would drop off again on the next visit). Checked in the web
    build, light and dark: the real count shown, a guest flip leaves it, a signed-in flip adds one (the use itself
    blocked). Over the air.
59. (22 Dec, relayed, with a screenshot) "Second tournament nashik premier league is finished still shown here for
    some reason". Cause, read only in production: its final has a result (Champions: RAMSENA) but one league match was
    never played or taken out (Match 1, RAMSENA v V.S.N BOYS), and the Live list's database read gives the first match
    with no result as next without looking at the final. Fix, not applied: website branch claude/link-apple 8066e10,
    20270130_live_finished.sql (live_browse and turf_events_now answer finished and no next once the final has a
    result; PGlite 231 checks); app (published 22 Dec with the new pages): a finished one goes under Finished. The
    database file was applied 22 Dec on his "Apply the database fix" (production's bodies match the file). I had said no
    website deploy was needed: wrong for the app. The website's route rebuilds each tournament and dropped finished, so
    NPL S3 lost its "Next: Match 1" at once but stays under Coming up in the app (18 of 19 played) until a website deploy
    passes finished on. Deployed 22 Dec on his "Deploy with Archived" (website f9b6623, dpl_9Q8rSpCFWNAcHU38Y3xNUDxheEM4,
    READY): the Live list says finished for NPL S3 and the four other tournaments whose final has a result, and the
    app's Live tab (the published update) files NPL S3 under Finished. The website's Live page has the Archived fold
    too (5 tournaments in it then). The tournament's own data is not touched (the organiser can take the unplayed match out).
60. (22 Dec, relayed) "Spl looks like demo, why is it there? Also the one above it shouldnt be there too. Its not
    updating for so long so it should go into bottom", "Maybe add an Archived section for live", "And add those",
    "Which havent had any updates in the last 3 days" (Archived published 22 Dec with the new pages). Spl, read only: a real player's tournament (not his, not
    TapTurf's), made 13 Dec by an account created the day before, its only one; teams A, B, C, D, 9 matches, none
    played, never changed since. Nothing about it was changed. Done in the app, not published: Live has an Archived
    fold at the bottom (closed): every tournament with no match on and no update in the last 3 days, finished or not
    (ARCHIVE_AFTER_MS). Display only. Checked against the real list: Archived holds Mridul cricket League, The Poisson
    Sheild, Spl, Intellinum Premier League, TapTurf Tri-Series. The website's Live page already sorts by last update
    (stale ones last); it has no Archived fold (that would need a website deploy).
61. (22 Dec, relayed, with 4 screenshots of another cricket app's pages) "Can we also in our app make the live match,
    and tournament pages like this? I like the layout here / Can we replicate similar but with our design language? /
    Everything should be crystal clear. Also, add tabs like ball by ball okay and in that show it over wise. / Make it
    awesome!! Then push it to the testflight or if over the air is possible like that and i can test / Let it have
    some critiques review it too". Done in the app, published 22 Dec (update group 3e6c3f35-4ea2-459a-8f8b-53f8d7f4c913): TapTurf's own look, nothing copied. Match page:
    the score (or the result) in a pill in the top bar; tabs that scroll, the open one underlined (components/
    scroll-tabs.tsx): Live (Summary once finished), Scorecard, Ball by ball, Info, Squads, Points table (a tournament's
    match). Ball by ball (components/over-cards.tsx): one card per over, newest first, the over and the score after it,
    the bowler to the batters, a chip per ball, the runs and wickets; a tap shows every ball in words. Info: teams,
    tournament, match, type, overs, players, batted first, started, venue, status, match ID, who scored it, share,
    report, delete for the phone that started it. Tournament page: tabs Overview, Matches, Points table, Leaderboard,
    Stats, Teams, About (with share and QR code); the big card on Overview only, one line on the others. Two
    reviewers (design, from screenshots in light and dark; code) and their fixes: tabs higher on the tournament page,
    one story once there is a champion ("Not played", "Winner" not "Leading"), readable extras chips in light mode,
    clearer over cards, the innings break, delete and report kept in every state, run-out batters, 44 point taps, the
    live status read aloud, the full commentary back (in each over). Not done: points table polish, award wording
    (both from the website's shared code). Over the air.
62. (22 Dec, relayed) "Match details and tournament details should also show venue". Done: both always have a Venue
    row; a tournament's match without its own venue shows the tournament's turf, which opens its page; "Not given"
    when there is none.
63. (22 Dec, relayed, with a screenshot of Magnetic Premier League - 5) "When clicked on the tabs like overview or
    matches it changes screen scroll, i dont want it to change the scroll". Cause: the big card showed on Overview
    only, so every other tab moved the row of tabs up. Done in the app, published 22 Dec (update group 4bb714ab): the same card on every tab,
    and each tab at least a screen tall, so a tap leaves the page where it was (checked on all 7 tabs, light and
    dark); a link far down a tab (a "See all") brings the row to the top. The match page works the same way.
64. (22 Dec, relayed, with 2 screenshots of a finished MPL - 5 - GIRLS - FINAL match) "This info can go under summary
    of the match if its finished and the latest 8 balls can be removed not needed", then "Remove Info tab", "Above
    Awards okay?", "Sorry", "Below awards section". Done in the app, published 22 Dec (update group 4bb714ab): a finished match has no Info
    tab; Summary has the match details under the awards, then the quick links, Scored by, Share link, Ask, Report and
    (for the phone that started it) Delete. The "Latest 8 balls" card is gone from Live and Summary (the score card
    keeps "This over"; Ball by ball has every over). A live match keeps its Info tab.
65. (22 Dec, relayed) "And if match is live, awards should show as leading awardee like that". Done in the app, published
    22 Dec (update group 4bb714ab): while a match is being played its awards show under the score card, each marked "Leading", as a
    tournament's are before its end; once finished, the match's awards without the mark.
66. (22 Dec, relayed) "And show summary score nicely bro. Like rn golden team's font is big and the next team is small
    / We are used to Star sports type summary". Done in the app, published 22 Dec (update group 4bb714ab): a finished match's score card lists
    both innings in batting order at the same size (team, score, overs), the winner in lilac, the result under them.
    Then "Like scores of both teams", "With highest batter and opposition bowler": under each innings its top batter
    (left) and the other side's best bowler in it (right). A live match keeps the batting side large.
67. (22 Dec, relayed) "Also on user profiles, show if they have organised a tournament, auction or match is being
    scored by them etc", "As well", then "Keep scoring now". Built, nothing applied, deployed or published: a new
    database read (website branch claude/profile-activity c04118c, 20270131_profile_activity.sql, PGlite 220 checks:
    public profiles only; the Live and Auctions pages' own rules; never a private or taken-down one; no "Scoring now"
    for a scorer who turned "Scored by" off), GET /api/profile/<u>/activity, "Runs on TapTurf" on the website's
    /u/<u> and a privacy line; in the app the same section on a player's profile (Scoring now, Tournaments organised,
    Auctions run), shown only once the website has the route. All three done 22 Dec on his "Do it today": website
    deploy 5875c02 (READY), 20270131_profile_activity.sql applied (production body md5 b487df9030bf72b2e26ae7e6a64af30f
    as the file; anon only), app update group b395a213-73f9-4bb7-966c-5a741983d22a. Checked on tapturf.in/u/magnetic_i
    and in the app's web build: 2 tournaments and 2 auctions, read only.
68. (22 Dec, relayed) "Bro a user should be able to share his stats easily / Give an option in the me tab to share
    profile as well as stats". Done in the app, published 22 Dec on his Allow (update group af33166e): two buttons on the Me tab's profile card. Share
    profile opens the phone's share sheet with the profile link (tapturf.in/u/<username>); with no username, or the
    profile not public ("Let others find and tag me" off), it says so and offers Edit profile instead of sending a
    link that opens for nobody. Share stats opens a picture card (src/components/stats-card.tsx): name, @username, the
    Me box's own numbers (matches, runs, wickets; one kind of cricket when picked, then without best figures),
    best batting with SR, best bowling with economy, fours and sixes, catches, Turfers and medals; any 0 left out;
    someone with no cricket gets games, Turfers and medals. Shared as a picture (or the same words and the link as
    text); nothing is uploaded. Checked: the card rendered in the web build with sample numbers, tsc, eslint, iOS and
    Android exports. Not checked on a phone (the share sheet itself) or signed in on the web.
69. (22 Dec, relayed) "Every team max bid ... show every team's max bid on the full screen as well as on phones,
    websites etc ... Should'nt occupy too much space but need to show", then "Make this on all app, website, big
    screen etc and deploy it asap". Website deployed 22 Dec (505c562, READY): every team's max bid on the big
    screen, the watch page and the desk. The app already showed each team's "max" on its Teams list (watch, owner,
    desk); not changed, so no app update before the auction.
70. (22 Dec, relayed) "we need to make sure that our system holds for the Yuva Auction coming up on 23rd dec / Its big
    one bro", "27 teams and i think starts at 2pm / But check everything now only". Checked read-only; report sent.
71. (22 Dec, relayed) "Broo we should be able to share stats for other players too", then "Also stats sharing isnt on
    web yet? Make it available for web too pls". Built, not published or deployed: in the app, Share stats next to
    Share profile on every public profile (the same picture card, "PLAYER STATS" and "<name>'s stats" for someone
    else); on the website (branch claude/share-stats-web), Share stats on /u/<u> for anyone (a 1080x1350 picture
    drawn from what the page already shows, public profiles only) and Share profile for visitors. His answers (22 Dec,
    relayed): "1. Yes 2. Yes / Wait for video": app published 22 Dec (update group 8a6df2b3); the website part is to
    be deployed after the Yuva auction ends (a check-in is scheduled for 23 Dec, 10 PM IST); the MP4 waits.
72. (22 Dec, relayed) "can you make a highlights sharing option for auctions as a mp4 video?", his answers (top buys,
    squads, bidding wars; shorter with fewer teams; anyone; during too; "It should make on phone apps itself so no
    storing of it on our databases"). Plan only, sent. Then (his Allow on a card, 22 Dec): "add the TapTurf watermark
    on the video, but keep it subtle so it isn't distracting": in the plan (a small, semi-transparent wordmark in a
    corner of every card).
73. (23 Dec, relayed, with a screenshot of the website's auction page on an iPhone) "Bro this max bid is what u added
    right", "Can we rename it to Max Bid", then "Deploy now". Website deployed 23 Dec (4e026d6, READY): "Max Bid
    90,000" on every screen, without "pts" (which wrapped onto a second line), never split; checked again on a
    27-team stand-in (none cut) and live on tapturf.in. App: the Teams list's "max 90,000 pts" is now "Max Bid 90,000"
    ("Squad full" when full). Published 23 Dec on his "Publish app now" (update group 89db971f, build label
    "23 Dec · Max Bid label").
74. (23 Dec, relayed) "Bro is there a way i can see how many people are logged in the app?", then "Add it after Yuva".
    Queued for after the Yuva auction: a small admin-only card with signed-in app use (by the app's user agent: last
    24 h, 7 days, ever; Android; all signed-in active). Ask him where it lives (app, website or both) and show the
    look before it goes live. Guests can't be counted (nothing identifies them).
75. (23 Dec, relayed) "Can we also make live notifications on through over air?". Answered, nothing turned on: the
    lock-screen live card (off since his 15 Dec "lets just not give live notifications") is one switch in the app
    (LIVE_CARD_ON in src/lib/liveCard.ts), so it can go over the air for iPhones on the store build (native part in
    since build 7); not in Expo Go, nothing on Android. Without the server part (docs/live-card.md: a website route,
    a small table, APNs sending, and an APNs key he adds in Vercel) the card moves only while TapTurf is open.
76. (23 Dec, relayed) "In share stats, can we include profile photo as well if available?". Built, not published:
    the app's stats card shows the player's photo in a cream ring on the turf picture's edge, top right (the card as
    before when there is none; a long header wraps before it; Share waits up to 4 s for it to load; Google photos
    asked at 256 px). Website picture (held branch claude/share-stats-web, 4680d11): the photo top right, the name
    made smaller to fit beside it; only our uploads and Google photos are read. Publish and deploy on his word; the
    website part after the Yuva auction, as before.
77. (23 Dec, relayed) "Also include any tournament awards while sharing the stats". Built: the app card lists the
    player's tournament awards as their public profile shows them ("TOURNAMENT AWARDS · 5", three, "+N more"; the
    card grows to fit and the sheet scrolls on a small phone; on the Me tab read when the card opens, none for a
    private profile, and Share waits for them). Website picture: the same, on the held branch (54ca6db). His
    "U can push it directly" (relayed) answered a post I wasn't sent, so the publish waited for a yes I could see.
    Published 23 Dec on his Allowed message ("Go ahead and publish the app part directly"), photo and awards in one
    update: group feb7f5bd, Settings label "23 Dec · stats card photo and awards". Website part after Yuva.

78. (23 Dec, relayed) "Train our ai to answer answer about auctions as well please / I saw couple of questions". Found
    them in the Ask log: "is the auction possible from remotly by owne?", "How to host auction", "How to do auction
    procedures", "I need to organise an auction", "Hariyadhana premier league auction live" (all got the one-line
    pitch). Website (branch claude/ask-auctions, 5a69406, NOT deployed): ten more auction answers in code (how to run
    one, owners bidding from phones, base price, Max Bid, sets/icons, big screen, editing mid-auction, clock, undo,
    unsold) and a named auction found among the public ones with a link. App (committed, not published): such a link
    opens the app's own auction screen. Deploy and publish on his word.

79. Website stats sharing (his "2. Yes", 22 Dec, for after the Yuva auction; with the photo and awards of 23 Dec)
    DEPLOYED 23 Dec, midnight IST, once Yuva was done (270 sold, 15 unsold): main 9222f41, dpl_HGHzgqTjBF7tJTzH3aWBD3pPHdiV
    READY. Checked live: /api/og/stats/<user> a 1080x1350 PNG (noindex, a minute on the CDN), a missing user 404,
    the profile page's Share stats button, a profile with an uploaded photo draws it. Not seen live: the awards block
    (neither profile checked has awards; drawn and checked locally only). The website's CLAUDE.md still says "NOT
    deployed" for it: corrected with the next deploy (no deploy for a note).

80. (23 Dec, relayed) "Broo can you make the video update as well?", then "Website first". Built, NOT deployed (website
    branch claude/auction-video, 3b2738f): "Highlights video" on an auction's watch page (live "so far" or finished,
    once a player is sold), drawn and encoded as an MP4 on the phone (H.264 720x1280, 30 fps), shared or saved, never
    uploaded; title, numbers, top 3, bidding war, steal, spender, every squad, end card, faint TapTurf mark; 34 s for 2
    teams to 61 s for 27, 75 s at most. Tested in a browser on the stand-in (ffprobe checked); not on a real phone.
    Deploy on his word. The app version comes later (a store build).
81. (23 Dec, relayed) "I want it really really amazing", "Instagram reel sharing worthy". Done on the branch (db63e87):
    1080x1920 Reel size (720p fallback), living stage, camera push, price punch with flash, burst and SOLD stamp,
    confetti for the #1 buy, the top buy on the title card; 57 s at 1080p is about 29 MB. His "Then deploy alo" and
    "All" (relayed) answered posts I wasn't sent and that chat has ended, so the deploys and the app OTA wait on a
    yes in this session.

82. (23 Dec, relayed with the post it answered) "Deploy all". Done: website main 3a0a871, dpl_Dk3HXk7Y7ttRp5F4JY6VnH5Lb79W
    READY (the highlights video, Reel version, and Ask TapTurf's auction answers and named-auction lookup); app
    update group f29c4ec2, Settings label "23 Dec · auction links in Ask". Checked live: the watch page carries
    "Highlights video", the history route answers, no runtime errors in the first minutes; Yuva's real data makes a
    73 s video (top 3, a 45-bid war, 27 squads three a scene). Not checked live: the assistant's answers (asking it
    writes a row to its log) and making a video on a phone.

83. (24 Dec, relayed) "New request / Can we make highlight reels for tournaments as well?", "Even more nicer", "Sexier".
    Built, NOT deployed (website branch claude/tournament-reel, c63c30b): "Reel" beside Share on a tournament's page,
    made on the phone like the auction video (1080x1920 MP4, never uploaded): title with champions or leaders,
    numbers, quick-cut results, points table, run/wicket/sixes leaders, records, the final as a face-off, the
    champions under a gold trophy with fireworks and confetti, awards, end card; giant drifting words, light sweeps,
    whip cuts; under 75 s (a 6-team league with semis: 53 s, 29 MB). Tested through the sheet on a made-up
    tournament; not on the real page in a browser, not on a phone. Deploy on his word.
    DEPLOYED 24 Dec on his word ("Make both of these live now"), c63c30b, dpl_3AcUT6kFdbufDmGScqayxwSUAS1g. Checked
    live, read only: a real finished tournament's reel made in the browser (52.8 s, 28.8 MB); a part-way one says "so far".

84. (24 Dec, relayed with his words) "When will app has the ability?", then "Add the button first" (of two options:
    a button now, the full in-app video later in one store build with the tournament reel).
    Built, NOT published: on a finished auction's Results tab, under "Watch the highlights", a "Make a highlights
    video" row opens https://tapturf.in/auction/<code> in the phone's browser, where "Highlights video" makes it.
    The bare domain because the app claims only www.tapturf.in links, so the browser gets it and the site redirects
    to www there (checked live, read only). [Inference] a redirect inside the browser won't hand it back to the app;
    not checked on a phone. JS only (expo-linking, expo-web-browser already in the build), so an update can carry it.
    Tournaments get the same once the tournament reel is deployed. Publish on his word.
    PUBLISHED 24 Dec on his word, update group bc375cf8-befa-4089-ab34-e1cb6f4d2865, Settings "24 Dec · highlights video link".
    The same button for tournaments in the app: may be built, ask before publishing.

85. (24 Dec, relayed with his words) "When i opened the link it opened the link in the app back", "Also make sure that the
    button of highlight reel is clicked when going to the web".
    Built, NOT deployed or published. Website (branch claude/video-links, b26cff0): www.tapturf.in/video/auction/<code>
    and /video/tournament/<code>, the pages themselves (no redirect) with the highlights sheet opening by itself; no
    app-links rule covers /video/ now or ever did, on iOS or Android. App: the auction row and a new tournament row
    ("Make a highlights reel", Overview tab, once a match has a result) open those. Website deploy first, then the app
    update ("24 Dec · highlights stay on the web"). Not checked on a phone.

86. (24 Dec, relayed with his words) "Can we make something like a video game highlight like players and bowlers
    bowling and batting actually and highlights are made", "Just like cricket highlights of international
    cricketers", "But with whatever u think", "Also its Turf Cricket so according to the game type okay".
    SAMPLE made, not wired in, not deployed (website branch claude/match-reel-3d, b76f426): one real box-cricket over
    (. 1 6 6 6 W) in 3D: floodlit netted box, generic figures in team colours, TV-style cameras, score strip, SIX/OUT
    and FIFTY cards, two replays, honest line. 57.9 s, 1080x1920, 36 MB, 12 min to make here (software 3D). The full
    match version only if he likes it.
    (24 Dec, in this session) "Nah bro, can you add sounds and maybe the characters little realistic": version 2 made
    (02c50f4): synthesised sound timed to the picture, shaped players with faces, kit, names and numbers. 32 MB.
    (24 Dec, in this session) "Add more details", then picked all of Players, Ground, Action, TV graphics: version 3
    made (7ba7856): muscled players with hair, collars and fingered gloves; worn pitch, LED scoreboard with the real
    score, bench and spectators who cheer; shot styles, the bowler's bound, a dive and throw, the keeper, the whole
    side round the catcher, the bat raised for the fifty; stat cards, ticker and fall of wicket from the scorecard.
    60 s, 35 MB. Not deployed.
    (24 Dec, relayed with his words) "Over arm means standing and bowling": version 4 (070dd50): box and gully over
    arm, and box or gully with no style saved, now bowl from a standing start, no run-up (my call for plain box,
    said so); proper and open keep the run-up, under arm unchanged. 60 s, 35 MB. Not deployed.
87. (24 Dec, in this session) "Highlights doesnt look like cricket highlights it looks like an over", "It should be how
    Australian cricket on youtube put highlights for games in 5 mins", "Show key moments and all".
    SAMPLE made (website branch claude/match-reel-3d, 62d7741), not wired in, not deployed: the whole match as a
    highlights package in our own look: title, innings cards, every wicket, six and milestone of both innings, the
    close finish and the winning runs, five replays, innings summaries with top batters and bowlers, the chase
    equation, WIN card, result with player of the match. Real box match: 34 moments, 4 min, 71 MB at 2.2 Mbps.
    Rendering here took about 63 minutes of computer time (software 3D, no graphics chip).
88. (24 Dec, relayed with his words) "https://github.com/multica-ai/andrej-karpathy-skills ... Can you and every
    session learn about this and work accordingly pls": read its CLAUDE.md myself; working by it in this session
    (think first and say assumptions, simplest code, surgical changes, checkable goals). Other sessions: his to tell.
89. (24 Dec, relayed with his words) "Go as far as you can for the match highlights video man! Full creative freedom
    you have. FULL", "You can even add commentary if you want": commentary captions for every moment (the
    scorecard's names and numbers only, tested), runs-per-over bars on each innings summary, both innings ball by
    ball on the result (ffe6d00). No spoken voice: a browser can't record speech into the video without a speech
    service. Full sample re-made: 4 min, 71 MB. Not deployed.
90. (25 Dec, relayed with his words) "Can we not open turf pages in the app please?", "1. Yes correct" (turf links
    stay in the browser, tournament, auction and game links still open the app), "2. No, in the app give a link of
    that turf and make it open on the browser"; asked here, he picked "Keep app page + link". Done, not live:
    website branch claude/turf-links-web drops /turf/* from Apple's file (needs a deploy); app.json drops the
    Android /turf/ filter (needs a store build); the app's turf page and unclaimed turf page get "Open on
    tapturf.in", opened in the in-app browser so it never comes back into the app (needs an update).
91. (25 Dec, his brief) "fundamentally rethink and redesign the entire visual experience of our TapTurf Match
    Highlights" ... "perfect ONE complete cricket delivery" first: a new engine (website branch claude/replay-engine,
    d708398, not deployed): CC0 rigged players in kit, IK posing with the bat in the hands, authored bowling and a
    lofted drive, solved ball flight, a venue lit by the real sun at the match's time, a director of 11 shots, one
    broadcast strip from the scorecard. The 0.2 six rendered by day and by night (15.6 s each). Not done: other
    moments, the full match, landscape, commentary, a button, a real phone.
92. (26 Dec, relayed with his words) "Bro i would like to have this Tapturf minis instead of the highlights", "Full
    match story", then "BRO I LOVE THE VIDEOS", "PLEASE ADD SOUND AS WELL", "AND ADD THE BUTTONS LINK IN THE APP TOO".
    Website (branch claude/minis-button, 41887ea, NOT deployed): "Make a Mini" under the score of a finished cricket
    scorecard; its sheet makes the whole match as his cartoon Minis with sound on the phone; /video/match/<code> opens
    it. App (not published): "Make a Mini" on a finished match's Summary, under the score, opens
    www.tapturf.in/video/match/<code> in the phone's browser (the highlights row). Both wait for his word; the app row
    only works once the website is deployed.
    Later that night (relayed, his words): "DEPLOY THE AI FIX, videos and everything once", "Make sure to add it on
    the app too plej", "Use TapTurf's sounds", "add for the second innings how many runs to win", "add the match type
    at the very bottom". Website deployed in one go (662c0f4: the Ask TapTurf fixes, watching an auction lists the live
    ones and a typed city beats the picked one, plus Make a Mini with TapTurf's own sounds, the runs needed in the
    chase and the match type at the bottom). App: the Make a Mini row, and Ask's "Auctions page" card opens the app's
    own Auctions screen (the city fix is the website's answer, so the app needs nothing for it).
93. (28 Dec, relayed with his words) "Can we hide Turf Tab if person is outside of India? And instead show our boost
    Padel scoring or any other sports scoring", "for people outside of india we need to make sure that they use it to
    score their sports and all". Built on branch claude/abroad-score-tab (not published): outside India, by the phone's
    time zone (lib/region.ts; unsure or UTC keeps Turfs), the Turfs tab gives its place to Score: Padel first and large,
    then every other sport the app scores, each opening its scorer with the sport picked. India unchanged. Not changed,
    for him to decide: Home's Find a turf buttons, Get started's turf step, Games' turfs link and its Indian games,
    Search, Ask TapTurf, Saved turfs, turf pages.
    Then "Make it personalised so much! I love it": a match still going comes first ("Carry on"), the sport scored last
    on this phone is the big card, else the one picked for the phone's time zone (lib/scorePicks.ts, our own picks
    by region), else Padel; the rest follow in that order.
94. (28 Dec, relayed with his words) "clicking on the profile photo should open it in like whatsapp dp", "For
    completeness of app". Branch claude/abroad-score-tab (not published): on a profile (yours on Me, anyone's public
    profile) the photo opens large over black (components/photo-viewer.tsx): tap or the close button shuts it, Android's
    back too, iPhone also pull down and pinch to zoom; a Google photo is asked for at 800 px (lib/photoSize.ts); your own
    has "Change photo"; initials open nothing. Small photos in lists still open the profile.
95. (28 Dec, relayed with his words) "Also can we show all details of turfs which are claimed?", "On the app". Branch
    claude/abroad-score-tab (not published). A claimed turf's page in the app now shows what the website's shows and the
    app left out (lib/turfDetails.ts, the website's own rules): the owner's yes/no facilities (parking, washroom,
    changing room, water, cafeteria, coaching, equipment) with the free-form list; hours from the opening and closing
    time when there are no hours by day (7 of 25 claimed turfs had no Hours in the app), one "Every day" line when all
    agree; "From the owner, set on <date>" over owner prices (12 of 25); "Managed by @name" in the owner banner, from
    public.turf_managers (public profiles only), linked to their profiles; "Good to know" with "From public reviews,
    updated <month>" (2 of 25). Booking-app names come out of About and Good to know as on the website
    (shared/utils/bookingApps.ts, copied at 15106e9). Ground sizes and members-only notes: no claimed turf has any yet.
96. (28 Dec, relayed with his words) "just for my account can u add the toggle for me to test india vs outside of
    india?". Branch claude/region-test-toggle, off the published 28 Dec build (not published). Settings has "Testing:
    only you see this", India or outside India: Automatic (the time zone), India, Outside India; the tabs follow at
    once. Shown only when the signed-in account's id matches a SHA-256 fingerprint kept in lib/region.ts (the id, his
    email and number are not in the app). For anyone else, or signed out, it is Automatic and a choice left on the
    phone goes back to Automatic. Display only.
99. (28 Dec, relayed with his words) "Can we show views and all for everything live as well", "Not watching live,
    instead views", "Unique viewers", "Say unique views or just say views", "It could be logged in or out doesnt matter
    and also it should be the sum of apps plus website views"; small counts shown ("Nah show"); auctions left out for
    now. Branch claude/live-views (not published; no website or database change). "N unique views" (the website's own
    count of website and app together, signed in or out, one phone or browser a link an India day) on a live score,
    a tournament's header, and the live and paused cards of the Live list. Found: Android phones sent "okhttp" as
    their agent, which the website's bot rule refuses, so no Android view was ever counted; the app now names itself
    (TapTurf-App/<version> (<platform>)). Unique is now the first view of the India day, as the website counts it.
    PUBLISHED 1 Jan 2027 on his "Yes, publish the views": update 7d374954 (with the turf list, commit a95d44c), kept in
    1991ac08 (commit 438d57e).
97. (28 Dec, relayed with his words) "give a list option for turf searching alongside the map option / Add a toggle
    at the top for ease", "should like youtube video on the app with distance calculated and any other label like last
    played or trending etc", "Turfs near me should be ease". Branch claude/turf-list-view, off the published 28 Dec
    build (not published). Turf search has Map | List at the top (Map first; the last one picked is kept) and Near me
    beside it (asks for the location only on the tap). List: full screen, big 16:9 cards (components/turf-video-card.tsx)
    with the distance on the picture's corner as a video shows its length, Trending #N (the map's own top ten) or Owner
    on TapTurf on the other corner, then the sport's mark, the name, place, price, rating, and what this phone knows
    (saved, looked at N days ago, open 24 hours; lib/turfLabels.ts). Not yet: "You played here" and "Free hours today"
    (each needs a read of its own).
    PUBLISHED 1 Jan 2027 on his "Yes, publish the list": update 7d374954 (commit a95d44c), kept in 1991ac08.
100. (28 Dec, relayed with his words) "lets try to make the videos in the app itself", "We can push a new update
    through it". Branch claude/mini-in-app (not published; no website change). On a phone, Make a Mini opens
    src/app/mini/[code].tsx: the website's own Mini page in the app's web view (so its film, sound and iPhone fixes are
    the website's), with a script put in before the page loads (lib/webFile.ts SHIM) that hands the finished file to
    the app in pieces when Share or Save video is tapped; the app writes it to its cache and opens the share sheet
    (Save Video, WhatsApp, Instagram). The phone stays awake on that screen. Only an update: the web view, files,
    sharing and keep-awake are in the app already, no store build. Tested: the pieces against node (4 tests); the
    script in a real browser on a 45 MB Mini (byte for byte, from Share and from Save video); and the live page in a
    test browser: it made a 162 s Mini (H.264 and sound) and handed it over whole. Not tested on a phone.
    PUBLISHED 1 Jan 2027 on his "Publish for everyone": update 1991ac08 (commit 438d57e).
102. (1 Jan 2027, on his card) Auction views, his answer "Total since Dec 5": "N views" (never "unique": repeats are
    in it; every count from 1) under the auction's name on its page and on its card in the Live page's Live and Paused
    lists. The sum of the website's page views of /auction/<code> itself since 5 Dec 2026 (sub-pages left out), read
    with the anon key from public.auction_views. App branch claude/auction-views-app (not published); website branch
    claude/auction-views (1419768: the database file 20270203_auction_views.sql and its check, NOT applied). Website
    page views only: app screens are not counted. Goes out only after the file is applied; before it no line shows.
    PUBLISHED 1 Jan 2027 on his word ("Publish auction views"): 20270203_auction_views.sql applied to the live
    database first (checked: its answers equal the direct sums, the anon key may call it and still cannot read the
    table), then update group 7dd6b60c-a2a0-43ca-96d4-a888b68f10b4, commit f5210db, built on the live 1 Jan (2) build.
85 follow-up: website DEPLOYED (8252569, dpl_6Ger3GqZfMd87E3mApSF1sraQPBr) and app PUBLISHED (43273c5a-ed58-4ea7-b77a-cb9605fb3719,
    "24 Dec · highlights stay on the web") on his "Deploy and publish both". /video/ pages checked live, read only.

## Status

Checked on 17 Dec 2026 in the web build of the app (Playwright, real tapturf.in reads, no writes), plus iOS and
Android bundle exports. The web build is not a phone: the phone check is his. Last updated with "17 Dec · finish the rest".

1. Done. Every name in the batting and bowling tables, the awards and the hero is a button. Checked on the
   Tri-Series match 0o24pmqmn7np: 11 names linked (underlined, ›), Rushab opens /u/rushab; Rahul Tambuskar (no
   profile) opens the match sheet. Not separately checked: an old scorecard with no tournament and no tags (all its
   names open the match sheet by the same code).
2. Done. The Tri-Series had no tags in its scorecards; its players now link through the tournament's auction.
3. Done, with one gap: award cards show the profile photo when the linked profile has one, else a default picture
   with the initial. Every Tri-Series winner checked had no photo, so I have not yet seen a real photo on a card.
4. Done on live scores (Ball by ball and Runs per over are closed drops). The scorer's own screen has no ball by ball
   list; its full scorecard is a drop.
5. Done on live scores: result hero, then one innings at a time with a switch.
6. Done (17 Dec, "finish the rest"). Striker, non-striker, bowler and who bats first are big two-column buttons.
   Web test drove it: players added, hold to start, Who bats first, then "Asha on strike", "Ravi at the other end",
   "Meera bowls" as 68 px buttons, then the scoring screen.
7. Done (17 Dec). Drops on live scores, the scorer's full scorecard, tournament rounds, Me's matches (Live now,
   Finished, Tagged in), Me's upcoming games (3, then Show all), an auction's Squads tab (each team folds), its
   Players list (20, then Show all; search lists every match) and its Results (top buys 3 then all, each squad folds,
   unsold folded). Web test on IDPL yqfwdo2cedpn: 4 squads folded, one opens. Me lists not seen (need a sign-in).
8. Done. Your scores (scored and played in), Your tournaments (run and played in; 16 players qualify today).
9. Done. Two football boards kept, the first reopened (web test).
10. Ongoing by its nature ("make it AWESOME"). Done for it since 16 Dec: tap any player, awards with photos,
    innings switch, leaderboards and award race, organiser tag, sport art, fixtures picture, finished views.
11. Done on public profiles (checked /u/rushab: All cricket, Turf (box cricket) · Overarm) and Me (shows when you have
    played a match). The tagged player sheet shows them when stats exist.
12. Done on public profiles (checked /u/rushab: 6 matches, 20 runs, 3 wickets). Me's box shows the same three.
13. to 18. Done on 16 Dec (each tested then; see docs/sessions.md).
19. Done on 16 Dec: an independent review, its safe fixes shipped, his answers applied.
20. Done (17 Dec, his "Hide until confirmed" and "Yes, add it"): no unconfirmed owner photo shows, and the read
    that lets a confirmed one show (20270126_owner_photos_cleared.sql) is applied; today it lists 0 of 37.

Added items, as of the second 17 Dec update ("17 Dec · mine first"):

21. Done (17 Dec). A finished match shows the result hero, awards and innings switch. A finished tournament leads
    its Home with "The final" (web test on the Tri-Series: Parate Warriors won by 19 runs, opens the scorecard), then
    Champions and awards. A finished auction's Results has sold, spent, dearest buy, top buys and every team's squad
    (the squads were already there; my earlier "not yet" was wrong, the test had not scrolled to them).
22. Done (17 Dec). Cards open their own screens, and a profile's Matches, Runs and Wickets open their breakdown
    (web test on /u/rushab: Runs opens "Rushab's batting" with 20 runs, 3 innings, 7* highest, SR 181.8). On Me the
    numbers open the Stats tab, as before.
23. Done. Scorer and scoreboard web-tested; Auctions web-tested with a desk on the phone (yours above Start an
    auction); Host a tournament built the same way but not driven (needs a signed-in account).
24. Done (17 Dec, third update): "Scored by <name> ›" under the score in the app and on tapturf.in, only for a
    scorer signed in with a public profile, switch in Settings and on the website's Profile. Checked on the real
    scorecard u13w1r7nwtjp (opens /u/turfer15); the Tri-Series names nobody (its scorer is not public or was not
    signed in).
25. Done (17 Dec, third update), with one gap. Delete on the mine-first lists (Your scores, Your matches, Your
    tournaments, Auctions' Yours), the server says what goes, then Delete typed, the stats go too, a tournament
    takes its matches, at once. Privacy and terms updated. Checked: PGlite (1181 checks), a web test against a
    stand-in server. Gap: not run for real on a production item (nothing of ours to delete), and a non-owner's
    refusal was checked in PGlite only. The website has no Delete button for tournaments and auctions yet (the app
    has them; the API is shared).
