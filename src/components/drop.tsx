import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';

/**
 * A section that folds away (the site owner, 16 Dec 2026: "Everything u think is big can be made a drop down", "And
 * important things should be obvious to see"): its title and a one-line summary always show; the rest opens on a tap.
 * Closed by default unless `open`.
 */
export function Drop({ title, summary, open = false, children }: { title: string; summary?: string | null; open?: boolean; children: ReactNode }) {
  const theme = useTheme();
  const [on, setOn] = useState(open);
  return (
    <View style={[styles.box, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      <Pressable
        onPress={() => {
          haptic.select();
          setOn((v) => !v);
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded: on }}
        accessibilityLabel={`${title}${summary ? `, ${summary}` : ''}. ${on ? 'Close' : 'Open'}`}
        style={({ pressed }) => [styles.head, pressed && styles.pressed]}>
        <View style={styles.flex}>
          <ThemedText type="smallBold">{title}</ThemedText>
          {summary ? (
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
              {summary}
            </ThemedText>
          ) : null}
        </View>
        <ThemedText style={[styles.chev, { color: theme.textSecondary }]}>{on ? '⌃' : '⌄'}</ThemedText>
      </Pressable>
      {on ? <View style={styles.body}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: Radius.card, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingHorizontal: Spacing.three, minHeight: 56, paddingVertical: 10 },
  flex: { flex: 1 },
  chev: { fontSize: 20, fontWeight: '700', width: 24, textAlign: 'center' },
  body: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.three, gap: Spacing.two },
  pressed: { opacity: 0.7 },
});
