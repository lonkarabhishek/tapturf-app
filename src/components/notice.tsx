import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Skeleton, type SkeletonKind } from '@/components/skeleton';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

/** While something loads: grey shapes of what is coming (components/skeleton.tsx), shaped for the screen. */
export function Loading({ kind = 'list', count }: { kind?: SkeletonKind; count?: number } = {}) {
  return (
    <View style={styles.center}>
      <Skeleton kind={kind} count={count} />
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
  center: { paddingVertical: Spacing.two },
  retry: { flexDirection: 'row', marginTop: Spacing.two },
});
