import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useLiveCard } from '@/lib/liveCard';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, Share, StyleSheet, View } from 'react-native';
import { Text } from '@/components/app-text';

import { AskButton } from '@/components/ask-panel';
import { Button } from '@/components/button';
import { Icon } from '@/components/icons';
import { Card } from '@/components/card';
import { Row } from '@/components/cricket';
import { ScrollTabs, useTabScroll } from '@/components/scroll-tabs';
import { InfoRow } from '@/components/info-row';
import { LinkCard } from '@/components/auction-desk-parts';
import { AwardCards, PointsTable, tournamentAwardCards } from '@/components/tournament-parts';
import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { fetchTournament, fetchTournamentLeaders, validTournamentCode } from '@/lib/tournament';
import { NO_LEADERS, type AwardLeaders } from '@/shared/tournament/awards';
import { claimTournamentHere, tournamentSecret } from '@/lib/tournamentHost';
import { useSession } from '@/lib/auth';
import { useHome } from '@/components/yours-box';
import { fixtureTitle, groupFixtures, shareText, timeLabel, whenLabel } from '@/shared/tournament/format';
import { kindLabel } from '@/shared/cricket/kind';
import { formatLabel, resolve, type Resolved } from '@/shared/tournament/standings';
import { noteRecentLive } from '@/lib/recentLive';
import { countPageView } from '@/lib/siteCounts';
import { ViewsLine } from '@/components/views-line';
import { scoreFixture } from '@/lib/tournamentScore';
import { deskOf, startKind } from '@/shared/tournament/scoring';
import { MatchSheet } from '@/components/tournament-match-sheet';
import { AddMatchSheet, ManageSheet } from '@/components/tournament-manage-sheet';
import { tournamentUrl, type TournamentGetResponse } from '@/shared/tournament/types';
import { ReportLink } from '@/components/report-link';
import { Drop } from '@/components/drop';
import { tagForName, useSquads } from '@/lib/squadLinks';
import { AwardRaces, StatBoards } from '@/components/leaderboards';
import { Avatar } from '@/components/player-stats-sheet';
import { HighlightsWebLink } from '@/components/highlights-link';
import { FixturesShare } from '@/components/fixtures-share';
import { FIXTURES_COPY } from '@/shared/tournament/fixturesImage';
import { useTournamentBoards } from '@/lib/tournamentBoards';

// The site owner, 22 Dec 2026, of a tournament page's layout: "I like the layout here", "Everything should be crystal
// clear": the tabs scroll sideways, the open one underlined.
type Tab = 'home' | 'matches' | 'table' | 'leaders' | 'stats' | 'teams' | 'about';
const TABS: { key: Tab; label: string }[] = [
  { key: 'home', label: 'Overview' },
  { key: 'matches', label: 'Matches' },
  { key: 'table', label: 'Points table' },
  { key: 'leaders', label: 'Leaderboard' },
  { key: 'stats', label: 'Stats' },
  { key: 'teams', label: 'Teams' },
  { key: 'about', label: 'About' },
];
const STAGE: [string, string, string] = ['#33493B', Brand.pine, '#16211A'];

function FixtureCard({
  r,
  title,
  tcode,
  onScore,
  onMore,
  ended,
}: {
  /** The tournament has its champion: a match still without a result was not played. */
  ended?: boolean;
  r: Resolved;
  title: string;
  tcode: string;
  /** This phone may score it (organiser, manager or scorer): "Score live". */ onScore?: () => void;
  /** The match's More sheet, for whoever runs the tournament. */ onMore?: () => void;
}) {
  const theme = useTheme();
  const f = r.fixture;
  const live = r.live;
  const side = (s: 'a' | 'b') => (live && live[s] ? `${live[s]!.score} (${live[s]!.overs})` : '');
  const status = r.state === 'live' ? (live?.headline ?? 'Live') : r.state === 'done' ? (r.text ?? 'Played') : ended ? 'Not played' : [f.time ? timeLabel(f.time) : null].filter(Boolean).join(' · ') || 'To be played';
  const open = f.live ? () => router.push({ pathname: '/live/[code]', params: { code: f.live!, t: tcode } }) : undefined;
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
      <ThemedText type="small" style={{ color: r.state === 'scheduled' ? theme.textSecondary : theme.link }}>
        {status}
      </ThemedText>
      {f.live ? (
        <ThemedText type="small" themeColor="textSecondary">
          Tap for the scorecard
        </ThemedText>
      ) : null}
      {onScore || onMore ? (
        <View style={styles.actions}>
          {onScore ? (
            <View style={styles.flex}>
              <Button label="Score live" onPress={onScore} />
            </View>
          ) : null}
          {onMore ? (
            <View style={styles.flex}>
              <Button label="More" variant="secondary" onPress={onMore} />
            </View>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

/** One line for a folded fixture group: how many played, live and to come. */
function groupSummary(items: Resolved[], ended = false): string {
  const n = (st: string) => items.filter((r) => r.state === st).length;
  const parts = [n('live') ? `${n('live')} live` : '', n('done') ? `${n('done')} played` : '', n('scheduled') ? `${n('scheduled')} ${ended ? 'not played' : 'to come'}` : ''].filter(Boolean);
  return parts.join(' · ') || `${items.length} matches`;
}

export default function TournamentScreen() {
  const { code, new: fresh } = useLocalSearchParams<{ code: string; new?: string }>();
  const theme = useTheme();
  const [host, setHost] = useState<'host' | 'manager' | 'scorer' | null>(null);

  useEffect(() => {
    if (!validTournamentCode(code)) return;
    let on = true;
    void tournamentSecret(code).then((e) => on && setHost(e ? (e.role ?? 'host') : null));
    return () => {
      on = false;
    };
  }, [code]);
  // Another phone of the organiser's account (his bug, 17 Dec 2026: started on Android, not manageable on iPhone): a
  // tournament listed under the signed-in account's own, with no key on this phone, asks for this phone's access once.
  const session = useSession();
  const home = useHome();
  const [claimNote, setClaimNote] = useState<string | null>(null);
  const [claimed, setClaimed] = useState(false);
  const [data, setData] = useState<TournamentGetResponse | null>(null);
  const [leaders, setLeaders] = useState<AwardLeaders>(NO_LEADERS);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<Tab>('home');
  const scroll = useTabScroll();
  useEffect(() => scroll.bring(), [tab, scroll]);
  const [fixturesOpen, setFixturesOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const squads = useSquads(validTournamentCode(code) ? code : null);

  const load = useCallback(async () => {
    if (!validTournamentCode(code)) {
      setError('This is not a TapTurf tournament link.');
      return;
    }
    const [r, l] = await Promise.all([fetchTournament(code), fetchTournamentLeaders(code)]);
    setLeaders(l);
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
    Promise.all([fetchTournament(code), fetchTournamentLeaders(code)]).then(([r, l]) => {
      if (!live) return;
      setLeaders(l);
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

  // Scoring a match from here (src/lib/tournamentScore.ts): for a phone holding this tournament's secret.
  const desk = useMemo(() => (res && host ? deskOf(res.fixtures) : null), [res, host]);
  const [sheet, setSheet] = useState<Resolved | null>(null);
  const [managing, setManaging] = useState(false);
  const order = useMemo(() => (data ? [...data.tournament.fixtures].sort((x, y) => (x.seq ?? 0) - (y.seq ?? 0)).map((x) => x.id) : []), [data]);
  const scoreOf = (r: Resolved) =>
    host && data && startKind(r) === 'start'
      ? () =>
          void scoreFixture(
            data.tournament.code,
            r,
            fixtureTitle(r.fixture, data.tournament.fixtures, data.tournament.settings.playoffs),
            data.tournament.settings.overs ?? null,
            data.tournament.name,
            data.tournament.settings.kind ?? null,
          )
      : undefined;

  // While a match is live, the page reads again every 20 seconds (only while it is open).
  const anyLive = !!res && res.fixtures.some((r) => r.state === 'live');
  // The lock-screen live card (src/lib/liveCard.ts): its live match's score line.
  const liveFix = res ? (res.fixtures.find((r) => r.state === 'live') ?? null) : null;
  const tName = data?.tournament.name ?? '';
  useEffect(() => {
    if (validTournamentCode(code)) countPageView('tournament', code);
    if (tName && validTournamentCode(code)) noteRecentLive({ kind: 'tournament', code, title: tName, sub: 'Tournament' });
  }, [tName, code]);
  const cardState = useMemo(() => {
    if (!liveFix) return null;
    const names = `${liveFix.homeName ?? liveFix.homeLabel} v ${liveFix.awayName ?? liveFix.awayLabel}`;
    return { title: liveFix.live?.headline ?? `${names}: live`, subtitle: liveFix.live?.headline ? `${names} · ${tName}` : tName };
  }, [liveFix, tName]);
  useLiveCard(code ? `tour:${code}` : null, cardState, !!liveFix, `/tournament/${code}`);
  useEffect(() => {
    if (!anyLive) return;
    const timer = setInterval(() => void load(), 20000);
    return () => clearInterval(timer);
  }, [anyLive, load]);

  const mineOnAccount = !!code && !!home?.tournaments.some((x) => x.code === code);
  const askAccess = useCallback(async () => {
    if (!code || !data) return;
    setClaimed(true);
    const r = await claimTournamentHere(code, data.tournament.name);
    if (r.ok) {
      setHost(r.role);
      setClaimNote(r.role === 'host' ? 'This phone can manage the tournament now.' : `This phone can help run the tournament now, as ${r.role}.`);
    } else {
      setClaimNote(r.error === 'forbidden' ? 'Only the account that runs this tournament, or someone it added, can manage it.' : 'Could not get access on this phone. Pull down and try again.');
    }
  }, [code, data]);
  useEffect(() => {
    if (host || claimed || !session || !mineOnAccount || !data) return;
    const id = setTimeout(() => void askAccess(), 0);
    return () => clearTimeout(id);
  }, [host, claimed, session, mineOnAccount, data, askAccess]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };
  // Leaderboards (his ask, 16 Dec 2026): read from the scorecards only once the Stats tab is open; again when a match
  // finishes, and at most once a minute while one is being played.
  const boardCodes = tab === 'stats' && data ? data.tournament.fixtures.map((f) => f.live).filter((c): c is string => !!c) : [];
  const boardTick = leaders.matches * 10000 + (anyLive && data ? Math.floor(data.at / 60000) % 10000 : 0);
  const boards = useTournamentBoards(boardCodes, squads, boardTick);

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
        {data && !res ? <Notice title="Could not read this tournament" body="Open it on tapturf.in instead." /> : <Loading kind="page" />}
      </Screen>
    );
  }

  const t = data.tournament;
  const s = t.settings;
  const when = whenLabel({ format: s.format, starts: s.starts, ends: s.ends });
  const nameOf = (id: number) => t.teams.find((x) => x.id === id)?.name ?? '';
  const champion = res.champion ? ('shared' in res.champion ? 'Title shared' : `Champions: ${nameOf(res.champion.id)}`) : null;
  const url = tournamentUrl('https://www.tapturf.in', t.code);
  const groups = groupFixtures(res.fixtures, s.playoffs);
  const liveCount = res.fixtures.filter((r) => r.state === 'live').length;
  // Running: something scored, no champion yet (a tournament can last days).
  const running = !res.champion && res.played < res.total && leaders.matches > 0;
  const awards = tournamentAwardCards(t, res, leaders).map((a) => (a.tag || !a.name ? a : { ...a, tag: tagForName(squads, a.name) }));
  const live = res.fixtures.filter((r) => r.state === 'live');
  const next = res.fixtures.filter((r) => r.state === 'scheduled').slice(0, 3);
  const shareIt = () => Share.share({ message: shareText(t.name, url) }).catch(() => {});
  const finalDone = res.champion ? (res.fixtures.find((r) => r.fixture.stage === 'final' && r.state === 'done') ?? null) : null;
  const recent = res.fixtures
    .filter((r) => r.state === 'done' && r !== finalDone)
    .slice(-2)
    .reverse();

  return (
    <Screen refreshing={refreshing} onRefresh={refresh} scrollRef={scroll.scrollRef} onScrollY={scroll.onScrollY}>
      <Stack.Screen
        options={{
          title: t.name.length > 26 ? `${t.name.slice(0, 25)}…` : t.name,
          headerRight: () => (
            <Pressable onPress={shareIt} accessibilityRole="button" accessibilityLabel="Share this tournament" hitSlop={12} style={styles.headBtn}>
              <Icon name="share" size={20} color={theme.link} />
            </Pressable>
          ),
        }}
      />
      {fresh === '1' ? (
        <Card>
          <ThemedText type="smallBold">Your tournament is live</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Share the link so teams can follow the table and the fixtures. It is kept with your account and on this phone.
          </ThemedText>
          <Button label="Share the link" onPress={() => Share.share({ message: `${t.name} on TapTurf: ${url}` }).catch(() => {})} />
        </Card>
      ) : null}
      {host && fresh !== '1' ? (
        <Card>
          <ThemedText type="smallBold">{host === 'host' ? 'You organise this tournament' : `You help run this tournament (${host})`}</ThemedText>
          {desk?.next ? (
            <>
              <ThemedText type="small" themeColor="textSecondary">
                Up next: {fixtureTitle(desk.next.fixture, t.fixtures, s.playoffs)} · {desk.next.homeName ?? desk.next.homeLabel} v {desk.next.awayName ?? desk.next.awayLabel}
              </ThemedText>
              <Button label="Score live" onPress={scoreOf(desk.next)!} />
            </>
          ) : (
            <ThemedText type="small" themeColor="textSecondary">
              Every match with both teams known has been started or played.
            </ThemedText>
          )}
          <ThemedText type="small" themeColor="textSecondary">
            Score live opens the scorer with the teams and overs filled in. More on a match: the result by hand, taking a scorecard off, and its place in the list.
          </ThemedText>
          {host !== 'scorer' ? <Button label="Manage the tournament" variant="secondary" onPress={() => setManaging(true)} /> : null}
        </Card>
      ) : null}
      {/* The same card over the tabs on every tab, so the row of tabs never moves when one is tapped (the site owner, 22 Dec
          2026: "When clicked on the tabs like overview or matches it changes screen scroll, i dont want it to change the
          scroll"). It was a smaller card on the other tabs, which moved everything under it. */}
      <LinearGradient colors={STAGE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.stage}>
        <Text style={styles.kicker}>{[formatLabel(s), s.overs ? `${s.overs} overs` : null, s.kind ? kindLabel(s.kind) : null].filter(Boolean).join(' · ').toUpperCase()}</Text>
        <Text style={styles.stageTitle}>{t.name}</Text>
        {when || s.venue ? <Text style={styles.stageDim}>{[when, s.venue ? `${s.venue.name}${s.venue.area ? `, ${s.venue.area}` : ''}` : null].filter(Boolean).join(' · ')}</Text> : null}
        {validTournamentCode(code) ? <ViewsLine kind="tournament" code={code} onDark /> : null}
        {/* The organiser (his ask, 16 Dec 2026: "Tournament should have an organiser tag"): only when they started it signed in
              and their profile is public (the server's tournament_host decides, as on the website), tappable to their profile. */}
        {data.host ? (
          <Pressable
            onPress={() => router.push({ pathname: '/u/[username]', params: { username: data.host!.username } })}
            accessibilityRole="link"
            accessibilityLabel={`Organised by ${data.host.name}. Open their profile`}
            style={({ pressed }) => [styles.organiser, pressed && { opacity: 0.75 }]}>
            <Avatar name={data.host.name} photo={data.host.photo} size={26} />
            <Text style={styles.organiserText} numberOfLines={1}>{`Organised by ${data.host.name}${data.host.verified ? ' ✓' : ''} ›`}</Text>
          </Pressable>
        ) : null}
        <View style={styles.stageStats}>
          <View style={styles.stat}>
            <Text style={styles.statNum}>{String(res.played)}</Text>
            <Text style={styles.statLabel}>PLAYED</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statNum}>{String(res.total - res.played)}</Text>
            <Text style={styles.statLabel}>{res.champion ? 'NOT PLAYED' : 'TO PLAY'}</Text>
          </View>
          <View style={styles.stat}>
            <Text style={[styles.statNum, liveCount ? { color: '#FF8A8A' } : null]}>{String(liveCount)}</Text>
            <Text style={styles.statLabel}>LIVE NOW</Text>
          </View>
        </View>
        {champion ? (
          <View style={styles.champ}>
            <Text style={styles.champText}>{champion}</Text>
          </View>
        ) : null}
        {t.status === 'removed' ? <Text style={styles.removed}>The organiser took this tournament down.</Text> : null}
      </LinearGradient>

      <ScrollTabs tabs={TABS} tab={tab} setTab={setTab} counts={{ matches: liveCount }} rowRef={scroll.rowRef} />

      <View style={[styles.body, { minHeight: scroll.minHeight }]}>
        {tab === 'home' ? (
          <>
            {/* The highlights reel, made on tapturf.in in the browser (the site owner, 24 Dec 2026), once a match has a result: the website's own Reel. */}
            {res.played > 0 && t.status !== 'removed' ? <HighlightsWebLink kind="tournament" code={t.code} /> : null}
            {awards.length && (res.champion || awards.some((a) => a.name)) ? <AwardCards cards={awards} heading={t.settings.awards?.title || 'Awards'} /> : null}
            {/* A finished tournament leads with its final (the site owner, 16 Dec 2026: finished tournaments "shown nicely"). */}
            {finalDone ? (
              <View style={styles.group}>
                <ThemedText style={styles.h}>The final</ThemedText>
                <FixtureCard r={finalDone} tcode={t.code} title={fixtureTitle(finalDone.fixture, t.fixtures, s.playoffs)} onScore={scoreOf(finalDone)} onMore={host ? () => setSheet(finalDone) : undefined} />
              </View>
            ) : null}
            {live.length ? (
              <View style={styles.group}>
                <ThemedText style={styles.h}>Live now</ThemedText>
                {live.map((r) => (
                  <FixtureCard key={r.fixture.id} ended={!!res.champion} r={r} tcode={t.code} title={fixtureTitle(r.fixture, t.fixtures, s.playoffs)} onScore={scoreOf(r)} onMore={host ? () => setSheet(r) : undefined} />
                ))}
              </View>
            ) : null}
            {next.length ? (
              <View style={styles.group}>
                <ThemedText style={styles.h}>Up next</ThemedText>
                {next.map((r) => (
                  <FixtureCard key={r.fixture.id} ended={!!res.champion} r={r} tcode={t.code} title={fixtureTitle(r.fixture, t.fixtures, s.playoffs)} onScore={scoreOf(r)} onMore={host ? () => setSheet(r) : undefined} />
                ))}
              </View>
            ) : null}
            {recent.length ? (
              <View style={styles.group}>
                <ThemedText style={styles.h}>Latest results</ThemedText>
                {recent.map((r) => (
                  <FixtureCard key={r.fixture.id} ended={!!res.champion} r={r} tcode={t.code} title={fixtureTitle(r.fixture, t.fixtures, s.playoffs)} onScore={scoreOf(r)} onMore={host ? () => setSheet(r) : undefined} />
                ))}
              </View>
            ) : null}
            {running ? (
              <View style={styles.group}>
                <AwardRaces t={t} leaders={leaders} squads={squads} />
                <Button label="All leaderboards: runs, wickets, sixes and more" variant="secondary" onPress={() => setTab('stats')} />
              </View>
            ) : null}
            {res.table.length ? <PointsTable res={res} t={t} limit={4} title="Top of the table" onMore={() => setTab('table')} /> : null}
            <AskButton title="Ask about this tournament" ctx={{ tournament: t.code }} />
          </>
        ) : null}

        {tab === 'home' ? null : tab === 'table' ? (
          <PointsTable res={res} t={t} />
        ) : tab === 'leaders' ? (
          <View style={styles.group}>
            {leaders.matches > 0 ? (
              <AwardRaces t={t} leaders={leaders} squads={squads} />
            ) : (
              <ThemedText type="small" themeColor="textSecondary">
                The leaderboard fills in once a match is scored live, ball by ball.
              </ThemedText>
            )}
            <Button label="Runs, wickets, sixes and more" variant="secondary" onPress={() => setTab('stats')} />
          </View>
        ) : tab === 'stats' ? (
          <View style={styles.group}>
            <StatBoards boards={boards} />
          </View>
        ) : tab === 'teams' ? (
          <View style={styles.group}>
            {(res.table.length ? res.table.map((r) => ({ id: r.id, row: r })) : t.teams.map((x) => ({ id: x.id, row: null }))).map(({ id, row }) => {
              const theirs = res.fixtures.filter((r) => r.home === id || r.away === id);
              // Once there is a champion, a match nobody played is not "next" (his report, 22 Dec 2026).
              const nextUp = theirs.find((r) => r.state === 'live' || (r.state === 'scheduled' && !res.champion)) ?? null;
              return (
                <Card key={id}>
                  <View style={styles.teamHead}>
                    <ThemedText type="smallBold" style={styles.teamName} numberOfLines={1}>
                      {nameOf(id)}
                    </ThemedText>
                    {row ? <ThemedText type="smallBold" style={{ color: theme.link }}>{`${row.points} ${row.points === 1 ? 'pt' : 'pts'}`}</ThemedText> : null}
                  </View>
                  {row ? (
                    <ThemedText type="small" themeColor="textSecondary">
                      {`Played ${row.played} · Won ${row.won} · Lost ${row.lost}${row.tied ? ` · Tied ${row.tied}` : ''}${row.nr ? ` · No result ${row.nr}` : ''}${row.nrr != null ? ` · NRR ${row.nrr >= 0 ? '+' : ''}${row.nrr.toFixed(3)}` : ''}`}
                    </ThemedText>
                  ) : null}
                  <ThemedText type="small" themeColor="textSecondary">
                    {nextUp
                      ? `${nextUp.state === 'live' ? 'Live now' : 'Next'}: ${fixtureTitle(nextUp.fixture, t.fixtures, s.playoffs)} v ${nameOf(nextUp.home === id ? (nextUp.away ?? -1) : (nextUp.home ?? -1)) || 'to be decided'}`
                      : `${theirs.length} ${theirs.length === 1 ? 'match' : 'matches'}${res.champion ? '' : ', none left to play'}`}
                  </ThemedText>
                </Card>
              );
            })}
          </View>
        ) : tab === 'about' ? (
          <View style={styles.group}>
            <Card>
              <ThemedText type="smallBold">About this tournament</ThemedText>
              <InfoRow k="Format" v={formatLabel(s)} />
              {s.overs ? <InfoRow k="Overs" v={`${s.overs} per innings`} /> : null}
              {s.kind ? <InfoRow k="Match type" v={kindLabel(s.kind)} /> : null}
              {when ? <InfoRow k="Dates" v={when} /> : null}
              {s.venue ? (
                <InfoRow
                  k="Venue"
                  v={`${s.venue.name}${s.venue.area ? `, ${s.venue.area}` : ''}`}
                  onPress={s.venue.id ? () => router.push({ pathname: '/turf/[id]', params: { id: s.venue!.slug || s.venue!.id } }) : undefined}
                />
              ) : (
                <InfoRow k="Venue" v="Not given" />
              )}
              {data.host ? <InfoRow k="Organiser" v={data.host.name} onPress={() => router.push({ pathname: '/u/[username]', params: { username: data.host!.username } })} /> : null}
              <InfoRow k="Teams" v={String(t.teams.length)} />
              <InfoRow k="Matches" v={`${res.played} of ${res.total} played`} />
              <InfoRow k="Points" v={`Win ${s.points.win} · Tie ${s.points.tie} · No result ${s.points.nr}`} />
              <InfoRow k="Tournament ID" v={t.code} />
            </Card>
            <LinkCard
              icon="trophy"
              title="Share this tournament"
              blurb="Anyone with the link sees the table, the matches and the live scores."
              url={url}
              shareText={shareText(t.name, url)}
              qrNote="Show this QR code at the ground so teams can follow along."
            />
          </View>
        ) : (
          <>
            {/* Share fixtures (his ask, 16 Dec 2026: "just like the webapp"): the matches as a picture for WhatsApp. */}
            <View style={styles.row}>
              {host && host !== 'scorer' ? <Button label="Add a match" onPress={() => setAdding(true)} /> : null}
              <Button label={FIXTURES_COPY.open} variant="secondary" onPress={() => setFixturesOpen(true)} />
            </View>
            {groups.map((g) => {
              const body = (
                <>
                  {g.items.map((r) => (
                    <FixtureCard
                      key={r.fixture.id}
                      ended={!!res.champion}
                      r={r}
                      tcode={t.code}
                      title={fixtureTitle(r.fixture, t.fixtures, s.playoffs)}
                      onScore={scoreOf(r)}
                      onMore={host ? () => setSheet(r) : undefined}
                    />
                  ))}
                </>
              );
              // A group of one match shows as it is; a longer one folds, open while it has a match still to play.
              return g.items.length > 1 ? (
                <Drop key={g.key} title={g.title} summary={groupSummary(g.items, !!res.champion)} open={groups.length <= 2 || g.items.some((r) => r.state !== 'done')}>
                  {body}
                </Drop>
              ) : (
                <View key={g.key} style={styles.group}>
                  <ThemedText type="smallBold">{g.title}</ThemedText>
                  {body}
                </View>
              );
            })}
          </>
        )}
      </View>

      <View style={styles.row}>
        <Button label="Share" variant="secondary" onPress={shareIt} />
        <Button label={FIXTURES_COPY.open} variant="secondary" onPress={() => setFixturesOpen(true)} />
      </View>
      <FixturesShare t={t} fixtures={res.fixtures} open={fixturesOpen} onClose={() => setFixturesOpen(false)} />
      {adding && host && host !== 'scorer' ? <AddMatchSheet open onClose={() => setAdding(false)} t={t} onChanged={() => void load()} /> : null}
      <ThemedText type="small" themeColor="textSecondary">
        {liveCount ? 'Updates by itself every 20 seconds while a match is live.' : 'Pull down for the latest.'}
      </ThemedText>
      {managing && host && host !== 'scorer' ? <ManageSheet open onClose={() => setManaging(false)} t={t} role={host} onChanged={() => void load()} /> : null}
      {sheet && host ? (
        <MatchSheet
          open
          onClose={() => setSheet(null)}
          code={t.code}
          r={sheet}
          title={fixtureTitle(sheet.fixture, t.fixtures, s.playoffs)}
          role={host}
          order={order}
          onScore={scoreOf(sheet)}
          onChanged={() => void load()}
        />
      ) : null}
      {claimNote ? <Notice title={claimNote} /> : null}
      {session && !host && !mineOnAccount && !claimed ? (
        // A manager or scorer the organiser added, on a phone without their access yet.
        <Button label="Help run this tournament? Get access on this phone" variant="secondary" onPress={() => void askAccess()} />
      ) : null}
      <ReportLink what="tournament" url={url} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', gap: Spacing.two },
  flex: { flex: 1 },
  center: { alignItems: 'center', gap: Spacing.one },
  centerText: { textAlign: 'center' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  badge: { fontSize: 12, fontWeight: 800 },
  h: { fontSize: 20, lineHeight: 26, fontWeight: 800, marginTop: Spacing.one },
  liveChip: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: Radius.pill, paddingHorizontal: 9, paddingVertical: 3, backgroundColor: '#E5484D' },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#fff' },
  liveText: { color: '#fff', fontSize: 11, lineHeight: 14, fontWeight: 900, letterSpacing: 0.8 },
  headBtn: { padding: 4 },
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
  body: { gap: Spacing.three },
  teamHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  teamName: { flex: 1, fontSize: 16, lineHeight: 21 },
  row: { flexDirection: 'row', gap: Spacing.two },
  organiser: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'flex-start',
    marginTop: 8,
    paddingVertical: 4,
    paddingLeft: 4,
    paddingRight: 12,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.12)',
    minHeight: 36,
    maxWidth: '100%',
  },
  organiserText: { color: '#F6F1E7', fontSize: 14, fontWeight: '700', flexShrink: 1 },
  tr: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 3 },
  tName: { flex: 1 },
  tNum: { width: 28, textAlign: 'right' },
  tNrr: { width: 56, textAlign: 'right' },
});
