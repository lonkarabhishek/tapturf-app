import { supabase } from './supabase';

/**
 * The sign-in token the tapturf.in account routes need, as the website's
 * lib/account/client.ts: a phone sign-in sends its Firebase ID token, a
 * Google sign-in its Supabase access token; never the other.
 *
 * Phase 1 has no sign-in screens yet, so only the Supabase (Google) source
 * is wired. Phase 2 adds phone OTP and calls setPhoneTokenSource().
 */

/** A token, no sign-in on this device ('none'), or could not tell right now ('unknown'). */
export type TokenCheck = { token: string } | { none: true } | { unknown: true };

export type SignInKind = 'phone' | 'google' | null;

/** The Supabase access token of this device's Google sign-in. */
export async function supabaseToken(): Promise<TokenCheck> {
  try {
    const { data, error } = await supabase.auth.getSession();
    // A failed refresh (offline, a timeout) is not a sign-out, as on the website.
    if (error) return { unknown: true };
    const t = data.session?.access_token;
    return t ? { token: t } : { none: true };
  } catch {
    return { unknown: true };
  }
}

let phoneTokenSource: (() => Promise<TokenCheck>) | null = null;

/** Phase 2: the phone OTP sign-in registers how to read its Firebase ID token. */
export function setPhoneTokenSource(get: (() => Promise<TokenCheck>) | null): void {
  phoneTokenSource = get;
}

let signedInWith: SignInKind = null;

export function setSignedInWith(kind: SignInKind): void {
  signedInWith = kind;
}

/** The token of the device's current sign-in, or { none } when signed out. */
export async function currentToken(): Promise<TokenCheck> {
  if (signedInWith === 'phone') return phoneTokenSource ? phoneTokenSource() : { unknown: true };
  if (signedInWith === 'google') return supabaseToken();
  return { none: true };
}
