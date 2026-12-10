import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSession } from '@/lib/auth';
import { fetchLiveBrowse, LIVE_POLL_MS, type LiveBrowse, type LiveMatch } from '@/lib/live';

type Tool = { title: string; body: string; icon: string; href?: Href };

/** The website's free tools. Those without an href are not built yet and sit last. */
const TOOLS: Tool[] = [
  { title: 'Cricket scorer', body: 'Ball by ball, live on tapturf.in', icon: '🏏', href: '/tools/cricket-scorer' },
  { title: 'Scoreboards', body: 'Football, badminton and more', icon: '⚽', href: '/tools/sport-scoreboard' },
  { title: 'Cricket toss', body: 'Heads or tails', icon: '🪙', href: '/tools/cricket-toss' },
  { title: 'Umpire counter', body: 'Balls, overs, wickets', icon: '🔢', href: '/tools/umpire-counter' },
  { title: 'Team generator', body: 'Fair teams in a tap', icon: '👥', href: '/tools/team-generator' },
  { title: 'Expense splitter', body: 'Who pays whom', icon: '💸', href: '/tools/expense-splitter' },
  { title: 'Auctions', body: 'Follow, bid or run one', icon: '🔨', href: '/auctions' },
  { title: 'Scorecard maker', body: 'A result card to share', icon: '🖼️', href: '/tools/scorecard-maker' },
  { title: 'NRR calculator', body: 'Net run rate', icon: '📈', href: '/tools/nrr-calculator' },
  { title: 'Turf session', body: 'Coming soon', icon: '⏱️' },
  { title: 'Arcade', body: 'Coming soon', icon: '🎮' },
];

function greeting(name: string | null): string {
  const h = Number(new Date().toLocaleString('en-IN', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }));
  const part = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  return name ? `${part}, ${name}` : part;
}

function LiveTile({ m }: { m: LiveMatch }) {
  const theme = useTheme();
  const what = m.tournament?.name ?? (m.tool === 'board' && m.sport ? m.sport[0].toUpperCase() + m.sport.slice(1) : 'Cricket');
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/live/[code]', params: { code: m.code } })}
      accessibilityRole="button"
      accessibilityLabel={`Live: ${m.teamA} vs ${m.teamB}`}
      style={({ pressed }) => [styles.liveTile, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && styles.pressed]}>
      <View style={styles.row}>
        <View style={[styles.liveBadge, { backgroundColor: theme.accent }]}>
          <ThemedText style={styles.liveBadgeText}>LIVE</ThemedText>
        </View>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={styles.flex}>
          {what}
        </ThemedText>
      </View>
      <ThemedText type="smallBold" numberOfLines={2}>
        {`${m.teamA} vs ${m.teamB}`}
      </ThemedText>
      {m.line ? (
        <ThemedText type="small" numberOfLines={2}>
          {m.line}
        </ThemedText>
      ) : null}
    </Pressable>
  );
}

function ToolTile({ t }: { t: Tool }) {
  const theme = useTheme();
  const soon = !t.href;
  return (
    <Pressable
      onPress={t.href ? () => router.push(t.href!) : undefined}
      disabled={soon}
      accessibilityRole="button"
      accessibilityLabel={soon ? `${t.title}, coming soon` : t.title}
      style={({ pressed }) => [styles.tool, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, soon && styles.soon, pressed && styles.pressed]}>
      <ThemedText style={styles.toolIcon}>{t.icon}</ThemedText>
      <ThemedText type="smallBold" numberOfLines={1}>
        {t.title}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
        {t.body}
      </ThemedText>
    </Pressable>
  );
}

export default function HomeScreen() {
  const theme = useTheme();
  const session = useSession();
  const meta = session?.user.user_metadata as { full_name?: string; name?: string } | undefined;
  const first = (meta?.full_name ?? meta?.name ?? '').trim().split(/\s+/)[0] || null;
  const [live, setLive] = useState<LiveBrowse | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const busy = useRef(false);

  const load = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    const r = await fetchLiveBrowse();
    busy.current = false;
    if (r.ok) setLive(r.body);
  }, []);

  // As the Live page: read while Home is on screen and the app is in front.
  useFocusEffect(
    useCallback(() => {
      void load();
      const timer = setInterval(() => {
        if (AppState.currentState === 'active') void load();
      }, LIVE_POLL_MS);
      return () => clearInterval(timer);
    }, [load]),
  );

  const liveNow = live?.live ?? [];
  const tournamentsLive = (live?.tournaments ?? []).filter((t) => t.live.length > 0).length;

  return (
    <Screen
      title="TapTurf"
      subtitle={greeting(first)}
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}>
      <View style={styles.head}>
        <View style={styles.flex}>
          <ThemedText type="subtitle" style={styles.h2}>
            Live now
          </ThemedText>
        </View>
        <Pressable onPress={() => router.push('/live')} accessibilityRole="link" hitSlop={12}>
          <ThemedText type="smallBold" style={{ color: theme.primary }}>
            {'See all ›'}
          </ThemedText>
        </Pressable>
      </View>
      {liveNow.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.liveRow} style={styles.bleed}>
          {liveNow.slice(0, 8).map((m) => (
            <LiveTile key={m.code} m={m} />
          ))}
        </ScrollView>
      ) : (
        <Pressable
          onPress={() => router.push('/live')}
          accessibilityRole="button"
          style={({ pressed }) => [styles.quiet, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && styles.pressed]}>
          <ThemedText type="small" themeColor="textSecondary">
            {live === null
              ? 'Checking what is live…'
              : `Nothing is being scored right now.${live.results.length ? ` See ${live.results.length === 1 ? 'the latest result' : `this week's ${live.results.length} results`}` : ''}${tournamentsLive ? ` and ${tournamentsLive} tournament${tournamentsLive === 1 ? '' : 's'} on now` : ''}.`}
          </ThemedText>
        </Pressable>
      )}

      <ThemedText type="subtitle" style={styles.h2}>
        Tools
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary" style={styles.under}>
        Free for your game. No sign-in needed.
      </ThemedText>
      <View style={styles.grid}>
        {TOOLS.map((t) => (
          <ToolTile key={t.title} t={t} />
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  head: { flexDirection: 'row', alignItems: 'center', marginTop: Spacing.two },
  h2: { fontSize: 22, lineHeight: 28 },
  under: { marginTop: -Spacing.two },
  bleed: { marginHorizontal: -Spacing.three },
  liveRow: { gap: Spacing.two, paddingHorizontal: Spacing.three },
  liveTile: { width: 250, borderRadius: Radius.card, borderWidth: StyleSheet.hairlineWidth, padding: Spacing.three, gap: Spacing.one },
  liveBadge: { borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1 },
  liveBadgeText: { color: '#fff', fontSize: 11, lineHeight: 15, fontWeight: 800, letterSpacing: 0.5 },
  quiet: { borderRadius: Radius.card, borderWidth: StyleSheet.hairlineWidth, padding: Spacing.three },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  tool: { flexBasis: '47%', flexGrow: 1, minHeight: 116, borderRadius: Radius.card, borderWidth: StyleSheet.hairlineWidth, padding: Spacing.three, gap: 2 },
  toolIcon: { fontSize: 28, lineHeight: 36 },
  soon: { opacity: 0.5 },
  pressed: { opacity: 0.7 },
});
