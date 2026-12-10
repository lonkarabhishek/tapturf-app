import { router, type Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Tool = { title: string; body: string; href?: Href };

/** The website's free tools, in the order of its tools hub. Those without an href are not built yet. */
const TOOLS: Tool[] = [
  { title: 'Cricket toss', body: 'Call heads or tails and flip the coin.', href: '/tools/cricket-toss' },
  { title: 'Umpire counter', body: 'Count balls, overs, wickets and extras, with undo.', href: '/tools/umpire-counter' },
  { title: 'Cricket scorer', body: 'Score ball by ball on your phone.', href: '/tools/cricket-scorer' },
  { title: 'Turf session', body: 'Run a turf slot with a running result.' },
  { title: 'Sport scoreboards', body: 'Football, badminton, pickleball and more.', href: '/tools/sport-scoreboard' },
  { title: 'NRR calculator', body: 'Net run rate for a points table.', href: '/tools/nrr-calculator' },
  { title: 'Team generator', body: 'Split players into fair teams.', href: '/tools/team-generator' },
  { title: 'Expense splitter', body: 'Split the turf cost and see who pays whom.', href: '/tools/expense-splitter' },
  { title: 'Auctions', body: 'Player auctions: follow, bid, register or run one.', href: '/auctions' },
  { title: 'Scorecard maker', body: 'Make a result card to share.', href: '/tools/scorecard-maker' },
  { title: 'Arcade', body: 'Smash the window.' },
];

export default function ToolsScreen() {
  const theme = useTheme();
  return (
    <Screen title="Tools" subtitle="Free tools for your game. No sign-in needed.">
      <Card onPress={() => router.push('/me')} accessibilityLabel="Me: your page">
        <View style={styles.row}>
          <ThemedText type="smallBold" style={styles.flex}>
            Me
          </ThemedText>
          <ThemedText type="smallBold" style={{ color: theme.primary }}>
            Open
          </ThemedText>
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          Your games, requests, live matches, auctions and alerts. Google sign-in.
        </ThemedText>
      </Card>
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
