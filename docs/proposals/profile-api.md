# Proposal: a read-only profile endpoint for the app (needs your approval)

Status: approved 12 Dec 2026 and written on the website branch claude/profile-api-1797081408 (commit 275c950). Not merged or deployed. No database or Vercel change.

## Why
The app now draws a player's profile itself instead of showing the website page inside it. With the public key it can read only what `profile_get` gives: name, photo, @username, join month and the verified tick. Everything else on tapturf.in/u/<username> (games, Turfers, medals, streak, turfs reviewed, cricket stats) is worked out on the website's server with reads the app must never be able to make itself. So today the app's profile shows the header, and a link to tapturf.in for the rest.

## What would change (one new file, nothing else)
A new route on the website, `GET /api/profile/<username>`, returning exactly what the public /u/<username> page already renders, from the same three server functions the page already calls:

- `readPublicProfile(u)` (the same gate: only people who left "Let others find and tag me" on; an old username answers `{ "movedTo": "<new>" }`).
- `loadPublicPassport(u)`: `publicPassport` only, so counts, medals and reviewed turfs. Never where or when they played, or who with.
- `loadPublicCricket(u)`: career totals and the self-declared CricHeroes numbers (already public on the page).
- `loadFounding(u)`: the founding badge.

Answer shape:

```json
{
  "profile": { "u": "rahul_k", "name": "Rahul K", "photo": "https://...", "since": "2026-03-04T...", "verified": true },
  "passport": {
    "numbers": { "games": 34, "hosted": 5, "turfs": 6, "cities": 2, "sports": 3, "reviews": 2, "bestStreak": 6, "streak": 4, "turfers": 41 },
    "medals": [{ "id": "first-game", "name": "...", "blurb": "..." }],
    "reviewed": [{ "turfId": "...", "slug": "...", "name": "...", "cityLabel": "...", "rating": 5 }]
  },
  "career": { "matches": 12, "won": 7, "...": "the Career type of lib/stats/career.ts" },
  "imported": { "source": "cricheroes", "link": "...", "method": "typed", "on": "2026-11-02", "n": { "...": "ImportedNumbers" } },
  "founding": false
}
```

`passport`, `career` and `imported` are `null` when they cannot be read, as on the page. 404 when there is no public profile.

## Safety
- No sign-in, no writes, no new database function, no schema change, no change to the page itself.
- It returns nothing the public page does not already show to anyone with the link. No phone, email, user id, or list of who they played with.
- Same caching as the page: `revalidate = 60`, so someone who turns tagging off disappears within a minute.
- `Cache-Control: public, s-maxage=60, stale-while-revalidate=300` so Vercel's cache absorbs repeat reads.
- Kept out of search engines like the page (`X-Robots-Tag: noindex`).

## What the app does already
The app asks for this route today and, while it answers 404 (it does not exist), shows the header only with "Full stats on tapturf.in". The day the route goes live, the medals, numbers, cricket stats and reviewed turfs appear in the app with no new app release.

## Questions for you
- Approve adding this one route to the website? (I would write it in a separate session, on a branch, for you to review before it is deployed.)
- Should the app's profile also show the "Yours to earn" starter medals to visitors, as the page does?
