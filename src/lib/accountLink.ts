import { api } from '@/lib/api';

/**
 * Linking two TapTurf accounts of one person (the site owner, 15 Dec 2026: "If they have a number and email and they
 * confirm both from Settings then link those accounts"). The website's POST /api/account/merge/preview and
 * POST /api/account/merge (lib/account/merge.ts there): `self` proves the account this phone is signed in to, again
 * and just now; `proof` proves the other one. Both proofs are taken without changing this phone's sign-in.
 */

export type MergePick = 'mine' | 'other';

export type MergeSide = {
  name: string;
  photo: string | null;
  username: string | null;
  way: 'phone' | 'google';
  since: string;
  played: number;
  hosted: number;
  tournaments: number;
  auctions: number;
  reviews: number;
  turfs: number;
};

export type MergePreview = { mine: MergeSide; other: MergeSide; keep: MergePick };

export type Proofs = { self: string; proof: string };

export type LinkFail = { error: string; again: boolean };

/** What a refusal means, in plain words; again: the confirmations are used up, start them again. */
export function failOf(error: string, data: unknown): LinkFail {
  const why = (data as { why?: unknown } | null)?.why;
  if (error === 'reauth' || error === 'proof') return { error: 'That confirmation is no longer fresh. Confirm both accounts again; it takes a minute.', again: true };
  if (error === 'slow' || error === 'limit') return { error: 'Too many tries. Wait a minute and try again.', again: false };
  if (error === 'not_allowed') {
    switch (why) {
      case 'same':
        return { error: 'Both of these open the same account already. There is nothing to link.', again: true };
      case 'missing':
        return { error: 'That one has no TapTurf account of its own, so there is nothing to link. To log in with it too, add it to this account from Settings instead.', again: true };
      case 'closed':
        return { error: "Linking accounts isn't open to everyone yet. It will be soon.", again: false };
      case 'recent':
        return { error: 'One of these accounts was linked in the last 30 days. An account can be linked once in 30 days.', again: false };
      case 'closing':
        return { error: 'One of these accounts is waiting to be deleted. Keep it first (Settings, Delete my account), then link.', again: false };
      case 'merged':
        return { error: 'One of these accounts was already linked into another one.', again: false };
      case 'shape':
        return {
          error: 'Linking needs one account you open with your phone number and one you open with Google or Apple. If one of them already has both, write to us from Help and feedback.',
          again: true,
        };
      default:
        return { error: "These accounts can't be linked here. Write to us from Help and feedback and we'll look at it.", again: false };
    }
  }
  return { error: "Couldn't reach TapTurf. Check your connection and try again.", again: false };
}

export async function mergePreview(p: Proofs): Promise<{ ok: MergePreview } | LinkFail> {
  const r = await api<MergePreview>('/api/account/merge/preview', { method: 'POST', auth: true, body: JSON.stringify(p) });
  if (r.ok && r.body?.mine && r.body?.other) return { ok: r.body };
  return r.ok ? failOf('unavailable', null) : failOf(r.error, r.data);
}

export async function mergeNow(p: Proofs, picks: { name: MergePick; photo: MergePick; username: MergePick }): Promise<{ ok: { profile: Record<string, unknown> } } | LinkFail> {
  const r = await api<{ profile?: Record<string, unknown> }>('/api/account/merge', { method: 'POST', auth: true, body: JSON.stringify({ ...p, ...picks }) });
  if (r.ok && r.body?.profile) return { ok: { profile: r.body.profile } };
  return r.ok ? failOf('unavailable', null) : failOf(r.error, r.data);
}

/** "Since Mar 2026", "3 games played · 1 hosted · 2 reviews": only what is there. */
export function sideLines(s: MergeSide): string[] {
  const since = new Date(s.since);
  const month = Number.isFinite(since.getTime()) ? since.toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : null;
  const n = (k: number, one: string, many: string) => (k > 0 ? `${k} ${k === 1 ? one : many}` : null);
  const what = [
    n(s.played, 'game played', 'games played'),
    n(s.hosted, 'hosted', 'hosted'),
    n(s.tournaments, 'tournament', 'tournaments'),
    n(s.auctions, 'auction', 'auctions'),
    n(s.reviews, 'review', 'reviews'),
    n(s.turfs, 'turf', 'turfs'),
  ].filter(Boolean);
  return [`${s.way === 'phone' ? 'Opens with your phone number' : 'Opens with Google or Apple'}${month ? ` · since ${month}` : ''}`, what.length ? what.join(' · ') : 'Nothing in it yet'];
}

/**
 * Whether this account may link another one now (GET /api/account/merge/preview { open }). Closed to everyone but
 * the site owner until he opens it; before the website has the route (404) or the database has its file, false.
 */
export async function mergeOpen(): Promise<boolean> {
  const r = await api<{ open?: unknown }>('/api/account/merge/preview', { auth: true });
  return r.ok && r.body?.open === true;
}
