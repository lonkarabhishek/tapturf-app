import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { Ball, Grass } from '@/components/ball-switch';
import { ThemedText } from '@/components/themed-text';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';

const H = 50;
const PAD = 4;
const PATCH_H = H - PAD * 2;
const BALL = 26;
const native = Platform.OS !== 'web';

/**
 * Two (or more) choices in the tennis-ball switch's look: the picked side
 * is a patch of grass with the ball on it, and on a change the grass slides
 * across while the ball rolls (it spins as it goes).
 */
export function BallSegmented<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const [p] = useState(() => new Animated.Value(0));
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const cell = options.length ? (width - PAD * 2) / options.length : 0;

  useEffect(() => {
    Animated.timing(p, { toValue: index, duration: 360, easing: Easing.out(Easing.back(1.2)), useNativeDriver: native }).start();
  }, [index, p]);

  const x = p.interpolate({ inputRange: [0, Math.max(1, options.length - 1)], outputRange: [0, cell * Math.max(1, options.length - 1)] });
  const spin = p.interpolate({ inputRange: [0, Math.max(1, options.length - 1)], outputRange: ['0deg', `${360 * Math.max(1, options.length - 1)}deg`] });

  return (
    <View onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)} style={[styles.track, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]} accessibilityRole="radiogroup">
      {cell ? (
        <Animated.View pointerEvents="none" style={[styles.patch, { width: cell, transform: [{ translateX: x }] }]}>
          <Grass width={cell} height={PATCH_H} />
          <Animated.View style={[styles.ball, { transform: [{ rotate: spin }] }]}>
            <Ball size={BALL} />
          </Animated.View>
        </Animated.View>
      ) : null}
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => {
              if (on) return;
              haptic.select();
              onChange(o.value);
            }}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.label}
            style={styles.seg}>
            <ThemedText style={[styles.label, on ? styles.onLabel : { color: theme.textSecondary }]} numberOfLines={1}>
              {o.label}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', height: H, borderRadius: Radius.pill, borderWidth: StyleSheet.hairlineWidth, padding: PAD, overflow: 'hidden' },
  patch: { position: 'absolute', top: PAD, left: PAD, height: PATCH_H, borderRadius: PATCH_H / 2, overflow: 'hidden', justifyContent: 'center' },
  ball: {
    position: 'absolute',
    left: (PATCH_H - BALL) / 2 + 2,
    width: BALL,
    height: BALL,
    borderRadius: BALL / 2,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  seg: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingLeft: BALL },
  label: { fontSize: 16, lineHeight: 21, fontWeight: 700 },
  onLabel: { color: '#FFFFFF', fontWeight: 800, textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 3, textShadowOffset: { width: 0, height: 1 } },
});
