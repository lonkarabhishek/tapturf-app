import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { TennisBall } from '@/components/tennis-ball';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

export function Loading() {
  return (
    <View style={styles.center}>
      <TennisBall size={30} />
    </View>
  );
}

/** An empty or error state, with an optional action: "Try again" unless `actionLabel` names what the button really does. */
export function Notice({ title, body, onRetry, actionLabel = 'Try again' }: { title: string; body?: string; onRetry?: () => void; actionLabel?: string }) {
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
          <Button label={actionLabel} variant="secondary" onPress={onRetry} />
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  center: { paddingVertical: Spacing.five, alignItems: 'center' },
  retry: { flexDirection: 'row', marginTop: Spacing.two },
});
