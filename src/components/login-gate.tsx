import * as WebBrowser from 'expo-web-browser';
import * as AppleAuthentication from 'expo-apple-authentication';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Alert, Animated, Easing, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { askSignIn } from '@/components/live-panel';
import { LoginHero } from '@/components/login-hero';
import { Spacing } from '@/constants/theme';
import { readKey, writeKey } from '@/lib/store';
import { supabase } from '@/lib/supabase';
import { appleAvailable, signInWithApple } from '@/lib/auth';

/** Set once the first-start screen is done: signed in, or skipped. */
export const GATE_KEY = 'tapturf_first_start_done_v1';

const SITE = 'https://www.tapturf.in';

/**
 * Should the first-start screen show? Only when it was never done on this
 * phone and nobody is signed in (people already signed in skip it).
 */
export async function needsGate(): Promise<boolean> {
  if ((await readKey(GATE_KEY)) === '1') return false;
  const { data } = await supabase().auth.getSession();
  if (data.session) {
    await writeKey(GATE_KEY, '1');
    return false;
  }
  return true;
}

/**
 * The sign-in screen: shown on first start and again after signing out.
 * Nothing but signing in (which also makes a new TapTurf account) and Skip
 * for now, since the tools and the scorer work without an account. It sits
 * over the app, so a link the app was opened with is still there underneath.
 *
 * Laid out like the site owner's reference (14 Dec 2026), in TapTurf's own
 * colours: a full-bleed picture (a turf at night, components/login-hero.tsx)
 * fading into pine, the name in white at the top, and a frosted sheet at the
 * bottom with a two-line headline, one line under it and the ways in. The
 * frost is layered colour (no blur module, so no new native build). Motion
 * (the picture drifting in, the sheet rising) stops for Reduce Motion.
 */

const NIGHT = '#141E18';
const CREAM = '#F6F1E7';
const LILAC = '#B5A2DC';
const PINE = '#2A3B30';

export function LoginGate({ onDone }: { onDone: () => void }) {
  const { width, height } = useWindowDimensions();
  const [busy, setBusy] = useState<'apple' | 'google' | null>(null);
  const [apple, setApple] = useState(false);
  const [rise] = useState(() => new Animated.Value(0));
  const [drift] = useState(() => new Animated.Value(0));

  useEffect(() => {
    let live = true;
    void appleAvailable().then((ok) => live && setApple(ok));
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((still) => {
        if (!live) return;
        if (still) {
          rise.setValue(1);
          drift.setValue(1);
          return;
        }
        Animated.parallel([
          Animated.timing(drift, { toValue: 1, duration: 1400, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
          Animated.timing(rise, { toValue: 1, duration: 800, delay: 250, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        ]).start();
      })
      .catch(() => {
        rise.setValue(1);
        drift.setValue(1);
      });
    return () => {
      live = false;
    };
  }, [rise, drift]);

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
      if (await askSignIn()) await finish();
    } finally {
      setBusy(null);
    }
  };

  const heroH = Math.round(height * 0.72);
  const ios = Platform.OS === 'ios' && apple;

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: NIGHT }]}>
      <StatusBar style="light" />
      <Animated.View
        style={[styles.hero, { height: heroH, opacity: drift.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }), transform: [{ scale: drift.interpolate({ inputRange: [0, 1], outputRange: [1.08, 1] }) }] }]}
        pointerEvents="none">
        <LoginHero width={width} height={heroH} />
      </Animated.View>

      <SafeAreaView style={styles.fill} edges={['top', 'bottom']}>
        <View style={styles.top}>
          <Text style={styles.brand} accessibilityRole="header">
            TapTurf
          </Text>
        </View>

        <Animated.View style={[styles.sheet, { opacity: rise, transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [60, 0] }) }] }]}>
          <LinearGradient colors={['rgba(246,241,231,0.16)', 'rgba(246,241,231,0.05)']} style={StyleSheet.absoluteFill} />
          <Text style={styles.headline}>{'Your turf.\nYour game.'}</Text>
          <Text style={styles.body}>Find a turf near you, join a game tonight and score it ball by ball.</Text>

          {ios ? (
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
              buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
              cornerRadius={999}
              style={styles.apple}
              onPress={() => void withApple()}
            />
          ) : null}

          <View style={ios ? styles.row : styles.column}>
            <Pressable
              onPress={() => void google()}
              disabled={!!busy}
              accessibilityRole="button"
              accessibilityLabel="Continue with Google"
              style={({ pressed }) => [styles.pill, ios ? styles.glass : styles.solid, ios && styles.grow, (pressed || busy === 'google') && styles.pressed]}>
              {busy === 'google' ? (
                <ActivityIndicator color={ios ? CREAM : PINE} />
              ) : (
                <>
                  <Text style={[styles.pillText, { color: ios ? CREAM : PINE }]}>{ios ? 'Google' : 'Continue with Google'}</Text>
                  <View style={[styles.arrow, { backgroundColor: ios ? LILAC : PINE }]}>
                    <Text style={[styles.arrowText, { color: ios ? PINE : CREAM }]}>{'\u2192'}</Text>
                  </View>
                </>
              )}
            </Pressable>
            <Pressable onPress={() => void finish()} accessibilityRole="button" accessibilityLabel="Skip for now" style={({ pressed }) => [styles.pill, styles.glass, pressed && styles.pressed]}>
              <Text style={[styles.pillText, { color: CREAM }]}>Skip for now</Text>
            </Pressable>
          </View>

          <Text style={styles.legal}>
            New here? Signing in makes your free account. By continuing you agree to the{' '}
            <Text style={styles.link} onPress={() => void WebBrowser.openBrowserAsync(`${SITE}/terms`).catch(() => {})}>
              Terms
            </Text>{' '}
            and{' '}
            <Text style={styles.link} onPress={() => void WebBrowser.openBrowserAsync(`${SITE}/privacy`).catch(() => {})}>
              Privacy policy
            </Text>
            .
          </Text>
        </Animated.View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { position: 'absolute', top: 0, left: 0, right: 0 },
  fill: { flex: 1, justifyContent: 'space-between' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.four, paddingTop: Spacing.two },
  brand: { color: CREAM, fontSize: 24, lineHeight: 30, fontWeight: '800', letterSpacing: -0.4 },
  sheet: {
    marginHorizontal: 12,
    marginBottom: Spacing.two,
    padding: Spacing.four,
    gap: Spacing.three,
    borderRadius: 32,
    overflow: 'hidden',
    backgroundColor: 'rgba(42,59,48,0.72)',
    borderWidth: 1,
    borderColor: 'rgba(246,241,231,0.18)',
  },
  headline: { color: CREAM, fontSize: 38, lineHeight: 42, fontWeight: '800', letterSpacing: -1 },
  body: { color: 'rgba(246,241,231,0.75)', fontSize: 16, lineHeight: 22, marginTop: -4 },
  apple: { width: '100%', height: 56 },
  row: { flexDirection: 'row', gap: 10 },
  column: { gap: 10 },
  grow: { flex: 1.5 },
  pill: { height: 56, borderRadius: 999, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, gap: 10 },
  solid: { backgroundColor: CREAM, justifyContent: 'space-between', paddingLeft: 22, paddingRight: 6 },
  glass: { backgroundColor: 'rgba(246,241,231,0.14)', borderWidth: 1, borderColor: 'rgba(246,241,231,0.22)' },
  pillText: { fontSize: 16, fontWeight: '700' },
  arrow: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  arrowText: { fontSize: 20, fontWeight: '700', lineHeight: 24 },
  pressed: { opacity: 0.7 },
  legal: { color: 'rgba(246,241,231,0.55)', fontSize: 12, lineHeight: 17, textAlign: 'center' },
  link: { color: LILAC },
});
