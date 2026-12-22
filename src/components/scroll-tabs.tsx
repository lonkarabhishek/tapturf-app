import { useEffect, useRef, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';

/**
 * A row of tabs that scrolls sideways when they don't fit, the open one underlined (the site owner, 22 Dec 2026, of the
 * live match and tournament pages: "I like the layout here", "Everything should be crystal clear"). Each tab is at
 * least 44 points tall; the row reads as a tab list to a screen reader, with how many where a count is given.
 */
export function ScrollTabs<T extends string>({ tabs, tab, setTab, counts = {} }: { tabs: { key: T; label: string }[]; tab: T; setTab: (t: T) => void; counts?: Partial<Record<T, number>> }) {
  const theme = useTheme();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const xs = useRef<Record<string, number>>({});
  // Keep the open tab in view when it is chosen from elsewhere (a quick link on the page).
  useEffect(() => {
    const x = xs.current[tab];
    if (x != null) scroller.current?.scrollTo({ x: Math.max(0, x - Spacing.three), animated: true });
  }, [tab]);
  return (
    <View style={[styles.wrap, { borderBottomColor: theme.border }]}>
      <ScrollView ref={scroller} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} accessibilityRole="tablist">
        {tabs.map((t) => {
          const on = t.key === tab;
          const count = counts[t.key] ?? 0;
          return (
            <Pressable
              key={t.key}
              onLayout={(e) => {
                xs.current[t.key] = e.nativeEvent.layout.x;
              }}
              onPress={() => {
                if (on) return;
                haptic.select();
                setTab(t.key);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={count ? `${t.label}, ${count}` : t.label}
              hitSlop={4}
              style={styles.tab}>
              <View style={styles.labelRow}>
                <ThemedText style={[styles.label, { color: on ? theme.text : theme.textSecondary, fontWeight: on ? '800' : '600' }]} numberOfLines={1}>
                  {t.label}
                </ThemedText>
                {count > 0 ? (
                  <View style={[styles.count, { backgroundColor: theme.danger }]}>
                    <ThemedText style={styles.countText}>{count > 99 ? '99+' : String(count)}</ThemedText>
                  </View>
                ) : null}
              </View>
              <View style={[styles.bar, { backgroundColor: on ? theme.link : 'transparent' }]} />
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderBottomWidth: StyleSheet.hairlineWidth, marginHorizontal: -Spacing.three },
  row: { paddingHorizontal: Spacing.three, gap: Spacing.four },
  tab: { minHeight: 44, justifyContent: 'flex-end', paddingTop: Spacing.two },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingBottom: Spacing.two },
  label: { fontSize: 15, lineHeight: 20 },
  count: { minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' },
  countText: { color: '#fff', fontSize: 11, lineHeight: 14, fontWeight: '800' },
  bar: { height: 3, borderRadius: 2 },
});
