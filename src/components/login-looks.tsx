import * as AppleAuthentication from 'expo-apple-authentication';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Text } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icons';
import { LoginTurf } from '@/components/login-turf';
import { TennisBall } from '@/components/tennis-ball';
import { Spacing } from '@/constants/theme';

/**
 * Three looks for the sign-in screen (the site owner, 15 Dec 2026: "redesign the home login screen again, I'm not
 * getting the wow factor"), to flip between on the phone until he picks one; the screen's logic is the same for all
 * (src/components/login-gate.tsx). Each has Apple (iPhone), Google and phone straight in, Explore as a guest and the
 * terms, and keeps still with Reduce Motion.
 *   night: the floodlit turf full screen, beams sweeping, a ball rolling to the centre spot, a huge wordmark.
 *   pulse: bold colour and type, "Play. Score. Bid." landing one word at a time, and what you can do here cycling.
 *   calm: cream, one picture with room around it, frosted glass buttons.
 *   turfs: real turfs (his ask, 15 Dec 2026: "use real turf photos that owners have uploaded"), a slow crossfade of a
 *     few sharp, well-lit owner photos, each with the turf's name and area as a small credit. For his own test only until
 *     he has checked the terms (they let TapTurf show an owner's photo "on TapTurf"; owners were told "on your page").
 * Nothing on them is made-up data: the cycling lines say what the app does, not scores or names.
 */
export type Look = 'night' | 'pulse' | 'calm' | 'turfs';
export const LOOKS: { key: Look; label: string }[] = [
  { key: 'night', label: '1' },
  { key: 'pulse', label: '2' },
  { key: 'calm', label: '3' },
  { key: 'turfs', label: '4' },
];

export type LookProps = {
  ios: boolean;
  busy: 'apple' | 'google' | null;
  still: boolean;
  onApple: () => void;
  onGoogle: () => void;
  onPhone: () => void;
  onGuest: () => void;
  onLegal: (path: '/terms' | '/privacy') => void;
  switcher: ReactNode;
};

const FOREST = '#17241C';
const PINE = '#2F5D46';
const CREAM = '#F6F1E7';
const LILAC = '#C9B8F0';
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
  const ghost = glass ? { backgroundColor: 'rgba(255,255,255,0.62)', borderColor: 'rgba(255,255,255,0.9)' } : { borderColor: line };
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
      <Text style={[styles.legal, { color: tone === 'dark' ? 'rgba(246,241,231,0.55)' : 'rgba(23,36,28,0.55)' }]}>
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
    const a = Animated.timing(v, { toValue: 1, duration: ms, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [still, v, ms, delay]);
  return v;
}

/** A value that swings 0 to 1 and back for ever (still: 0.5). */
function useSwing(still: boolean, ms: number) {
  const [v] = useState(() => new Animated.Value(0.5));
  useEffect(() => {
    if (still) return v.setValue(0.5);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [still, v, ms]);
  return v;
}

const rise = (v: Animated.Value, by: number) => ({ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [by, 0] }) }] });

/* ------------------------------------------------------------------ */
/* 1. Night match                                                      */
/* ------------------------------------------------------------------ */

export function NightLook(p: LookProps) {
  const { width, height } = useWindowDimensions();
  const picH = Math.round(height * 0.62);
  const lights = useIn(p.still, 1400);
  const roll = useIn(p.still, 1600, 700);
  const words = useIn(p.still, 800, 1300);
  const sweep = useSwing(p.still, 2600);
  const beam = (side: -1 | 1) => ({
    opacity: lights.interpolate({ inputRange: [0, 1], outputRange: [0, 0.55] }),
    transform: [{ rotate: sweep.interpolate({ inputRange: [0, 1], outputRange: side < 0 ? ['18deg', '30deg'] : ['-18deg', '-30deg'] }) }],
  });
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: '#050906' }]}>
      <Animated.View style={[styles.nightPic, { height: picH, opacity: lights }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <LoginTurf width={width} height={picH} />
        <Animated.View pointerEvents="none" style={[styles.beam, { left: width * 0.08, height: picH * 1.1 }, beam(-1)]}>
          <LinearGradient colors={['rgba(255,253,246,0.9)', 'rgba(255,253,246,0)']} style={StyleSheet.absoluteFill} />
        </Animated.View>
        <Animated.View pointerEvents="none" style={[styles.beam, { right: width * 0.08, height: picH * 1.1 }, beam(1)]}>
          <LinearGradient colors={['rgba(255,253,246,0.9)', 'rgba(255,253,246,0)']} style={StyleSheet.absoluteFill} />
        </Animated.View>
        <Animated.View
          style={[
            styles.nightBall,
            { top: picH * 0.6, left: width / 2 - 20 },
            { transform: [{ translateX: roll.interpolate({ inputRange: [0, 1], outputRange: [-width * 0.7, 0] }) }, { rotate: roll.interpolate({ inputRange: [0, 1], outputRange: ['-540deg', '0deg'] }) }] },
          ]}>
          <TennisBall size={40} bounce={false} />
        </Animated.View>
        <LinearGradient colors={['rgba(5,9,6,0)', '#050906']} style={[styles.fade, { height: picH * 0.45 }]} />
      </Animated.View>
      <SafeAreaView style={styles.fill} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.nightScroll} bounces={false} showsVerticalScrollIndicator={false}>
          <View style={styles.topRow}>{p.switcher}</View>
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

/* ------------------------------------------------------------------ */
/* 2. Pulse                                                            */
/* ------------------------------------------------------------------ */

const CAN: { icon: IconName; title: string; body: string }[] = [
  { icon: 'live', title: 'Score live', body: 'Ball by ball, with a link your friends can follow' },
  { icon: 'gavel', title: 'Run a player auction', body: 'Teams, purses and bids, from your phone' },
  { icon: 'people', title: 'Find a game tonight', body: 'Open spots near you, or post your own' },
  { icon: 'phone', title: 'Call a turf in one tap', body: 'Prices, hours and free slots in your city' },
  { icon: 'trophy', title: 'Host a tournament', body: 'Fixtures, points table and live matches' },
];

export function PulseLook(p: LookProps) {
  const w1 = useIn(p.still, 500, 100);
  const w2 = useIn(p.still, 500, 450);
  const w3 = useIn(p.still, 500, 800);
  const rest = useIn(p.still, 700, 1150);
  const [i, setI] = useState(0);
  const [fade] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (p.still) return;
    const t = setInterval(() => {
      Animated.timing(fade, { toValue: 0, duration: 220, useNativeDriver: true }).start(() => {
        setI((n) => (n + 1) % CAN.length);
        Animated.timing(fade, { toValue: 1, duration: 260, useNativeDriver: true }).start();
      });
    }, 2600);
    return () => clearInterval(t);
  }, [p.still, fade]);
  const c = CAN[i];
  const word = (v: Animated.Value, text: string, color: string) => (
    <Animated.Text style={[styles.pulseWord, { color }, { opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1.25, 1] }) }] }]}>{text}</Animated.Text>
  );
  return (
    <LinearGradient colors={[FOREST, PINE]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, styles.clip]}>
      <View style={styles.pulseOrb} />
      <SafeAreaView style={styles.fill} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.pulseScroll} bounces={false} showsVerticalScrollIndicator={false}>
          <View style={styles.topRow}>
            <Text style={styles.pulseMark}>TapTurf</Text>
            {p.switcher}
          </View>
          <View accessible accessibilityRole="header" accessibilityLabel="Play. Score. Bid.">
            {word(w1, 'Play.', CREAM)}
            {word(w2, 'Score.', LILAC)}
            {word(w3, 'Bid.', '#A3F04B')}
          </View>
          <Animated.View style={[styles.pulseCard, rise(rest, 20)]}>
            <Animated.View style={[styles.pulseCardIn, { opacity: fade }]} accessibilityLiveRegion="polite">
              <View style={styles.pulseIcon}>
                <Icon name={c.icon} size={22} color={FOREST} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.pulseCardTitle}>{c.title}</Text>
                <Text style={styles.pulseCardBody}>{c.body}</Text>
              </View>
            </Animated.View>
            <View style={styles.dots}>
              {CAN.map((_, j) => (
                <View key={j} style={[styles.dot, j === i && styles.dotOn]} />
              ))}
            </View>
          </Animated.View>
          <Animated.View style={rise(rest, 30)}>
            <Ways p={p} tone="dark" />
          </Animated.View>
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}

/* ------------------------------------------------------------------ */
/* 3. Calm                                                             */
/* ------------------------------------------------------------------ */

export function CalmLook(p: LookProps) {
  const { width, height } = useWindowDimensions();
  const cardW = width - Spacing.four * 2;
  const cardH = Math.max(200, Math.min(380, height * 0.42));
  const pic = useIn(p.still, 1000);
  const words = useIn(p.still, 900, 350);
  const float = useSwing(p.still, 3200);
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: CREAM }]}>
      <LinearGradient colors={['#FFFFFF', CREAM, '#ECE4D3']} style={StyleSheet.absoluteFill} />
      <SafeAreaView style={styles.fill} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.calmScroll} bounces={false} showsVerticalScrollIndicator={false}>
          <View style={styles.topRow}>
            <Text style={styles.calmMark}>TapTurf</Text>
            {p.switcher}
          </View>
          <Animated.View
            style={[styles.calmCard, { width: cardW, height: cardH }, { opacity: pic, transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [-4, 4] }) }] }]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants">
            <LoginTurf width={cardW} height={cardH} />
          </Animated.View>
          <Animated.View style={[styles.calmWords, rise(words, 18)]}>
            <Text style={styles.calmHead} accessibilityRole="header">
              {'Your game,\nwell played.'}
            </Text>
            <Text style={styles.calmBody}>Games, turfs, live scores and auctions. All in one calm place.</Text>
          </Animated.View>
          <Animated.View style={rise(words, 26)}>
            <Ways p={p} tone="light" glass />
          </Animated.View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* 4. Real turfs                                                       */
/* ------------------------------------------------------------------ */

const PHOTO_BASE = 'https://hwfsbpzercuoshodmnuf.supabase.co/storage/v1/object/public/turf-photos/owner/';
/** Picked by eye on 15 Dec 2026 from owners' live photos: sharp, well lit, no people's faces, and tall enough for a phone (a wide one cropped this tall looks soft). */
const TURF_PHOTOS: { path: string; name: string; place: string }[] = [
  { path: '7c321cfc-e3ca-49b8-90d9-2977482d029e/b15e550e8c1c0624c82b9747.webp', name: 'Popz turf', place: 'Malaipatti, Tiruchirappalli' },
  { path: '9b4fa64b-fe45-4c08-907c-a8f0be7eea5e/075a4c0c65dd1c73054e3fd4.jpg', name: 'Arena Seven', place: 'Pitthuwala, Dehradun' },
  { path: '255968c3-0daa-44e8-9b89-306cb9aa7d4a/bb92ffc8e9b2b69f47de5eb0.jpg', name: 'Crease 11 Cricket Turf and Arena', place: 'Gangur, Vijayawada' },
];
const HOLD_MS = 5000;

export function TurfsLook(p: LookProps) {
  const [i, setI] = useState(0);
  const [fade] = useState(() => new Animated.Value(1));
  const [zoom] = useState(() => new Animated.Value(0));
  const words = useIn(p.still, 900, 400);
  useEffect(() => {
    if (p.still) return;
    zoom.setValue(0);
    const z = Animated.timing(zoom, { toValue: 1, duration: HOLD_MS + 900, easing: Easing.linear, useNativeDriver: true });
    z.start();
    const t = setTimeout(() => {
      Animated.timing(fade, { toValue: 0, duration: 450, useNativeDriver: true }).start(() => {
        setI((n) => (n + 1) % TURF_PHOTOS.length);
        Animated.timing(fade, { toValue: 1, duration: 700, useNativeDriver: true }).start();
      });
    }, HOLD_MS);
    return () => {
      clearTimeout(t);
      z.stop();
    };
  }, [i, p.still, fade, zoom]);
  const ph = TURF_PHOTOS[i];
  return (
    <View style={[StyleSheet.absoluteFill, styles.clip, { backgroundColor: '#050906' }]}>
      <Animated.View
        style={[StyleSheet.absoluteFill, { opacity: fade, transform: [{ scale: zoom.interpolate({ inputRange: [0, 1], outputRange: [1.04, 1.14] }) }] }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants">
        <Image source={{ uri: PHOTO_BASE + ph.path }} style={StyleSheet.absoluteFill} contentFit="cover" transition={0} cachePolicy="memory-disk" />
      </Animated.View>
      {/* The next one waits, already loaded, so the crossfade never shows an empty frame. */}
      <Image source={{ uri: PHOTO_BASE + TURF_PHOTOS[(i + 1) % TURF_PHOTOS.length].path }} style={styles.preload} cachePolicy="memory-disk" />
      <LinearGradient colors={['rgba(5,9,6,0.55)', 'rgba(5,9,6,0)', 'rgba(5,9,6,0.2)', 'rgba(5,9,6,0.92)', '#050906']} locations={[0, 0.22, 0.45, 0.72, 1]} style={StyleSheet.absoluteFill} />
      <SafeAreaView style={styles.fill} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.nightScroll} bounces={false} showsVerticalScrollIndicator={false}>
          <View style={styles.topRow}>
            <Text style={styles.pulseMark}>TapTurf</Text>
            {p.switcher}
          </View>
          <Animated.View style={[styles.turfsWords, rise(words, 24)]}>
            <Animated.View style={[styles.credit, { opacity: fade }]} accessibilityLabel={`Photo: ${ph.name}, ${ph.place}`}>
              <Icon name="pin" size={13} color={CREAM} />
              <Text style={styles.creditText} numberOfLines={1}>{`${ph.name} · ${ph.place}`}</Text>
            </Animated.View>
            <Text style={styles.turfsHead} accessibilityRole="header">
              {'Real turfs.\nReal games.'}
            </Text>
            <Text style={styles.turfsBody}>Find one near you, get your people together and play tonight.</Text>
          </Animated.View>
          <Animated.View style={rise(words, 30)}>
            <Ways p={p} tone="dark" />
          </Animated.View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

/** The temporary switcher between the looks, until one is picked. */
export function LookSwitch({ look, setLook, tone }: { look: Look; setLook: (l: Look) => void; tone: 'dark' | 'light' }) {
  const ink = tone === 'dark' ? CREAM : FOREST;
  return (
    <View style={[styles.switch, { borderColor: tone === 'dark' ? 'rgba(246,241,231,0.35)' : 'rgba(23,36,28,0.2)' }]} accessibilityRole="radiogroup" accessibilityLabel="Sign-in screen look (preview)">
      <Text style={[styles.switchLabel, { color: ink }]}>Look</Text>
      {LOOKS.map((l) => {
        const on = l.key === look;
        return (
          <Pressable
            key={l.key}
            onPress={() => setLook(l.key)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={`Look ${l.label}`}
            hitSlop={6}
            style={[styles.switchDot, on && { backgroundColor: ink }]}>
            <Text style={[styles.switchText, { color: on ? (tone === 'dark' ? FOREST : CREAM) : ink }]}>{l.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  clip: { overflow: 'hidden' },
  flex: { flex: 1 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: Spacing.two, gap: Spacing.two },
  ways: { gap: 12 },
  apple: { width: '100%', height: 56 },
  way: { height: 56, borderRadius: 999, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  outline: { borderWidth: 1.5 },
  wayText: { fontSize: 17, fontWeight: '600' },
  pressed: { opacity: 0.7 },
  guest: { alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 12, minHeight: 44, justifyContent: 'center' },
  guestText: { fontSize: 15, fontWeight: '600' },
  legal: { fontSize: 12, lineHeight: 17, textAlign: 'center' },
  link: { textDecorationLine: 'underline' },

  nightPic: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  beam: { position: 'absolute', top: -20, width: 70, borderBottomLeftRadius: 70, borderBottomRightRadius: 70 },
  nightBall: { position: 'absolute' },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  nightScroll: { flexGrow: 1, paddingHorizontal: Spacing.four, paddingBottom: Spacing.three, justifyContent: 'space-between', gap: Spacing.four },
  nightWords: { marginTop: 'auto', gap: 4 },
  nightMark: { color: CREAM, fontSize: 64, lineHeight: 68, fontWeight: '900', letterSpacing: -2.5 },
  nightLine: { color: MUTED, fontSize: 20, lineHeight: 26, fontWeight: '700' },

  pulseOrb: { position: 'absolute', width: 420, height: 420, borderRadius: 210, right: -180, top: -120, backgroundColor: 'rgba(201,184,240,0.18)' },
  pulseScroll: { flexGrow: 1, paddingHorizontal: Spacing.four, paddingBottom: Spacing.three, justifyContent: 'space-between', gap: Spacing.four },
  pulseMark: { color: CREAM, fontSize: 22, lineHeight: 28, fontWeight: '800', letterSpacing: -0.4 },
  pulseWord: { fontSize: 72, lineHeight: 76, fontWeight: '900', letterSpacing: -3 },
  pulseCard: { backgroundColor: 'rgba(246,241,231,0.1)', borderRadius: 24, borderWidth: 1, borderColor: 'rgba(246,241,231,0.18)', padding: Spacing.three, gap: Spacing.three },
  pulseCardIn: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, minHeight: 60 },
  pulseIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: LILAC, alignItems: 'center', justifyContent: 'center' },
  pulseCardTitle: { color: CREAM, fontSize: 18, lineHeight: 24, fontWeight: '800' },
  pulseCardBody: { color: 'rgba(246,241,231,0.75)', fontSize: 14, lineHeight: 20 },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(246,241,231,0.3)' },
  dotOn: { width: 18, backgroundColor: CREAM },

  calmScroll: { flexGrow: 1, paddingHorizontal: Spacing.four, paddingBottom: Spacing.three, justifyContent: 'space-between', gap: Spacing.four },
  calmMark: { color: FOREST, fontSize: 22, lineHeight: 28, fontWeight: '800', letterSpacing: -0.4 },
  calmCard: { alignSelf: 'center', borderRadius: 32, overflow: 'hidden', backgroundColor: '#0A120D', shadowColor: '#17241C', shadowOpacity: 0.22, shadowRadius: 24, shadowOffset: { width: 0, height: 14 }, elevation: 10 },
  calmWords: { gap: Spacing.two },
  calmHead: { color: FOREST, fontSize: 40, lineHeight: 44, fontWeight: '800', letterSpacing: -1.2 },
  calmBody: { color: 'rgba(23,36,28,0.7)', fontSize: 16, lineHeight: 23 },

  preload: { position: 'absolute', width: 1, height: 1, opacity: 0 },
  turfsWords: { marginTop: 'auto', gap: Spacing.two },
  credit: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: 'rgba(5,9,6,0.55)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, maxWidth: '100%' },
  creditText: { color: CREAM, fontSize: 12, fontWeight: '600', flexShrink: 1 },
  turfsHead: { color: CREAM, fontSize: 44, lineHeight: 48, fontWeight: '900', letterSpacing: -1.5 },
  turfsBody: { color: 'rgba(246,241,231,0.8)', fontSize: 16, lineHeight: 23 },
  switch: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 999, paddingVertical: 3, paddingLeft: 10, paddingRight: 3 },
  switchLabel: { fontSize: 12, fontWeight: '700', marginRight: 4 },
  switchDot: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  switchText: { fontSize: 13, fontWeight: '800' },
});
