import { HeaderHeightContext } from 'expo-router/react-navigation';
import { useContext, useState, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Animated, Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { TennisBall } from '@/components/tennis-ball';
import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';

type Props = {
  title?: string;
  subtitle?: string;
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** The auction room's look: navy with a gold glow, always dark. */
  arena?: boolean;
  /** Beside the title, at its right (small round buttons). */
  titleRight?: ReactNode;
  /** Called when the page is scrolled to within about a screen of its end (to load more). */
  onNearEnd?: () => void;
  /** Called with the scroll position as the page scrolls (e.g. to shrink a floating button). */
  onScrollY?: (y: number) => void;
  /** The page's scroll view, to move it (useTabScroll in components/scroll-tabs.tsx). */
  scrollRef?: RefObject<ComponentRef<typeof ScrollView> | null>;
};

type ScrollInfo = { nativeEvent: { contentOffset: { y: number }; layoutMeasurement: { height: number }; contentSize: { height: number } } };

/** A tab's page: safe area, a big title, and scrolling content. */
export function Screen({ title, subtitle, children, refreshing, onRefresh, arena, titleRight, onNearEnd, onScrollY, scrollRef }: Props) {
  const theme = useTheme();
  // A page pushed on the stack has a header above it. On iOS that header is see-through and the page runs under it,
  // so the scroll view takes the header's height as its inset (automatic); the header already clears the status bar.
  // A tab's page has no header: it clears the status bar itself.
  const header = useContext(HeaderHeightContext) ?? 0;
  const pushed = header > 0;
  const insets = useSafeAreaInsets();
  // Pull to refresh shows a tennis ball. iOS: the system spinner is hidden and the ball is drawn in its place,
  // growing as the page is pulled and bouncing while it refreshes. Android cannot hide its spinner, so it is
  // painted as a ball: a felt-yellow circle with a white seam going round.
  const ownBall = Platform.OS === 'ios' && !!onRefresh;
  const [scrollY] = useState(() => new Animated.Value(0));
  // How far past the top the page is pulled (at rest a pushed page sits at minus the header's height).
  const pull = Animated.multiply(Animated.add(scrollY, header), -1);
  const nearEnd =
    onNearEnd || onScrollY
      ? (e: ScrollInfo) => {
          const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
          onScrollY?.(contentOffset.y);
          if (onNearEnd && contentOffset.y + layoutMeasurement.height >= contentSize.height - Math.max(600, layoutMeasurement.height)) onNearEnd();
        }
      : undefined;
  const onScroll = ownBall ? Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true, listener: nearEnd }) : nearEnd;
  return (
    <SafeAreaView edges={pushed ? [] : ['top']} style={[styles.safe, { backgroundColor: theme.background }]}>
      {ownBall ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pullBall,
            // Below the header on a pushed page; below the notch / Dynamic Island on a tab (an absolute child ignores the safe-area padding).
            { top: pushed ? header : insets.top },
            // Always tied to the pull, also while refreshing (iOS holds the page open then, so the ball stays in view).
            // Swapping this style off and on left the ball stuck on screen after a refresh, so it is never swapped.
            {
              opacity: pull.interpolate({ inputRange: [8, 50], outputRange: [0, 1], extrapolate: 'clamp' }),
              transform: [
                // Stays in the middle of the gap the pull opens.
                { translateY: pull.interpolate({ inputRange: [0, 160], outputRange: [-24, 56], extrapolate: 'clamp' }) },
                { scale: pull.interpolate({ inputRange: [8, 70], outputRange: [0.4, 1], extrapolate: 'clamp' }) },
              ],
            },
          ]}>
          <TennisBall size={26} bounce={!!refreshing} />
        </Animated.View>
      ) : null}
      <Animated.ScrollView
        ref={scrollRef}
        contentInsetAdjustmentBehavior={pushed ? 'automatic' : 'never'}
        contentContainerStyle={styles.content}
        onScroll={onScroll}
        scrollEventThrottle={16}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={!!refreshing}
              onRefresh={() => {
                haptic.tap();
                onRefresh?.();
              }}
              tintColor={ownBall ? 'transparent' : theme.primary}
              colors={['#FFFFFF']}
              progressBackgroundColor="#C9E52F"
            />
          ) : undefined
        }>
        <View style={styles.inner}>
          {title && titleRight ? (
            <View style={styles.titleRow}>
              <ThemedText accessibilityRole="header" style={[styles.title, styles.flex]}>
                {title}
              </ThemedText>
              {titleRight}
            </View>
          ) : title ? (
            <ThemedText accessibilityRole="header" style={styles.title}>
              {title}
            </ThemedText>
          ) : null}
          {subtitle ? (
            <ThemedText type="small" themeColor="textSecondary" style={styles.subtitle}>
              {subtitle}
            </ThemedText>
          ) : null}
          {children}
        </View>
      </Animated.ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  pullBall: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingTop: 6, zIndex: 1 },
  content: { paddingHorizontal: Spacing.three, paddingTop: Spacing.three, paddingBottom: Spacing.six * 2 },
  inner: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', gap: Spacing.three },
  title: { ...Type.pageTitle },
  subtitle: { marginTop: -Spacing.two },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
});
