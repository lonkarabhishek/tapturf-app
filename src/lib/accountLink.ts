import { Alert } from 'react-native';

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

/** self: this account's sign-in again (left out when this phone's own sign-in is fresh enough); proof: the other account's. */
export type Proofs = { self?: string; proof: string };

/**
 * The other account's proof handed from the phone sheet (the site owner, 15 Dec 2026: a number someone verifies turns
 * out to open their tapturf.in account; "ask them is this your account ... If yes then link it"). Kept in memory only,
 * taken once by the Link screen.
 */
let handoff: string | null = null;
export const setLinkHandoff = (proof: string) => {
  handoff = proof;
};
export const takeLinkHandoff = (): string | null => {
  const h = handoff;
  handoff = null;
  return h;
};

export type LinkFail = { error: string; again: boolean; code?: string };

/** What a refusal means, in plain words; again: the confirmations are used up, start them again. */
export function failOf(error: string, data: unknown): LinkFail {
  const why = (data as { why?: unknown } | null)?.why;
  if (error === 'reauth') return { error: 'Confirm the account you are signed in to first.', again: true, code: 'reauth' };
  if (error === 'proof') return { error: 'That confirmation is no longer fresh. Confirm both accounts again; it takes a minute.', again: true };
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

/**
 * Add Google or Apple to this phone account (the site owner, 15 Dec 2026, "Yes to all 3": the Email row on a phone account
 * lets the person add Google or Apple; website POST /api/account/link/google/app). Google or Apple is signed in on a
 * throwaway session, so this phone stays signed in with its number. The phone sign-in counts if it is from the last few
 * minutes; otherwise the website says so and an OTP to the same number confirms it, then it is sent again.
 */
export type AddWay = 'google' | 'apple';
export async function addGoogleToPhone(how: AddWay, myPhone: string | null): Promise<{ ok: true } | { cancelled: true } | { error: string }> {
  const { proveApple, proveGoogle } = await import('@/lib/auth');
  const { provePhone } = await import('@/components/phone-sign-in');
  const g = await (how === 'google' ? proveGoogle() : proveApple());
  if ('cancelled' in g) return { cancelled: true };
  if ('notBack' in g) return { error: "The sign-in didn't come back to the app. Please try again." };
  if ('error' in g) return { error: g.error };
  try {
    const send = (proof?: string) => api<{ profile?: unknown }>('/api/account/link/google/app', { method: 'POST', auth: true, body: JSON.stringify(proof ? { google: g.ok.token, proof } : { google: g.ok.token }) });
    let r = await send();
    if (!r.ok && r.error === 'reauth') {
      const proof = await provePhone({ phone: myPhone, note: 'For your safety, confirm your number with an OTP, then we add it.' });
      if (!proof) return { cancelled: true };
      r = await send(proof);
    }
    if (r.ok) return { ok: true };
    // "Link another account" is in Settings only once linking is open to this account: don't point anyone at it otherwise.
    return { error: addError(r.error, how, r.error === 'has_account' && (await mergeOpen())) };
  } finally {
    void g.ok.done();
  }
}

function addError(error: string, how: AddWay, canLink = false): string {
  const who = how === 'google' ? 'Google' : 'Apple';
  switch (error) {
    case 'has_account':
      return canLink
        ? `That ${who} account already has its own TapTurf account. To make the two one, use Link another account in Settings.`
        : `That ${who} account already has its own TapTurf account, so it can't be added to this one. Write to us from Help and feedback and we'll look at it.`;
    case 'bad':
      // The website refused this sign-in as not a Google or Apple one (before 21 Dec 2026 it said so of every Apple account).
      return `TapTurf couldn't add that ${who} account. Please try again, or write to us from Help and feedback.`;
    case 'other_account':
      return `That ${who} account is already added to another TapTurf account.`;
    case 'unverified':
      // An Apple ID that shares no email with TapTurf has none to confirm (read in production, 21 Dec 2026).
      return how === 'apple'
        ? "That Apple ID doesn't share an email address with TapTurf, so it can't be added. Add Google instead, or write to us from Help and feedback."
        : "Google hasn't confirmed that email address yet.";
    case 'limit':
      return 'Too many tries today. Please try again tomorrow.';
    case 'proof':
    case 'reauth':
    case 'expired':
      return 'That took a little too long. Please try again.';
    case 'not_allowed':
      return 'This account already has Google or Apple added.';
    default:
      return "Couldn't reach TapTurf. Check your connection and try again.";
  }
}

/**
 * This Google or Apple account confirmed again on a throwaway session (the website's `self`), so the app's own sign-in
 * never changes. With both on the account, the person picks. done() ends the throwaway session.
 */
export async function proveSelf(): Promise<{ ok: { token: string; done: () => Promise<void> } } | { cancelled: true } | { error: string }> {
  const { appleAvailable, proveApple, proveGoogle, sessionWays } = await import('@/lib/auth');
  const apple = await appleAvailable();
  const ways = (await sessionWays()).filter((w) => w === 'google' || apple);
  if (!ways.length) return { error: 'Log out and log in again with Google or Apple, then try this again.' };
  const how =
    ways.length === 1
      ? ways[0]
      : await new Promise<'google' | 'apple' | null>((resolve) =>
          Alert.alert('Confirm it is you', 'Log in again with the Google or Apple account you use here.', [
            { text: 'Google', onPress: () => resolve('google') },
            { text: 'Apple', onPress: () => resolve('apple') },
            { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) },
          ]),
        );
  if (!how) return { cancelled: true };
  const g = await (how === 'google' ? proveGoogle() : proveApple());
  if ('cancelled' in g) return { cancelled: true };
  if ('notBack' in g) return { error: "The sign-in didn't come back to the app. Please try again." };
  if ('error' in g) return g;
  return { ok: g.ok };
}

type Changed = { ok: true } | { cancelled: true } | { error: string };

/**
 * A phone account takes off the Google or Apple account added to it (website POST /api/account/link/google/remove):
 * the phone sign-in must be fresh, else an OTP to the same number confirms it. The number stays its way in.
 */
export async function removeGoogleFromPhone(myPhone: string | null): Promise<Changed> {
  const { provePhone } = await import('@/components/phone-sign-in');
  const send = (proof?: string) => api<{ profile?: unknown }>('/api/account/link/google/remove', { method: 'POST', auth: true, body: JSON.stringify(proof ? { proof } : {}) });
  let r = await send();
  if (!r.ok && r.error === 'reauth') {
    const proof = await provePhone({ phone: myPhone, note: 'For your safety, confirm your number with an OTP, then we take it off.' });
    if (!proof) return { cancelled: true };
    r = await send(proof);
  }
  if (r.ok) return { ok: true };
  return { error: changeError(r.error) };
}

/**
 * A Google or Apple account takes its number off (website DELETE /api/account/phone): its Google or Apple sign-in must
 * be fresh, else it is confirmed again on a throwaway session and sent as `self`. Google or Apple stays its way in.
 */
export async function removeNumber(): Promise<Changed> {
  const send = (self?: string) => api<{ profile?: unknown }>('/api/account/phone', { method: 'DELETE', auth: true, body: JSON.stringify(self ? { self } : {}) });
  let r = await send();
  if (!r.ok && r.error === 'reauth') {
    const p = await proveSelf();
    if (!('ok' in p)) return p;
    try {
      r = await send(p.ok.token);
    } finally {
      void p.ok.done();
    }
  }
  if (r.ok) return { ok: true };
  return { error: changeError(r.error) };
}

function changeError(error: string): string {
  switch (error) {
    case 'reauth':
      return 'For your safety, log out and log in again, then try this within 10 minutes.';
    case 'proof':
    case 'used':
    case 'expired':
      return 'That took a little too long. Please try again.';
    case 'limit':
      return 'Too many tries today. Please try again tomorrow.';
    case 'not_allowed':
      return "This can't be taken off this account here. Write to us from Help and feedback.";
    default:
      return "Couldn't reach TapTurf. Check your connection and try again.";
  }
}
