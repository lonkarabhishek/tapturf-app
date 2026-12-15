import * as WebBrowser from 'expo-web-browser';
import * as AppleAuthentication from 'expo-apple-authentication';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Alert, Animated, Easing, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/app-text';
import Svg, { Path } from 'react-native-svg';
import { SafeAreaView } from 'react-native-safe-area-context';

import { askGoogle } from '@/components/live-panel';
import { LoginTurf } from '@/components/login-turf';
import { Spacing } from '@/constants/theme';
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
 * As the site owner's mock-up (14 Dec 2026), in TapTurf's forest green and
 * cream: the name and Explore at the top, a rounded picture of a floodlit
 * turf at night (components/login-turf.tsx, drawn in the app: the mock-up's
 * photo was someone else's), "BUILT FOR THE LOVE OF PLAY", the headline,
 * one line, Continue with Apple (iPhone), Continue with Google, Explore as a
 * guest, and the Terms. Motion (the card and the text rising in) stops for
 * Reduce Motion.
 */

const FOREST = '#17241C';
const CREAM = '#F6F1E7';
const MUTED = '#9DB8A4';

function GoogleG({ size = 20 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48" accessibilityElementsHidden importantForAccessibility="no">
      <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </Svg>
  );
}

export function LoginGate({ onDone }: { onDone: () => void }) {
  const { width, height } = useWindowDimensions();
  const [busy, setBusy] = useState<'apple' | 'google' | null>(null);
  const [apple, setApple] = useState(false);
  const [rise] = useState(() => new Animated.Value(0));

  useEffect(() => {
    let live = true;
    void appleAvailable().then((ok) => live && setApple(ok));
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((still) => {
        if (!live) return;
        if (still) return rise.setValue(1);
        Animated.timing(rise, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      })
      .catch(() => rise.setValue(1));
    return () => {
      live = false;
    };
  }, [rise]);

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
  const cardW = width - Spacing.four * 2;
  // The picture takes what the words and buttons leave, between 170 and 360 points tall.
  const cardH = Math.max(170, Math.min(360, height - (ios ? 560 : 500)));
  const up = (by: number) => ({ opacity: rise, transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [by, 0] }) }] });

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: FOREST }]}>
      <StatusBar style="light" />
      <SafeAreaView style={styles.fill} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.scroll} bounces={false} showsVerticalScrollIndicator={false}>
          <View style={styles.top}>
            <Text style={styles.brand} accessibilityRole="header">
              TapTurf
            </Text>
            <Pressable onPress={() => void finish()} accessibilityRole="button" accessibilityLabel="Explore TapTurf without signing in" hitSlop={12}>
              <Text style={styles.explore}>{'Explore \u2197'}</Text>
            </Pressable>
          </View>

          <Animated.View style={[styles.card, { height: cardH }, up(20)]}>
            <LoginTurf width={cardW} height={cardH} />
          </Animated.View>

          <Animated.View style={[styles.words, up(30)]}>
            <Text style={styles.kicker}>BUILT FOR THE LOVE OF PLAY</Text>
            <Text style={styles.headline}>{"Life's better\non the turf."}</Text>
            <Text style={styles.body}>Find your game. Meet your people. Make every match count.</Text>
          </Animated.View>

          <Animated.View style={[styles.buttons, up(40)]}>
            {ios ? (
              <AppleAuthentication.AppleAuthenticationButton
                buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
                cornerRadius={999}
                style={styles.apple}
                onPress={() => void withApple()}
              />
            ) : null}
            <Pressable
              onPress={() => void google()}
              disabled={!!busy}
              accessibilityRole="button"
              accessibilityLabel="Continue with Google"
              style={({ pressed }) => [styles.google, ios ? styles.outline : styles.solid, (pressed || busy === 'google') && styles.pressed]}>
              {busy === 'google' ? (
                <ActivityIndicator color={ios ? CREAM : FOREST} />
              ) : (
                <>
                  <GoogleG />
                  <Text style={[styles.googleText, { color: ios ? CREAM : FOREST }]}>Continue with Google</Text>
                </>
              )}
            </Pressable>
            <Pressable
              onPress={() =>
                void openPhoneSheet('signin').then((ok) => {
                  if (ok) void finish();
                })
              }
              disabled={!!busy}
              accessibilityRole="button"
              accessibilityLabel="Continue with phone number"
              style={({ pressed }) => [styles.google, styles.outline, pressed && styles.pressed]}>
              <Text style={[styles.googleText, { color: CREAM }]}>Continue with phone number</Text>
            </Pressable>
            <Pressable onPress={() => void finish()} accessibilityRole="button" hitSlop={8} style={styles.guest}>
              <Text style={styles.guestText}>{'Explore as a guest  \u2192'}</Text>
            </Pressable>
            <Text style={styles.legal}>
              By continuing, you agree to our{' '}
              <Text style={styles.link} onPress={() => void WebBrowser.openBrowserAsync(`${SITE}/terms`).catch(() => {})}>
                Terms
              </Text>{' '}
              and{' '}
              <Text style={styles.link} onPress={() => void WebBrowser.openBrowserAsync(`${SITE}/privacy`).catch(() => {})}>
                Privacy Policy
              </Text>
              .
            </Text>
          </Animated.View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  scroll: { flexGrow: 1, paddingHorizontal: Spacing.four, paddingBottom: Spacing.three, justifyContent: 'space-between', gap: Spacing.four },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: Spacing.two },
  brand: { color: CREAM, fontSize: 24, lineHeight: 30, fontWeight: '800', letterSpacing: -0.4 },
  explore: { color: CREAM, fontSize: 15, fontWeight: '600', opacity: 0.85 },
  card: { borderRadius: 28, overflow: 'hidden', backgroundColor: '#0A120D' },
  words: { gap: Spacing.two },
  kicker: { color: MUTED, fontSize: 12, lineHeight: 16, fontWeight: '700', letterSpacing: 2 },
  headline: { color: CREAM, fontSize: 38, lineHeight: 43, fontWeight: '800', letterSpacing: -1 },
  body: { color: 'rgba(246,241,231,0.72)', fontSize: 16, lineHeight: 22 },
  buttons: { gap: 12 },
  apple: { width: '100%', height: 56 },
  google: { height: 56, borderRadius: 999, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  outline: { borderWidth: 1.5, borderColor: 'rgba(246,241,231,0.4)' },
  solid: { backgroundColor: CREAM },
  googleText: { fontSize: 17, fontWeight: '600' },
  pressed: { opacity: 0.7 },
  guest: { alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 12, minHeight: 44, justifyContent: 'center' },
  guestText: { color: CREAM, fontSize: 15, fontWeight: '600' },
  legal: { color: 'rgba(246,241,231,0.5)', fontSize: 12, lineHeight: 17, textAlign: 'center' },
  link: { color: CREAM, textDecorationLine: 'underline' },
});
