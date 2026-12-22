import { HeaderHeightContext } from 'expo-router/react-navigation';
import { useCallback, useContext, useEffect, useMemo, useRef, type ComponentRef, type RefObject } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';

/**
 * A row of tabs that scrolls sideways when they don't fit, the open one underlined (the site owner, 22 Dec 2026, of the
 * live match and tournament pages: "I like the layout here", "Everything should be crystal clear"). Each tab is at
 * least 44 points tall; the row reads as a tab list to a screen reader, with how many where a count is given.
 */
export function ScrollTabs<T extends string>({
  tabs,
  tab,
  setTab,
  counts = {},
  rowRef,
}: {
  tabs: { key: T; label: string }[];
  tab: T;
  setTab: (t: T) => void;
  counts?: Partial<Record<T, number>>;
  /** useTabScroll's rowRef, so a tab chosen from far down the page can bring the row back to the top. */
  rowRef?: RefObject<ComponentRef<typeof View> | null>;
}) {
  const theme = useTheme();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const xs = useRef<Record<string, number>>({});
  // Keep the open tab in view when it is chosen from elsewhere (a quick link on the page).
  useEffect(() => {
    const x = xs.current[tab];
    if (x != null) scroller.current?.scrollTo({ x: Math.max(0, x - Spacing.three), animated: true });
  }, [tab]);
  return (
    <View ref={rowRef} collapsable={false} style={[styles.wrap, { borderBottomColor: theme.border }]}>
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

/** About how tall the row of tabs is (44 point tabs and the line under them). */
const ROW_H = 46;

export type TabScroll = {
  /** For the page's Screen. */
  scrollRef: RefObject<ComponentRef<typeof ScrollView> | null>;
  /** For the page's Screen: where the page is scrolled to. */
  onScrollY: (y: number) => void;
  /** For ScrollTabs. */
  rowRef: RefObject<ComponentRef<typeof View> | null>;
  /** The open tab's content is at least this tall, so a short tab never pulls the page up. */
  minHeight: number;
  /** After a tab is chosen: when the row of tabs is above the top of the screen (the tab was chosen by a link far down the page), bring it to the top. */
  bring: () => void;
};

/**
 * Tapping a tab leaves the page where it is (the site owner, 22 Dec 2026, of a tournament's tabs: "When clicked on the
 * tabs like overview or matches it changes screen scroll, i dont want it to change the scroll"). What is above the row
 * must be the same on every tab, and each tab's content at least a screen tall (minHeight), so the page keeps its place
 * whichever tab opens. A tab chosen from a link further down (a "See all" in a tab) brings the row to the top, so the
 * new tab is read from its start.
 */
export function useTabScroll(): TabScroll {
  const header = useContext(HeaderHeightContext) ?? 0;
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const rowRef = useRef<ComponentRef<typeof View>>(null);
  const y = useRef(0);
  // The top of what can be seen: under the header on a pushed page, under the status bar on a tab's.
  const top = header > 0 ? header : insets.top;
  const minHeight = Math.max(0, Math.round(height - top - insets.bottom - ROW_H));
  const onScrollY = useCallback((v: number) => {
    y.current = v;
  }, []);
  const bring = useCallback(() => {
    requestAnimationFrame(() =>
      rowRef.current?.measureInWindow((_x, wy) => {
        if (wy < top - 1) scrollRef.current?.scrollTo({ y: y.current + (wy - top), animated: false });
      }),
    );
  }, [top]);
  return useMemo(() => ({ scrollRef, onScrollY, rowRef, minHeight, bring }), [onScrollY, minHeight, bring]);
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
