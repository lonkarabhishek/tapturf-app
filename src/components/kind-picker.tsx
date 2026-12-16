import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { readKey, writeKey } from '@/lib/store';
import { GROUNDS, SECOND, groundOf, kindOf, readKind, secondOf, type Ground, type MatchKind } from '@/shared/cricket/kind';

const LAST_KEY = 'tapturf_match_kind_v1';

/** The kind of cricket picked last on this phone, to start from next time (none when the screen was given one). */
export function useLastKind(start: MatchKind | null): [MatchKind | null, (k: MatchKind | null) => void] {
  const [kind, setKind] = useState<MatchKind | null>(start);
  useEffect(() => {
    if (start) return;
    let live = true;
    void readKey(LAST_KEY).then((v) => {
      const k = readKind(v);
      if (live && k) setKind(k);
    });
    return () => {
      live = false;
    };
  }, [start]);
  const set = useCallback((k: MatchKind | null) => {
    setKind(k);
    if (k) void writeKey(LAST_KEY, k);
  }, []);
  return [kind, set];
}

/**
 * What kind of cricket (src/shared/cricket/kind.ts, the website's lib/cricket/kind.ts; the site owner, 16 Dec 2026):
 * the ground, then the ball (open ground) or the bowling (box and gully). Optional: tapping the chosen one again clears it.
 */
export function KindPicker({ value, onChange, note, locked }: { value: MatchKind | null; onChange: (k: MatchKind | null) => void; note?: string; /** Set by a tournament: shown, not changed. */ locked?: boolean }) {
  const theme = useTheme();
  const ground = value ? groundOf(value) : null;
  const second = value ? secondOf(value) : null;
  const chip = (on: boolean) => [styles.chip, { borderColor: on ? theme.primary : theme.border, backgroundColor: on ? theme.primary : theme.background }, locked && !on && styles.dim];
  const ink = (on: boolean) => ({ color: on ? '#F6F1E7' : theme.text });
  const pick = (k: MatchKind | null) => {
    if (locked) return;
    haptic.select();
    onChange(k);
  };
  return (
    <View style={styles.wrap}>
      <ThemedText type="smallBold">What are you scoring?</ThemedText>
      <View style={styles.row} accessibilityRole="radiogroup">
        {GROUNDS.map((g) => {
          const on = ground === g.value;
          return (
            <Pressable
              key={g.value}
              onPress={() => pick(on ? null : (g.value as Ground))}
              disabled={locked}
              accessibilityRole="radio"
              accessibilityState={{ selected: on, disabled: locked }}
              style={({ pressed }) => [chip(on), pressed && styles.pressed]}>
              <ThemedText type="smallBold" style={ink(on)}>
                {g.label}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
      {ground ? (
        <>
          <ThemedText type="smallBold">{SECOND[ground].title}</ThemedText>
          <View style={styles.row} accessibilityRole="radiogroup">
            {SECOND[ground].options.map((o) => {
              const on = second === o.value;
              return (
                <Pressable
                  key={o.value}
                  onPress={() => pick(kindOf(ground, on ? null : o.value))}
                  disabled={locked}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on, disabled: locked }}
                  style={({ pressed }) => [chip(on), pressed && styles.pressed]}>
                  <ThemedText type="smallBold" style={ink(on)}>
                    {o.label}
                  </ThemedText>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}
      <ThemedText type="small" themeColor="textSecondary">
        {note ?? "Players' stats are kept apart by type. You can skip it."}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { minHeight: 44, borderWidth: 1.5, borderRadius: Radius.card, paddingHorizontal: Spacing.three, justifyContent: 'center', flexGrow: 1 },
  dim: { opacity: 0.5 },
  pressed: { opacity: 0.7 },
});
