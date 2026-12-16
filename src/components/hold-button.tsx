import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/app-text';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';

const HOLD_MS = 900;

/**
 * Press and hold to start something big (the site owner, 16 Dec 2026: "scoring a match should be confirmed with a
 * slow button press ... or start the auction or start the tournament etc. with nice haptics"). The button fills
 * while it is held, with a tap of haptics at a third and two thirds and a celebration when it fills; let go early
 * and it empties and says to keep holding. A screen reader's activate (VoiceOver's double tap) starts it at once,
 * since holding is not something those users can be asked to do.
 */
export function HoldButton({ label, onConfirm, disabled, loading, hint = 'Press and hold' }: { label: string; onConfirm: () => void; disabled?: boolean; loading?: boolean; hint?: string }) {
  const theme = useTheme();
  const [fill] = useState(() => new Animated.Value(0));
  const ticks = useRef({ a: false, b: false });
  const [early, setEarly] = useState(false);
  const off = !!(disabled || loading);

  useEffect(() => {
    const id = fill.addListener(({ value }) => {
      if (value >= 0.33 && !ticks.current.a) {
        ticks.current.a = true;
        haptic.tap();
      }
      if (value >= 0.66 && !ticks.current.b) {
        ticks.current.b = true;
        haptic.tap();
      }
    });
    return () => fill.removeListener(id);
  }, [fill]);

  const press = () => {
    if (off) return;
    ticks.current = { a: false, b: false };
    setEarly(false);
    haptic.select();
    Animated.timing(fill, { toValue: 1, duration: HOLD_MS, easing: Easing.linear, useNativeDriver: false }).start(({ finished }) => {
      if (!finished) return;
      haptic.celebrate();
      fill.setValue(0);
      onConfirm();
    });
  };
  const release = () => {
    fill.stopAnimation((v) => {
      if (v >= 1 || v === 0) return;
      setEarly(true);
      Animated.timing(fill, { toValue: 0, duration: 180, useNativeDriver: false }).start();
    });
  };

  const width = fill.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });
  return (
    <View style={styles.wrap}>
      <Pressable
        onPressIn={press}
        onPressOut={release}
        disabled={off}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint="Press and hold to confirm"
        accessibilityState={{ disabled: off }}
        accessibilityActions={[{ name: 'activate' }]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'activate' && !off) onConfirm();
        }}
        style={[styles.button, { backgroundColor: theme.accent }, off && styles.off]}>
        <Animated.View pointerEvents="none" style={[styles.fill, { width }]} />
        <Text style={styles.label}>{loading ? 'Working on it...' : label}</Text>
      </Pressable>
      <Text style={[styles.hint, { color: early ? theme.text : theme.textSecondary }]}>{early ? `Keep holding to ${label.toLowerCase().replace(/^hold to /, '')}` : hint}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, gap: 4 },
  button: { borderRadius: Radius.pill, minHeight: 54, paddingHorizontal: Spacing.four, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.22)' },
  label: { fontSize: 16, fontWeight: 800, color: Brand.onAccent },
  hint: { fontSize: 13, textAlign: 'center' },
  off: { opacity: 0.6 },
});
