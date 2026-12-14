import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Sheet } from '@/components/filter-bar';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { WhatsNewEntry } from '@/lib/whatsNew';

/** The note after an update: a sheet with a few lines and one button. */
export function WhatsNewSheet({ entry, onClose }: { entry: WhatsNewEntry | null; onClose: () => void }) {
  const theme = useTheme();
  return (
    <Sheet title={entry?.title ?? ''} open={!!entry} onClose={onClose}>
      <View style={styles.list}>
        {entry?.lines.map((line) => (
          <View key={line} style={[styles.row, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
            <View style={[styles.dot, { backgroundColor: theme.accent }]} />
            <ThemedText style={styles.flex}>{line}</ThemedText>
          </View>
        ))}
        <Button label="Got it" onPress={onClose} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: { gap: Spacing.two, paddingBottom: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two, borderRadius: Radius.card, borderWidth: 1, padding: Spacing.three },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 7 },
  flex: { flex: 1 },
});
