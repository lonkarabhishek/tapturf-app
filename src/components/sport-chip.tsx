import { Pressable, StyleSheet, Text } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';

/** A rounded chip with an icon: sports on Explore and search, features on search. Outlined in the text colour when on. */
export function SportChip({ label, icon, on, onPress }: { label: string; icon?: string; on: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => {
        haptic.select();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={label}
      style={[styles.chip, { borderColor: on ? theme.text : theme.border, backgroundColor: on ? theme.backgroundSelected : theme.background }]}>
      {icon ? <Text style={styles.icon}>{icon}</Text> : null}
      <ThemedText type="small" style={{ fontWeight: on ? 800 : 500 }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 8, minHeight: 38 },
  icon: { fontSize: 17 },
});
