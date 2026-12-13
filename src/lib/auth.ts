import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';

import type { Session } from '@supabase/supabase-js';

import { api, setTokenSource } from '@/lib/api';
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

export async function signInWithGoogle(): Promise<SignInResult> {
  const redirectTo = returnUrl();
  const { data, error } = await supabase().auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error || !data?.url) return { error: error?.message ?? 'Could not start Google sign-in.' };
  const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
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
  await turnPushOff().catch(() => {});
  await supabase().auth.signOut();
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
