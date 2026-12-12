import { StyleSheet, View } from 'react-native';

import { ScoreMatchCard } from '@/components/score-sheet';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { ToolStrip, ToolTiles } from '@/components/tool-tiles';
import { Spacing } from '@/constants/theme';
import { TOOL_GROUPS, useToolLists } from '@/lib/tools';

/**
 * Tools: the match-day companion (docs/roadmap.md). Your starred tools
 * first, then the ones used lately, then every tool grouped by what you
 * are doing. No sign-in to open any of them; the light ones work offline.
 */
export default function ToolsScreen() {
  const { favs, recent, ready } = useToolLists();
  const recentShown = recent.filter((id) => !favs.includes(id)).slice(0, 6);
  return (
    <Screen title="Tools" subtitle="Free, and most need no sign-in. Tap the star on a tool to keep it on Home.">
      <ScoreMatchCard />
      {ready && favs.length ? (
        <View style={styles.section}>
          <ThemedText style={styles.h}>Your favourites</ThemedText>
          <ToolStrip ids={favs} />
        </View>
      ) : null}
      {ready && recentShown.length ? (
        <View style={styles.section}>
          <ThemedText style={styles.h}>Used lately</ThemedText>
          <ToolStrip ids={recentShown} />
        </View>
      ) : null}
      {TOOL_GROUPS.map((g) => (
        <View key={g.title} style={styles.section}>
          <View>
            <ThemedText style={styles.h}>{g.title}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {g.blurb}
            </ThemedText>
          </View>
          <ToolTiles ids={g.ids} favs={favs} />
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: Spacing.two },
  h: { fontSize: 18, lineHeight: 24, fontWeight: 800 },
});
