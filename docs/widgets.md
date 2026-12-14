# iPhone widgets

Asked for by Abhishek (13 Dec): "add next game and quick tools before tomorrow".

- One widget target, built by @bacons/apple-targets from targets/widget (bundle id in.tapturf.app.widget, iOS 17+), sharing the App Group group.in.tapturf.app with the app.
- My next game (home screen small and medium; lock screen rectangular, inline and circular): "NEXT GAME" or "YOU HOST", the game, Today/Tomorrow and time (India), a live countdown, the venue and players "8/10". With none: "No game coming up · Tap to find one". Tapping opens the game (or Games). The app writes it on every Home load for a signed-in account (src/lib/widgets.ts, key nextGame) and reloads the widget; cleared on sign-out. iPhone also refreshes it about hourly and drops a game 2 hours after its start.
- Quick tools (home screen medium): Toss, Score, Find turf, Games, each opening that screen.
- The same target holds the lock-screen live card's layout (expo-live-activity's files, LA_*.swift); its own setup step was dropped because it clashed with the widgets' (it was taken for the widget target and the build failed), and its Info.plist keys are set in app.json.
- Not in Expo Go; Android widgets need an Android build.
- Tomorrow's build (Abhishek, once, on his computer, in a checkout: npm install, then npx eas-cli@latest build --platform ios --profile production --auto-submit) registers in.tapturf.app.widget and the App Group with Apple and sends it to TestFlight. Then: long-press the home screen, +, TapTurf.
- Checked: expo prebuild makes the target with the App Group, colours, image and both apps' entitlements. The Swift was written without a Mac here, so tomorrow's build is its first compile.

## 14 Dec: the rest of the reviewer's widgets (build 10)

Already there (build 8): My next game (home small and medium; lock screen rectangular, inline, circular), Quick tools (fixed four), and the lock-screen live card (Live Activity and Dynamic Island) for live scores, auctions and tournaments.

Added (targets/widget/more.swift; data from src/lib/widgets.ts, each with the time it was written):
- Tools: pick your own four (touch and hold, Edit): Toss, Cricket scorer, Umpire counter, Team generator, Scoreboard, Expense splitter, Find a turf, Games. Small and medium.
- Live score: the match last followed: names, the score line, the chase or overs, the last 6 balls. Small and medium.
- Live auction: the auction last followed: player up, bid, who leads, players sold. Small and medium.
- Sporting streak: weekly streak, played this week or not, the last 8 weeks as bars, best streak and games. Small and medium.
- Player card: name, @username, games, Turfers, medals (no Founding Player badge: it doesn't exist yet). Small and medium.
- Games near you: up to 3 open games with spots left, as Home lists them. Medium and large.
- This week: your games in the next 7 days, hosting marked. Medium and large.
- Tap to toss: an interactive coin on the home screen (heads or tails, the time of the toss). Small.
- My turf: only written from the Manage home of an approved owner or manager (never the admin's look): page views and Call and WhatsApp taps for the chosen days. Never bookings. Medium.
- Lock-screen live cards, new: the umpire counter while counting (over and ball, wickets, extras), and a countdown to your next game within 3 hours of its start.

Not added, and why: Tournament tracker (the Live score widget and the tournament's live card already cover the live match); Weekly goal (TapTurf has no goals to read, and the brief says no made-up data); Founding Player badge (after launch).

How fresh: a widget shows what the app last wrote and says when ("Updated 5 min ago"). The live card moves while TapTurf is open; with the app closed it waits for the server push in docs/live-card.md.
