import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Row } from '@/components/cricket';
import { Segmented } from '@/components/inputs';
import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { fetchTournament, validTournamentCode } from '@/lib/tournament';
import { tournamentSecret } from '@/lib/tournamentHost';
import { fixtureTitle, groupFixtures, shareText, timeLabel, whenLabel } from '@/shared/tournament/format';
import { formatLabel, qualifyWord, resolve, type Resolved } from '@/shared/tournament/standings';
import { tournamentUrl, type TournamentGetResponse } from '@/shared/tournament/types';

type Tab = 'table' | 'matches';
const TABS: { value: Tab; label: string }[] = [
  { value: 'table', label: 'Points table' },
  { value: 'matches', label: 'Matches' },
];

const nrr = (x: number | null) => (x == null ? '-' : `${x >= 0 ? '+' : ''}${x.toFixed(3)}`);

function FixtureCard({ r, title }: { r: Resolved; title: string }) {
  const theme = useTheme();
  const f = r.fixture;
  const live = r.live;
  const side = (s: 'a' | 'b') => (live && live[s] ? `${live[s]!.score} (${live[s]!.overs})` : '');
  const status =
    r.state === 'live' ? (live?.headline ?? 'Live') : r.state === 'done' ? (r.text ?? 'Played') : [f.time ? timeLabel(f.time) : null].filter(Boolean).join(' · ') || 'To be played';
  const open = f.live ? () => router.push({ pathname: '/live/[code]', params: { code: f.live! } }) : undefined;
  return (
    <Card onPress={open} accessibilityLabel={`${title}: ${r.homeName ?? r.homeLabel} vs ${r.awayName ?? r.awayLabel}`}>
      <View style={styles.between}>
        <ThemedText type="small" themeColor="textSecondary">
          {title}
        </ThemedText>
        {r.state === 'live' ? <ThemedText style={[styles.badge, { color: theme.accent }]}>LIVE</ThemedText> : null}
      </View>
      <Row cells={[`${r.homeName ?? r.homeLabel}${r.seeds && r.homeName ? ` (${r.seeds[0]})` : ''}`, side('a')]} bold={r.winner != null && r.winner === r.home} />
      <Row cells={[`${r.awayName ?? r.awayLabel}${r.seeds && r.awayName ? ` (${r.seeds[1]})` : ''}`, side('b')]} bold={r.winner != null && r.winner === r.away} />
      <ThemedText type="small" style={{ color: r.state === 'scheduled' ? theme.textSecondary : theme.primary }}>
        {status}
      </ThemedText>
      {f.live ? (
        <ThemedText type="small" themeColor="textSecondary">
          Tap for the scorecard
        </ThemedText>
      ) : null}
    </Card>
  );
}

/** A points table line: the team's name gets the room, the numbers stay narrow. */
function TableLine({ cells, bold, dim }: { cells: string[]; bold?: boolean; dim?: boolean }) {
  return (
    <View style={styles.tr}>
      {cells.map((c, i) => (
        <ThemedText key={i} type={bold ? 'smallBold' : 'small'} themeColor={dim ? 'textSecondary' : undefined} style={i === 0 ? styles.tName : i === cells.length - 1 ? styles.tNrr : styles.tNum} numberOfLines={2}>
          {c}
        </ThemedText>
      ))}
    </View>
  );
}

export default function TournamentScreen() {
  const theme = useTheme();
  const { code, new: fresh } = useLocalSearchParams<{ code: string; new?: string }>();
  const [host, setHost] = useState<'host' | 'manager' | 'scorer' | null>(null);

  useEffect(() => {
    if (!validTournamentCode(code)) return;
    let on = true;
    void tournamentSecret(code).then((e) => on && setHost(e ? (e.role ?? 'host') : null));
    return () => {
      on = false;
    };
  }, [code]);
  const [data, setData] = useState<TournamentGetResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<Tab>('table');

  const load = useCallback(async () => {
    if (!validTournamentCode(code)) {
      setError('This is not a TapTurf tournament link.');
      return;
    }
    const r = await fetchTournament(code);
    if (r.ok) {
      setData(r.body);
      setError(null);
    } else {
      setError(r.error);
    }
  }, [code]);

  useEffect(() => {
    let live = true;
    if (!validTournamentCode(code)) return;
    fetchTournament(code).then((r) => {
      if (!live) return;
      if (r.ok) setData(r.body);
      else setError(r.error);
    });
    return () => {
      live = false;
    };
  }, [code]);

  const res = useMemo(() => {
    if (!data) return null;
    try {
      return resolve(data.tournament, data.live);
    } catch {
      return null;
    }
  }, [data]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const bad = !validTournamentCode(code) ? 'This is not a TapTurf tournament link.' : null;
  if (bad || (error && !data)) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Tournament' }} />
        <Notice title="Could not open the tournament" body={bad ?? error ?? ''} onRetry={bad ? undefined : load} />
      </Screen>
    );
  }
  if (!data || !res) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Tournament' }} />
        {data && !res ? <Notice title="Could not read this tournament" body="Open it on tapturf.in instead." /> : <Loading />}
      </Screen>
    );
  }

  const t = data.tournament;
  const s = t.settings;
  const when = whenLabel({ format: s.format, starts: s.starts, ends: s.ends });
  const nameOf = (id: number) => t.teams.find((x) => x.id === id)?.name ?? '';
  const champion = res.champion ? ('shared' in res.champion ? 'Title shared' : `Champions: ${nameOf(res.champion.id)}`) : null;
  const url = tournamentUrl('https://www.tapturf.in', t.code);
  const groups = groupFixtures(res.fixtures, t.teams, s.format === 'bilateral', s.playoffs);
  const liveCount = res.fixtures.filter((r) => r.state === 'live').length;

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: 'Tournament' }} />
      {fresh === '1' ? (
        <Card>
          <ThemedText type="smallBold">🎉 Your tournament is live</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Share the link so teams can follow the table and the fixtures. It is kept with your account and on this phone.
          </ThemedText>
          <Button label="Share the link" onPress={() => Share.share({ message: `${t.name} on TapTurf: ${url}` }).catch(() => {})} />
        </Card>
      ) : null}
      {host && fresh !== '1' ? (
        <ThemedText type="small" themeColor="textSecondary">
          {host === 'host' ? 'You organise this tournament.' : `You help run this tournament (${host}).`} Entering results and editing fixtures from the app is coming next; until then, use tapturf.in.
        </ThemedText>
      ) : null}
      <Card style={styles.center}>
        <ThemedText type="subtitle" style={styles.centerText}>
          {t.name}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
          {[formatLabel(s), s.overs ? `${s.overs} overs` : null, when].filter(Boolean).join(' · ')}
        </ThemedText>
        {s.venue ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
            {s.venue.name}
            {s.venue.area ? `, ${s.venue.area}` : ''}
          </ThemedText>
        ) : null}
        <ThemedText type="smallBold" style={{ color: champion || liveCount ? theme.primary : theme.text }}>
          {champion ?? (liveCount ? `${liveCount} live now` : `${res.played} of ${res.total} played`)}
        </ThemedText>
        {t.status === 'removed' ? (
          <ThemedText type="small" style={{ color: theme.accent }}>
            The organiser took this tournament down.
          </ThemedText>
        ) : null}
      </Card>

      <Segmented options={TABS} value={tab} onChange={setTab} />

      {tab === 'table' ? (
        <Card>
          {res.series ? (
            <ThemedText type="smallBold">{res.series.line}</ThemedText>
          ) : null}
          <TableLine cells={['Team', 'P', 'W', 'L', 'Pts', 'NRR']} dim />
          {res.table.map((row, i) => (
            <TableLine key={row.id} cells={[`${i + 1}. ${row.team}`, String(row.played), String(row.won), String(row.lost), String(row.points), nrr(row.nrr)]} bold={res.qualify > 0 && i < res.qualify} />
          ))}
          {res.qualify > 0 ? (
            <ThemedText type="small" themeColor="textSecondary">
              Top {res.qualify} {qualifyWord(s.playoffs, res.qualify)}. Ties and no results: {s.points.tie} and {s.points.nr} points.
            </ThemedText>
          ) : null}
        </Card>
      ) : (
        groups.map((g) => (
          <View key={g.key} style={styles.group}>
            <ThemedText type="smallBold">{g.title}</ThemedText>
            {g.items.map((r) => (
              <FixtureCard key={r.fixture.id} r={r} title={fixtureTitle(r.fixture, t.fixtures, s.playoffs)} />
            ))}
            {g.byes.length ? (
              <ThemedText type="small" themeColor="textSecondary">
                Bye: {g.byes.map(nameOf).join(', ')}
              </ThemedText>
            ) : null}
          </View>
        ))
      )}

      <View style={styles.row}>
        <Button label="Share" variant="secondary" onPress={() => Share.share({ message: shareText(t.name, url) }).catch(() => {})} />
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        Pull down for the latest. Organisers run the tournament on tapturf.in.
      </ThemedText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: Spacing.one },
  centerText: { textAlign: 'center' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  badge: { fontSize: 12, fontWeight: 800 },
  group: { gap: Spacing.two },
  row: { flexDirection: 'row', gap: Spacing.two },
  tr: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 3 },
  tName: { flex: 1 },
  tNum: { width: 28, textAlign: 'right' },
  tNrr: { width: 56, textAlign: 'right' },
});
