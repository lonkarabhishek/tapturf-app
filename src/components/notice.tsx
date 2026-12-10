import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function Loading() {
  const theme = useTheme();
  return (
    <View style={styles.center}>
      <ActivityIndicator color={theme.primary} />
    </View>
  );
}

/** An empty or error state, with an optional retry. */
export function Notice({ title, body, onRetry }: { title: string; body?: string; onRetry?: () => void }) {
  return (
    <Card>
      <ThemedText type="smallBold">{title}</ThemedText>
      {body ? (
        <ThemedText type="small" themeColor="textSecondary">
          {body}
        </ThemedText>
      ) : null}
      {onRetry ? (
        <View style={styles.retry}>
          <Button label="Try again" variant="secondary" onPress={onRetry} />
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  center: { paddingVertical: Spacing.five, alignItems: 'center' },
  retry: { flexDirection: 'row', marginTop: Spacing.two },
});
