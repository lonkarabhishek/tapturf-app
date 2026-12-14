import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import type { Session } from '@supabase/supabase-js';

import { api, setTokenSource } from '@/lib/api';
import { API_BASE } from '@/config';
import { turnPushOff } from '@/lib/push';
import { supabase } from '@/lib/supabase';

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
 * Phone (OTP) sign-in is not here: the website's uses Firebase with a
 * reCAPTCHA, which needs a development build.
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

export async function signInWithGoogle(): Promise<SignInResult> {
  const redirectTo = returnUrl();
  const { data, error } = await supabase().auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error || !data?.url) return { error: error?.message ?? 'Could not start Google sign-in.' };
  // Start on tapturf.in when the website has the page (iPhone's sheet then says "tapturf.in", not Supabase's address).
  const start = (await siteStartReady()) ? `${API_BASE}/api/auth/app?u=${encodeURIComponent(data.url)}` : data.url;
  const res = await WebBrowser.openAuthSessionAsync(start, redirectTo);
  if (res.type !== 'success') return res.type === 'cancel' || res.type === 'dismiss' ? { cancelled: true } : { notBack: true };
  const url = new URL(res.url);
  const code = url.searchParams.get('code');
  const why = url.searchParams.get('error_description') ?? new URLSearchParams(url.hash.slice(1)).get('error_description');
  if (!code) return why ? { error: why } : { notBack: true };
  const done = await supabase().auth.exchangeCodeForSession(code);
  if (done.error) return { error: done.error.message };
  const account = await ensureAccount();
  return { ok: true, ...account };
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
}

/** A fresh access token for the tapturf.in API, or null when signed out. */
async function token(): Promise<string | null> {
  const { data } = await supabase().auth.getSession();
  return data.session?.access_token ?? null;
}

setTokenSource(token);

/** The signed-in session, kept current. undefined while it is read from the phone. */
export function useSession(): Session | null | undefined {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    supabase()
      .auth.getSession()
      .then(({ data }) => {
        if (live) setSession(data.session);
      });
    const { data } = supabase().auth.onAuthStateChange((_event, s) => setSession(s));
    return () => {
      live = false;
      data.subscription.unsubscribe();
    };
  }, []);
  return session;
}
