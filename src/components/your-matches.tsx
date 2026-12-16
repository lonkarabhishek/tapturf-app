import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { Section } from '@/components/me-parts';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { listShelf, removeShelved, type ShelfEntry } from '@/lib/matchShelf';
import { ago } from '@/lib/me';
import { kindLabel, readKind } from '@/shared/cricket/kind';

/** Where each kind of match is kept, said plainly (the site owner, 16 Dec 2026: "explicitly mention that"). */
export const WHERE_SAVED = {
  phone: 'Saved on this phone only',
  online: 'Saved on this phone, and online with its live link',
  note: "Every match you score stays here until you delete it. A match with a live link is also saved online, and TapTurf keeps its scorecard, so the stats of the players in it always make sense. A match without a link is kept on this phone only, so it is gone if you delete the app. Deleting a match here only takes it off this phone: its online scorecard and players' stats stay.",
};

/**
 * The matches scored on this phone (src/lib/matchShelf.ts), newest first: open one to carry on or read it,
 * or delete it from the phone. `current`: the match open in the scorer now, left out. `onOpen`: open a match.
 */
export function YourMatches({ current, onOpen, reload = 0 }: { current: string | null; onOpen: (id: string) => void; reload?: number }) {
  const theme = useTheme();
  const [list, setList] = useState<ShelfEntry[] | null>(null);
  const [now, setNow] = useState(0);
  const load = useCallback(() => {
    void listShelf().then((l) => {
      setNow(Date.now());
      setList(l);
    });
  }, []);
  useEffect(load, [load, reload]);

  const shown = (list ?? []).filter((e) => e.id !== current);
  if (!shown.length) return null;
  const remove = (e: ShelfEntry) =>
    Alert.alert(
      'Delete this match from the phone?',
      e.code
        ? `${e.title}. This only takes it off this phone: its scorecard stays online and the players\' stats stay.`
        : `${e.title}. It is kept only on this phone, so it cannot be brought back. Players\' stats from a match without a live link were never counted.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            haptic.tap();
            void removeShelved(e.id).then(load);
          },
        },
      ],
    );
  return (
    <Section title="Your matches" right={String(shown.length)}>
      <ThemedText type="small" themeColor="textSecondary">
        {WHERE_SAVED.note}
      </ThemedText>
      {shown.map((e) => {
        const kind = readKind(e.kind);
        return (
          <View key={e.id} style={[styles.row, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
            <Pressable onPress={() => onOpen(e.id)} accessibilityRole="button" accessibilityLabel={`Open ${e.title}`} style={({ pressed }) => [styles.main, pressed && styles.pressed]}>
              <View style={styles.head}>
                <ThemedText type="smallBold" style={styles.flex} numberOfLines={1}>
                  {e.title}
                </ThemedText>
                <ThemedText type="small" style={{ color: e.status === 'live' ? '#E5484D' : theme.textSecondary }}>
                  {e.status === 'live' ? 'Not finished' : 'Finished'}
                </ThemedText>
              </View>
              <ThemedText type="small" numberOfLines={2}>
                {e.line}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
                {[kind ? kindLabel(kind) : null, now ? ago(e.updatedAt, now) : null, e.code ? WHERE_SAVED.online : WHERE_SAVED.phone].filter(Boolean).join(' · ')}
              </ThemedText>
            </Pressable>
            <Pressable onPress={() => remove(e)} accessibilityRole="button" accessibilityLabel={`Delete ${e.title} from this phone`} hitSlop={6} style={({ pressed }) => [styles.del, pressed && styles.pressed]}>
              <ThemedText type="small" themeColor="textSecondary">
                Delete
              </ThemedText>
            </Pressable>
          </View>
        );
      })}
    </Section>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'stretch', borderWidth: 1, borderRadius: Radius.card, overflow: 'hidden' },
  main: { flex: 1, padding: Spacing.three, gap: 2 },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
  del: { minWidth: 64, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.two },
  pressed: { opacity: 0.7 },
});
