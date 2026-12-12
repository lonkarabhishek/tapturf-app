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

/** A live match with no score sent for this long sits under Paused on the Live list (a break, or the scorer stepped away; the app cannot tell which). */
export const QUIET_MATCH_MS = 30 * 60_000;

/**
 * When each live match was last scored, server ms, from its own GET
 * /api/live/<code> (the list's updatedAt is only the start time). Read-only;
 * at most 12 at once; a code that fails is left out.
 */
export async function fetchLastUpdates(codes: string[]): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  await Promise.all(
    codes.slice(0, 12).map(async (code) => {
      const r = await api<{ updatedAt?: unknown }>(`/api/live/${code}`);
      const t = r.ok && typeof r.body?.updatedAt === 'string' ? Date.parse(r.body.updatedAt) : NaN;
      if (Number.isFinite(t)) out[code] = t;
    }),
  );
  return out;
}

/** "just now", "10 min ago", "3 h ago", "4 days ago". */
export function sinceText(ms: number): string {
  if (ms < 60_000) return 'just now';
  const m = Math.floor(ms / 60_000);
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.floor(h / 24)} days ago`;
}

/** "Created 10 min ago · updated 2 min ago" (updated only when given). null when nothing is known or the clock is not ready. */
export function stampText(created: number | null | undefined, updated: number | null | undefined, now: number): string | null {
  if (!now) return null;
  const parts: string[] = [];
  if (created != null && Number.isFinite(created)) parts.push(`Created ${sinceText(Math.max(0, now - created))}`);
  if (updated != null && Number.isFinite(updated)) parts.push(`${parts.length ? 'updated' : 'Updated'} ${sinceText(Math.max(0, now - updated))}`);
  return parts.length ? parts.join(' · ') : null;
}
