import { api } from '@/lib/api';
import { TOURNAMENT_CODE_RE, type TournamentGetResponse } from '@/shared/tournament/types';

/**
 * Following a tournament, read-only, as a signed-out visitor sees it on
 * tapturf.in/tournament/<code>: GET /api/tournament/<code> (the CDN
 * answers it). The points table and the fixtures are worked out on the
 * phone with the website's own code (src/shared/tournament).
 * Making or running a tournament is not in the app yet.
 */

/** A tournament as the Live page lists it (website lib/live/browse.ts BrowseTournament, the fields shown here). */
export type BrowseTournament = {
  code: string;
  name: string;
  format: string;
  starts: string | null;
  played: number;
  total: number;
  live: unknown[];
  next: { home: string; away: string; day: string | null; time: string | null } | null;
  venue: { name: string; area: string | null } | null;
};

export function toBrowseTournaments(x: unknown): BrowseTournament[] {
  if (!Array.isArray(x)) return [];
  return x
    .filter((t): t is BrowseTournament => !!t && typeof t === 'object' && typeof (t as BrowseTournament).code === 'string' && TOURNAMENT_CODE_RE.test((t as BrowseTournament).code))
    .map((t) => ({ ...t, live: Array.isArray(t.live) ? t.live : [], played: Number(t.played) || 0, total: Number(t.total) || 0 }));
}

export function validTournamentCode(code: string | undefined): code is string {
  return !!code && TOURNAMENT_CODE_RE.test(code);
}

export async function fetchTournament(code: string) {
  const r = await api<TournamentGetResponse>(`/api/tournament/${code}`);
  if (!r.ok) return r.status === 404 ? { ...r, error: 'This tournament was not found. It may have been taken down.' } : r;
  const t = r.body?.tournament;
  if (!t || !Array.isArray(t.teams) || !Array.isArray(t.fixtures) || !t.settings) return { ok: false as const, status: 200, error: 'TapTurf sent a tournament the app cannot read.' };
  return { ...r, body: { ...r.body, live: r.body.live && typeof r.body.live === 'object' ? r.body.live : {} } };
}
