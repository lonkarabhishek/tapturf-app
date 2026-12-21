import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';

import { api, setTokenSource } from '@/lib/api';
import { API_BASE, SUPABASE_ANON_KEY, SUPABASE_URL } from '@/config';
import { turnPushOff } from '@/lib/push';
import { supabase } from '@/lib/supabase';
import { readKey, writeKey } from '@/lib/store';
import { onPhoneUser, phoneSignOut, phoneToken } from '@/lib/phoneAuth';

/**
 * Google sign-in, through the same Supabase project the website uses
 * (its /login page calls signInWithOAuth with Google too). The phone's
 * browser opens Google, Supabase sends it back to this app with a
 * one-time code, and the app trades the code for a session.
 *
 * The return address must be on the Supabase project's list of allowed
 * redirect URLs (Authentication, URL Configuration). If it is not,
 * Supabase sends the browser to tapturf.in instead and nothing comes
 * back here: the sign-in reports "notBack".
 *
 * Phone (OTP) sign-in is src/lib/phoneAuth.ts (Firebase, as on the website). Either way in, the rest of the app asks
 * this file: currentAuth() for the token and account id, useSession() for the screen, onAuthChange() for events.
 */

WebBrowser.maybeCompleteAuthSession();

export type SignInResult = { ok: true; created: boolean; name: string | null } | { cancelled: true } | { notBack: true } | { error: string };

/** Where Supabase sends the browser back to: exp://... in Expo Go, tapturf://auth in a build. */
export function returnUrl(): string {
  return Linking.createURL('auth');
}

/**
 * Whether tapturf.in has the app's sign-in start (GET /api/auth/app, which answers 400 "bad" with nothing to forward).
 * Asked once per app run; before the website has it, sign-in opens Supabase's own address as before.
 */
let siteStart: Promise<boolean> | null = null;
function siteStartReady(): Promise<boolean> {
  siteStart ??= fetch(`${API_BASE}/api/auth/app`, { method: 'GET' })
    .then(async (r) => r.status === 400 && ((await r.json().catch(() => null)) as { error?: unknown } | null)?.error === 'bad')
    .catch(() => false);
  return siteStart;
}

/**
 * Gets Google sign-in ready before the tap, for the sign-in screen to call when it opens (his report, 15 Dec 2026:
 * "Google login is lagging on android"): on an iPhone it asks tapturf.in for its start page now rather than on the
 * tap; on Android it warms up the phone's browser (Custom Tabs) so the sheet opens faster. Returns the cool-down.
 */
export function warmGoogle(): () => void {
  if (Platform.OS === 'ios') void siteStartReady();
  if (Platform.OS !== 'android') return () => {};
  void WebBrowser.warmUpAsync().catch(() => {});
  return () => void WebBrowser.coolDownAsync().catch(() => {});
}

export async function signInWithGoogle(): Promise<SignInResult> {
  const redirectTo = returnUrl();
  const { data, error } = await supabase().auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error || !data?.url) return { error: error?.message ?? 'Could not start Google sign-in.' };
  // Start on tapturf.in when the website has the page (iPhone's sheet then says "tapturf.in", not Supabase's address).
  // Android's browser shows no such name, so it goes straight to Supabase: one round trip less before Google opens.
  const start = Platform.OS === 'ios' && (await siteStartReady()) ? `${API_BASE}/api/auth/app?u=${encodeURIComponent(data.url)}` : data.url;
  const res = await WebBrowser.openAuthSessionAsync(start, redirectTo);
  if (res.type !== 'success') return res.type === 'cancel' || res.type === 'dismiss' ? { cancelled: true } : { notBack: true };
  const url = new URL(res.url);
  const code = url.searchParams.get('code');
  const why = url.searchParams.get('error_description') ?? new URLSearchParams(url.hash.slice(1)).get('error_description');
  if (!code) return why ? { error: why } : { notBack: true };
  const done = await supabase().auth.exchangeCodeForSession(code);
  if (done.error) return { error: done.error.message };
  return { ok: true, ...(await accountSoon()) };
}

/**
 * The TapTurf account for a new sign-in, waited for at most 2.5 s: on a slow line the sign-in finishes and the call
 * carries on by itself (the welcome screen greets a new account anyway), so the screen does not hang on it.
 */
async function accountSoon(): Promise<{ created: boolean; name: string | null }> {
  const call = ensureAccount().catch(() => ({ created: false, name: null }));
  const late = new Promise<null>((done) => setTimeout(() => done(null), 2500));
  return (await Promise.race([call, late])) ?? { created: false, name: null };
}

/**
 * Sign in with Apple (iPhone only; Apple asks for it in any app that offers Google sign-in). Apple's own sheet on
 * the phone gives an identity token, and Supabase turns it into a session (signInWithIdToken), with a one-time nonce
 * so a token can't be replayed. Offered only once APPLE_SIGN_IN_READY is true: TapTurf's account routes accept
 * Google sign-ins alone today (the website's lib/account/identity.ts and the database's private._caller_key), and
 * Supabase's Apple provider must be switched on with this app's bundle id. Until both are done the button is hidden.
 */
export const APPLE_SIGN_IN_READY = true;

export async function appleAvailable(): Promise<boolean> {
  if (!APPLE_SIGN_IN_READY || Platform.OS !== 'ios') return false;
  try {
    return await AppleAuthentication.isAvailableAsync();
  } catch {
    return false;
  }
}

export async function signInWithApple(): Promise<SignInResult> {
  const raw = Array.from(Crypto.getRandomBytes(16), (b) => b.toString(16).padStart(2, '0')).join('');
  const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, raw);
  let cred: AppleAuthentication.AppleAuthenticationCredential;
  try {
    cred = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
      nonce: hashed,
    });
  } catch (e) {
    if ((e as { code?: string })?.code === 'ERR_REQUEST_CANCELED') return { cancelled: true };
    return { error: 'Apple sign-in did not finish. Please try again.' };
  }
  if (!cred.identityToken) return { error: 'Apple did not send a sign-in. Please try again.' };
  const { error } = await supabase().auth.signInWithIdToken({ provider: 'apple', token: cred.identityToken, nonce: raw });
  if (error) return { error: error.message };
  // Apple says the name only the first time someone signs in: keep it with the sign-in so TapTurf can use it.
  const name = [cred.fullName?.givenName, cred.fullName?.familyName].filter(Boolean).join(' ').trim();
  if (name)
    await supabase()
      .auth.updateUser({ data: { full_name: name } })
      .catch(() => {});
  const account = await ensureAccount();
  return { ok: true, ...account };
}

/**
 * A fresh Google or Apple sign-in as a proof (linking two accounts, src/app/link-account.tsx): taken on a throwaway
 * Supabase client that keeps its session in memory only, so the app's own sign-in never changes. The token goes to
 * the website, which checks it with Supabase; done() ends that throwaway session once it has been used.
 */
export type Proof = { token: string; done: () => Promise<void> };
export type ProofResult = { ok: Proof } | { cancelled: true } | { notBack: true } | { error: string };

function throwawayClient(): SupabaseClient {
  const mem = new Map<string, string>();
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      storage: { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v), removeItem: (k) => void mem.delete(k) },
      storageKey: `tapturf-proof-${Date.now()}`,
      persistSession: true,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      flowType: 'pkce',
    },
  });
}

const proofOf = (c: SupabaseClient, token: string | undefined): ProofResult =>
  token
    ? {
        ok: {
          token,
          done: () =>
            c.auth.signOut({ scope: 'local' }).then(
              () => undefined,
              () => undefined,
            ),
        },
      }
    : { error: 'The sign-in did not finish. Please try again.' };

export async function proveGoogle(): Promise<ProofResult> {
  const c = throwawayClient();
  const redirectTo = returnUrl();
  // Google asks which account: the person may be signed in to more than one on this phone.
  const { data, error } = await c.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } } });
  if (error || !data?.url) return { error: error?.message ?? 'Could not start Google sign-in.' };
  const start = (await siteStartReady()) ? `${API_BASE}/api/auth/app?u=${encodeURIComponent(data.url)}` : data.url;
  const res = await WebBrowser.openAuthSessionAsync(start, redirectTo);
  if (res.type !== 'success') return res.type === 'cancel' || res.type === 'dismiss' ? { cancelled: true } : { notBack: true };
  const code = new URL(res.url).searchParams.get('code');
  if (!code) return { notBack: true };
  const done = await c.auth.exchangeCodeForSession(code);
  if (done.error) return { error: done.error.message };
  return proofOf(c, done.data.session?.access_token);
}

export async function proveApple(): Promise<ProofResult> {
  const raw = Array.from(Crypto.getRandomBytes(16), (b) => b.toString(16).padStart(2, '0')).join('');
  const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, raw);
  let cred: AppleAuthentication.AppleAuthenticationCredential;
  try {
    cred = await AppleAuthentication.signInAsync({ requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL], nonce: hashed });
  } catch (e) {
    if ((e as { code?: string })?.code === 'ERR_REQUEST_CANCELED') return { cancelled: true };
    return { error: 'Apple sign-in did not finish. Please try again.' };
  }
  if (!cred.identityToken) return { error: 'Apple did not send a sign-in. Please try again.' };
  const c = throwawayClient();
  const { data, error } = await c.auth.signInWithIdToken({ provider: 'apple', token: cred.identityToken, nonce: raw });
  if (error) return { error: error.message };
  return proofOf(c, data.session?.access_token);
}

/**
 * The TapTurf account for this sign-in, made if there is none: POST /api/account/me with {},
 * the same call the website makes after every sign-in (AuthProvider). So someone new to
 * TapTurf can sign up from the app without opening tapturf.in first. If it fails, sign-in still
 * counts; the next read says whether TapTurf knows the account.
 */
export async function ensureAccount(): Promise<{ created: boolean; name: string | null }> {
  const r = await api<{ created?: unknown; profile?: { name?: unknown } }>('/api/account/me', { method: 'POST', auth: true, body: '{}' });
  if (!r.ok) return { created: false, name: null };
  const name = typeof r.body?.profile?.name === 'string' ? r.body.profile.name : null;
  return { created: r.body?.created === true, name };
}

export async function signOut() {
  // This phone stops getting the account's notifications first, while the sign-in still works.
  await turnPushOff(true).catch(() => {});
  // The widgets forget the account's next game.
  void import('@/lib/widgets').then((w) => w.refreshWidgets(null)).catch(() => {});
  // Local: signing out of the app leaves the same account signed in on tapturf.in and other phones (the default revokes every session).
  await supabase().auth.signOut({ scope: 'local' });
  await phoneSignOut();
  await setPhoneProfile(null);
}

/** A fresh access token for the tapturf.in API, or null when signed out. */
async function token(): Promise<string | null> {
  return (await currentAuth())?.token ?? null;
}

// ── Phone sign-ins (src/lib/phoneAuth.ts) as sessions ──────────────────────────
// A phone sign-in has no Supabase session. The TapTurf account the website gave it (POST /api/account/me) is kept
// here, so the rest of the app sees one shape: { access_token, user: { id, ... } }.
export type PhoneProfile = { id: string; name: string; phone: string | null };
const PHONE_PROFILE_KEY = 'tapturf_phone_profile_v1';
let phoneProfile: PhoneProfile | null | undefined;
const listeners = new Set<(event: 'SIGNED_IN' | 'SIGNED_OUT') => void>();
const emit = (e: 'SIGNED_IN' | 'SIGNED_OUT') => listeners.forEach((l) => l(e));

async function readPhoneProfile(): Promise<PhoneProfile | null> {
  if (phoneProfile !== undefined) return phoneProfile;
  try {
    const o = JSON.parse((await readKey(PHONE_PROFILE_KEY)) || 'null') as PhoneProfile | null;
    phoneProfile = o && typeof o.id === 'string' ? o : null;
  } catch {
    phoneProfile = null;
  }
  return phoneProfile;
}

/** Kept after a phone sign-in (and cleared on sign-out). Tells every screen. */
export async function setPhoneProfile(p: PhoneProfile | null): Promise<void> {
  const was = await readPhoneProfile();
  phoneProfile = p;
  await writeKey(PHONE_PROFILE_KEY, p ? JSON.stringify(p) : '');
  if (p && !was) emit('SIGNED_IN');
  if (!p && was) emit('SIGNED_OUT');
}

/** Who is signed in now and the token to send: Google or Apple (Supabase), else a phone sign-in (Firebase). */
export async function currentAuth(): Promise<{ token: string; userId: string; via: 'supabase' | 'phone' } | null> {
  const { data } = await supabase().auth.getSession();
  if (data.session) return { token: data.session.access_token, userId: data.session.user.id, via: 'supabase' };
  const p = await readPhoneProfile();
  if (!p) return null;
  const t = await phoneToken();
  return t ? { token: t, userId: p.id, via: 'phone' } : null;
}

/**
 * Which Google or Apple sign-ins the current Supabase session's user has (app_metadata.providers): the ways it can be
 * confirmed again with. Empty for a phone sign-in or none.
 */
export async function sessionWays(): Promise<('google' | 'apple')[]> {
  const { data } = await supabase().auth.getSession();
  const meta = (data.session?.user?.app_metadata ?? {}) as { provider?: unknown; providers?: unknown };
  const list = Array.isArray(meta.providers) ? meta.providers : [meta.provider];
  const ways = (['google', 'apple'] as const).filter((w) => list.includes(w));
  // The one this account was made with first, when it has both.
  return meta.provider === 'apple' ? [...ways].reverse() : ways;
}

/** Sign-in and sign-out, from either way in. */
export function onAuthChange(cb: (event: 'SIGNED_IN' | 'SIGNED_OUT') => void): () => void {
  listeners.add(cb);
  const { data } = supabase().auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') cb(event);
  });
  return () => {
    listeners.delete(cb);
    data.subscription.unsubscribe();
  };
}

function phoneSession(p: PhoneProfile): Session {
  return {
    access_token: '',
    refresh_token: '',
    expires_in: 3600,
    token_type: 'bearer',
    user: { id: p.id, aud: 'authenticated', app_metadata: { provider: 'phone' }, user_metadata: { full_name: p.name }, phone: p.phone ?? undefined, created_at: '' },
  } as Session;
}

setTokenSource(token);

/** The signed-in session, kept current. undefined while it is read from the phone. */
export function useSession(): Session | null | undefined {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    const read = async () => {
      const { data } = await supabase().auth.getSession();
      if (data.session) return data.session;
      const p = await readPhoneProfile();
      return p ? phoneSession(p) : null;
    };
    void read().then((s) => {
      if (live) setSession(s);
    });
    const { data } = supabase().auth.onAuthStateChange(() => void read().then((s) => live && setSession(s)));
    const onPhone = () => void read().then((s) => live && setSession(s));
    listeners.add(onPhone);
    // Firebase's own sign-in ending (a token it can no longer refresh) signs the phone account out here too.
    const stop = onPhoneUser((signedIn) => {
      if (!signedIn && phoneProfile) void setPhoneProfile(null);
    });
    return () => {
      live = false;
      data.subscription.unsubscribe();
      listeners.delete(onPhone);
      stop();
    };
  }, []);
  return session;
}
