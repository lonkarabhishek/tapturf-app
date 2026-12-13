import { api } from '@/lib/api';

/**
 * Game reports (reviews) from the app: the website's routes with the
 * sign-in's token (lib/reviews/types.ts on the website). Write one, change
 * or remove your own, mark another "helpful", report one.
 */

export type MyReview = { id: string; rating: number; sport: string | null; played_when: string | null; play_again: -1 | 0 | 1 | null; comment: string | null };
export type Mine = { mine: MyReview | null; voted: string[]; blocked: boolean };

const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const str = (x: unknown) => (typeof x === 'string' ? x : null);

export async function myReview(turfId: string): Promise<Mine | null> {
  const r = await api<Record<string, unknown>>(`/api/reviews?turf=${encodeURIComponent(turfId)}`, { auth: true });
  if (!r.ok) return null;
  const m = r.body.mine as Record<string, unknown> | null;
  return {
    mine:
      m && typeof m.id === 'string'
        ? { id: m.id, rating: num(m.rating) ?? 0, sport: str(m.sport), played_when: str(m.played_when), play_again: (num(m.play_again) as -1 | 0 | 1 | null) ?? null, comment: str(m.comment) }
        : null,
    voted: Array.isArray(r.body.voted) ? r.body.voted.filter((x): x is string => typeof x === 'string') : [],
    blocked: r.body.blocked === 'own_turf',
  };
}

export type SaveBody = { turf_id: string; rating: number; sport: string | null; played_when: string | null; play_again: -1 | 0 | 1 | null; comment: string | null; base: string | null };

/** null: saved; else the words to show. */
export async function saveReview(b: SaveBody): Promise<string | null> {
  const r = await api<{ r?: string }>('/api/reviews', { method: 'POST', auth: true, body: JSON.stringify({ ...b, channel: b.base ? 'edit' : 'turf_page' }) });
  if (r.ok && r.body.r === 'ok') return null;
  if (r.ok) return "Couldn't save that just now. Try again.";
  const why = r.reason ?? r.error;
  if (why === 'contact' || why === 'contact_info') return 'Take out phone numbers, links and handles: reviews are about the turf.';
  if (why === 'exists') return 'You already reviewed this turf. Pull down to refresh and edit it.';
  if (why === 'own_turf' || why === 'not_allowed') return "You can't review a turf you run.";
  if (why === 'daily' || why === 'limit' || why === 'slow') return "That's enough reviews for today. Try again tomorrow.";
  if (why === 'sign_in') return 'Your login ended. Sign in again to save it.';
  if (why === 'comment') return 'Keep it under 500 characters.';
  return "Couldn't save that just now. Try again.";
}

export async function removeReview(turfId: string): Promise<boolean> {
  const r = await api<unknown>(`/api/reviews?turf=${encodeURIComponent(turfId)}`, { method: 'DELETE', auth: true });
  return r.ok;
}

export async function voteReview(reviewId: string, on: boolean): Promise<{ on: boolean; upvotes: number } | string> {
  const r = await api<{ on?: boolean; upvotes?: number }>('/api/reviews/vote', { method: 'POST', auth: true, body: JSON.stringify({ review_id: reviewId, on }) });
  if (r.ok && typeof r.body.upvotes === 'number') return { on: r.body.on === true, upvotes: r.body.upvotes };
  if (!r.ok && r.reason === 'own') return "That's your own review.";
  if (!r.ok && r.status === 401) return 'Sign in to mark reviews helpful.';
  return "Couldn't do that just now.";
}

export const FLAG_REASONS = [
  { id: 'not_played', label: "Fake, or they didn't play here" },
  { id: 'abusive', label: 'Abusive or hateful' },
  { id: 'spam', label: 'Spam or ads' },
  { id: 'personal', label: "Shares someone's personal details" },
  { id: 'other', label: 'Something else' },
] as const;

/** The website's flagAnswerText words for the answer. */
export async function flagReview(reviewId: string, reason: string): Promise<string> {
  const r = await api<{ ok?: boolean; already?: boolean; r?: string }>('/api/reviews/flag', { method: 'POST', auth: true, body: JSON.stringify({ review_id: reviewId, reason, detail: null }) });
  if (r.ok) return r.body.already ? "You've already reported this review. TapTurf will look at it." : 'Thanks. TapTurf will look at this review. It stays up while we do.';
  if (r.reason === 'own') return "That's your own review. You can edit or remove it instead.";
  if (r.reason === 'gone' || r.reason === 'google') return 'This review is no longer on the page.';
  if (r.error === 'limit' || r.error === 'slow') return "That's 10 reports today. Try again tomorrow.";
  if (r.error === 'sign_in' || r.status === 401) return 'Sign in to report a review.';
  return "Couldn't send that just now. Try again.";
}
