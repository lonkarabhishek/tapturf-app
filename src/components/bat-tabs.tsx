import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Line, Path, Rect } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';

const BAT_W = 66;
const BAT_H = 16;

/** A cricket bat lying flat: the grip on the left, the willow blade on the right. */
function Bat({ grip }: { grip: string }) {
  return (
    <Svg width={BAT_W} height={BAT_H} viewBox="0 0 66 16">
      {/* Handle with its rubber grip and a few bands. */}
      <Rect x={1} y={6} width={22} height={4} rx={2} fill={grip} />
      <Line x1={6} y1={6} x2={6} y2={10} stroke="rgba(255,255,255,0.35)" strokeWidth={1} />
      <Line x1={11} y1={6} x2={11} y2={10} stroke="rgba(255,255,255,0.35)" strokeWidth={1} />
      <Line x1={16} y1={6} x2={16} y2={10} stroke="rgba(255,255,255,0.35)" strokeWidth={1} />
      {/* Shoulders and the blade. */}
      <Path d="M22 6.2 L26 3.5 H61 a4 4 0 0 1 4 4 v1 a4 4 0 0 1 -4 4 H26 L22 9.8 Z" fill="#D9B67E" />
      <Path d="M26 11.5 H61 a4 4 0 0 0 3.4 -2 L26 9.4 Z" fill="#B88D52" />
      <Line x1={30} y1={7.5} x2={58} y2={7.5} stroke="rgba(255,255,255,0.45)" strokeWidth={1} strokeLinecap="round" />
    </Svg>
  );
}

/**
 * Tabs with a cricket bat under the picked one. On a change the bat slides
 * across and swings a little as it lands.
 */
export function BatTabs<K extends string>({ tabs, value, onChange }: { tabs: { key: K; label: string; count?: number }[]; value: K; onChange: (k: K) => void }) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const [x] = useState(() => new Animated.Value(0));
  const [swing] = useState(() => new Animated.Value(0));
  const index = Math.max(
    0,
    tabs.findIndex((t) => t.key === value),
  );
  const cell = tabs.length ? width / tabs.length : 0;

  useEffect(() => {
    if (!cell) return;
    const to = index * cell + (cell - BAT_W) / 2;
    swing.setValue(1);
    Animated.parallel([
      Animated.spring(x, { toValue: to, useNativeDriver: true, speed: 14, bounciness: 7 }),
      Animated.timing(swing, { toValue: 0, duration: 420, easing: Easing.out(Easing.back(3)), useNativeDriver: true }),
    ]).start();
  }, [index, cell, x, swing]);

  const rotate = swing.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-16deg'] });

  return (
    <View onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)} accessibilityRole="tablist">
      <View style={[styles.row, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
        {tabs.map((t) => {
          const on = t.key === value;
          return (
            <Pressable
              key={t.key}
              onPress={() => {
                if (on) return;
                haptic.select();
                onChange(t.key);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${t.label}${t.count ? `, ${t.count}` : ''}`}
              style={[styles.tab, on && { backgroundColor: theme.primary }]}>
              <ThemedText type="smallBold" numberOfLines={1} style={{ color: on ? '#F6F1E7' : theme.textSecondary }}>
                {t.label}
              </ThemedText>
              {t.count ? (
                <View style={[styles.count, { backgroundColor: on ? theme.accent : theme.backgroundSelected }]}>
                  <ThemedText style={[styles.countText, { color: on ? '#1F2B23' : theme.text }]}>{t.count}</ThemedText>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      <View style={styles.track} pointerEvents="none">
        {cell ? (
          <Animated.View style={[styles.bat, { transform: [{ translateX: x }, { rotate }] }]}>
            <Bat grip={theme.primary} />
          </Animated.View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', borderRadius: Radius.pill, borderWidth: StyleSheet.hairlineWidth, padding: 4 },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 42, borderRadius: Radius.pill, paddingHorizontal: Spacing.one },
  count: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' },
  countText: { fontSize: 11, lineHeight: 14, fontWeight: 800 },
  track: { height: BAT_H + 6, marginTop: 4 },
  bat: { position: 'absolute', left: 0, top: 2, width: BAT_W, height: BAT_H },
});
