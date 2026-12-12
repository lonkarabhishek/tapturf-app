import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { Share, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Row } from '@/components/cricket';
import { TabBar } from '@/components/me-parts';
import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { fetchTournament, validTournamentCode } from '@/lib/tournament';
import { tournamentSecret } from '@/lib/tournamentHost';
import { fixtureTitle, groupFixtures, shareText, timeLabel, whenLabel } from '@/shared/tournament/format';
import { formatLabel, qualifyWord, resolve, type Resolved } from '@/shared/tournament/standings';
import { tournamentUrl, type TournamentGetResponse } from '@/shared/tournament/types';

type Tab = 'home' | 'matches' | 'table';
const TABS: { key: Tab; label: string }[] = [
  { key: 'home', label: 'Home' },
  { key: 'matches', label: 'Matches' },
  { key: 'table', label: 'Table' },
];
const STAGE: [string, string, string] = ['#33493B', Brand.pine, '#16211A'];

const nrr = (x: number | null) => (x == null ? '-' : `${x >= 0 ? '+' : ''}${x.toFixed(3)}`);

function FixtureCard({ r, title }: { r: Resolved; title: string }) {
  const theme = useTheme();
  const f = r.fixture;
  const live = r.live;
  const side = (s: 'a' | 'b') => (live && live[s] ? `${live[s]!.score} (${live[s]!.overs})` : '');
  const status = r.state === 'live' ? (live?.headline ?? 'Live') : r.state === 'done' ? (r.text ?? 'Played') : [f.time ? timeLabel(f.time) : null].filter(Boolean).join(' · ') || 'To be played';
  const open = f.live ? () => router.push({ pathname: '/live/[code]', params: { code: f.live! } }) : undefined;
  return (
    <Card onPress={open} accessibilityLabel={`${title}: ${r.homeName ?? r.homeLabel} vs ${r.awayName ?? r.awayLabel}`}>
      <View style={styles.between}>
        <ThemedText type="small" themeColor="textSecondary">
          {title}
        </ThemedText>
        {r.state === 'live' ? (
          <View style={styles.liveChip}>
            <View style={styles.liveDot} />
            <ThemedText style={styles.liveText}>LIVE</ThemedText>
          </View>
        ) : r.state === 'done' ? (
          <ThemedText style={[styles.badge, { color: theme.textSecondary }]}>RESULT</ThemedText>
        ) : null}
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
  const [tab, setTab] = useState<Tab>('home');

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
  const live = res.fixtures.filter((r) => r.state === 'live');
  const next = res.fixtures.filter((r) => r.state === 'scheduled').slice(0, 3);
  const recent = res.fixtures
    .filter((r) => r.state === 'done')
    .slice(-2)
    .reverse();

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
      <LinearGradient colors={STAGE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.stage}>
        <Text style={styles.kicker}>{[formatLabel(s), s.overs ? `${s.overs} overs` : null].filter(Boolean).join(' · ').toUpperCase()}</Text>
        <Text style={styles.stageTitle}>{t.name}</Text>
        {when || s.venue ? <Text style={styles.stageDim}>{[when, s.venue ? `${s.venue.name}${s.venue.area ? `, ${s.venue.area}` : ''}` : null].filter(Boolean).join(' · ')}</Text> : null}
        <View style={styles.stageStats}>
          <View style={styles.stat}>
            <Text style={styles.statNum}>{String(res.played)}</Text>
            <Text style={styles.statLabel}>PLAYED</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statNum}>{String(res.total - res.played)}</Text>
            <Text style={styles.statLabel}>TO PLAY</Text>
          </View>
          <View style={styles.stat}>
            <Text style={[styles.statNum, liveCount ? { color: '#FF8A8A' } : null]}>{String(liveCount)}</Text>
            <Text style={styles.statLabel}>LIVE NOW</Text>
          </View>
        </View>
        {champion ? (
          <View style={styles.champ}>
            <Text style={styles.champText}>{`🏆 ${champion}`}</Text>
          </View>
        ) : null}
        {t.status === 'removed' ? <Text style={styles.removed}>The organiser took this tournament down.</Text> : null}
      </LinearGradient>

      <TabBar tabs={TABS} tab={tab} setTab={setTab} counts={{ matches: liveCount }} />

      {tab === 'home' ? (
        <>
          {live.length ? (
            <View style={styles.group}>
              <ThemedText style={styles.h}>Live now</ThemedText>
              {live.map((r) => (
                <FixtureCard key={r.fixture.id} r={r} title={fixtureTitle(r.fixture, t.fixtures, s.playoffs)} />
              ))}
            </View>
          ) : null}
          {next.length ? (
            <View style={styles.group}>
              <ThemedText style={styles.h}>Up next</ThemedText>
              {next.map((r) => (
                <FixtureCard key={r.fixture.id} r={r} title={fixtureTitle(r.fixture, t.fixtures, s.playoffs)} />
              ))}
            </View>
          ) : null}
          {recent.length ? (
            <View style={styles.group}>
              <ThemedText style={styles.h}>Latest results</ThemedText>
              {recent.map((r) => (
                <FixtureCard key={r.fixture.id} r={r} title={fixtureTitle(r.fixture, t.fixtures, s.playoffs)} />
              ))}
            </View>
          ) : null}
          {res.table.length ? (
            <Card onPress={() => setTab('table')} accessibilityLabel="Open the full points table">
              <View style={styles.between}>
                <ThemedText type="smallBold">Top of the table</ThemedText>
                <ThemedText type="small" style={{ color: theme.primary }}>
                  Full table ›
                </ThemedText>
              </View>
              <TableLine cells={['Team', 'P', 'W', 'L', 'Pts', 'NRR']} dim />
              {res.table.slice(0, 4).map((row, i) => (
                <TableLine key={row.id} cells={[`${i + 1}. ${row.team}`, String(row.played), String(row.won), String(row.lost), String(row.points), nrr(row.nrr)]} bold={res.qualify > 0 && i < res.qualify} />
              ))}
            </Card>
          ) : null}
        </>
      ) : null}

      {tab === 'home' ? null : tab === 'table' ? (
        <Card>
          {res.series ? <ThemedText type="smallBold">{res.series.line}</ThemedText> : null}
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
  h: { fontSize: 20, lineHeight: 26, fontWeight: 800, marginTop: Spacing.one },
  liveChip: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: Radius.pill, paddingHorizontal: 9, paddingVertical: 3, backgroundColor: '#E5484D' },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#fff' },
  liveText: { color: '#fff', fontSize: 11, lineHeight: 14, fontWeight: 900, letterSpacing: 0.8 },
  stage: { borderRadius: 24, padding: Spacing.three, gap: 4 },
  kicker: { color: 'rgba(239,232,218,0.68)', fontSize: 11, lineHeight: 14, fontWeight: 800, letterSpacing: 1 },
  stageTitle: { color: '#EFE8DA', fontSize: 26, lineHeight: 32, fontWeight: 900 },
  stageDim: { color: 'rgba(239,232,218,0.68)', fontSize: 13, lineHeight: 18 },
  stageStats: { flexDirection: 'row', marginTop: Spacing.three, backgroundColor: 'rgba(0,0,0,0.2)', borderRadius: 16, paddingVertical: Spacing.two + 2 },
  stat: { flex: 1, alignItems: 'center' },
  statNum: { color: Brand.lilac, fontSize: 24, lineHeight: 30, fontWeight: 900 },
  statLabel: { color: 'rgba(239,232,218,0.68)', fontSize: 11, lineHeight: 14, fontWeight: 700, letterSpacing: 0.8 },
  champ: { marginTop: Spacing.two, backgroundColor: Brand.lilac, borderRadius: 14, paddingVertical: 10, alignItems: 'center' },
  champText: { color: Brand.onAccent, fontSize: 15, lineHeight: 20, fontWeight: 900 },
  removed: { color: '#FF8A8A', fontSize: 13, lineHeight: 18, marginTop: Spacing.one },
  group: { gap: Spacing.two },
  row: { flexDirection: 'row', gap: Spacing.two },
  tr: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 3 },
  tName: { flex: 1 },
  tNum: { width: 28, textAlign: 'right' },
  tNrr: { width: 56, textAlign: 'right' },
});
