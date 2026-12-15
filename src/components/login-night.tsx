import * as AppleAuthentication from 'expo-apple-authentication';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient as SvgGradient, Path, Polygon, RadialGradient, Stop } from 'react-native-svg';

import { Text } from '@/components/app-text';
import { useNightPlay } from '@/components/login-play';
import { LoginTurf } from '@/components/login-turf';
import { Spacing } from '@/constants/theme';

/**
 * The sign-in screen's look (src/components/login-gate.tsx keeps the logic): Night match, his pick on 15 Dec 2026 of
 * three directions (and a fourth with owners' photos), now the only one. Apple (iPhone), Google and phone go straight
 * in, then Explore as a guest and the terms; still with Reduce Motion.
 */
export type LookProps = {
  ios: boolean;
  busy: 'apple' | 'google' | null;
  still: boolean;
  onApple: () => void;
  onGoogle: () => void;
  onPhone: () => void;
  onGuest: () => void;
  onLegal: (path: '/terms' | '/privacy') => void;
};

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

/** The ways in, the guest link and the terms, in a dark or light skin. glass: frosted buttons for the calm look. */
function Ways({ p, tone, glass }: { p: LookProps; tone: 'dark' | 'light'; glass?: boolean }) {
  const ink = tone === 'dark' ? CREAM : FOREST;
  const line = tone === 'dark' ? 'rgba(246,241,231,0.4)' : 'rgba(23,36,28,0.18)';
  const ghost = glass
    ? {
        backgroundColor: 'rgba(255,255,255,0.62)',
        borderColor: 'rgba(255,255,255,0.9)',
      }
    : { borderColor: line };
  return (
    <View style={styles.ways}>
      {p.ios ? (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={tone === 'dark' ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
          cornerRadius={999}
          style={styles.apple}
          onPress={p.onApple}
        />
      ) : null}
      <Pressable
        onPress={p.onGoogle}
        disabled={!!p.busy}
        accessibilityRole="button"
        accessibilityLabel="Continue with Google"
        style={({ pressed }) => [styles.way, p.ios ? [styles.outline, ghost] : { backgroundColor: tone === 'dark' ? CREAM : FOREST }, (pressed || p.busy === 'google') && styles.pressed]}>
        {p.busy === 'google' ? (
          <ActivityIndicator color={p.ios ? ink : tone === 'dark' ? FOREST : CREAM} />
        ) : (
          <>
            <GoogleG />
            <Text style={[styles.wayText, { color: p.ios ? ink : tone === 'dark' ? FOREST : CREAM }]}>Continue with Google</Text>
          </>
        )}
      </Pressable>
      <Pressable onPress={p.onPhone} disabled={!!p.busy} accessibilityRole="button" accessibilityLabel="Continue with phone number" style={({ pressed }) => [styles.way, styles.outline, ghost, pressed && styles.pressed]}>
        <Text style={[styles.wayText, { color: ink }]}>Continue with phone number</Text>
      </Pressable>
      <Pressable onPress={p.onGuest} accessibilityRole="button" hitSlop={8} style={styles.guest}>
        <Text style={[styles.guestText, { color: ink }]}>{'Explore as a guest  →'}</Text>
      </Pressable>
      <Text
        style={[
          styles.legal,
          {
            color: tone === 'dark' ? 'rgba(246,241,231,0.55)' : 'rgba(23,36,28,0.55)',
          },
        ]}>
        By continuing, you agree to our{' '}
        <Text style={[styles.link, { color: ink }]} onPress={() => p.onLegal('/terms')}>
          Terms
        </Text>{' '}
        and{' '}
        <Text style={[styles.link, { color: ink }]} onPress={() => p.onLegal('/privacy')}>
          Privacy Policy
        </Text>
        .
      </Text>
    </View>
  );
}

/** A value that runs 0 to 1 once (or is 1 at once with Reduce Motion). */
function useIn(still: boolean, ms: number, delay = 0) {
  const [v] = useState(() => new Animated.Value(still ? 1 : 0));
  useEffect(() => {
    if (still) return v.setValue(1);
    const a = Animated.timing(v, {
      toValue: 1,
      duration: ms,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    a.start();
    return () => a.stop();
  }, [still, v, ms, delay]);
  return v;
}

/** A value that swings 0 to 1 and back for ever (still: 0.5). Each round carries on from where the last ended: by
 * default a loop puts the value back to the one it was made with before every round, and that was midway, so the
 * beams jumped there each time (his report from a phone, 15 Dec 2026: "its glitching i guess its restarting"). */
function useSwing(still: boolean, ms: number) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (still) return v.setValue(0.5);
    v.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, {
          toValue: 1,
          duration: ms,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(v, {
          toValue: 0,
          duration: ms,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
      { iterations: -1, resetBeforeIteration: false },
    );
    loop.start();
    return () => loop.stop();
  }, [still, v, ms]);
  return v;
}

const rise = (v: Animated.Value, by: number) => ({
  opacity: v,
  transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [by, 0] }) }],
});

const CONE_W = 300;

/** One floodlight's light: a wide faint haze with a warm, brighter core inside it, fading out with distance. Drawn in the lower half of its box (the upper half is empty, so the box's centre is the lamp). */
function Cone({ h }: { h: number }) {
  const w = CONE_W;
  const cx = w / 2;
  return (
    <Svg width={w} height={h * 2}>
      <Defs>
        <SvgGradient id="haze" x1="0" y1={String(h)} x2="0" y2={String(h * 2)} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#FFE8BE" stopOpacity="0.42" />
          <Stop offset="0.55" stopColor="#FFE8BE" stopOpacity="0.1" />
          <Stop offset="1" stopColor="#FFE8BE" stopOpacity="0" />
        </SvgGradient>
        <SvgGradient id="core" x1="0" y1={String(h)} x2="0" y2={String(h * 2)} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#FFF6E2" stopOpacity="0.75" />
          <Stop offset="0.5" stopColor="#FFECC8" stopOpacity="0.18" />
          <Stop offset="1" stopColor="#FFECC8" stopOpacity="0" />
        </SvgGradient>
      </Defs>
      <Polygon points={`${cx - 6},${h} ${cx + 6},${h} ${w},${h * 2} 0,${h * 2}`} fill="url(#haze)" />
      <Polygon points={`${cx - 3},${h} ${cx + 3},${h} ${cx + w * 0.2},${h * 2} ${cx - w * 0.2},${h * 2}`} fill="url(#core)" />
    </Svg>
  );
}

/** The lamp's own glow: a soft round flare. */
function Glow() {
  return (
    <Svg width={140} height={140}>
      <Defs>
        <RadialGradient id="flare" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor="#FFFDF4" stopOpacity="1" />
          <Stop offset="0.18" stopColor="#FFEFCC" stopOpacity="0.7" />
          <Stop offset="0.55" stopColor="#FFD99A" stopOpacity="0.16" />
          <Stop offset="1" stopColor="#FFD99A" stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Circle cx={70} cy={70} r={70} fill="url(#flare)" />
    </Svg>
  );
}

/** The sign-in screen's picture and words: a floodlit turf at night (his pick, 15 Dec 2026: "look 1 easily ... make the
 * TapTurf logo slightly bigger, make the stadium lighting a little more cinematic, keep Lights on. Game on."). Warm
 * floodlight beams sweep slowly through haze, each lamp flares as its beam swings past, the edges fall into shadow, a
 * ball rolls in to the centre spot, then the wordmark and the line. Still with Reduce Motion. */
export function NightLook(p: LookProps) {
  const { width, height } = useWindowDimensions();
  const picH = Math.round(height * 0.64);
  const lights = useIn(p.still, 1600);
  const roll = useIn(p.still, 1600, 800);
  const words = useIn(p.still, 900, 1400);
  const sweep = useSwing(p.still, 3200);
  const beam = (side: -1 | 1) => ({
    opacity: lights,
    transform: [
      {
        rotate: sweep.interpolate({
          inputRange: [0, 1],
          outputRange: side < 0 ? ['-34deg', '-18deg'] : ['18deg', '34deg'],
        }),
      },
    ],
  });
  // A lamp flares as its beam swings towards the middle (the two sweep against each other).
  const flare = (side: -1 | 1) => ({
    opacity: Animated.multiply(
      lights,
      sweep.interpolate({
        inputRange: [0, 1],
        outputRange: side < 0 ? [0.35, 1] : [1, 0.35],
      }),
    ),
    transform: [
      {
        scale: sweep.interpolate({
          inputRange: [0, 1],
          outputRange: side < 0 ? [0.85, 1.15] : [1.15, 0.85],
        }),
      },
    ],
  });
  const lampY = picH * 0.13;
  // A finger in the lights casts shadows; the ball can be tapped up and kept up (src/components/login-play.tsx).
  const { root, onLayout, handlers, shadows, ball } = useNightPlay({
    width,
    picH,
    lamps: [
      { x: width * 0.12, y: lampY },
      { x: width * 0.88, y: lampY },
    ],
    rest: { x: width / 2, y: picH * 0.6 + 20 },
    still: p.still,
    // The same sweep as the beams below: a finger casts a lamp's shadow only while that beam is on it.
    sweep,
    swing: [
      [-34, -18],
      [18, 34],
    ],
  });
  return (
    <View ref={root} onLayout={onLayout} {...handlers} style={[StyleSheet.absoluteFill, styles.clip, { backgroundColor: '#030604' }]}>
      <Animated.View style={[styles.nightPic, { height: picH, opacity: lights }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <LoginTurf width={width} height={picH} ball={false} />
        {/* Shadow first: the night closes in from the top and the sides. */}
        <LinearGradient colors={['rgba(3,6,4,0.85)', 'rgba(3,6,4,0)']} style={[styles.vTop, { height: picH * 0.35 }]} />
        <LinearGradient colors={['rgba(3,6,4,0.7)', 'rgba(3,6,4,0)']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={[styles.vSide, { left: 0, width: width * 0.22 }]} />
        <LinearGradient colors={['rgba(3,6,4,0)', 'rgba(3,6,4,0.7)']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={[styles.vSide, { right: 0, width: width * 0.22 }]} />
        {([-1, 1] as const).map((side) => {
          const x = side < 0 ? width * 0.12 : width * 0.88;
          const y = lampY;
          return (
            <View key={side} pointerEvents="none" style={StyleSheet.absoluteFill}>
              {/* The cone hangs from its lamp: the view is twice the cone's length and centred on the lamp, so it swings from there. */}
              <Animated.View
                style={[
                  styles.cone,
                  {
                    left: x - CONE_W / 2,
                    top: y - picH * 1.2,
                    width: CONE_W,
                    height: picH * 2.4,
                  },
                  beam(side),
                ]}>
                <Cone h={picH * 1.2} />
              </Animated.View>
              <Animated.View style={[styles.flare, { left: x - 70, top: y - 70 }, flare(side)]}>
                <Glow />
              </Animated.View>
            </View>
          );
        })}
        {shadows}
        {/* The ball rolls in to the centre spot, then it is there to be played with. */}
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              transform: [
                {
                  translateX: roll.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-width * 0.7, 0],
                  }),
                },
              ],
            },
          ]}>
          {ball}
        </Animated.View>
        <LinearGradient colors={['rgba(3,6,4,0)', '#030604']} style={[styles.fade, { height: picH * 0.5 }]} />
      </Animated.View>
      <SafeAreaView style={styles.fill} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.nightScroll} bounces={false} showsVerticalScrollIndicator={false}>
          <Animated.View style={[styles.nightWords, rise(words, 30)]}>
            <Text style={styles.nightMark} accessibilityRole="header">
              TapTurf
            </Text>
            <Text style={styles.nightLine}>{'Lights on. Game on.'}</Text>
          </Animated.View>
          <Animated.View style={rise(words, 40)}>
            <Ways p={p} tone="dark" />
          </Animated.View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  clip: { overflow: 'hidden' },
  ways: { gap: 12 },
  apple: { width: '100%', height: 56 },
  way: {
    height: 56,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  outline: { borderWidth: 1.5 },
  wayText: { fontSize: 17, fontWeight: '600' },
  pressed: { opacity: 0.7 },
  guest: {
    alignSelf: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    minHeight: 44,
    justifyContent: 'center',
  },
  guestText: { fontSize: 15, fontWeight: '600' },
  legal: { fontSize: 12, lineHeight: 17, textAlign: 'center' },
  link: { textDecorationLine: 'underline' },
  nightPic: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    overflow: 'hidden',
  },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  nightScroll: {
    flexGrow: 1,
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.three,
    justifyContent: 'space-between',
    gap: Spacing.four,
  },
  nightWords: { marginTop: 'auto', gap: 4 },
  nightMark: {
    color: CREAM,
    fontSize: 76,
    lineHeight: 80,
    fontWeight: '900',
    letterSpacing: -2.5,
  },
  nightLine: { color: MUTED, fontSize: 20, lineHeight: 26, fontWeight: '700' },
  cone: { position: 'absolute' },
  flare: { position: 'absolute', width: 140, height: 140 },
  vTop: { position: 'absolute', top: 0, left: 0, right: 0 },
  vSide: { position: 'absolute', top: 0, bottom: 0 },
});
