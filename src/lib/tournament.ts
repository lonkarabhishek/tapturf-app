import { api } from '@/lib/api';
import { NO_LEADERS, readLeaders, type AwardLeaders } from '@/shared/tournament/awards';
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
  /** The next match to play. home and away are null while a playoff place is not filled yet (the website's Live page says just "Next: Final"). */
  next: { stage?: string; slot?: string | null; n?: number | null; home: string | null; away: string | null; day: string | null; time: string | null } | null;
  /** none, final, semis or ipl: names a playoff match ("Qualifier 1"). */
  playoffs?: string;
  /**
   * Its final has a result (website 20270130_live_finished.sql, 22 Dec 2026): finished, even with a league match nobody
   * played; next is then null. Not sent by a database without that file (a tournament with no final is finished when
   * every match is played, as before).
   */
  finished?: boolean;
  venue: { name: string; area: string | null } | null;
  /** Set up, and last changed, server ms; null when the list does not say. */
  created: number | null;
  updated: number | null;
};

export function toBrowseTournaments(x: unknown): BrowseTournament[] {
  if (!Array.isArray(x)) return [];
  return x
    .filter((t): t is BrowseTournament => !!t && typeof t === 'object' && typeof (t as BrowseTournament).code === 'string' && TOURNAMENT_CODE_RE.test((t as BrowseTournament).code))
    .map((t) => ({
      ...t,
      live: Array.isArray(t.live) ? t.live : [],
      finished: t.finished === true,
      played: Number(t.played) || 0,
      total: Number(t.total) || 0,
      created: Number.isFinite(Number(t.created)) && t.created != null ? Number(t.created) : null,
      updated: Number.isFinite(Number(t.updated)) && t.updated != null ? Number(t.updated) : null,
    }));
}

/** A match's name as the tournament page has it (shared/tournament/format.ts fixtureTitle): "Final", "Qualifier 1", "Semi-final 2", "Match 18". */
export function nextMatchName(n: { stage?: string; slot?: string | null; n?: number | null }, playoffs = 'none'): string {
  if (n.stage === 'final') return 'Final';
  if (n.stage === 'semi') {
    if (playoffs === 'ipl') return n.slot === 's1' ? 'Qualifier 1' : n.slot === 's2' ? 'Eliminator' : 'Qualifier 2';
    return n.slot === 's2' ? 'Semi-final 2' : 'Semi-final 1';
  }
  return n.n ? `Match ${n.n}` : 'Next match';
}

/**
 * The Live card's next-match line, never "null vs null": "Next: Final · teams
 * not set yet" while a playoff place is not filled, "Next: Qualifier 1 · Titans
 * vs Kings · Sat 21 Dec 7:30 PM" once it is, "Next: Titans vs Kings" for a
 * league match. when: the day and time already in words, or ''.
 */
export function nextMatchLine(t: Pick<BrowseTournament, 'next' | 'playoffs'>, when: string): string | null {
  const n = t.next;
  if (!n) return null;
  const home = typeof n.home === 'string' ? n.home.trim() : '';
  const away = typeof n.away === 'string' ? n.away.trim() : '';
  const known = !!home && !!away;
  const named = n.stage === 'final' || n.stage === 'semi';
  const parts = [named || !known ? nextMatchName(n, t.playoffs) : null, known ? `${home} vs ${away}` : 'teams not set yet', when || null];
  return `Next: ${parts.filter(Boolean).join(' · ')}`;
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

/**
 * Who leads each award on the scorecards (MVP, best batter, bowler,
 * fielder), worked out on tapturf.in: GET /api/tournament/<code>/awards,
 * the public read the website's tournament page makes. Nobody on failure.
 */
export async function fetchTournamentLeaders(code: string): Promise<AwardLeaders> {
  if (!TOURNAMENT_CODE_RE.test(code)) return NO_LEADERS;
  const r = await api<unknown>(`/api/tournament/${code}/awards`);
  return r.ok ? readLeaders(r.body) : NO_LEADERS;
}
