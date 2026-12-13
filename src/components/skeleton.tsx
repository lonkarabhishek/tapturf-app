import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * Loading placeholders: grey shapes of what is coming (cards, rows, a turf's page, an auction's stage),
 * breathing gently so the screen reads as filling in, not empty. One shared pulse for the whole app, and
 * none when the phone asks for less motion. After a few seconds a quiet line says it is still coming.
 */

const pulse = new Animated.Value(0);
let running = false;
function startPulse() {
  if (running) return;
  running = true;
  Animated.loop(
    Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 750, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: 750, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]),
  ).start();
}

function usePulse() {
  const [still, setStill] = useState(false);
  useEffect(() => {
    let on = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((r) => {
      if (!on) return;
      setStill(r);
      if (!r) startPulse();
    });
    return () => {
      on = false;
    };
  }, []);
  return still ? 1 : pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] });
}

/** One grey shape. */
export function Bone({ w = '100%', h = 14, r = 8, style, dark }: { w?: DimensionValue; h?: number; r?: number; style?: StyleProp<ViewStyle>; dark?: boolean }) {
  const theme = useTheme();
  const opacity = usePulse();
  return <Animated.View style={[{ width: w, height: h, borderRadius: r, backgroundColor: dark ? 'rgba(255,255,255,0.12)' : theme.backgroundSelected, opacity }, style]} />;
}

/** "Still loading" after a few seconds, so a slow connection doesn't look like a dead screen. */
function SlowLine() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(t);
  }, []);
  return slow ? (
    <ThemedText type="small" themeColor="textSecondary" style={styles.slow}>
      Still loading… a slow connection can take a few seconds.
    </ThemedText>
  ) : null;
}

function CardShell({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return <View style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, style]}>{children}</View>;
}

function ListCard() {
  return (
    <CardShell style={styles.rowCard}>
      <Bone w={56} h={56} r={14} />
      <View style={styles.flex}>
        <Bone w="70%" h={16} />
        <Bone w="45%" h={12} />
      </View>
    </CardShell>
  );
}

function GameCard() {
  return (
    <CardShell>
      <View style={styles.between}>
        <Bone w={90} h={22} r={999} />
        <Bone w={60} h={14} />
      </View>
      <Bone w="75%" h={18} />
      <Bone w="55%" h={12} />
      <View style={styles.row}>
        <Bone w={70} h={28} r={999} />
        <Bone w={70} h={28} r={999} />
      </View>
    </CardShell>
  );
}

function TurfRow() {
  return (
    <View style={styles.block}>
      <Bone w={170} h={20} />
      <View style={styles.row}>
        {[0, 1].map((i) => (
          <View key={i} style={styles.turfCard}>
            <Bone w="100%" h={130} r={18} />
            <Bone w="80%" h={15} />
            <Bone w="50%" h={12} />
          </View>
        ))}
      </View>
    </View>
  );
}

function TurfPage() {
  return (
    <View style={styles.block}>
      <Bone w="95%" h={13} />
      <Bone w="65%" h={13} />
      <View style={styles.row}>
        <Bone w={80} h={40} r={999} />
        <Bone w={120} h={40} r={999} />
      </View>
      <Bone w="100%" h={110} r={18} />
      <TurfRow />
    </View>
  );
}

function Stage() {
  return (
    <View style={styles.block}>
      <View style={[styles.stage, { backgroundColor: '#16211A' }]}>
        <View style={styles.between}>
          <Bone dark w={90} h={24} r={999} />
          <Bone dark w={110} h={36} r={999} />
        </View>
        <View style={styles.row}>
          <Bone dark w={44} h={44} r={12} />
          <View style={styles.flex}>
            <Bone dark w="40%" h={10} />
            <Bone dark w="85%" h={22} />
          </View>
        </View>
        <Bone dark w="60%" h={12} />
      </View>
      <Bone w="100%" h={48} r={999} />
      <View style={[styles.stage, { backgroundColor: '#16211A', height: 220 }]}>
        <Bone dark w="50%" h={14} />
        <Bone dark w="100%" h={120} r={16} />
      </View>
    </View>
  );
}

function Page() {
  return (
    <View style={styles.block}>
      <Bone w="60%" h={26} />
      <Bone w="90%" h={13} />
      <Bone w="75%" h={13} />
      <CardShell>
        <Bone w="45%" h={16} />
        <Bone w="100%" h={12} />
        <Bone w="85%" h={12} />
      </CardShell>
      <ListCard />
      <ListCard />
    </View>
  );
}

export type SkeletonKind = 'list' | 'games' | 'turfs' | 'turf' | 'stage' | 'page';

/** The placeholder for a screen or section: the shape of what is coming, then a "still loading" line if it takes a while. */
export function Skeleton({ kind = 'list', count = 3 }: { kind?: SkeletonKind; count?: number }) {
  const body =
    kind === 'games' ? (
      Array.from({ length: count }, (_, i) => <GameCard key={i} />)
    ) : kind === 'turfs' ? (
      <>
        <TurfRow />
        <TurfRow />
      </>
    ) : kind === 'turf' ? (
      <TurfPage />
    ) : kind === 'stage' ? (
      <Stage />
    ) : kind === 'page' ? (
      <Page />
    ) : (
      Array.from({ length: count }, (_, i) => <ListCard key={i} />)
    );
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel="Loading" style={styles.block}>
      {body}
      <SlowLine />
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.three },
  card: { borderWidth: 1, borderRadius: Radius.card, padding: Spacing.three, gap: Spacing.two },
  rowCard: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  flex: { flex: 1, gap: Spacing.two },
  turfCard: { flex: 1, gap: Spacing.two },
  stage: { borderRadius: 24, padding: Spacing.three, gap: Spacing.three },
  slow: { textAlign: 'center' },
});
