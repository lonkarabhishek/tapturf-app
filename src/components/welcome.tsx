import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/components/app-text';
import { LoginTurf } from '@/components/login-turf';
import { TennisBall } from '@/components/tennis-ball';
import { Spacing } from '@/constants/theme';
import { haptic } from '@/lib/haptics';

/**
 * The welcome (the site owner, 15 Dec 2026: "a nice welcome animation ... to feel sexier and show gratitude that the user
 * is here"). Shown once per account on this phone, the first time it is signed in to the app (src/lib/welcome.ts), new to
 * TapTurf or from tapturf.in. TapTurf's own moment, in the sign-in screen's colours: the floodlit turf comes up, a ball
 * drops in and settles, then a thank-you and one button to Home, where Get started waits. Skip is there from the first
 * frame. With Reduce Motion on, it all simply appears. For an account from tapturf.in (back), it says welcome back with
 * its real numbers and offers the story card (src/components/story-card.tsx).
 */
const FOREST = '#17241C';
const CREAM = '#F6F1E7';
const MUTED = '#9DB8A4';

/** For an account from before the app (tapturf.in): since when, and its real numbers (a 0 is left out). */
export type Back = { since: string; games: number; people: number };

export function Welcome({ name, back, onDone, onShare }: { name: string | null; back?: Back | null; onDone: () => void; onShare?: () => void }) {
  const { width, height } = useWindowDimensions();
  const [lights] = useState(() => new Animated.Value(0));
  const [drop] = useState(() => new Animated.Value(0));
  const [words] = useState(() => new Animated.Value(0));
  const [still, setStill] = useState<boolean | null>(null);

  useEffect(() => {
    let live = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((r) => live && setStill(r));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (still === null) return;
    if (still) {
      lights.setValue(1);
      drop.setValue(1);
      words.setValue(1);
      return;
    }
    const run = Animated.sequence([
      Animated.timing(lights, { toValue: 1, duration: 1100, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(drop, { toValue: 1, duration: 900, easing: Easing.bounce, useNativeDriver: true }),
      Animated.timing(words, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]);
    const t = setTimeout(() => haptic.success(), 2000);
    run.start();
    return () => {
      clearTimeout(t);
      run.stop();
    };
  }, [still, lights, drop, words]);

  const first = name?.trim().split(/\s+/)[0] ?? '';
  const cardW = width - Spacing.four * 2;
  const cardH = Math.max(180, Math.min(340, height * 0.38));
  const rise = (v: Animated.Value, by: number) => ({ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [by, 0] }) }] });

  return (
    <Modal visible animationType="fade" onRequestClose={onDone} statusBarTranslucent>
      <View style={[styles.fill, { backgroundColor: FOREST }]}>
        <StatusBar style="light" />
        <SafeAreaView style={styles.fill} edges={['top', 'bottom']}>
          <View style={styles.top}>
            <Text style={styles.brand}>TapTurf</Text>
            <Pressable onPress={onDone} accessibilityRole="button" accessibilityLabel="Skip the welcome" hitSlop={12} style={styles.skip}>
              <Text style={styles.skipText}>Skip</Text>
            </Pressable>
          </View>

          <Animated.View
            style={[styles.card, { width: cardW, height: cardH, opacity: lights, transform: [{ scale: lights.interpolate({ inputRange: [0, 1], outputRange: [1.08, 1] }) }] }]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants">
            <LoginTurf width={cardW} height={cardH} />
            <Animated.View
              style={[
                styles.ball,
                { left: cardW / 2 - 22, top: cardH * 0.58 },
                { opacity: drop.interpolate({ inputRange: [0, 0.05, 1], outputRange: [0, 1, 1] }), transform: [{ translateY: drop.interpolate({ inputRange: [0, 1], outputRange: [-cardH * 0.7, 0] }) }] },
              ]}>
              <TennisBall size={44} bounce={false} />
            </Animated.View>
          </Animated.View>

          <Animated.View style={[styles.words, rise(words, 24)]}>
            <Text style={styles.kicker}>{back ? 'WELCOME BACK' : 'WELCOME TO TAPTURF'}</Text>
            <Text style={styles.headline} accessibilityRole="header">
              {back ? (first ? `Welcome back,\n${first}.` : 'Welcome back.') : first ? `Hey ${first},\nwe're glad you're here.` : "We're glad\nyou're here."}
            </Text>
            <Text style={styles.body}>{back ? backLine(back) : 'Thank you for joining. Find a game, meet your people, and make every match count.'}</Text>
          </Animated.View>

          <Animated.View style={[styles.foot, rise(words, 36)]}>
            <Pressable
              onPress={() => {
                haptic.tap();
                onDone();
              }}
              accessibilityRole="button"
              style={({ pressed }) => [styles.go, pressed && { opacity: 0.8 }]}>
              <Text style={styles.goText}>{"Let's play"}</Text>
            </Pressable>
            {back && onShare ? (
              <Pressable onPress={onShare} accessibilityRole="button" style={({ pressed }) => [styles.share, pressed && { opacity: 0.7 }]}>
                <Text style={styles.shareText}>Share my TapTurf story</Text>
              </Pressable>
            ) : null}
          </Animated.View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

/** "You've been with us since October 2026: 12 games and 34 Turfers. Thank you for being here from the start." */
function backLine(b: Back): string {
  const d = new Date(b.since);
  const since = Number.isFinite(d.getTime()) ? d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }) : null;
  const n = [b.games > 0 ? `${b.games} ${b.games === 1 ? 'game' : 'games'}` : null, b.people > 0 ? `${b.people} ${b.people === 1 ? 'Turfer' : 'Turfers'}` : null].filter(Boolean).join(' and ');
  return `${since ? `You've been with us since ${since}` : "You've been with us a while"}${n ? `: ${n}` : ''}. Thank you for being here from the start. Now it's all in your pocket.`;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.four, paddingTop: Spacing.three },
  brand: { color: CREAM, fontSize: 24, lineHeight: 30, fontWeight: '800', letterSpacing: -0.4 },
  skip: { minHeight: 44, minWidth: 44, alignItems: 'flex-end', justifyContent: 'center' },
  skipText: { color: MUTED, fontSize: 16, fontWeight: '700' },
  card: { alignSelf: 'center', marginTop: Spacing.four, borderRadius: 28, overflow: 'hidden', backgroundColor: '#0A120D' },
  ball: { position: 'absolute' },
  words: { paddingHorizontal: Spacing.four, marginTop: Spacing.four, gap: Spacing.two },
  kicker: { color: MUTED, fontSize: 12, lineHeight: 16, fontWeight: '700', letterSpacing: 2 },
  headline: { color: CREAM, fontSize: 34, lineHeight: 40, fontWeight: '800', letterSpacing: -1 },
  body: { color: 'rgba(246,241,231,0.78)', fontSize: 16, lineHeight: 23 },
  foot: { marginTop: 'auto', paddingHorizontal: Spacing.four, paddingBottom: Spacing.four },
  go: { backgroundColor: CREAM, borderRadius: 999, minHeight: 54, alignItems: 'center', justifyContent: 'center' },
  goText: { color: FOREST, fontSize: 17, fontWeight: '800' },
  share: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: Spacing.two },
  shareText: { color: CREAM, fontSize: 15, fontWeight: '700' },
});
