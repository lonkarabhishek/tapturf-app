# App Review check, 17 Dec 2026 (TapTurf 1.0.0, iOS build 16)

Review only. Nothing was submitted to App Review.

## How this was checked

- Apple's App Review Guidelines (developer.apple.com/app-store/review/guidelines, the page says last updated
  Oct 16, 2026) and App Store Connect help on what a first submission needs, read today through a web-fetch agent
  (developer.apple.com is not in this session's network allowlist, so I could not open it directly).
- The app's code (/home/user/tapturf-app, commit bf62ce2) and the website's code (de29da0, live).
- A fresh-install run of the app's web build in Playwright (real tapturf.in reads, writes blocked). The web build is
  not a phone.
- Expo's API for build 16 and its upload. App Store Connect itself: I have no access from here (its API needs a key
  only he can make), so anything inside App Store Connect is his to see.

## Verdict

NO-GO until one fix lands (5.1.2(i), below). Everything else is GO or is his to fill in App Store Connect.
One risk (1.2 text filtering) is his call.

## Must fix before submitting (me, with his yes)

**5.1.2(i), Ask TapTurf.** Apple: "You must clearly disclose where personal data will be shared with third
parties, including with third-party AI, and obtain explicit permission before doing so." The app only says
"Answers are written by AI". It does not name Anthropic and does not ask first.
Fix: a one-time card before the first question: what is sent (the question and what the page shows, never phone
or email), to whom (Anthropic, Claude), with Allow and Not now; a switch in Settings to withdraw. About 1 hour.
Ship it as an EAS update and as build 17, and attach build 17 so the binary itself has it.
[Inference] An update alone may reach the reviewer (a fresh install looks for one for 6 seconds at start), but a
build removes the doubt.

## His decision (risk, not a known blocker)

**1.2, filtering of user content.** Apple asks for "a method for filtering objectionable material from being
posted", plus report, timely response, block, and contact details.
- In place: AI check on profile, review and owner photos (rejected before storing); review tips and notes refuse
  phone numbers, links and @handles; reserved usernames; Report and Block in the app; Terms say zero tolerance and
  "We look at every report within 24 hours"; contact info@tapturf.in.
- Missing: no filter on typed text for abuse: game descriptions, join notes, game updates, display names,
  usernames (reserved words only), scorecard team and player names, tournament and auction names.
- [Inference] Apps with report, block and a 24 hour promise often pass 1.2, but the guideline names filtering, so a
  reviewer could cite it. A word filter (English, plus common Hindi and Marathi abuse in Latin letters) is a website
  and database change: it needs his yes, and it would not need a new app build.

## GO (checked)

| Guideline | What I checked | Result |
| --- | --- | --- |
| 2.1 Completeness | Fresh install: sign-in, guest, every tab and tool, 0 page errors, 0 server errors (web build) | GO; phone check his |
| 2.1 Review access | Guest mode and Sign in with Apple, no demo account needed | GO |
| 2.3 Accurate metadata | Listing draft docs/app-store-listing.md | GO after his fixes below |
| 2.5.2 / updates | EAS Update changes screens, not the app's purpose | GO |
| 3.1 Payments | No purchases; auctions use points | GO |
| 4.2 Minimum functionality | Tools, scoring, games, turfs, tournaments, auctions, native screens | GO |
| 4.8 Login services | Sign in with Apple first on iOS, beside Google and phone | GO |
| 5.1.1 Privacy policy | Link on sign-in screen and Settings; tapturf.in/privacy live | GO |
| 5.1.1(v) Account deletion | Settings, Delete my account | GO |
| 5.1.1 Permissions | Location, photos, camera strings; microphone off | GO |
| 5.1.2 Privacy labels | Draft covers Anthropic under Other User Content | GO; two [Check] rows his |
| 5.2 Intellectual property | Owner photos hidden until confirmed (0 of 37 today); Google reviews credited; drawn art is original | GO |
| 5.3 Contests | Auctions and tournaments carry no money | GO |
| Export compliance | ITSAppUsesNonExemptEncryption false in app.json | GO |

## His, in App Store Connect

1. Build: attach build 17 after the fix (build 16 uploaded, submission a5d1f36d finished; Apple's processing state
   is only visible to him).
2. Screenshots: 6.9 inch iPhone set, all from the latest build; retake screenshot 2 (it showed an unclaimed turf and
   turfs now show drawn art). iPad not needed (the app is iPhone only).
3. Description, keywords, support URL, privacy policy URL (https://tapturf.in/privacy): from the draft.
4. Copyright: the draft says "2026 TapTurf"; he said "2026 Abhishek Lonkar". Pick one.
5. Category Sports; pricing Free; availability (India, or more).
6. Age rating questionnaire: answer user-generated content Yes.
7. Content rights: Yes, it shows third-party content (Google reviews, with credit).
8. App Privacy: enter the draft's answers; settle its two [Check] rows (precise location not linked; search history
   not collected).
9. Review contact (name, phone, email) and review notes: say guest mode works, Apple sign-in works, and how Report,
   Block and Delete account are reached. No demo account; if he gives tapturftest@gmail.com, check its password
   first.
10. On his iPhone, with the TestFlight build: open, sign in with Apple, open each tab, run a toss and a score, delete
    nothing real.

## Open, not blockers

- Audit (docs/mobile-product-audit.md): P0 none open. P1: universal links (off since build 10), accessibility not
  tested on a phone. P2: connections, sending support from the app, private attendance.
- His asks (docs/his-asks.md): all Done. Gaps: 25 Delete not run on a real item; 32, 38 not tested signed in; 39 a
  tournament the player runs is not counted.

## Since this review (17 Dec, later)

- 5.1.2(i): fixed. Ask TapTurf asks first ("Before you ask", naming Claude by Anthropic and what is sent, Allow or
  Not now); profile and turf photo uploads ask once; Settings, Privacy and terms has the switch. Published (EAS
  update e9060d51) and in iOS build 17 (uploaded to App Store Connect; not submitted for review).
- 1.2: fixed. The word filter is live on tapturf.in (deploy 62763b8) and in the database (20270127 applied):
  routes refuse with a plain message, database triggers have the last word. One existing account is named and
  usernamed "Bsdk" (a Hindi abuse acronym): his to look at in the admin; the filter leaves existing rows alone.

## Left before submitting (all his, in App Store Connect or on his iPhone)

1. Attach build 17 (not 15 or 16) once Apple shows it processed.
2. Screenshots from build 17; retake screenshot 2.
3. Copyright: "2026 TapTurf" or "2026 Abhishek Lonkar".
4. App Privacy: enter the draft; settle its two [Check] rows.
5. Age rating questionnaire (user-generated content: Yes); content rights: Yes.
6. Review contact and notes (guest mode, Apple sign-in, where Report, Block and Delete account are, that Ask
   TapTurf asks before sending anything to Anthropic, and that typed text is filtered).
7. On his iPhone with TestFlight build 17: sign in with Apple, each tab, a toss, a score, Ask TapTurf's card.
