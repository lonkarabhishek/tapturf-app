import * as WebBrowser from 'expo-web-browser';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Alert, Platform, StyleSheet, View } from 'react-native';

import { askGoogle } from '@/components/live-panel';
import { NightLook, type LookProps } from '@/components/login-night';
import { readKey, writeKey } from '@/lib/store';
import { openPhoneSheet } from '@/components/phone-sign-in';
import { appleAvailable, currentAuth, signInWithApple, warmGoogle } from '@/lib/auth';

/** Set once the sign-in screen was first done on this phone (signed in, or skipped): marks a first start (What's New, the update check). */
export const GATE_KEY = 'tapturf_first_start_done_v1';

const SITE = 'https://www.tapturf.in';

/**
 * Should the sign-in screen show at this start? Whenever nobody is signed in (his ask, 15 Dec 2026: "If not signed
 * in, can we show Sign in screen please whenever someone opens?"), except for 7 days after "Explore as a guest" was
 * picked on this phone (his "Do all three" the same day, so a guest, and App Review, is not asked at every open).
 * Only at a cold start: coming back to the app from the background keeps a guest where they were. A sign-in forgets
 * the guest choice, so signing out brings the screen back at the next open.
 */
const GUEST_KEY = 'tapturf_guest_at_v1';
const GUEST_DAYS = 7;

export async function needsGate(): Promise<boolean> {
  if (await currentAuth()) {
    await writeKey(GATE_KEY, '1');
    await writeKey(GUEST_KEY, '');
    return false;
  }
  const at = Number((await readKey(GUEST_KEY)) || 0);
  return !(at > 0 && Date.now() - at < GUEST_DAYS * 24 * 3600 * 1000);
}

/**
 * The sign-in screen: shown on first start and again after signing out.
 * Nothing but signing in (which also makes a new TapTurf account) and
 * exploring as a guest, since the tools and the scorer work without an
 * account. It sits over the app, so a link the app was opened with is still
 * there underneath once it is done.
 *
 * Its look is src/components/login-night.tsx (Night match, the site owner's
 * pick, 15 Dec 2026). Apple, Google and phone straight in, Explore as a guest,
 * the terms.
 */

export function LoginGate({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState<'apple' | 'google' | null>(null);
  const [apple, setApple] = useState(false);
  const [still, setStill] = useState(true);

  useEffect(() => {
    let live = true;
    void appleAvailable().then((ok) => live && setApple(ok));
    // Google's sheet ready before the tap (src/lib/auth.ts warmGoogle).
    const cool = warmGoogle();
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((r) => live && setStill(r))
      .catch(() => live && setStill(true));
    return () => {
      live = false;
      cool();
    };
  }, []);

  const finish = async () => {
    await writeKey(GATE_KEY, '1');
    onDone();
  };

  const withApple = async () => {
    if (busy) return;
    setBusy('apple');
    try {
      const r = await signInWithApple();
      if ('ok' in r) await finish();
      else if ('error' in r) Alert.alert('Could not sign in', r.error);
    } finally {
      setBusy(null);
    }
  };

  const google = async () => {
    if (busy) return;
    setBusy('google');
    try {
      // Straight into Google: this screen already offers Apple, Google and phone, so no second chooser (his report, 15 Dec 2026).
      if (await askGoogle()) await finish();
    } finally {
      setBusy(null);
    }
  };

  const ios = Platform.OS === 'ios' && apple;
  const props: LookProps = {
    ios,
    busy,
    still,
    onApple: () => void withApple(),
    onGoogle: () => void google(),
    onPhone: () =>
      void openPhoneSheet('signin').then((ok) => {
        if (ok) void finish();
      }),
    onGuest: () => void writeKey(GUEST_KEY, String(Date.now())).then(finish),
    onLegal: (path) => void WebBrowser.openBrowserAsync(`${SITE}${path}`).catch(() => {}),
  };
  return (
    <View style={StyleSheet.absoluteFill}>
      <StatusBar style="light" />
      <NightLook {...props} />
    </View>
  );
}
