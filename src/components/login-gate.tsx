import { Image } from 'expo-image';
import * as WebBrowser from 'expo-web-browser';
import * as AppleAuthentication from 'expo-apple-authentication';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Alert, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { askSignIn } from '@/components/live-panel';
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
 * Nothing but signing in (which also makes a new TapTurf account) and a
 * small Skip for now, since the tools and the scorer work without an
 * account. It sits over the app, so a link the app was opened with is
 * still there underneath once it is done.
 *
 * Night turf: a dark pitch with mowed stripes and faint lines, the logo,
 * a headline that turns over what TapTurf does, and the two ways in. Its
 * motion (a slow glow and the headline turning) stops for Reduce Motion.
 */

const PINE = '#03200F';
const LIME = '#9BE83A';
const CREAM = '#FBF8EF';
const LINES = ['Find a turf near you.', 'Join a game tonight.', 'Score it ball by ball.', 'Run your own auction.'];
const STRIPES = 9;

export function LoginGate({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState<'apple' | 'google' | null>(null);
  const [apple, setApple] = useState(false);
  const [still, setStill] = useState(false);
  const [line, setLine] = useState(0);
  const [rise] = useState(() => new Animated.Value(0));
  const [glow] = useState(() => new Animated.Value(0));
  const [word] = useState(() => new Animated.Value(1));

  useEffect(() => {
    let live = true;
    void appleAvailable().then((ok) => live && setApple(ok));
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((r) => live && setStill(r))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (still) {
      rise.setValue(1);
      return;
    }
    Animated.timing(rise, {
      toValue: 1,
      duration: 700,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, {
          toValue: 1,
          duration: 2600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(glow, {
          toValue: 0,
          duration: 2600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    pulse.start();
    const t = setInterval(() => {
      Animated.timing(word, {
        toValue: 0,
        duration: 220,
        useNativeDriver: true,
      }).start(() => {
        setLine((n) => (n + 1) % LINES.length);
        Animated.timing(word, {
          toValue: 1,
          duration: 320,
          useNativeDriver: true,
        }).start();
      });
    }, 2600);
    return () => {
      pulse.stop();
      clearInterval(t);
    };
  }, [still, rise, glow, word]);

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

  const up = (by: number) => ({
    opacity: rise,
    transform: [
      {
        translateY: rise.interpolate({
          inputRange: [0, 1],
          outputRange: [by, 0],
        }),
      },
    ],
  });

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: PINE }]}>
      <StatusBar style="light" />
      <LinearGradient colors={['#06401F', PINE, '#010A05']} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, styles.stripes]} pointerEvents="none">
        {Array.from({ length: STRIPES }, (_, i) => (
          <View
            key={i}
            style={[
              styles.stripe,
              {
                backgroundColor: i % 2 ? 'rgba(255,255,255,0.035)' : 'transparent',
              },
            ]}
          />
        ))}
      </View>
      <View style={[StyleSheet.absoluteFill, styles.pitch]} pointerEvents="none">
        <View style={styles.halfway} />
        <Animated.View
          style={[
            styles.circle,
            {
              opacity: glow.interpolate({
                inputRange: [0, 1],
                outputRange: [0.12, 0.3],
              }),
              transform: [
                {
                  scale: glow.interpolate({
                    inputRange: [0, 1],
                    outputRange: [1, 1.06],
                  }),
                },
              ],
            },
          ]}
        />
        <View style={styles.spot} />
      </View>
      <LinearGradient colors={['transparent', 'rgba(1,10,5,0.92)']} style={styles.fade} pointerEvents="none" />

      <SafeAreaView style={styles.fill}>
        <Animated.View style={[styles.middle, up(24)]}>
          <Image source={require('@/assets/images/splash-icon.png')} style={styles.logo} contentFit="contain" accessibilityLabel="TapTurf" />
          <Text style={styles.kicker}>YOUR GAME STARTS HERE</Text>
          <Animated.Text
            style={[
              styles.headline,
              {
                opacity: word,
                transform: [
                  {
                    translateY: word.interpolate({
                      inputRange: [0, 1],
                      outputRange: [8, 0],
                    }),
                  },
                ],
              },
            ]}
            accessibilityLiveRegion="none">
            {LINES[line]}
          </Animated.Text>
        </Animated.View>

        <Animated.View style={[styles.bottom, up(40)]}>
          {apple ? (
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
            style={({ pressed }) => [styles.google, apple ? styles.googleOutline : styles.googleSolid, (pressed || busy === 'google') && styles.pressed]}>
            {busy === 'google' ? <ActivityIndicator color={apple ? CREAM : PINE} /> : <Text style={[styles.googleText, { color: apple ? CREAM : PINE }]}>Continue with Google</Text>}
          </Pressable>
          <Text style={styles.note}>{apple ? 'New to TapTurf? Either button makes your account.' : 'New to TapTurf? The same button makes your account.'}</Text>
          <Pressable onPress={() => void finish()} accessibilityRole="button" hitSlop={12} style={styles.skip}>
            <Text style={styles.skipText}>Skip for now</Text>
          </Pressable>
          <Text style={styles.legal}>
            By continuing you agree to the{' '}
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
  stripes: { flexDirection: 'column' },
  stripe: { flex: 1 },
  pitch: { alignItems: 'center', justifyContent: 'center' },
  halfway: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '38%',
    height: 1.5,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  circle: {
    position: 'absolute',
    top: '38%',
    marginTop: -150,
    width: 300,
    height: 300,
    borderRadius: 150,
    borderWidth: 1.5,
    borderColor: LIME,
  },
  spot: {
    position: 'absolute',
    top: '38%',
    marginTop: -4,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.25)',
  },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '50%' },
  fill: {
    flex: 1,
    paddingHorizontal: Spacing.four,
    justifyContent: 'space-between',
  },
  middle: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingBottom: Spacing.five,
  },
  logo: { width: 260, height: 143 },
  kicker: {
    color: LIME,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '800',
    letterSpacing: 2.4,
    marginTop: Spacing.three,
  },
  headline: {
    color: CREAM,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.5,
    minHeight: 72,
  },
  bottom: {
    gap: Spacing.three,
    paddingBottom: Spacing.four,
    alignItems: 'stretch',
  },
  apple: { width: '100%', height: 54 },
  google: {
    height: 54,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleSolid: { backgroundColor: CREAM },
  googleOutline: { borderWidth: 1.5, borderColor: 'rgba(251,248,239,0.55)' },
  googleText: { fontSize: 17, fontWeight: '600' },
  pressed: { opacity: 0.7 },
  note: {
    color: 'rgba(251,248,239,0.7)',
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  skip: { alignSelf: 'center', padding: Spacing.one },
  skipText: {
    color: 'rgba(251,248,239,0.8)',
    fontSize: 15,
    textDecorationLine: 'underline',
  },
  legal: {
    color: 'rgba(251,248,239,0.55)',
    fontSize: 12,
    lineHeight: 17,
    textAlign: 'center',
  },
  link: { color: LIME },
});
