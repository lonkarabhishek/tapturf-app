# UX audit (12 Dec 2026)

A read-through of every screen against the Laws of UX. "Fixed" items are in build `12 Dec · ux fixes`.
"Needs your decision" items change the look of the brand, so they were not done without asking.
Nothing here has been checked on a real phone yet, only in a web build and the iOS/Android bundle checks.

## Fixed

### Postel's law (accept what people type)
- Expense splitter, edit turf price: typing `250.50` used to become `25050`. Now the part after the dot is dropped.
- NRR calculator, scorecard maker: overs typed with a comma (`12,3`) now read as `12.3`.

### Peak-end rule and Zeigarnik effect (finish flows well, do not lose work)
- Host a game: leaving after step 1 now asks "Leave without posting?".
- Join panel: declined or full games offer "Find another game".
- Empty states now offer a next step: "Find a game" (Me), "Score a match" (Live), "See trending in India" (Trending), "Search turfs" (Explore), "Try again" (turf search).
- Turf page: tapping a free hour opens the ask sheet with that day and time already picked.

### Error prevention (Tesler's law, Hick's law)
- Decline a join request (Me, auction manage) and Mark unsold (when there is a bid) now ask first.
- Booking requests: Confirm/Cancel cannot be double tapped and show "Sending…"; Cancel is red.
- Schedule: "Cancel this booking" is red.
- Live panel: Sign out asks first. Setup text meant for the developer is hidden in the store/Expo Go build.

### Von Restorff effect (the important thing stands out)
- Cricket scorer: Wicket is a full red button instead of the same teal as the runs.
- Schedule dark mode: booked hours are a visible grey.
- Turf page: unavailable hours are dimmed.

### Fitts's law (tap targets)
- Larger touch area (hitSlop or minimum height) on: request buttons, auction Add/No/small buttons, steppers, host chips, filter chips, edit-turf choices, umpire More and Share.
- Smallest text raised to 11 across the app; auction clock label minimum 11.

### Jakob's law
- "Open requests" in a game opens Me straight on the Requests tab.

## Needs your decision
1. **Brand teal contrast.** White text on #00A699 is about 3:1, below the 4.5:1 guideline for small text. Suggestion: #008489 for buttons and teal text. This changes the look everywhere and should probably match the website.
2. **Accent text contrast.** Pink #FF385C as small text on white is about 3.5:1. Suggestion: use it only for fills and large text.
3. **Home "next up" gradients.** Light text on some gradient ends is low contrast.

## Seen but not done yet (lower priority)
- Home loads live matches and your games one after the other; could load together (Doherty threshold).
- Game page: join panel could sit right under When/Where; it is blank while loading.
- Team generator does not remember the last list; tournament does not refresh by itself.
- Auction: no loading sign while a bid is sending; no sanity check on a custom bid.
- Edit turf: time sheet grouping, closed-days chips; owner home period toggle size.
- Turf search price chip does not show a cap set elsewhere; filters could be in one place.
- Turf page repeats free-hours text; "Turfs nearby" could use the new tiles.
- Host flow shows the turf step even when a turf was picked; Games pick() resets filters.
- Expense splitter Remove has no undo; tournament ✕ has no confirm.
