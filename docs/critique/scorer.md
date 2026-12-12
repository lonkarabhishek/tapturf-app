# TapTurf cricket scorer: UX critique

I walked the whole flow on web at 390x844: setup (blank and with names), scoring, over change, wicket, reload, innings change, result, the follower page (with a stubbed GET of my own match), the umpire counter and the toss. Screenshots are in /tmp/claude-0/s/172804950834/scratchpad/critique/scorer/

## Top issues, worst first

1. **No quick mode: you type every player.** In the picker (src/app/tools/cricket-scorer.tsx:115-165), blank names (:103) leave no chips. You then type the striker, the non-striker, a bowler every over and a batter after every wicket. That is 15 to 20 keyboard trips per match, and each one hides the run pad. Fix: blank names become auto players ("Lions 1..8") with a one-tap "Next batter" chip, and you can tap to rename later (the engine already has rename). M.

2. **The live link is buried and its sign-in can dead-end.** The LivePanel sits at the bottom, under Abandon (:423). The setup note "comes with TapTurf sign-in in the app" (:109) is confusing. If sign-in fails you are told to "Log in once on tapturf.in" (src/components/live-panel.tsx:46), which is impossible at the turf. Fix: offer "Share live link" in setup and at the top of the scorer, and create the account on first Google sign-in. M/L. I could not check a real sign-in.

3. **Sync status is invisible while scoring.** "No connection. Retrying." and "Sign in again" only show in the bottom card (live-panel.tsx:100). Followers see a frozen score and you never know. Fix: a status dot in the score card ("Live, sent" / "Offline, 3 balls waiting"). S.

4. **"Share score" leaves out the link.** Line :408 calls `shareText(view)` without `link`, though `shareText` supports it (src/shared/cricket/scoring.ts:2140). Fix: one Share button that includes the live link when one is on. S.

5. **One long scroll mixes scoring with admin.** After Start match you land scrolled mid-page with the score hidden (screenshot 04). Undo, End innings, Share, Abandon and a red "Start a new match instead" sit right under the pad (:398-421). Fix: scroll to top on start, keep the score and pad fixed at the top, and move End innings, Abandon and New match into a "More" sheet. M.

6. **No innings break.** `inningsBreak` is computed (scoring.ts:1913) but never used. After the last ball the screen silently becomes "Who is on strike? Tigers", with the target in 14px text. Fix: a banner like "Innings break: Tigers need 15 off 36", with Share and "Start chase" buttons. S.

7. **The result is flat.** It is one small line (:335). The awards are computed but only followers see them, and there is no rematch. Fix: a result card with the awards, Share result, and "Rematch, same teams". S/M.

8. **Box-cricket rules have no controls.** The engine supports `retireAt`, `maxOversPerBowler`, retiring and settings changes (scoring.ts:66-69, 172), but the UI has none of them. "Due to retire: X" (:359) shows with no retire button. You can't fix a misspelt name, cut overs after a late start, or swap the bowler mid-over. Fix: setup steppers for these rules, and long-press a player for Retire / Rename / Replace. M.

9. **A wicket takes 3 or more taps.** In WicketPanel (:191-243) you tap Wicket, then a kind, then Out. "Runs completed" shows even for Bowled, and "Obstructing the field" gets a full row. Fix: Bowled and Caught commit on one tap, show runs only for run out, and put the rare kinds under "Other". S.

10. **Labels are cryptic or contradict each other.**
    - "Undo: 0.6 1 run" and "Undo: 1.1 OUT".
    - The bowler line "Vikram 0/5 (0.3)" (:349) looks like a team score.
    - Both not-out batters get "*" in the scorecard (src/components/cricket.tsx:54), but "*" means on strike in the card above.
    - "1 overs" (:326, :332).

    Fix: "Undo last ball (1 run)", "0.3-0-5-0", and plurals. S.

11. **Setup hides Start and skips the toss.** Two 140px name boxes push Start match below the fold. The toss tool does not set who bats first. Fix: a sticky Start button, collapsed name boxes, and a Toss step in setup that sets the batting side. S/M.

12. **The score is not glanceable under lights.** The score is 30px (:438) on a light card, with 14px grey (#5C675E) secondary text. Fix: score at 48px or more, and "need X off Y" at 18px or more. S.

13. **Follower page.** It says "Pull down to refresh" (src/app/live/[code].tsx:282) while it already auto-polls, and the innings line repeats in the hero. The shared link opens the tapturf.in website, which I could not check. S.

14. **Companion tools are islands.** The umpire counter does not share the match with the scorer. Its extras toggle ("Bye, leg bye, dead ball") is small text. S.

## Keep these

- **The run pad.** 72px buttons, dark 4 and 6 keys, extras that reset to Normal after every ball, a clear penalty hint, and distinct haptics.
- **Crash safety.** The match survived a reload mid-innings, the screen stays awake, unsent updates are resent on reopen, and Undo can be repeated even after the result.
- **The follower view is excellent.** It has the LIVE hero with target and run rates, runs-per-over bars, ball-by-ball lines, awards at the end, and honest "scorer may be offline" text.

## Could not check

Real sign-in, Go live and sending (all writes were stubbed), native scroll and keyboard behaviour, haptics, the Android back button, and the website follower page.
