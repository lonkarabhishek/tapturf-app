import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icons';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { agoWords } from '@/shared/games/when';

/**
 * Said at the top of a tool that opened on what it kept from last time:
 * "Picked up where you left off" (what, and when it was last changed), and
 * where to start a new one. A tool shows it until the first change on this
 * visit.
 */
export function ResumedNote({ text }: { text: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.box, { backgroundColor: theme.backgroundSelected }]} accessibilityRole="text">
      <Icon name="undo" size={18} color={theme.primary} />
      <View style={styles.flex}>
        <ThemedText type="smallBold">Picked up where you left off</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {text}
        </ThemedText>
      </View>
    </View>
  );
}

/** The note's line, worked out when the saved copy is read (never while rendering): "Lions vs Tigers, last change 2 h ago. To start fresh, tap Start a new match at the bottom." */
export function resumedText(what: string | null, lastAt: number | null, fresh: string): string {
  const now = Date.now();
  const when = lastAt && lastAt > 0 ? `last change ${agoWords(lastAt, now)}` : null;
  const head = [what, when].filter(Boolean).join(', ');
  return `${head ? `${head.charAt(0).toUpperCase()}${head.slice(1)}. ` : 'Saved on this phone. '}To start fresh, tap ${fresh} at the bottom.`;
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-start', borderRadius: Radius.card, padding: Spacing.three },
  flex: { flex: 1, gap: 2 },
});
