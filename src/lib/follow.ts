import { api } from '@/lib/api';
import { isLiveBoard, sanitizeLive, type LiveMatch } from '@/shared/live/match';
import { LIVE_CODE_RE, type LiveGetResponse } from '@/shared/live/types';

/**
 * One live scorecard: GET /api/live/<code>, which the CDN serves, so a
 * follower costs the database nothing. The match is rebuilt through the
 * website's own whitelist (sanitizeLive) before anything reads it.
 */
export type Followed = {
  status: LiveGetResponse['status'];
  match: LiveMatch | null;
  rev: number;
  updatedAt: number | null;
  /** When the phone got this answer. */
  fetchedAt: number;
};

export const validCode = (code: string | undefined): code is string => !!code && LIVE_CODE_RE.test(code);

export async function fetchFollowed(code: string) {
  const r = await api<LiveGetResponse>(`/api/live/${code}`);
  if (!r.ok) return { ok: false as const, error: r.status === 404 ? 'This live link does not exist.' : r.error };
  const b = r.body;
  const updated = b?.updatedAt ? Date.parse(b.updatedAt) : NaN;
  const value: Followed = {
    status: b?.status ?? 'expired',
    match: b?.match ? sanitizeLive(b.match) : null,
    rev: typeof b?.rev === 'number' ? b.rev : 0,
    updatedAt: Number.isFinite(updated) ? updated : null,
    fetchedAt: Date.now(),
  };
  return { ok: true as const, value };
}

export { isLiveBoard };
