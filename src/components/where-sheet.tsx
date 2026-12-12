import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { Sheet } from '@/components/filter-bar';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { locateMe, pickCity, type Source } from '@/lib/turfPlace';
import { CITIES } from '@/shared/cities';

/** Where turfs are looked for: the phone's location (once, not stored), or a city. Shared by Explore and search. */
export function WhereSheet({ open, onClose, source }: { open: boolean; onClose: () => void; source: Source | null }) {
  const theme = useTheme();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  return (
    <Sheet title="📍 Where" open={open} onClose={onClose}>
      <Pressable
        onPress={async () => {
          setBusy(true);
          const r = await locateMe();
          setBusy(false);
          if (r === 'ok') onClose();
          else setNote(r === 'denied' ? 'Location is off for TapTurf. Turn it on in Settings, or pick a city.' : 'Could not find your location. Pick a city.');
        }}
        accessibilityRole="button"
        style={[styles.item, source?.kind === 'gps' && { backgroundColor: theme.backgroundSelected }]}>
        <ThemedText type="smallBold">{busy ? 'Finding you…' : '📍 Near me'}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Uses your location once, not stored
        </ThemedText>
      </Pressable>
      {note ? (
        <ThemedText type="small" style={{ color: theme.danger }}>
          {note}
        </ThemedText>
      ) : null}
      {CITIES.map((c) => {
        const on = source?.kind === 'city' && source.city.id === c.id;
        return (
          <Pressable
            key={c.id}
            onPress={() => {
              pickCity(c);
              haptic.select();
              onClose();
            }}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            style={[styles.item, on && { backgroundColor: theme.backgroundSelected }]}>
            <ThemedText type="small">{c.label}</ThemedText>
          </Pressable>
        );
      })}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  item: { borderRadius: 14, paddingHorizontal: Spacing.three, paddingVertical: 12 },
});
