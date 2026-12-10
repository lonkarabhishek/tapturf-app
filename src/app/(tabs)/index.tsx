import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Tool = { title: string; body: string; href?: '/tools/cricket-toss' };

/** The website's free tools, in the order of its tools hub. Only the toss is built so far. */
const TOOLS: Tool[] = [
  { title: 'Cricket toss', body: 'Call heads or tails and flip the coin.', href: '/tools/cricket-toss' },
  { title: 'Umpire counter', body: 'Count balls and overs.' },
  { title: 'Live cricket scorer', body: 'Score ball by ball and share a live link.' },
  { title: 'Turf session', body: 'Run a turf slot with a running result.' },
  { title: 'Sport scoreboards', body: 'Football, badminton, pickleball and more.' },
  { title: 'NRR calculator', body: 'Net run rate for a points table.' },
  { title: 'Team generator', body: 'Split players into fair teams.' },
  { title: 'Expense splitter', body: 'Split the turf cost.' },
  { title: 'Scorecard maker', body: 'Make a result card to share.' },
  { title: 'Arcade', body: 'Smash the window.' },
];

export default function ToolsScreen() {
  const theme = useTheme();
  return (
    <Screen title="Tools" subtitle="Free tools for your game. No sign-in needed.">
      {TOOLS.map((t) => (
        <Card key={t.title} onPress={t.href ? () => router.push(t.href!) : undefined} accessibilityLabel={t.title}>
          <View style={styles.row}>
            <ThemedText type="smallBold" style={styles.flex}>
              {t.title}
            </ThemedText>
            {t.href ? (
              <ThemedText type="smallBold" style={{ color: theme.primary }}>
                Open
              </ThemedText>
            ) : (
              <ThemedText type="small" themeColor="textSecondary">
                Coming soon
              </ThemedText>
            )}
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            {t.body}
          </ThemedText>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
});
