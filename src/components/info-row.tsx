import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** A details row (a match's or a tournament's Info): what on the left, the value on the right, a link when it opens something. */
export function InfoRow({ k, v, onPress }: { k: string; v: string; onPress?: () => void }) {
  const theme = useTheme();
  const value = (
    <ThemedText type="smallBold" style={[styles.value, onPress ? { color: theme.link } : null]}>
      {onPress ? `${v} ›` : v}
    </ThemedText>
  );
  return (
    <View style={[styles.row, { borderTopColor: theme.border }]}>
      <ThemedText type="small" themeColor="textSecondary" style={styles.key}>
        {k}
      </ThemedText>
      {onPress ? (
        <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={`${k}: ${v}`} hitSlop={8} style={styles.press}>
          {value}
        </Pressable>
      ) : (
        value
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.three, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.two, minHeight: 36 },
  key: { flexShrink: 0 },
  value: { flexShrink: 1, textAlign: 'right' },
  press: { flexShrink: 1, minHeight: 36, justifyContent: 'center' },
});
