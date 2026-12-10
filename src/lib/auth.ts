import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';

import type { Session } from '@supabase/supabase-js';

import { setTokenSource } from '@/lib/api';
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

export type SignInResult = { ok: true } | { cancelled: true } | { notBack: true } | { error: string };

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
  return { ok: true };
}

export async function signOut() {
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
