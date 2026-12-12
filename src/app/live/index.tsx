import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Sheet } from '@/components/filter-bar';
import { Icon, sportIconName } from '@/components/icons';
import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import type { BrowseTournament } from '@/lib/tournament';
import { dayLabel, timeLabel } from '@/shared/tournament/format';
import { fetchLiveBrowse, LIVE_POLL_MS, type LiveBrowse, type LiveMatch } from '@/lib/live';
import { SPORT_LIST } from '@/shared/board/sports';

/** Every sport TapTurf scores live: cricket ball by ball, the rest on the scoreboard. */
const SCORE_SPORTS: { key: string; label: string; body: string }[] = [
  { key: 'cricket', label: 'Cricket', body: 'Ball by ball, with a scorecard' },
  ...SPORT_LIST.map((s) => ({ key: s.sport, label: s.label, body: 'Scoreboard with a live link' })),
];

/** Pick a sport, then score it on this phone; the live link is shared from the scorer. */
function ScoreSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const theme = useTheme();
  return (
    <Sheet title="Score a match live" open={open} onClose={onClose}>
      <ThemedText type="small" themeColor="textSecondary">
        Score on this phone. Sign in and turn on the live link to let anyone follow it here.
      </ThemedText>
      {SCORE_SPORTS.map((s) => (
        <Pressable
          key={s.key}
          onPress={() => {
            haptic.tap();
            onClose();
            if (s.key === 'cricket') router.push('/tools/cricket-scorer');
            else router.push({ pathname: '/tools/sport-scoreboard', params: { sport: s.key } });
          }}
          accessibilityRole="button"
          accessibilityLabel={`${s.label}: ${s.body}`}
          style={({ pressed }) => [styles.sportRow, { borderColor: theme.border }, pressed && { opacity: 0.7 }]}>
          <View style={[styles.sportIcon, { backgroundColor: theme.backgroundSelected }]}>
            <Icon name={s.key === 'other' ? 'board' : sportIconName(s.key)} size={20} color={theme.text} />
          </View>
          <View style={styles.flex}>
            <ThemedText type="smallBold">{s.label}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {s.body}
            </ThemedText>
          </View>
          <ThemedText themeColor="textSecondary">›</ThemedText>
        </Pressable>
      ))}
    </Sheet>
  );
}

export function MatchCard({ m }: { m: LiveMatch }) {
  const theme = useTheme();
  const live = m.status === 'live';
  return (
    <Card onPress={() => router.push({ pathname: '/live/[code]', params: m.tournament ? { code: m.code, t: m.tournament.code } : { code: m.code } })} accessibilityLabel={`${m.teamA} vs ${m.teamB}`}>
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
  const theme = useTheme();
  const [data, setData] = useState<LiveBrowse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [q, setQ] = useState('');
  const [picking, setPicking] = useState(false);
  const [showRecent, setShowRecent] = useState(false);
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

  // Search looks through what is already loaded: team names, the result line, the tournament, the sport and the venue.
  const needle = q.trim().toLowerCase();
  const searching = needle.length > 0;
  const hit = (m: LiveMatch) => !searching || [m.teamA, m.teamB, m.line, m.tournament?.name, m.sport].some((x) => typeof x === 'string' && x.toLowerCase().includes(needle));
  const live = (data?.live ?? []).filter(hit);
  const results = (data?.results ?? []).filter(hit);
  const tournaments = (data?.tournaments ?? []).filter((t) => !searching || [t.name, t.venue?.name, t.venue?.area].some((x) => typeof x === 'string' && x.toLowerCase().includes(needle)));
  // A search opens the results by itself, so a match there is never hidden.
  const open = showRecent || searching;

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  return (
    <Screen subtitle="Matches being scored on TapTurf now, tournaments, and the last week's results." refreshing={refreshing} onRefresh={refresh}>
      {!data && !error ? <Loading /> : null}
      {error && !data ? <Notice title="Could not load live matches" body={error} onRetry={load} /> : null}
      <Button label="Score a match live" onPress={() => setPicking(true)} />
      <ScoreSheet open={picking} onClose={() => setPicking(false)} />
      {data ? (
        <>
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Search a team, tournament or place"
            placeholderTextColor={theme.textSecondary}
            returnKeyType="search"
            clearButtonMode="while-editing"
            accessibilityLabel="Search live matches, tournaments and results"
            style={[styles.search, { color: theme.text, backgroundColor: theme.backgroundElement, borderColor: theme.border }]}
          />
          <ThemedText style={styles.h}>Live now</ThemedText>
          {live.length ? (
            live.map((m) => <MatchCard key={m.code} m={m} />)
          ) : searching ? (
            <ThemedText type="small" themeColor="textSecondary">{`Nothing live matches “${q.trim()}”.`}</ThemedText>
          ) : (
            <Notice title="Nothing live right now" body="Pull down to check again, or score your own match and share it live." actionLabel="Score a match" onRetry={() => setPicking(true)} />
          )}
          {tournaments.length ? (
            <>
              <ThemedText style={styles.h}>Tournaments</ThemedText>
              {tournaments.map((t) => (
                <TournamentCard key={t.code} t={t} />
              ))}
            </>
          ) : null}
          <Pressable
            onPress={() => {
              haptic.select();
              setShowRecent(!showRecent);
            }}
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            style={({ pressed }) => [styles.drop, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && styles.pressed]}>
            <View style={styles.flex}>
              <ThemedText type="smallBold">{`Recent results · ${results.length}`}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {searching ? 'Matching your search' : 'The last week on TapTurf'}
              </ThemedText>
            </View>
            <ThemedText style={[styles.chev, { color: theme.textSecondary, transform: [{ rotate: open ? '90deg' : '0deg' }] }]}>›</ThemedText>
          </Pressable>
          {open ? (
            results.length ? (
              results.map((m) => <MatchCard key={m.code} m={m} />)
            ) : (
              <ThemedText type="small" themeColor="textSecondary">
                {searching ? 'No results match.' : 'No results this week.'}
              </ThemedText>
            )
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  dot: { width: 8, height: 8, borderRadius: 4 },
  flex: { flex: 1 },
  h: { fontSize: 18, lineHeight: 24, fontWeight: 800, marginTop: Spacing.one },
  sportRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, minHeight: 56 },
  sportIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  search: { borderWidth: 1, borderRadius: 999, paddingHorizontal: Spacing.three, paddingVertical: 12, fontSize: 16 },
  drop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: 1, borderRadius: 18, padding: Spacing.three, minHeight: 56, marginTop: Spacing.two },
  pressed: { opacity: 0.7 },
  chev: { fontSize: 24, lineHeight: 28 },
});
