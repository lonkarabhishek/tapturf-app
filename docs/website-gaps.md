# Website vs app: what the app has, and what it still lacks

Full comparison redone 13 Dec 2026 (tapturf.in code at 1169cd6 against this app). The app calls about 40 of the website's roughly 150 non-admin API routes. "Core" means used often or central to TapTurf. Items marked DONE were built in the app; each build is logged in docs/sessions.md.

## Where you can tag a TapTurf player in the app
- Can (13 Dec): auction create (owner tag, owner also plays), auction desk teams (owner tag, owner also plays, edit/add/remove teams), auction desk add player (player tag), auction registration ("show my profile"), game edit (confirmed players), your own game tags.
- Can (13 Dec, later): cricket scorer (a batter or bowler coming in), sport scoreboards (singles in racquet sports, as on the website).
- Cannot yet: tournaments (owners, helpers, squads), game create, editing a player's tag after adding (auction desk), tagging someone already in a cricket match (tagPlayer).

## Auctions
| Feature | App | Size | Core |
|---|---|---|---|
| Follow live, results, history, squads, copy squad, highlights, big screen link | Done | - | yes |
| Owner tags and "also plays" shown | Done | - | yes |
| Create: owner tag and "owner also plays" | DONE 13 Dec | - | yes |
| Create: auction day, logo, link to a tournament | Missing | S | yes |
| Desk: edit / add / remove teams, owner name, owner tag, owner also plays, purse, colour | DONE 13 Dec | - | yes |
| Desk: add a player with a TapTurf tag | DONE 13 Dec | - | yes |
| Desk: edit a player (rename, retag, set, base price) | Missing | S | yes |
| Desk: Public / Private | DONE 13 Dec | - | yes |
| Desk: take the auction down | DONE 13 Dec | - | yes |
| Desk: auction settings after create, link to a tournament | Missing | M | yes |
| Desk: player photos, logo | Missing | M | no |
| Desk: import players from a sheet | Missing (needs expo-document-picker, works in Expo Go) | M | no |
| Desk: pre-selected (retain / release), bulk "again" / "back" | Missing | S | no |
| Register: "Show my TapTurf profile" | DONE 13 Dec | - | yes |
| Register: photo | Missing | S | no |
| Tagged owner gets the bid link automatically | Needs a website change (asked) | - | yes |
| Live notifications after the app is minimised | Needs a website change and, for the lock-screen card, our own build (asked) | L | yes |

## Tournaments
| Feature | App | Size | Core |
|---|---|---|---|
| Create, "describe it" draft, follow: table, fixtures, live scores, award leaders | Done | - | yes |
| Organiser desk: results, fixtures (add, edit, remove, order), teams, settings, take down | Missing (page says "Manage on tapturf.in") | L | yes |
| Team owner name and "owner also plays" (set and show) | Missing (needs the organiser desk) | S | yes |
| Awards editor | Missing | M | yes |
| Score live from a fixture (link the live match) | Missing | M | yes |
| Squads from the linked auction, with tags | Missing | S | yes |
| Helpers: add a manager or scorer by username | Missing | M | yes |
| Keep with my account (claim), my tournaments list | Missing | S | yes |
| Create from an auction's teams | Missing | M | yes |
| Logo, summary, activity, views, certificate, fixtures image | Missing | M | no |
| Tag a TapTurf profile as a tournament owner or award winner | Needs a website change: the website stores names only | - | - |

## Live scoring
| Feature | App | Size | Core |
|---|---|---|---|
| Cricket scorer basics and live link | Done | - | yes |
| Cricket scorer: tag TapTurf players coming in | DONE 13 Dec | - | yes |
| Cricket scorer: tag someone already in (tagPlayer) | Missing | S | yes |
| Cricket scorer: retire, rename, change overs/players, abandon, change bowler mid-over | Missing | M | yes |
| Saved matches, my live links | Missing | M | yes |
| Live link Public / Private | Missing | S | yes |
| POTM card, charts, image share | Missing | M | no |
| Sport scoreboards basics and live link | Done | - | yes |
| Sport scoreboards: tag players (singles racquet sports) | DONE 13 Dec | - | yes |
| Sport scoreboards: rules mid-match, set the clock | Missing | M | yes |
| View counts | Read possible; counting needs a website change | S | no |

## Games and hosting
| Feature | App | Size | Core |
|---|---|---|---|
| Browse, join, requests, edit, delete, updates, activity, tag answers | Done | - | yes |
| Confirmed players and tags when creating a game | Missing (edit only) | S | yes |
| Repeat games (series, squad) | Missing | L | yes |
| Ready to Play and invites | Missing | L | yes |
| One-line game draft (also Ask's "set up this game") | Missing | M | no |
| Score this game, game pins on the map | Missing | M | no |

## Turfs and booking
| Feature | App | Size | Core |
|---|---|---|---|
| Turf page, call/WhatsApp, booking requests, reviews | Done | - | yes |
| All free days, "free now" search filter | Partial (first free day only) / Missing | S | yes |
| Review photos, what's on at this turf, ground size, "Did you get a slot?" | Missing | M | no |

## Profile and account
| Feature | App | Size | Core |
|---|---|---|---|
| Google sign-in, delete account, push, passport, public profile, stats | Done | - | yes |
| Edit name, username, "Let others find and tag me" | Missing (links to tapturf.in) | M | yes |
| Profile photo | Missing | S | yes |
| Phone (OTP) sign-in, add a phone | Needs our own build (not Expo Go) | L | yes |
| Email switches, WhatsApp switch, take a match out of stats, CricHeroes import, Passport "Did you play?" | Missing | S-M | no |

## Turf owners
| Feature | App | Size | Core |
|---|---|---|---|
| Owner home, dashboard, requests, edit listing, free slots, photos | Done | - | yes |
| Claim a turf | Missing | S | yes |
| Review removal asks, full player reports, ground sizes, email switches | Missing | M | no |

## Ask TapTurf (AI)
| Feature | App | Size | Core |
|---|---|---|---|
| Same AI, chips, page context, history, rich answers | Done | - | yes |
| City and location sent with every question; result lines; Ask on Games | DONE 13 Dec | - | yes |
| Listing form ("send your turf"), blog pictures | Missing | S | no |

## Build order (core first)
1. DONE 13 Dec: auction desk teams, owner tags, owner plays, player tags, Public/Private, take down, register profile.
2. Cricket scorer: DONE tag players coming in; still retire, rename, change overs, abandon, tag someone already in; live Public/Private; saved matches.
3. Sport scoreboards: DONE tag players; still rules, clock.
4. Tournament organiser desk: results, fixtures, teams with owners and "also plays", settings, awards, helpers, claim, take down; then score live from a fixture and squads.
5. Profile editing: name, username, tag switch, photo.
6. Hosting: confirmed players at create, repeat games; then Ready to Play and invites.
7. Turf free days and "free now"; owner claim.
8. The rest (non-core).

Needs a website change (not built without your go-ahead): tagged owner's bid link, auction live notifications, tournament owner/award tags, view counting.
