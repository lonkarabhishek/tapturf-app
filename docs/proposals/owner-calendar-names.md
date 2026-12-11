# Proposal: names and notes on calendar bookings (needs your approval)

Status: proposed, not built. Nothing here has been run against the database.

## Why
The owner Calendar (Manage mode) marks each hour Booked or Free. For an hour the owner marks by hand (a phone or walk-in booking) the database keeps only the mark: no customer name, no note. The calendar also reaches only 8 days ahead, the website's Free slots window.

## What would change (all additive, nothing removed)
1. A new private table, for example `private.turf_slot_notes (turf_id, starts_at, label text, note text, updated_at)`, with RLS on and no grants. `label` would be at most 60 characters (for example "Rahul, 10 players") and `note` at most 140.
2. `owner_set_slot_note(p_token, p_turf_id, p_at, p_label, p_note)` and an extra `notes` field in `owner_slots`. Both behind the same guard Free slots already uses (`private.slots_guard`: an active claim of the caller's own).
3. The public read (`turf_availability`) would not change: players would never see names or notes.
4. Optional, separate decision: a longer window for the owner only (for example 30 days), leaving what players see at 7 days. This touches `private.slots_ahead()` and `slots_max()`, which the website's Free slots and booking requests also use, so it needs care.

## Questions for you
- Should we store a customer's phone number too? I suggest not: it is personal data about someone who never agreed to TapTurf storing it.
- Should managers and staff see the names, or only owners?
- How far ahead should owners be able to mark: 14 days, 30 days, or longer?
- Should notes be deleted automatically some time after the hour has passed, for example after 30 days?
