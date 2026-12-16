import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';

/** Recent searches as chips: a tap searches it again; Clear empties the list (kept on this phone only). */
export function RecentChips({ recent, onPick, onClear }: { recent: string[]; onPick: (q: string) => void; onClear: () => void }) {
  const theme = useTheme();
  if (!recent.length) return null;
  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <ThemedText type="smallBold">Recent searches</ThemedText>
        <Pressable onPress={onClear} accessibilityRole="button" accessibilityLabel="Clear recent searches" hitSlop={8}>
          <ThemedText type="small" themeColor="textSecondary">
            Clear
          </ThemedText>
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} keyboardShouldPersistTaps="handled">
        {recent.map((q) => (
          <Pressable
            key={q}
            onPress={() => {
              haptic.select();
              onPick(q);
            }}
            accessibilityRole="button"
            accessibilityLabel={`Search ${q} again`}
            style={({ pressed }) => [styles.chip, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && styles.pressed]}>
            <ThemedText type="small">{`↺  ${q}`}</ThemedText>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  row: { gap: 8 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, minHeight: 38, justifyContent: 'center' },
  pressed: { opacity: 0.7 },
});
