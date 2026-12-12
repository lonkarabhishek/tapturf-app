import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LiveCard, readBlocks, SoonCard, type OnBlock } from '@/components/auction-cards';
import { Icon, sportIconName } from '@/components/icons';
import { Loading, Notice } from '@/components/notice';
import { ScoreSheet } from '@/components/score-sheet';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';
import { haptic } from '@/lib/haptics';
import { fetchLiveBrowse, LIVE_POLL_MS, type LiveBrowse, type LiveMatch } from '@/lib/live';
import type { BrowseTournament } from '@/lib/tournament';
import { readAuctionBrowse, type BrowseAuction } from '@/shared/auction/browse';
import { dayLabel, timeLabel } from '@/shared/tournament/format';

const cap = (s: string | null | undefined) => (s ? s.replace(/[_-]/g, ' ')[0].toUpperCase() + s.replace(/[_-]/g, ' ').slice(1) : '');

/** Every match played: no match on, none left to play, nothing next. */
export const tournamentDone = (t: BrowseTournament) => t.total > 0 && t.played >= t.total && t.live.length === 0 && !t.next;

const LivePill = ({ word = 'LIVE' }: { word?: string }) => (
  <View style={styles.livePill}>
    <View style={styles.liveDot} />
    <ThemedText style={styles.livePillText}>{word}</ThemedText>
  </View>
);

export function MatchCard({ m }: { m: LiveMatch }) {
  const theme = useTheme();
  const live = m.status === 'live';
  const sport = m.tool === 'cricket' ? 'cricket' : (m.sport ?? 'other');
  const kicker = m.tournament?.name ?? (m.tool === 'board' && m.sport ? cap(m.sport) : 'Cricket');
  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        router.push({ pathname: '/live/[code]', params: m.tournament ? { code: m.code, t: m.tournament.code } : { code: m.code } });
      }}
      accessibilityRole="button"
      accessibilityLabel={`${live ? 'Live. ' : ''}${m.teamA} vs ${m.teamB}${m.line ? `. ${m.line}` : ''}`}
      style={({ pressed }) => [styles.card, { backgroundColor: theme.backgroundElement, borderColor: live ? theme.accent : theme.border }, live && styles.liveBorder, pressed && styles.pressed]}>
      <View style={[styles.cardIcon, { backgroundColor: live ? theme.primary : theme.backgroundSelected }]}>
        <Icon name={sport === 'other' ? 'board' : sportIconName(sport)} size={22} color={live ? Brand.onPrimary : theme.text} />
      </View>
      <View style={styles.flex}>
        <View style={styles.kickRow}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.kicker} numberOfLines={1}>
            {kicker.toUpperCase()}
          </ThemedText>
          {live ? <LivePill /> : null}
        </View>
        <ThemedText style={styles.team} numberOfLines={1}>
          {m.teamA}
        </ThemedText>
        <ThemedText style={styles.team} numberOfLines={1}>
          {m.teamB}
        </ThemedText>
        {m.line ? (
          <ThemedText type="small" style={[styles.line, { color: live ? theme.text : theme.textSecondary }]} numberOfLines={2}>
            {m.line}
          </ThemedText>
        ) : null}
      </View>
    </Pressable>
  );
}

function TournamentCard({ t }: { t: BrowseTournament }) {
  const theme = useTheme();
  const done = tournamentDone(t);
  const next = t.next ? `Next: ${t.next.home} vs ${t.next.away}${t.next.day ? ` · ${dayLabel(t.next.day)}` : ''}${t.next.time ? ` ${timeLabel(t.next.time)}` : ''}` : null;
  const share = t.total > 0 ? Math.min(1, t.played / t.total) : 0;
  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        router.push({ pathname: '/tournament/[code]', params: { code: t.code } });
      }}
      accessibilityRole="button"
      accessibilityLabel={`${t.name}. ${t.played} of ${t.total} played${t.live.length ? '. A match is live' : ''}`}
      style={({ pressed }) => [styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && styles.pressed]}>
      <View style={[styles.cardIcon, { backgroundColor: done ? theme.backgroundSelected : theme.accent }]}>
        <Icon name="trophy" size={22} color={done ? theme.text : Brand.onAccent} />
      </View>
      <View style={styles.flex}>
        <View style={styles.kickRow}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.kicker} numberOfLines={1}>
            {(t.venue ? [t.venue.name, t.venue.area].filter(Boolean).join(', ') : 'TOURNAMENT').toUpperCase()}
          </ThemedText>
          {t.live.length ? <LivePill word={t.live.length > 1 ? `${t.live.length} LIVE` : 'LIVE'} /> : null}
        </View>
        <ThemedText style={styles.team} numberOfLines={2}>
          {t.name}
        </ThemedText>
        {t.total > 0 ? (
          <View style={styles.progressRow}>
            <View style={[styles.bar, { backgroundColor: theme.backgroundSelected }]}>
              <View style={[styles.fill, { backgroundColor: done ? theme.textSecondary : theme.primary, width: `${Math.round(share * 100)}%` }]} />
            </View>
            <ThemedText type="small" themeColor="textSecondary" style={styles.count}>
              {done ? 'Finished' : `${t.played}/${t.total} played`}
            </ThemedText>
          </View>
        ) : null}
        {next ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
            {next}
          </ThemedText>
        ) : null}
      </View>
    </Pressable>
  );
}

type Tab = 'all' | 'matches' | 'tournaments' | 'auctions';

function Head({ title, count, right }: { title: string; count?: number; right?: ReactNode }) {
  return (
    <View style={styles.head}>
      <ThemedText style={styles.h}>{title}</ThemedText>
      {count ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.headCount}>
          {count}
        </ThemedText>
      ) : null}
      <View style={styles.flex} />
      {right}
    </View>
  );
}

function Fold({ title, sub, open, onToggle }: { title: string; sub: string; open: boolean; onToggle: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => {
        haptic.select();
        onToggle();
      }}
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      style={({ pressed }) => [styles.drop, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && styles.pressed]}>
      <View style={[styles.dropIcon, { backgroundColor: theme.backgroundSelected }]}>
        <Icon name="archive" size={18} color={theme.text} />
      </View>
      <View style={styles.flex}>
        <ThemedText type="smallBold">{title}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {sub}
        </ThemedText>
      </View>
      <ThemedText style={[styles.chev, { color: theme.textSecondary, transform: [{ rotate: open ? '90deg' : '0deg' }] }]}>›</ThemedText>
    </Pressable>
  );
}

/**
 * Live: everything happening on TapTurf, grouped. Tabs for All, Matches,
 * Tournaments and Auctions. All shows what is live now (matches and
 * auctions), running tournaments, auctions coming up, and a folded
 * Finished with the week's results, finished tournaments and auctions.
 */
export default function LiveScreen() {
  const theme = useTheme();
  const [data, setData] = useState<LiveBrowse | null>(null);
  const [auctions, setAuctions] = useState<BrowseAuction[]>([]);
  const [blocks, setBlocks] = useState<Record<string, OnBlock>>({});
  const [now, setNow] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<Tab>('all');
  const [picking, setPicking] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const busy = useRef(false);

  const load = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    const [r, a] = await Promise.all([fetchLiveBrowse(), api<unknown>('/api/auction/browse')]);
    busy.current = false;
    setNow(Date.now());
    if (r.ok) {
      setData(r.body);
      setError(null);
    } else {
      setError(r.error);
    }
    if (a.ok) {
      const list = readAuctionBrowse(a.body)?.list ?? [];
      setAuctions(list);
      setBlocks(await readBlocks(list.filter((c) => c.status === 'live' && !c.paused).map((c) => c.code)));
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

  // Search looks through what is already loaded: team names, the result line, the tournament, the sport, the venue, the auction.
  const needle = q.trim().toLowerCase();
  const searching = needle.length > 0;
  const has = (xs: unknown[]) => !searching || xs.some((x) => typeof x === 'string' && x.toLowerCase().includes(needle));
  const liveMatches = (data?.live ?? []).filter((m) => has([m.teamA, m.teamB, m.line, m.tournament?.name, m.sport]));
  const results = (data?.results ?? []).filter((m) => has([m.teamA, m.teamB, m.line, m.tournament?.name, m.sport]));
  const tours = (data?.tournaments ?? []).filter((t) => has([t.name, t.venue?.name, t.venue?.area]));
  const runningTours = tours.filter((t) => !tournamentDone(t));
  const doneTours = tours.filter(tournamentDone);
  const aucs = auctions.filter((c) => has([c.name, c.host?.name]));
  const liveAucs = aucs.filter((c) => c.status === 'live');
  const soonAucs = aucs.filter((c) => c.status === 'setup');
  const doneAucs = aucs.filter((c) => c.status === 'done');

  const show = (t: Tab) => tab === 'all' || tab === t;
  const counts: Record<Tab, number> = {
    all: liveMatches.length + liveAucs.length,
    matches: liveMatches.length,
    tournaments: runningTours.length,
    auctions: liveAucs.length + soonAucs.length,
  };
  const TABS: { key: Tab; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'matches', label: 'Matches' },
    { key: 'tournaments', label: 'Tournaments' },
    { key: 'auctions', label: 'Auctions' },
  ];

  const liveNow = (show('matches') ? liveMatches.length : 0) + (show('auctions') ? liveAucs.length : 0);
  const finishedCount = (show('matches') ? results.length : 0) + (show('tournaments') ? doneTours.length : 0) + (show('auctions') ? doneAucs.length : 0);
  const openDone = showDone || searching;

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  return (
    <View style={[styles.page, { backgroundColor: theme.background }]}>
      <Screen subtitle="Matches, tournaments and auctions on TapTurf: live now, coming up, and finished." refreshing={refreshing} onRefresh={refresh}>
        {!data && !error ? <Loading /> : null}
        {error && !data ? <Notice title="Could not load live matches" body={error} onRetry={load} /> : null}
        {data ? (
          <>
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder="Search a team, tournament, auction or place"
              placeholderTextColor={theme.textSecondary}
              returnKeyType="search"
              clearButtonMode="while-editing"
              accessibilityLabel="Search live matches, tournaments, auctions and results"
              style={[styles.search, { color: theme.text, backgroundColor: theme.backgroundElement, borderColor: theme.border }]}
            />

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabsBleed} contentContainerStyle={styles.tabs}>
              {TABS.map((t) => {
                const on = t.key === tab;
                return (
                  <Pressable
                    key={t.key}
                    onPress={() => {
                      haptic.select();
                      setTab(t.key);
                    }}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}
                    style={[styles.tab, { backgroundColor: on ? theme.primary : theme.backgroundElement, borderColor: on ? theme.primary : theme.border }]}>
                    <ThemedText type="smallBold" style={{ color: on ? Brand.onPrimary : theme.text }}>
                      {t.label}
                    </ThemedText>
                    {counts[t.key] ? (
                      <View style={[styles.tabCount, { backgroundColor: on ? Brand.lilac : theme.backgroundSelected }]}>
                        <ThemedText style={[styles.tabCountText, { color: on ? Brand.onAccent : theme.text }]}>{counts[t.key]}</ThemedText>
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>

            {show('matches') || show('auctions') ? (
              <View style={styles.section}>
                <Head title="Live now" count={liveNow} />
                {show('matches') ? liveMatches.map((m) => <MatchCard key={m.code} m={m} />) : null}
                {show('auctions') ? liveAucs.map((c) => <LiveCard key={c.code} c={c} block={blocks[c.code]} />) : null}
                {!liveNow ? (
                  searching ? (
                    <ThemedText type="small" themeColor="textSecondary">{`Nothing live matches “${q.trim()}”.`}</ThemedText>
                  ) : tab === 'auctions' ? (
                    <ThemedText type="small" themeColor="textSecondary">
                      No auction is live right now.
                    </ThemedText>
                  ) : (
                    <Notice title="Nothing live right now" body="Pull down to check again, or score your own match and share it live." actionLabel="Score a match" onRetry={() => setPicking(true)} />
                  )
                ) : null}
              </View>
            ) : null}

            {show('tournaments') ? (
              <View style={styles.section}>
                <Head title="Tournaments" count={runningTours.length} />
                {runningTours.length ? (
                  runningTours.map((t) => <TournamentCard key={t.code} t={t} />)
                ) : (
                  <ThemedText type="small" themeColor="textSecondary">
                    {searching ? 'No running tournament matches your search.' : 'No tournament is running right now.'}
                  </ThemedText>
                )}
              </View>
            ) : null}

            {show('auctions') ? (
              <View style={styles.section}>
                <Head
                  title="Auctions coming up"
                  count={soonAucs.length}
                  right={
                    <Pressable onPress={() => router.push('/auctions')} accessibilityRole="link" hitSlop={8}>
                      <ThemedText type="smallBold" style={{ color: theme.text, textDecorationLine: 'underline' }}>
                        All auctions
                      </ThemedText>
                    </Pressable>
                  }
                />
                {soonAucs.length ? (
                  soonAucs.slice(0, tab === 'auctions' ? 50 : 4).map((c) => <SoonCard key={c.code} c={c} now={now} />)
                ) : (
                  <ThemedText type="small" themeColor="textSecondary">
                    {searching ? 'No upcoming auction matches your search.' : 'No auction is set for later yet.'}
                  </ThemedText>
                )}
              </View>
            ) : null}

            <Fold title={`Finished · ${finishedCount}`} sub={searching ? 'Matching your search' : 'Results of the last week, finished tournaments and auctions'} open={openDone} onToggle={() => setShowDone(!showDone)} />
            {openDone ? (
              <View style={styles.section}>
                {show('matches') && results.length ? (
                  <>
                    <ThemedText type="small" themeColor="textSecondary" style={styles.sub}>
                      MATCH RESULTS
                    </ThemedText>
                    {results.map((m) => (
                      <MatchCard key={m.code} m={m} />
                    ))}
                  </>
                ) : null}
                {show('tournaments') && doneTours.length ? (
                  <>
                    <ThemedText type="small" themeColor="textSecondary" style={styles.sub}>
                      FINISHED TOURNAMENTS
                    </ThemedText>
                    {doneTours.map((t) => (
                      <TournamentCard key={t.code} t={t} />
                    ))}
                  </>
                ) : null}
                {show('auctions') && doneAucs.length ? (
                  <>
                    <ThemedText type="small" themeColor="textSecondary" style={styles.sub}>
                      FINISHED AUCTIONS
                    </ThemedText>
                    {doneAucs.slice(0, 20).map((c) => (
                      <SoonCard key={c.code} c={c} now={now} />
                    ))}
                  </>
                ) : null}
                {!finishedCount ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    {searching ? 'Nothing finished matches.' : 'Nothing finished this week.'}
                  </ThemedText>
                ) : null}
              </View>
            ) : null}
          </>
        ) : null}
      </Screen>
      {/* Floats bottom right, as Host a game does on Games; the safe area view clears the home indicator. */}
      <SafeAreaView edges={['bottom']} pointerEvents="box-none" style={styles.fabLayer}>
        <Pressable
          onPress={() => {
            haptic.tap();
            setPicking(true);
          }}
          accessibilityRole="button"
          accessibilityLabel="Score a match live"
          style={({ pressed }) => [styles.fab, { backgroundColor: theme.accent }, pressed && styles.fabPressed]}>
          <Icon name="live" size={20} color={Brand.onAccent} />
          <ThemedText style={styles.fabText}>Score a match</ThemedText>
        </Pressable>
      </SafeAreaView>
      <ScoreSheet open={picking} onClose={() => setPicking(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  page: { flex: 1 },
  fabLayer: { position: 'absolute', right: 0, bottom: 0, left: 0, alignItems: 'flex-end', paddingRight: Spacing.three },
  fab: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: Radius.pill, paddingVertical: 14, paddingHorizontal: 20, marginBottom: Spacing.three, boxShadow: '0 6px 18px rgba(0,0,0,0.25)' },
  fabPressed: { opacity: 0.9, transform: [{ scale: 0.97 }] },
  fabText: { color: Brand.onAccent, fontWeight: 800, fontSize: 16 },
  pressed: { opacity: 0.75 },
  section: { gap: Spacing.two },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing.two, marginTop: Spacing.one },
  h: { fontSize: 18, lineHeight: 24, fontWeight: 800 },
  headCount: { fontWeight: 700 },
  sub: { fontSize: 11, lineHeight: 14, fontWeight: 800, letterSpacing: 1, marginTop: Spacing.one },
  search: { borderWidth: 1, borderRadius: 999, paddingHorizontal: Spacing.three, paddingVertical: 12, fontSize: 16 },

  tabsBleed: { marginHorizontal: -Spacing.three, flexGrow: 0 },
  tabs: { gap: Spacing.two, paddingHorizontal: Spacing.three },
  tab: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: Radius.pill, borderWidth: 1, paddingHorizontal: 14, minHeight: 38 },
  tabCount: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' },
  tabCountText: { fontSize: 11, lineHeight: 14, fontWeight: 800 },

  card: { flexDirection: 'row', gap: Spacing.three, borderRadius: Radius.card, borderWidth: StyleSheet.hairlineWidth, padding: Spacing.three },
  liveBorder: { borderWidth: 1.5 },
  cardIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  kickRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginBottom: 2 },
  kicker: { flex: 1, fontSize: 11, lineHeight: 14, fontWeight: 800, letterSpacing: 0.8 },
  team: { fontSize: 16, lineHeight: 21, fontWeight: 800 },
  line: { marginTop: 4, fontWeight: 600 },
  livePill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#D64545', borderRadius: Radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#FFFFFF' },
  livePillText: { color: '#FFFFFF', fontSize: 11, lineHeight: 15, fontWeight: 800 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginVertical: 4 },
  bar: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  count: { fontSize: 12 },

  drop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, borderWidth: 1, borderRadius: 18, padding: Spacing.three, minHeight: 56, marginTop: Spacing.two },
  dropIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  chev: { fontSize: 24, lineHeight: 28 },
});
