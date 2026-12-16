import { useEffect, useState } from 'react';

import { API_BASE } from '@/config';
import { readAuction, readAuctionTags } from '@/lib/auctionApi';
import { squadProfiles } from '@/shared/auction/squads';
import type { Auction } from '@/shared/auction/types';
import type { OwnerTags, PlayerTags } from '@/shared/auction/tags';
import { withSquadTags } from '@/shared/cricket/squadTags';
import { derive, type Match } from '@/shared/cricket/scoring';

/**
 * A tournament's players linked to their TapTurf profiles through the tournament's player auction (the website's
 * lib/stats/tournament.server.ts counts their stats the same way). A scorecard scored without tags (the TapTurf
 * Tri-Series) still names players the auction knows: with this, each such name is tagged on the view, so it can be
 * tapped (the site owner, 16 Dec 2026: "not even tagged are opening ... Triseries"). Read only: the auction held for
 * the tournament (GET /api/auction/for/<code>), its teams and players, and its public profile tags.
 */
export type Squads = { auction: Auction; players: PlayerTags; owners: OwnerTags; plays: number[] };

const cache = new Map<string, Squads | null>();

export async function squadsFor(tournament: string): Promise<Squads | null> {
  if (cache.has(tournament)) return cache.get(tournament) ?? null;
  try {
    const r = await fetch(`${API_BASE}/api/auction/for/${encodeURIComponent(tournament)}`);
    const code = r.ok ? ((await r.json()) as { code?: unknown }).code : null;
    if (typeof code !== 'string' || !/^[a-z0-9]{12}$/.test(code)) {
      cache.set(tournament, null);
      return null;
    }
    const [a, tags] = await Promise.all([readAuction(code), readAuctionTags(code)]);
    const out = a && a !== 'gone' && tags ? { auction: a, players: tags.players, owners: tags.owners, plays: tags.plays } : null;
    cache.set(tournament, out);
    return out;
  } catch {
    return null;
  }
}

/** The tournament's squads, once read (null while reading, or when it has no auction). */
export function useSquads(tournament: string | null): Squads | null {
  const [s, setS] = useState<Squads | null>(null);
  useEffect(() => {
    if (!tournament) return;
    let live = true;
    void squadsFor(tournament).then((x) => live && setS(x));
    return () => {
      live = false;
    };
  }, [tournament]);
  return s;
}

/** The match with the auction's profile links on its players (the same match when there is nothing to add). */
export function withSquads(m: Match, s: Squads | null): Match {
  if (!s) return m;
  try {
    const names = derive(m).teams;
    return withSquadTags(m, {
      a: squadProfiles(s.auction, names.a.name, s.players, s.owners, s.plays),
      b: squadProfiles(s.auction, names.b.name, s.players, s.owners, s.plays),
    });
  } catch {
    return m;
  }
}

/**
 * The profile username for a player named on a tournament card (an award winner), from the tournament's auction: only
 * when exactly one auction player has that name and that player is tagged with a public profile (a name two players
 * share opens nobody's profile).
 */
export function tagForName(s: Squads | null, name: string | null | undefined): string | null {
  if (!s || !name) return null;
  const key = name.trim().toLowerCase();
  const hits = s.auction.players.filter((p) => p.name.trim().toLowerCase() === key);
  return hits.length === 1 ? (s.players[hits[0].id]?.u ?? null) : null;
}
