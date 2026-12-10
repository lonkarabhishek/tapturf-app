import { HeaderHeightContext } from 'expo-router/react-navigation';
import { useContext, type ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  title?: string;
  subtitle?: string;
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
};

/** A tab's page: safe area, a big title, and scrolling content. */
export function Screen({ title, subtitle, children, refreshing, onRefresh }: Props) {
  const theme = useTheme();
  // A page pushed on the stack has a header above it. On iOS that header is see-through and the page runs under it,
  // so the scroll view takes the header's height as its inset (automatic); the header already clears the status bar.
  // A tab's page has no header: it clears the status bar itself.
  const header = useContext(HeaderHeightContext) ?? 0;
  const pushed = header > 0;
  return (
    <SafeAreaView edges={pushed ? [] : ['top']} style={[styles.safe, { backgroundColor: theme.background }]}>
      <ScrollView
        contentInsetAdjustmentBehavior={pushed ? 'automatic' : 'never'}
        contentContainerStyle={styles.content}
        refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={theme.primary} /> : undefined}>
        <View style={styles.inner}>
          {title ? <ThemedText style={styles.title}>{title}</ThemedText> : null}
          {subtitle ? (
            <ThemedText type="small" themeColor="textSecondary" style={styles.subtitle}>
              {subtitle}
            </ThemedText>
          ) : null}
          {children}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { paddingHorizontal: Spacing.three, paddingTop: Spacing.three, paddingBottom: Spacing.six * 2 },
  inner: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', gap: Spacing.three },
  title: { fontSize: 32, lineHeight: 40, fontWeight: 700 },
  subtitle: { marginTop: -Spacing.two },
});
