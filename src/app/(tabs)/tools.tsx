import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SearchButton } from '@/components/search-button';
import { BatTabs } from '@/components/bat-tabs';
import { Icon } from '@/components/icons';
import { ScoreMatchCard } from '@/components/score-sheet';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { ToolTiles } from '@/components/tool-tiles';
import { Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { readKey, writeKey } from '@/lib/store';
import { TOOL_GROUPS, useToolLists } from '@/lib/tools';

type Tab = 'favs' | 'recent' | 'all';
const TAB_KEY = 'tapturf_app_tools_tab_v1';
const isTab = (x: unknown): x is Tab => x === 'favs' || x === 'recent' || x === 'all';

function Empty({ icon, title, body }: { icon: 'star' | 'clock'; title: string; body: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.empty, { borderColor: theme.border }]}>
      <Icon name={icon} size={28} color={theme.textSecondary} />
      <ThemedText type="smallBold">{title}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
        {body}
      </ThemedText>
    </View>
  );
}

/**
 * Tools: the match-day companion (docs/roadmap.md). Score a match on top,
 * then three tabs with a sliding bat: Favourites (starred), Recent (opened
 * lately) and All tools, grouped by what you are doing. It opens on the
 * tab picked last, else the first one with something in it.
 */
export default function ToolsScreen() {
  const theme = useTheme();
  const { favs, recent, ready } = useToolLists();
  const [saved, setSaved] = useState<Tab | null | undefined>(undefined);
  const [picked, setPicked] = useState<Tab | null>(null);

  useEffect(() => {
    readKey(TAB_KEY).then((v) => setSaved(isTab(v) ? v : null));
  }, []);

  // The tab picked last, unless it has nothing in it now; else the first that has something.
  const smart: Tab = favs.length ? 'favs' : recent.length ? 'recent' : 'all';
  const remembered = saved && !(saved === 'favs' && !favs.length) && !(saved === 'recent' && !recent.length) ? saved : null;
  const tab: Tab = picked ?? remembered ?? smart;
  const pick = (t: Tab) => {
    setPicked(t);
    void writeKey(TAB_KEY, t);
  };

  return (
    <Screen title="Tools" titleRight={<SearchButton />} subtitle="Free, and most need no sign-in. Tap the star on a tool to keep it in Favourites and on Home.">
      <ScoreMatchCard />
      {ready && saved !== undefined ? (
        <>
          <BatTabs<Tab>
            value={tab}
            onChange={pick}
            tabs={[
              { key: 'favs', label: 'Favourites', count: favs.length },
              { key: 'recent', label: 'Recent', count: recent.length },
              { key: 'all', label: 'All tools' },
            ]}
          />
          {tab === 'favs' ? (
            favs.length ? (
              <ToolTiles ids={favs} favs={favs} />
            ) : (
              <Empty icon="star" title="No favourites yet" body="Tap the star on any tool in All tools to keep it here and on Home." />
            )
          ) : tab === 'recent' ? (
            recent.length ? (
              <ToolTiles ids={recent} favs={favs} />
            ) : (
              <Empty icon="clock" title="Nothing opened yet" body="The tools you open show up here, the last one first." />
            )
          ) : (
            TOOL_GROUPS.map((g) => (
              <View key={g.title} style={styles.section}>
                <View>
                  <ThemedText accessibilityRole="header" style={[styles.h, { color: theme.heading }]}>
                    {g.title}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {g.blurb}
                  </ThemedText>
                </View>
                <ToolTiles ids={g.ids} favs={favs} />
              </View>
            ))
          )}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: Spacing.two },
  h: { ...Type.section },
  empty: { borderWidth: 1, borderStyle: 'dashed', borderRadius: Radius.card, padding: Spacing.four, alignItems: 'center', gap: Spacing.one },
  center: { textAlign: 'center' },
});
