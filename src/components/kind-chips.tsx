import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { readKey, writeKey } from '@/lib/store';
import { kindLabel, readKind, type MatchKind } from '@/shared/cricket/kind';

const KEY = 'tapturf_profile_box_kind_v1';
const listeners = new Set<(k: MatchKind | null) => void>();

/**
 * Which type of cricket the player's own stats show (null: all), kept on this phone and shared by Me's profile box and
 * its Stats tab, so the two always agree (the site owner, 16 Dec 2026: a filter for stats, "In me tab too").
 */
export function useMyStatsKind(): [MatchKind | null, (k: MatchKind | null) => void] {
  const [k, setK] = useState<MatchKind | null>(null);
  useEffect(() => {
    let live = true;
    void readKey(KEY).then((v) => live && setK(readKind(v)));
    const on = (v: MatchKind | null) => setK(v);
    listeners.add(on);
    return () => {
      live = false;
      listeners.delete(on);
    };
  }, []);
  const set = useCallback((v: MatchKind | null) => {
    void writeKey(KEY, v ?? '');
    listeners.forEach((l) => l(v));
  }, []);
  return [k, set];
}

/**
 * The stats filter: All cricket, then each type the player has played (most matches first). Shown as soon as one
 * match has a type (the site owner, 16 Dec 2026: "there is no filter for cricket stats yet"), so a player who played
 * one type sees it named; nothing before any match has a type. `dark`: on the green profile box.
 */
export function KindChips({
  kinds,
  value,
  onChange,
  dark,
  always,
}: {
  kinds: MatchKind[];
  value: MatchKind | null;
  onChange: (k: MatchKind | null) => void;
  dark?: boolean;
  /** Show "All cricket" and how types appear even before any match has one (a player with matches). */ always?: boolean;
}) {
  const theme = useTheme();
  if (!kinds.length && !always) return null;
  const shown = value && kinds.includes(value) ? value : null;
  return (
    <View style={styles.wrap}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} accessibilityRole="radiogroup" accessibilityLabel="Which cricket the stats show">
        {[null, ...kinds].map((k) => {
          const on = shown === k;
          const bg = dark ? (on ? '#F6F1E7' : 'rgba(0,0,0,0.22)') : on ? theme.primary : theme.backgroundElement;
          const fg = dark ? (on ? '#16211A' : '#fff') : on ? '#F6F1E7' : theme.text;
          return (
            <Pressable
              key={k ?? 'all'}
              onPress={() => {
                haptic.select();
                onChange(k);
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              style={({ pressed }) => [styles.chip, { backgroundColor: bg, borderColor: dark ? 'transparent' : on ? theme.primary : theme.border }, pressed && styles.pressed]}>
              <ThemedText style={[styles.text, { color: fg }]}>{k ? kindLabel(k) : 'All cricket'}</ThemedText>
            </Pressable>
          );
        })}
      </ScrollView>
      {!kinds.length ? (
        <ThemedText type="small" style={{ color: dark ? 'rgba(255,255,255,0.75)' : theme.textSecondary }}>
          Matches scored with a type of cricket (open ground, turf, gully) show here by type.
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  row: { gap: 8, paddingVertical: 2 },
  chip: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 14, minHeight: 38, justifyContent: 'center' },
  text: { fontSize: 14, fontWeight: '700' },
  pressed: { opacity: 0.7 },
});
