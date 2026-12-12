import { useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Brand, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { haptic } from '@/lib/haptics';
import { openTool, toggleFavourite, TOOLS, type Tint, type ToolId } from '@/lib/tools';

/**
 * Tools as soft "clay" tiles: a pale wash per tool (sage, lilac, oatmeal,
 * sky, peach, all leaning to the Pine and Oatmeal palette), a light top edge,
 * a soft shadow under it, the emoji in a white bubble. A press sinks the tile
 * in with a small haptic.
 */

const TINTS: Record<Tint, { light: string; dark: string; edge: string }> = {
  sage: { light: '#D5E3D3', dark: '#2B3B30', edge: '#E8F0E6' },
  lilac: { light: '#E3DAF2', dark: '#383250', edge: '#F1ECF9' },
  oat: { light: '#EFE3C8', dark: '#3D3628', edge: '#F8F0DF' },
  sky: { light: '#D6E4EE', dark: '#26343D', edge: '#E9F1F7' },
  peach: { light: '#F2DCCF', dark: '#40302A', edge: '#F9EBE2' },
};

function useTint(tint: Tint) {
  const dark = useColorScheme() === 'dark';
  const t = TINTS[tint];
  return {
    bg: dark ? t.dark : t.light,
    edge: dark ? 'rgba(255,255,255,0.08)' : t.edge,
    ink: dark ? '#EFE8DA' : Brand.pine,
    sub: dark ? 'rgba(239,232,218,0.7)' : '#4D5A50',
    bubble: dark ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.8)',
    dark,
  };
}

/** Sinks on press: a little smaller and lower, the shadow tighter. */
function useSink() {
  const [v] = useState(() => new Animated.Value(0));
  const to = (n: number) => Animated.spring(v, { toValue: n, useNativeDriver: true, speed: 40, bounciness: 6 }).start();
  return {
    style: { transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.96] }) }, { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, 2] }) }] },
    onPressIn: () => to(1),
    onPressOut: () => to(0),
  };
}

function Star({ id, fav, ink }: { id: ToolId; fav: boolean; ink: string }) {
  const t = TOOLS[id];
  return (
    <Pressable
      onPress={() => {
        haptic.select();
        void toggleFavourite(id);
      }}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityState={{ selected: fav }}
      accessibilityLabel={fav ? `Remove ${t.title} from favourites` : `Add ${t.title} to favourites`}
      style={styles.star}>
      <ThemedText style={[styles.starText, { color: fav ? '#E0A23B' : ink, opacity: fav ? 1 : 0.45 }]}>{fav ? '★' : '☆'}</ThemedText>
    </Pressable>
  );
}

/** One clay tile: emoji bubble, name, a short line, and a star when `favs` is given. */
export function ToolTile({ id, fav }: { id: ToolId; fav?: boolean }) {
  const t = TOOLS[id];
  const c = useTint(t.tint);
  const sink = useSink();
  return (
    <Animated.View style={[styles.tileWrap, sink.style]}>
      <Pressable
        onPress={() => {
          haptic.tap();
          openTool(id);
        }}
        onPressIn={sink.onPressIn}
        onPressOut={sink.onPressOut}
        accessibilityRole="button"
        accessibilityLabel={`${t.title}: ${t.body}`}
        style={[styles.tile, { backgroundColor: c.bg, borderTopColor: c.edge, borderLeftColor: c.edge }, !c.dark && styles.shadow]}>
        <View style={[styles.bubble, { backgroundColor: c.bubble }]}>
          <ThemedText style={styles.emoji}>{t.icon}</ThemedText>
        </View>
        <View>
          <ThemedText style={[styles.title, { color: c.ink }]} numberOfLines={2}>
            {t.title}
          </ThemedText>
          <ThemedText style={[styles.body, { color: c.sub }]} numberOfLines={2}>
            {t.offline ? `${t.body} · offline` : t.body}
          </ThemedText>
        </View>
      </Pressable>
      {fav !== undefined ? <Star id={id} fav={fav} ink={c.ink} /> : null}
    </Animated.View>
  );
}

/** Tools two across. Pass favs to show a star on each tile. */
export function ToolTiles({ ids, favs }: { ids: ToolId[]; favs?: ToolId[] }) {
  return (
    <View style={styles.grid}>
      {ids.map((id) => (
        <ToolTile key={id} id={id} fav={favs ? favs.includes(id) : undefined} />
      ))}
    </View>
  );
}

/** Starred or recent tools as small clay chips that scroll sideways. */
export function ToolStrip({ ids }: { ids: ToolId[] }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip} style={styles.bleed}>
      {ids.map((id) => (
        <StripChip key={id} id={id} />
      ))}
    </ScrollView>
  );
}

function StripChip({ id }: { id: ToolId }) {
  const t = TOOLS[id];
  const c = useTint(t.tint);
  const sink = useSink();
  return (
    <Animated.View style={sink.style}>
      <Pressable
        onPress={() => {
          haptic.tap();
          openTool(id);
        }}
        onPressIn={sink.onPressIn}
        onPressOut={sink.onPressOut}
        accessibilityRole="button"
        accessibilityLabel={t.title}
        style={[styles.chip, { backgroundColor: c.bg, borderTopColor: c.edge, borderLeftColor: c.edge }, !c.dark && styles.shadow]}>
        <ThemedText style={styles.chipEmoji}>{t.icon}</ThemedText>
        <ThemedText style={[styles.chipText, { color: c.ink }]} numberOfLines={1}>
          {t.title}
        </ThemedText>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tileWrap: { width: '47%', flexGrow: 1 },
  tile: {
    gap: 10,
    borderRadius: 22,
    padding: 14,
    minHeight: 132,
    borderTopWidth: 1.5,
    borderLeftWidth: 1,
    borderColor: 'transparent',
  },
  shadow: { shadowColor: '#2A3B30', shadowOpacity: 0.16, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 4 },
  bubble: { width: 46, height: 46, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 26, lineHeight: 32 },
  title: { fontSize: 15, lineHeight: 19, fontWeight: 800 },
  body: { fontSize: 11, lineHeight: 14, marginTop: 2 },
  star: { position: 'absolute', top: 6, right: 6, width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  starText: { fontSize: 20, lineHeight: 24 },
  bleed: { marginHorizontal: -Spacing.three },
  strip: { gap: 10, paddingHorizontal: Spacing.three, paddingVertical: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingVertical: 10, paddingHorizontal: 14, minHeight: 44, borderTopWidth: 1.5, borderLeftWidth: 1, borderColor: 'transparent' },
  chipEmoji: { fontSize: 18, lineHeight: 22 },
  chipText: { fontSize: 14, lineHeight: 18, fontWeight: 700 },
});
