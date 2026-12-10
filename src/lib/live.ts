import { api } from '@/lib/api';
import { toBrowseTournaments, type BrowseTournament } from '@/lib/tournament';

/**
 * GET /api/live/browse: what the website's Live page lists (live scorecards,
 * the last week's results, tournaments on). Shapes copied from the website's
 * lib/live/browse.ts and lib/matches/links.ts. The server keeps one shared
 * copy for 30 s, so polling it costs the database nothing extra.
 */

export type LiveMatch = {
  code: string;
  tool: 'cricket' | 'board';
  status: 'live' | 'done';
  startedAt: string;
  updatedAt: string;
  sport: string | null;
  teamA: string;
  teamB: string;
  title: string;
  tournament: { code: string; name: string } | null;
  line: string | null;
};

export type LiveBrowse = { live: LiveMatch[]; results: LiveMatch[]; tournaments: BrowseTournament[]; at: number };

/** How often an open Live tab asks again, as the website does (LIVE_BROWSE_POLL_MS). */
export const LIVE_POLL_MS = 60_000;

const arr = (x: unknown): LiveMatch[] => (Array.isArray(x) ? (x as LiveMatch[]).filter((m) => m && typeof m.code === 'string') : []);

export async function fetchLiveBrowse() {
  const r = await api<Partial<LiveBrowse>>('/api/live/browse');
  if (!r.ok) return r;
  return { ...r, body: { live: arr(r.body?.live), results: arr(r.body?.results), tournaments: toBrowseTournaments((r.body as { tournaments?: unknown } | null)?.tournaments), at: Number(r.body?.at) || Date.now() } };
}
