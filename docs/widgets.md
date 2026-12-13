# iPhone widgets

Asked for by Abhishek (13 Dec): "add next game and quick tools before tomorrow".

- One widget target, built by @bacons/apple-targets from targets/widget (bundle id in.tapturf.app.widget, iOS 17+), sharing the App Group group.in.tapturf.app with the app.
- My next game (home screen small and medium; lock screen rectangular, inline and circular): "NEXT GAME" or "YOU HOST", the game, Today/Tomorrow and time (India), a live countdown, the venue and players "8/10". With none: "No game coming up · Tap to find one". Tapping opens the game (or Games). The app writes it on every Home load for a signed-in account (src/lib/widgets.ts, key nextGame) and reloads the widget; cleared on sign-out. iPhone also refreshes it about hourly and drops a game 2 hours after its start.
- Quick tools (home screen medium): Toss, Score, Find turf, Games, each opening that screen.
- The same target holds the lock-screen live card's layout (expo-live-activity's files, LA_*.swift); its own setup step was dropped because it clashed with the widgets' (it was taken for the widget target and the build failed), and its Info.plist keys are set in app.json.
- Not in Expo Go; Android widgets need an Android build.
- Tomorrow's build (Abhishek, once, on his computer, in a checkout: npm install, then npx eas-cli@latest build --platform ios --profile production --auto-submit) registers in.tapturf.app.widget and the App Group with Apple and sends it to TestFlight. Then: long-press the home screen, +, TapTurf.
- Checked: expo prebuild makes the target with the App Group, colours, image and both apps' entitlements. The Swift was written without a Mac here, so tomorrow's build is its first compile.
