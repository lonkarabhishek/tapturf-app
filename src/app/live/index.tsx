import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { BrowseTournament } from '@/lib/tournament';
import { dayLabel, timeLabel } from '@/shared/tournament/format';
import { fetchLiveBrowse, LIVE_POLL_MS, type LiveBrowse, type LiveMatch } from '@/lib/live';

export function MatchCard({ m }: { m: LiveMatch }) {
  const theme = useTheme();
  const live = m.status === 'live';
  return (
    <Card onPress={() => router.push({ pathname: '/live/[code]', params: { code: m.code } })} accessibilityLabel={`${m.teamA} vs ${m.teamB}`}>
      <View style={styles.row}>
        {live ? <View style={[styles.dot, { backgroundColor: theme.danger }]} /> : null}
        <ThemedText type="small" themeColor="textSecondary" style={styles.flex} numberOfLines={1}>
          {m.tournament?.name ?? (m.tool === 'board' && m.sport ? m.sport[0].toUpperCase() + m.sport.slice(1) : 'Cricket')}
        </ThemedText>
      </View>
      <ThemedText type="smallBold">
        {m.teamA} vs {m.teamB}
      </ThemedText>
      {m.line ? <ThemedText type="small">{m.line}</ThemedText> : null}
    </Card>
  );
}

function TournamentCard({ t }: { t: BrowseTournament }) {
  const next = t.next ? `Next: ${t.next.home} vs ${t.next.away}${t.next.day ? ` · ${dayLabel(t.next.day)}` : ''}${t.next.time ? ` ${timeLabel(t.next.time)}` : ''}` : null;
  return (
    <Card onPress={() => router.push({ pathname: '/tournament/[code]', params: { code: t.code } })} accessibilityLabel={t.name}>
      <ThemedText type="smallBold">{t.name}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {t.live.length ? `${t.live.length} live now · ` : ''}
        {t.played} of {t.total} played{t.venue ? ` · ${t.venue.name}${t.venue.area ? `, ${t.venue.area}` : ''}` : ''}
      </ThemedText>
      {next ? (
        <ThemedText type="small" themeColor="textSecondary">
          {next}
        </ThemedText>
      ) : null}
    </Card>
  );
}

export default function LiveScreen() {
  const [data, setData] = useState<LiveBrowse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const busy = useRef(false);

  const load = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    const r = await fetchLiveBrowse();
    busy.current = false;
    if (r.ok) {
      setData(r.body);
      setError(null);
    } else {
      setError(r.error);
    }
  }, []);

  // Poll only while the tab is on screen and the app is in front, as the website does on visible tabs.
  useFocusEffect(
    useCallback(() => {
      load();
      const timer = setInterval(() => {
        if (AppState.currentState === 'active') load();
      }, LIVE_POLL_MS);
      return () => clearInterval(timer);
    }, [load]),
  );

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  return (
    <Screen subtitle="Matches being scored on TapTurf now, and the last week's results." refreshing={refreshing} onRefresh={refresh}>
      {!data && !error ? <Loading /> : null}
      {error && !data ? <Notice title="Could not load live matches" body={error} onRetry={load} /> : null}
      {data ? (
        <>
          <ThemedText type="smallBold">Live now</ThemedText>
          {data.live.length ? (
            data.live.map((m) => <MatchCard key={m.code} m={m} />)
          ) : (
            <Notice title="Nothing live right now" body="Pull down to check again, or score your own match and share it live." actionLabel="Score a match" onRetry={() => router.push('/tools/cricket-scorer')} />
          )}
          {data.tournaments.length ? (
            <>
              <ThemedText type="smallBold">Tournaments</ThemedText>
              {data.tournaments.map((t) => (
                <TournamentCard key={t.code} t={t} />
              ))}
            </>
          ) : null}
          <ThemedText type="smallBold">Recent results</ThemedText>
          {data.results.length ? data.results.map((m) => <MatchCard key={m.code} m={m} />) : <Notice title="No results this week" />}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  dot: { width: 8, height: 8, borderRadius: 4 },
  flex: { flex: 1 },
});
