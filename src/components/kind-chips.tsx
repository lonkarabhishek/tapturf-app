import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Sheet } from '@/components/filter-bar';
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

/** One choice in the stats filter: a type of cricket and how many matches of it. */
export type KindOption = { kind: MatchKind; matches: number };

const plural = (n: number) => `${n} ${n === 1 ? 'match' : 'matches'}`;

/**
 * Which cricket the stats show, as one compact control inside the card whose numbers it changes (the site owner,
 * 17 Dec 2026, of a row of chips floating between the profile card and the medals: "this is bad redesign it nicely").
 * A pill says what is shown ("All cricket ⌄"); a tap opens the choices, each with its matches, the one shown ticked.
 * `dark`: on a green card. `inline`: opens in place, for use inside a sheet that is already open.
 * Nothing when the player has no matches; with matches but no type yet, the pill still says All cricket and the
 * choices say how types appear.
 */
export function KindSelect({
  kinds,
  total,
  value,
  onChange,
  dark,
  inline,
  align = 'center',
}: {
  kinds: KindOption[];
  /** All cricket's matches. */
  total: number;
  value: MatchKind | null;
  onChange: (k: MatchKind | null) => void;
  dark?: boolean;
  inline?: boolean;
  align?: 'center' | 'start';
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  if (!total && !kinds.length) return null;
  const shown = value && kinds.some((k) => k.kind === value) ? value : null;
  const label = shown ? kindLabel(shown) : 'All cricket';
  const pick = (k: MatchKind | null) => {
    haptic.select();
    onChange(k);
    setOpen(false);
  };
  const choices = (
    <View style={styles.choices} accessibilityRole="radiogroup" accessibilityLabel="Which cricket the stats show">
      {[{ kind: null, matches: total } as { kind: MatchKind | null; matches: number }, ...kinds].map((o) => {
        const on = shown === o.kind;
        return (
          <Pressable
            key={o.kind ?? 'all'}
            onPress={() => pick(o.kind)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${o.kind ? kindLabel(o.kind) : 'All cricket'}, ${plural(o.matches)}`}
            style={({ pressed }) => [styles.choice, { backgroundColor: on ? theme.backgroundSelected : theme.backgroundElement, borderColor: on ? theme.primary : theme.border }, pressed && styles.pressed]}>
            <View style={styles.flex}>
              <ThemedText type="smallBold">{o.kind ? kindLabel(o.kind) : 'All cricket'}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {plural(o.matches)}
              </ThemedText>
            </View>
            <View style={[styles.radio, { borderColor: on ? theme.primary : theme.border, backgroundColor: on ? theme.primary : 'transparent' }]}>{on ? <ThemedText style={styles.tick}>✓</ThemedText> : null}</View>
          </Pressable>
        );
      })}
      {!kinds.length ? (
        <ThemedText type="small" themeColor="textSecondary">
          Matches scored with a type of cricket (open ground, turf, gully) can be shown on their own here.
        </ThemedText>
      ) : null}
    </View>
  );
  return (
    <View style={[styles.wrap, align === 'center' ? styles.center : styles.start]}>
      <Pressable
        onPress={() => {
          haptic.select();
          setOpen((v) => !v);
        }}
        accessibilityRole="button"
        accessibilityLabel={`Stats for ${label}. Change`}
        accessibilityState={{ expanded: open }}
        hitSlop={6}
        style={({ pressed }) => [styles.pill, dark ? styles.pillDark : { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && styles.pressed]}>
        <ThemedText style={[styles.pillText, { color: dark ? '#fff' : theme.text }]} numberOfLines={1}>
          {label}
        </ThemedText>
        <ThemedText style={[styles.chev, { color: dark ? 'rgba(255,255,255,0.8)' : theme.textSecondary }]}>{open && inline ? '⌃' : '⌄'}</ThemedText>
      </Pressable>
      {inline ? (
        open ? (
          choices
        ) : null
      ) : (
        <Sheet title="Show stats for" open={open} onClose={() => setOpen(false)}>
          {choices}
        </Sheet>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8, alignSelf: 'stretch' },
  center: { alignItems: 'center' },
  start: { alignItems: 'flex-start' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, borderWidth: 1, paddingLeft: 14, paddingRight: 10, minHeight: 36, maxWidth: '100%' },
  pillDark: { backgroundColor: 'rgba(255,255,255,0.14)', borderColor: 'rgba(255,255,255,0.28)' },
  pillText: { fontSize: 14, fontWeight: '700', flexShrink: 1 },
  chev: { fontSize: 16, fontWeight: '800', marginTop: -4 },
  choices: { gap: 8, alignSelf: 'stretch', paddingBottom: 4 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10, minHeight: 56 },
  flex: { flex: 1 },
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  tick: { color: '#fff', fontSize: 13, fontWeight: '900', lineHeight: 16 },
  pressed: { opacity: 0.7 },
});
