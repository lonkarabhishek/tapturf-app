import { StyleSheet, View } from 'react-native';

import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { ToolRow, ToolTiles } from '@/components/tool-tiles';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { TOOL_GROUPS, useToolLists } from '@/lib/tools';

/**
 * Tools: the match-day companion (docs/roadmap.md). Your starred tools
 * first, then the ones used lately, then every tool grouped by what you
 * are doing. No sign-in to open any of them; the light ones work offline.
 */
export default function ToolsScreen() {
  const theme = useTheme();
  const { favs, recent, ready } = useToolLists();
  const recentShown = recent.filter((id) => !favs.includes(id)).slice(0, 4);
  return (
    <Screen title="Tools" subtitle="Free, and most need no sign-in. Star the ones you use to keep them on Home.">
      {ready && favs.length ? (
        <View style={styles.section}>
          <ThemedText type="smallBold">★ Your favourites</ThemedText>
          <ToolTiles ids={favs} />
        </View>
      ) : null}
      {ready && recentShown.length ? (
        <View style={styles.section}>
          <ThemedText type="smallBold">Used lately</ThemedText>
          <ToolTiles ids={recentShown} />
        </View>
      ) : null}
      {TOOL_GROUPS.map((g) => (
        <View key={g.title} style={styles.section}>
          <View>
            <ThemedText type="smallBold">{g.title}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {g.blurb}
            </ThemedText>
          </View>
          <View style={[styles.box, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
            {g.ids.map((id, i) => (
              <ToolRow key={id} id={id} fav={favs.includes(id)} last={i === g.ids.length - 1} />
            ))}
          </View>
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: Spacing.two },
  box: { borderRadius: 20, borderWidth: 1, paddingLeft: 12, paddingRight: 4 },
});
