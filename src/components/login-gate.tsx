import * as WebBrowser from 'expo-web-browser';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Alert, Platform, StyleSheet, View } from 'react-native';

import { askGoogle } from '@/components/live-panel';
import { CalmLook, LookSwitch, NightLook, PulseLook, TurfsLook, type Look, type LookProps } from '@/components/login-looks';
import { readKey, writeKey } from '@/lib/store';
import { openPhoneSheet } from '@/components/phone-sign-in';
import { appleAvailable, currentAuth, signInWithApple } from '@/lib/auth';

/** Set once the first-start screen is done: signed in, or skipped. */
export const GATE_KEY = 'tapturf_first_start_done_v1';

const SITE = 'https://www.tapturf.in';

/**
 * Should the first-start screen show? Only when it was never done on this
 * phone and nobody is signed in (people already signed in skip it).
 */
export async function needsGate(): Promise<boolean> {
  if ((await readKey(GATE_KEY)) === '1') return false;
  if (await currentAuth()) {
    await writeKey(GATE_KEY, '1');
    return false;
  }
  return true;
}

/**
 * The sign-in screen: shown on first start and again after signing out.
 * Nothing but signing in (which also makes a new TapTurf account) and
 * exploring as a guest, since the tools and the scorer work without an
 * account. It sits over the app, so a link the app was opened with is still
 * there underneath once it is done.
 *
 * Three looks (src/components/login-looks.tsx: night, pulse, calm), with a
 * small switcher at the top until the site owner picks one (15 Dec 2026: "I'm
 * not getting the wow factor"). The logic here is the same for all three:
 * Apple, Google and phone straight in, Explore as a guest, the terms.
 */

/** Which of the three looks this phone shows (a preview switcher until the site owner picks one). */
const LOOK_KEY = 'tapturf_login_look_v1';

export function LoginGate({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState<'apple' | 'google' | null>(null);
  const [apple, setApple] = useState(false);
  const [still, setStill] = useState(true);
  const [look, setLook] = useState<Look>('night');

  useEffect(() => {
    let live = true;
    void appleAvailable().then((ok) => live && setApple(ok));
    void readKey(LOOK_KEY).then((v) => live && (v === 'night' || v === 'pulse' || v === 'calm' || v === 'turfs') && setLook(v));
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((r) => live && setStill(r))
      .catch(() => live && setStill(true));
    return () => {
      live = false;
    };
  }, []);
  const pickLook = (l: Look) => {
    setLook(l);
    void writeKey(LOOK_KEY, l);
  };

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
    onGuest: () => void finish(),
    onLegal: (path) => void WebBrowser.openBrowserAsync(`${SITE}${path}`).catch(() => {}),
    switcher: <LookSwitch look={look} setLook={pickLook} tone={look === 'calm' ? 'light' : 'dark'} />,
  };
  return (
    <View style={StyleSheet.absoluteFill}>
      <StatusBar style={look === 'calm' ? 'dark' : 'light'} />
      {look === 'night' ? <NightLook {...props} /> : look === 'pulse' ? <PulseLook {...props} /> : look === 'turfs' ? <TurfsLook {...props} /> : <CalmLook {...props} />}
    </View>
  );
}
