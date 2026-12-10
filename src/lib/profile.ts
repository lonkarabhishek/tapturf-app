import { supabase } from '@/lib/supabase';

/**
 * A player's public profile, as the website's /u/<username> reads it: the
 * profile_get database function (open to the public key; the website's
 * lib/profile/publicProfile.ts). Only people who left "Let others find and
 * tag me" on have one. It gives the name, photo, join date and verified
 * tick, never a phone or email. The numbers and medals on the website's
 * page are worked out on its server and are not readable from here.
 */

export type PublicProfile = { u: string; name: string; photo: string | null; since: string | null; verified: boolean };
export type ProfileRead = { ok: true; profile: PublicProfile } | { ok: true; movedTo: string } | { ok: false; missing: boolean; error: string };

export const USERNAME_RE = /^[A-Za-z][A-Za-z0-9_]{2,19}$/;

export async function fetchPublicProfile(raw: string): Promise<ProfileRead> {
  if (!USERNAME_RE.test(raw)) return { ok: false, missing: true, error: 'No such player.' };
  try {
    const { data, error } = await supabase().rpc('profile_get', { p_username: raw.toLowerCase() });
    if (error) return { ok: false, missing: false, error: 'TapTurf is not answering. Try again.' };
    const d = data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
    if (d && typeof d.moved_to === 'string' && USERNAME_RE.test(d.moved_to)) return { ok: true, movedTo: d.moved_to };
    if (!d || typeof d.u !== 'string' || typeof d.name !== 'string') return { ok: false, missing: true, error: 'No such player.' };
    const photo = typeof d.photo === 'string' && /^https:\/\//.test(d.photo) ? d.photo : null;
    return { ok: true, profile: { u: d.u, name: d.name.replace(/\s+/g, ' ').trim().slice(0, 60) || d.u, photo, since: typeof d.since === 'string' ? d.since : null, verified: d.verified === true } };
  } catch {
    return { ok: false, missing: false, error: 'No connection. Try again.' };
  }
}

/** "Joined March 2026". */
export function joined(since: string | null): string | null {
  if (!since) return null;
  const t = new Date(since);
  return Number.isNaN(t.getTime()) ? null : `Joined ${t.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' })}`;
}

export const profileUrl = (u: string) => `https://www.tapturf.in/u/${encodeURIComponent(u)}`;
