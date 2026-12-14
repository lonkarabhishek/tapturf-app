# App vs website parity (14 Dec 2026)

Compared against the website's feature inventory (turfer repo, branch claude/local-setup-67g3z1, docs/web-feature-inventory.md, 212 entries). One file per part pair, each entry PRESENT, PARTIAL, MISSING or WEB-ONLY-OK, with APP-ONLY or NEEDS-WEB and a size. Checked by reading code only; nothing was run against production.

## Fixed the same day
- Auction registration from the app was refused by the website (it takes registrations only from its own pages): the app now sends `Origin: https://www.tapturf.in` on that call. Not tested against production (it would write a real registration).
- Tool uses are logged while signed in (POST /api/tools/use), so tool medals count from the app.
- "Call to book them." on a turf page said "book": now "Call the turf to ask for one."
- Signing out of the app no longer signs the account out of tapturf.in and other phones (Supabase signOut scope local).

## Order of work (app only first)
1. Ready to Play and host invites (website already has them: /api/ready, /api/games/<id>/invites, regulars). This is "Looking to play".
2. Tournament organiser desk in the app (results, fixtures, settings, take down), score a fixture live, claim and helpers.
3. Auction desk Live tab: Undo with expect and a label, two-tap Sold, bring up next, +30 s, put unsold back, history; owner bid links opened from a /bid#t= link.
4. Alerts: tap marks read, every type opens its page (table in inventory Part 6 #13), answer buttons on tag and invite alerts.
5. Turf list filters and sorts, free slots for 7 days, turf page details (hours table, prices, facilities, ground size, Managed by, On at this turf).
6. Cricket scorer: more than one saved match, match history (/api/matches), mid-match fixes; live link Public or Private and QR.
7. Repeats in lists (series_id), Regulars; lineup photos, ticks and medals; WhatsApp sharing switch.
8. Reviews in full; owner tools (player reports, ground sizes, analytics).

## Needs his yes or a native build
- Phone (OTP) sign-in and adding a phone number: a native Firebase build.
- Claiming a turf by a code to its listed number: a native Firebase build (a claim checked by hand can be done in the app).
- Counting app turf views and contact taps (log_turf_view, log_turf_contact_click): the app would write to the database itself.
- Website routes that take only their own pages (slot asks, "Did you get a slot?", listing form, map views): need a website change to count app use.
- View counts for tournaments and live scores from the app: website change.
- Host's WhatsApp number and "WhatsApp host": left out on purpose (his rule: the app never shows or sends host_phone).
