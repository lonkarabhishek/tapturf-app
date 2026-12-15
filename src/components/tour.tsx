import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Modal, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icons';
import { Spacing } from '@/constants/theme';
import { haptic } from '@/lib/haptics';
import { readKey, writeKey } from '@/lib/store';

/**
 * A short look around, after the welcome (the site owner, 15 Dec 2026: "show them around, can be skippable. Show
 * everyone around who signed in for the first time tho, not too long tho. Gets annoying"). Five stops, one per tab,
 * each a sentence; on a phone a small arrow points down at the tab it is about. Skip on every stop; Back and Next.
 * Once per account on this phone; with Reduce Motion the card just changes.
 */
const STOPS: { icon: IconName; title: string; body: string }[] = [
  { icon: 'pin', title: 'Home', body: 'Your next game, what is live right now, and where you left off.' },
  { icon: 'people', title: 'Games', body: 'Find a game near you and ask to join, or host your own in a minute.' },
  { icon: 'bat', title: 'Tools', body: 'Toss a coin, score a match ball by ball, split teams or run a player auction.' },
  { icon: 'venue', title: 'Turfs', body: 'Turfs near you with prices, hours and a Call button.' },
  { icon: 'user', title: 'Me', body: 'Your games, medals, profile and settings.' },
];

const KEY = 'tapturf_tour_seen_v1';
const FOREST = '#17241C';
const CREAM = '#F6F1E7';
const LILAC = '#C9B8F0';

async function seenList(): Promise<string[]> {
  try {
    const o = JSON.parse((await readKey(KEY)) || '[]') as unknown;
    return Array.isArray(o) ? o.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
export async function tourSeen(userId: string): Promise<boolean> {
  return (await seenList()).includes(userId);
}
export async function markTourSeen(userId: string): Promise<void> {
  const l = (await seenList()).filter((x) => x !== userId);
  await writeKey(KEY, JSON.stringify([...l, userId].slice(-20))).catch(() => {});
}

export function Tour({ onDone }: { onDone: () => void }) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [i, setI] = useState(0);
  const [still, setStill] = useState(true);
  const [fade] = useState(() => new Animated.Value(1));
  useEffect(() => {
    let live = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((r) => live && setStill(r))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  const go = (to: number) => {
    haptic.select();
    if (to >= STOPS.length) return onDone();
    if (still) return setI(to);
    Animated.timing(fade, { toValue: 0, duration: 120, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(() => {
      setI(to);
      Animated.timing(fade, { toValue: 1, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    });
  };
  const s = STOPS[i];
  const last = i === STOPS.length - 1;
  // The tabs sit along the bottom on a phone (five in a row); on the web they are at the top, so no arrow there.
  const arrowX = (width * (i + 0.5)) / STOPS.length - 10;
  const phone = Platform.OS !== 'web';
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onDone} statusBarTranslucent>
      <View style={styles.scrim}>
        <Animated.View style={[styles.card, { marginBottom: phone ? insets.bottom + 72 : Spacing.five, opacity: fade }]} accessibilityViewIsModal accessibilityLiveRegion="polite">
          <View style={styles.head}>
            <View style={styles.icon}>
              <Icon name={s.icon} size={20} color={FOREST} />
            </View>
            <Text style={styles.step}>{`${i + 1} of ${STOPS.length}`}</Text>
            <Pressable onPress={onDone} accessibilityRole="button" accessibilityLabel="Skip the tour" hitSlop={10} style={styles.skip}>
              <Text style={styles.skipText}>Skip</Text>
            </Pressable>
          </View>
          <Text style={styles.title} accessibilityRole="header">
            {s.title}
          </Text>
          <Text style={styles.body}>{s.body}</Text>
          <View style={styles.foot}>
            <View style={styles.dots}>
              {STOPS.map((_, j) => (
                <View key={j} style={[styles.dot, j === i && styles.dotOn]} />
              ))}
            </View>
            {i > 0 ? (
              <Pressable onPress={() => go(i - 1)} accessibilityRole="button" style={styles.back} hitSlop={6}>
                <Text style={styles.backText}>Back</Text>
              </Pressable>
            ) : null}
            <Pressable onPress={() => go(i + 1)} accessibilityRole="button" style={({ pressed }) => [styles.next, pressed && { opacity: 0.8 }]}>
              <Text style={styles.nextText}>{last ? 'Done' : 'Next'}</Text>
            </Pressable>
          </View>
        </Animated.View>
        {phone ? <View style={[styles.arrow, { left: arrowX, bottom: insets.bottom + 58 }]} /> : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(5,9,6,0.55)', justifyContent: 'flex-end', paddingHorizontal: Spacing.three },
  card: { backgroundColor: FOREST, borderRadius: 24, padding: Spacing.three, gap: Spacing.two },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  icon: { width: 36, height: 36, borderRadius: 18, backgroundColor: LILAC, alignItems: 'center', justifyContent: 'center' },
  step: { flex: 1, color: 'rgba(246,241,231,0.6)', fontSize: 13, fontWeight: '700' },
  skip: { minHeight: 44, minWidth: 44, alignItems: 'flex-end', justifyContent: 'center' },
  skipText: { color: CREAM, fontSize: 15, fontWeight: '700' },
  title: { color: CREAM, fontSize: 24, lineHeight: 30, fontWeight: '900' },
  body: { color: 'rgba(246,241,231,0.82)', fontSize: 16, lineHeight: 23 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginTop: Spacing.one },
  dots: { flex: 1, flexDirection: 'row', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(246,241,231,0.3)' },
  dotOn: { width: 18, backgroundColor: CREAM },
  back: { minHeight: 44, justifyContent: 'center', paddingHorizontal: Spacing.two },
  backText: { color: CREAM, fontSize: 15, fontWeight: '700' },
  next: { backgroundColor: CREAM, borderRadius: 999, minHeight: 44, paddingHorizontal: Spacing.four, justifyContent: 'center' },
  nextText: { color: FOREST, fontSize: 15, fontWeight: '800' },
  arrow: { position: 'absolute', width: 0, height: 0, borderLeftWidth: 10, borderRightWidth: 10, borderTopWidth: 12, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: FOREST },
});
