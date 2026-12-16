import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { Section } from '@/components/me-parts';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { deleteLive, ownedSecret } from '@/lib/liveSend';
import { boardShelf, cricketShelf, type ShelfEntry } from '@/lib/matchShelf';
import { ago } from '@/lib/me';
import { kindLabel, readKind } from '@/shared/cricket/kind';

/** Where each kind of match is kept, said plainly (the site owner, 16 Dec 2026: "explicitly mention that"). */
export const WHERE_SAVED = {
  phone: 'Saved on this phone only',
  online: 'Saved on this phone, and online with its live link',
  note: "Kept on this phone until you delete them. A match with a live link is also saved online, so its players' stats always make sense.",
};

/**
 * The matches scored on this phone (src/lib/matchShelf.ts), newest first: open one to carry on or read it,
 * or delete it from the phone. `current`: the match open in the scorer now, left out. `onOpen`: open a match.
 */
export function YourMatches({
  current,
  onOpen,
  reload = 0,
  shelf = 'cricket',
  onCount,
}: {
  current: string | null;
  onOpen: (id: string) => void;
  reload?: number;
  /** board: the Live Scoreboard's other sports. */ shelf?: 'cricket' | 'board';
  /** Told how many matches are listed, once read (a tool's mine-first screen). */ onCount?: (n: number) => void;
}) {
  const store = shelf === 'board' ? boardShelf : cricketShelf;
  const theme = useTheme();
  const [list, setList] = useState<ShelfEntry[] | null>(null);
  const [now, setNow] = useState(0);
  const load = useCallback(() => {
    void store.list().then((l) => {
      setNow(Date.now());
      setList(l);
    });
  }, [store]);
  useEffect(load, [load, reload]);

  const shown = (list ?? []).filter((e) => e.id !== current);
  const count = list ? shown.length : null;
  useEffect(() => {
    if (count !== null) onCount?.(count);
  }, [count, onCount]);
  if (!shown.length) return null;
  const fromPhone = (e: ShelfEntry) => {
    haptic.tap();
    void store.remove(e.id).then(load);
  };
  // Delete from the phone only, or (a match with a live link this phone started) also take its scorecard off TapTurf.
  const remove = (e: ShelfEntry) =>
    Alert.alert(
      'Delete this match?',
      e.code
        ? `${e.title}. Delete it from this phone only (its scorecard stays online and players keep their stats), or also take its scorecard off TapTurf.`
        : `${e.title}. It is kept only on this phone, so it cannot be brought back.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: e.code ? 'This phone only' : 'Delete', style: 'destructive', onPress: () => fromPhone(e) },
        ...(e.code
          ? [
              {
                text: 'Also take it offline',
                style: 'destructive' as const,
                onPress: () =>
                  void (async () => {
                    const secret = await ownedSecret(e.code!);
                    if (!secret) return Alert.alert("Not this phone's link", 'Only the phone that started the live link can take it offline.');
                    const r = await deleteLive(e.code!, secret);
                    if (r !== 'ok') return Alert.alert('Could not take it offline', r);
                    fromPhone(e);
                  })(),
              },
            ]
          : []),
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
                {[kind ? kindLabel(kind) : (e.sport ?? null), now ? ago(e.updatedAt, now) : null, e.code ? WHERE_SAVED.online : WHERE_SAVED.phone].filter(Boolean).join(' · ')}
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
