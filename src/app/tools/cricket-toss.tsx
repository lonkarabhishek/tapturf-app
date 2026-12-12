import { useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Brand, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { flip, type Face } from '@/lib/toss';
import { haptic } from '@/lib/haptics';

const FLIP_MS = 1400;
const TURNS = 6;

export default function CricketTossScreen() {
  const theme = useTheme();
  const [call, setCall] = useState<Face | null>(null);
  const [result, setResult] = useState<Face | null>(null);
  const [flipping, setFlipping] = useState(false);
  const [tally, setTally] = useState({ heads: 0, tails: 0 });
  const [spin] = useState(() => new Animated.Value(0));
  const [lift] = useState(() => new Animated.Value(0));

  const toss = () => {
    const face = flip();
    haptic.tap();
    setFlipping(true);
    setResult(null);
    spin.setValue(0);
    lift.setValue(0);
    // Whole turns, plus half a turn for tails, so the coin lands showing the result.
    const end = TURNS + (face === 'tails' ? 0.5 : 0);
    Animated.parallel([
      Animated.timing(spin, { toValue: end, duration: FLIP_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.sequence([
        Animated.timing(lift, { toValue: 1, duration: FLIP_MS / 2, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(lift, { toValue: 0, duration: FLIP_MS / 2, easing: Easing.bounce, useNativeDriver: true }),
      ]),
    ]).start(() => {
      haptic.heavy();
      setTimeout(() => haptic.success(), 120);
      setResult(face);
      setTally((t) => ({ ...t, [face]: t[face] + 1 }));
      setFlipping(false);
    });
  };

  const rotateX = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const translateY = lift.interpolate({ inputRange: [0, 1], outputRange: [0, -140] });
  // Which face shows: the front for the first and last quarter of each turn.
  const frontOpacity = Animated.modulo(spin, 1).interpolate({
    inputRange: [0, 0.25, 0.2501, 0.75, 0.7501, 1],
    outputRange: [1, 1, 0, 0, 1, 1],
  });

  const verdict = result && call ? (result === call ? 'You win the toss.' : 'You lose the toss.') : null;

  return (
    <Screen>
      <ThemedText type="small" themeColor="textSecondary">
        Pick a call (optional), then toss.
      </ThemedText>
      <View style={styles.row}>
        <Button label="Heads" variant={call === 'heads' ? 'primary' : 'secondary'} onPress={() => setCall('heads')} disabled={flipping} />
        <Button label="Tails" variant={call === 'tails' ? 'primary' : 'secondary'} onPress={() => setCall('tails')} disabled={flipping} />
      </View>

      <View style={styles.stage}>
        <Animated.View style={[styles.coin, { transform: [{ translateY }, { perspective: 800 }, { rotateX }] }]}>
          <View style={[styles.face, { backgroundColor: Brand.primary }]}>
            <Text style={styles.faceText}>H</Text>
          </View>
          <Animated.View style={[StyleSheet.absoluteFill, styles.face, { backgroundColor: Brand.primaryDark, opacity: Animated.subtract(1, frontOpacity), transform: [{ rotateX: '180deg' }] }]}>
            <Text style={styles.faceText}>T</Text>
          </Animated.View>
        </Animated.View>
      </View>

      <View accessibilityLiveRegion="polite" style={styles.resultBox}>
        <ThemedText style={styles.result}>{flipping ? 'In the air…' : result ? (result === 'heads' ? 'Heads' : 'Tails') : ' '}</ThemedText>
        {verdict && !flipping ? <ThemedText style={{ color: result === call ? theme.primary : theme.danger }}>{verdict}</ThemedText> : null}
      </View>

      <View style={styles.row}>
        <Button label={result ? 'Toss again' : 'Toss'} onPress={toss} loading={flipping} />
      </View>

      <Card>
        <ThemedText type="small" themeColor="textSecondary">
          This session: {tally.heads} heads, {tally.tails} tails
        </ThemedText>
      </Card>
    </Screen>
  );
}

const COIN = 160;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.two },
  stage: { height: 320, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: Spacing.three },
  coin: { width: COIN, height: COIN },
  face: { width: COIN, height: COIN, borderRadius: COIN / 2, alignItems: 'center', justifyContent: 'center', borderWidth: 6, borderColor: '#F5C542' },
  faceText: { color: '#fff', fontSize: 64, fontWeight: 800 },
  resultBox: { alignItems: 'center', minHeight: 64, gap: Spacing.one },
  result: { fontSize: 28, lineHeight: 36, fontWeight: 700 },
});
