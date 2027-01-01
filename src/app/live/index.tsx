import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState, useEffect } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { freshenPaused, LiveCard, readBlocks, SoonCard, type OnBlock } from '@/components/auction-cards';
import { ViewsLine } from '@/components/views-line';
import { Icon, sportIconName } from '@/components/icons';
import { Loading, Notice } from '@/components/notice';
import { ScoreSheet } from '@/components/score-sheet';
import { useRecentSearches } from '@/lib/recentSearches';
import { RecentChips } from '@/components/recent-chips';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Brand, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';
import { longPaused, PAUSE_GRACE_MS, splitDemos } from '@/lib/auctionDemo';
import { haptic } from '@/lib/haptics';
import { fetchLastUpdates, fetchLiveBrowse, LIVE_POLL_MS, QUIET_MATCH_MS, stampText, type LiveBrowse, type LiveMatch } from '@/lib/live';
import { useNow } from '@/components/game-parts';
import type { IconName } from '@/components/icons';
import { nextMatchLine, type BrowseTournament } from '@/lib/tournament';
import { readAuctionBrowse, type BrowseAuction } from '@/shared/auction/browse';
import { dayLabel, timeLabel } from '@/shared/tournament/format';

const cap = (s: string | null | undefined) => (s ? s.replace(/[_-]/g, ' ')[0].toUpperCase() + s.replace(/[_-]/g, ' ').slice(1) : '');

/** Every match played: no match on, none left to play, nothing next. */
/**
 * Archived (the site owner, 22 Dec 2026: "Maybe add an Archived section for live", "Which havent had any updates in the
 * last 3 days"): a tournament with no match on and no change for this long, finished or not, sits in its own fold at the
 * bottom. Only how Live groups it: nothing about the tournament changes, and its page and link work as before.
 */
export const ARCHIVE_AFTER_MS = 3 * 24 * 60 * 60 * 1000;
export const tournamentArchived = (t: BrowseTournament, now: number) => {
  const last = t.updated ?? t.created;
  return now > 0 && t.live.length === 0 && last != null && now - last > ARCHIVE_AFTER_MS;
};
export const tournamentDone = (t: BrowseTournament) => t.live.length === 0 && (t.finished === true || (t.total > 0 && t.played >= t.total && !t.next));

const PAUSED_PILL = '#C98A1B';

const LivePill = ({ word = 'LIVE', color }: { word?: string; color?: string }) => (
  <View style={[styles.livePill, color ? { backgroundColor: color } : null]}>
    <View style={styles.liveDot} />
    <ThemedText style={styles.livePillText}>{word}</ThemedText>
  </View>
);

function Stamp({ text, live }: { text: string | null | undefined; live?: boolean }) {
  const theme = useTheme();
  if (!text) return null;
  return (
    <View style={styles.stampRow}>
      <Icon name="clock" size={12} color={live ? theme.link : theme.textSecondary} />
      <ThemedText themeColor="textSecondary" style={styles.stamp} numberOfLines={1}>
        {text}
      </ThemedText>
    </View>
  );
}

/** paused: live but quiet for QUIET_MATCH_MS (shown amber, not LIVE). stamp: 'Created ... · updated ...'. */
/** views: its unique views under the stamp (only on the live lists, to keep the reads few). */
export function MatchCard({ m, paused, stamp, views }: { m: LiveMatch; paused?: boolean; stamp?: string | null; views?: boolean }) {
  const theme = useTheme();
  const live = m.status === 'live' && !paused;
  const sport = m.tool === 'cricket' ? 'cricket' : (m.sport ?? 'other');
  const kicker = m.tournament?.name ?? (m.tool === 'board' && m.sport ? cap(m.sport) : 'Cricket');
  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        router.push({ pathname: '/live/[code]', params: m.tournament ? { code: m.code, t: m.tournament.code } : { code: m.code } });
      }}
      accessibilityRole="button"
      accessibilityLabel={`${live ? 'Live. ' : paused ? 'Paused. ' : ''}${m.teamA} vs ${m.teamB}${m.line ? `. ${m.line}` : ''}${stamp ? `. ${stamp}` : ''}`}
      style={({ pressed }) => [styles.card, { backgroundColor: theme.backgroundElement, borderColor: live ? theme.accent : theme.border }, live && styles.liveBorder, pressed && styles.pressed]}>
      <View style={[styles.cardIcon, { backgroundColor: live ? theme.primary : theme.backgroundSelected }]}>
        <Icon name={sport === 'other' ? 'board' : sportIconName(sport)} size={22} color={live ? Brand.onPrimary : theme.text} />
      </View>
      <View style={styles.flex}>
        <View style={styles.kickRow}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.kicker} numberOfLines={1}>
            {kicker.toUpperCase()}
          </ThemedText>
          {live ? <LivePill /> : paused ? <LivePill word="PAUSED" color={PAUSED_PILL} /> : null}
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
        <Stamp text={stamp} live={live} />
        {views ? <ViewsLine kind="live" code={m.code} /> : null}
      </View>
    </Pressable>
  );
}

function TournamentCard({ t, stamp, views }: { t: BrowseTournament; stamp?: string | null; views?: boolean }) {
  const theme = useTheme();
  const done = tournamentDone(t);
  const next = nextMatchLine(t, t.next ? [t.next.day ? dayLabel(t.next.day) : null, t.next.time ? timeLabel(t.next.time) : null].filter(Boolean).join(' ') : '');
  const share = done ? 1 : t.total > 0 ? Math.min(1, t.played / t.total) : 0;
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
        <Stamp text={stamp} live={t.live.length > 0} />
        {views ? <ViewsLine kind="tournament" code={t.code} /> : null}
      </View>
    </Pressable>
  );
}

type Tab = 'all' | 'matches' | 'tournaments' | 'auctions';

/** How many kinds (matches, tournaments, auctions) a dropdown holds: with more than one, each gets its own heading. */
const kinds = (g: { matches?: unknown[]; tours?: unknown[]; aucs?: unknown[] }) => [g.matches, g.tours, g.aucs].filter((x) => x && x.length > 0).length;

/** One kind's cards in a dropdown, under a small heading when the dropdown mixes kinds. */
function Kind<T>({ label, items, heads, children }: { label: string; items: T[]; heads: number; children: (x: T) => React.ReactNode }) {
  if (!items.length) return null;
  return (
    <>
      {heads > 1 ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.sub}>
          {label}
        </ThemedText>
      ) : null}
      {items.map(children)}
    </>
  );
}

type Group = 'live' | 'paused' | 'soon' | 'done' | 'archived' | 'demo';

function Fold({ title, count, sub, icon, tint, open, onToggle }: { title: string; count: number; sub: string; icon: IconName; tint?: string; open: boolean; onToggle: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => {
        haptic.select();
        onToggle();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${count}. ${open ? 'Open' : 'Closed'}`}
      accessibilityState={{ expanded: open }}
      style={({ pressed }) => [styles.drop, { backgroundColor: theme.backgroundElement, borderColor: open && tint ? tint : theme.border }, pressed && styles.pressed]}>
      <View style={[styles.dropIcon, { backgroundColor: tint ?? theme.backgroundSelected }]}>
        <Icon name={icon} size={18} color={tint ? '#FFFFFF' : theme.text} />
      </View>
      <View style={styles.flex}>
        <View style={styles.dropTitleRow}>
          <ThemedText style={styles.dropTitle}>{title}</ThemedText>
          <View style={[styles.dropCount, { backgroundColor: count ? (tint ?? theme.backgroundSelected) : theme.backgroundSelected }]}>
            <ThemedText style={[styles.tabCountText, { color: count && tint ? '#FFFFFF' : theme.text }]}>{count}</ThemedText>
          </View>
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {sub}
        </ThemedText>
      </View>
      <ThemedText style={[styles.chev, { color: theme.textSecondary, transform: [{ rotate: open ? '90deg' : '0deg' }] }]}>›</ThemedText>
    </Pressable>
  );
}

/**
 * Live: everything happening on TapTurf, in four dropdowns. Live (open on
 * arrival): matches being scored, auctions running, tournaments with a
 * match on. Paused: paused auctions, and live matches with no score for
 * QUIET_MATCH_MS. Coming up: auctions not started, tournaments between
 * matches. Finished: the week's results, finished tournaments and auctions. Archived: tournaments with no match on and
 * no update for 3 days (ARCHIVE_AFTER_MS).
 * Tabs narrow it to matches, tournaments or auctions; search opens them all.
 * Every card says when it was created, and live ones when last updated.
 */
export default function LiveScreen() {
  const theme = useTheme();
  const [data, setData] = useState<LiveBrowse | null>(null);
  const [auctions, setAuctions] = useState<BrowseAuction[]>([]);
  const [blocks, setBlocks] = useState<Record<string, OnBlock>>({});
  const [lastUpdate, setLastUpdate] = useState<Record<string, number>>({});
  /** Server clock minus this phone's, from the list's own time. */
  const [skew, setSkew] = useState(0);
  const tick = useNow();
  const now = tick ? tick + skew : 0;
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [q, setQ] = useState('');
  // Recent searches on this screen, kept on this phone only: one is remembered once typing has stopped for 1.5 s.
  const { recent, remember, clear } = useRecentSearches('live');
  useEffect(() => {
    const t = q.trim();
    if (t.length < 2) return;
    const id = setTimeout(() => remember(t), 1500);
    return () => clearTimeout(id);
  }, [q, remember]);
  const { tab: asked } = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(asked === 'matches' || asked === 'tournaments' || asked === 'auctions' ? asked : 'all');
  const [picking, setPicking] = useState(false);
  const [open, setOpen] = useState<Record<Group, boolean>>({ live: true, paused: false, soon: false, done: false, archived: false, demo: false });
  const busy = useRef(false);

  const load = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    const [r, a] = await Promise.all([fetchLiveBrowse(), api<unknown>('/api/auction/browse')]);
    if (r.ok) {
      setSkew(r.body.at - Date.now());
      setLastUpdate(await fetchLastUpdates(r.body.live.map((m) => m.code)));
      setData(r.body);
      setError(null);
    } else {
      setError(r.error);
    }
    if (a.ok) {
      // An auction resumed a moment ago is checked against its own fresh state (components/auction-cards.tsx).
      const list = await freshenPaused(readAuctionBrowse(a.body)?.list ?? [], PAUSE_GRACE_MS);
      setAuctions(list);
      setBlocks(
        await readBlocks(
          splitDemos(list)
            .real.filter((c) => c.status === 'live' && !c.paused)
            .map((c) => c.code),
        ),
      );
    }
    busy.current = false;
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
  const show = (t: Tab) => tab === 'all' || tab === t;

  const quiet = (m: LiveMatch) => now > 0 && lastUpdate[m.code] != null && now - lastUpdate[m.code] >= QUIET_MATCH_MS;
  const matchesOn = show('matches') ? (data?.live ?? []).filter((m) => has([m.teamA, m.teamB, m.line, m.tournament?.name, m.sport])) : [];
  const results = show('matches') ? (data?.results ?? []).filter((m) => has([m.teamA, m.teamB, m.line, m.tournament?.name, m.sport])) : [];
  const shownTours = show('tournaments') ? (data?.tournaments ?? []).filter((t) => has([t.name, t.venue?.name, t.venue?.area])) : [];
  const tours = shownTours.filter((t) => !tournamentArchived(t, now));
  const archived = shownTours.filter((t) => tournamentArchived(t, now));
  const split = splitDemos(auctions);
  const aucs = show('auctions') ? split.real.filter((c) => has([c.name, c.host?.name])) : [];
  const demos = show('auctions') ? split.demos.filter((c) => has([c.name, c.host?.name])) : [];

  const g = {
    live: { matches: matchesOn.filter((m) => !quiet(m)), tours: tours.filter((t) => !tournamentDone(t) && t.live.length > 0), aucs: aucs.filter((c) => c.status === 'live' && !longPaused(c, now)) },
    paused: { matches: matchesOn.filter(quiet), aucs: aucs.filter((c) => longPaused(c, now)) },
    soon: { tours: tours.filter((t) => !tournamentDone(t) && t.live.length === 0), aucs: aucs.filter((c) => c.status === 'setup') },
    done: { matches: results, tours: tours.filter(tournamentDone), aucs: aucs.filter((c) => c.status === 'done') },
  };
  const n: Record<Group, number> = {
    live: g.live.matches.length + g.live.tours.length + g.live.aucs.length,
    paused: g.paused.matches.length + g.paused.aucs.length,
    soon: g.soon.tours.length + g.soon.aucs.length,
    done: g.done.matches.length + g.done.tours.length + g.done.aucs.length,
    archived: archived.length,
    demo: demos.length,
  };

  // Tab counts: what is live now under each.
  const allLive = (data?.live ?? []).filter((m) => !quiet(m)).length;
  const allTours = (data?.tournaments ?? []).filter((t) => !tournamentDone(t) && t.live.length > 0).length;
  const allAucs = split.real.filter((c) => c.status === 'live' && !longPaused(c, now)).length;
  const counts: Record<Tab, number> = { all: allLive + allTours + allAucs, matches: allLive, tournaments: allTours, auctions: allAucs };
  const TABS: { key: Tab; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'matches', label: 'Matches' },
    { key: 'tournaments', label: 'Tournaments' },
    { key: 'auctions', label: 'Auctions' },
  ];

  const isOpen = (k: Group) => open[k] || searching;
  const toggle = (k: Group) => setOpen((o) => ({ ...o, [k]: !o[k] }));
  const matchStamp = (m: LiveMatch, live: boolean) => stampText(Date.parse(m.startedAt), live ? lastUpdate[m.code] : null, now);
  const tourStamp = (t: BrowseTournament, live: boolean) => stampText(t.created, live ? t.updated : null, now);
  const aucStamp = (c: BrowseAuction, live: boolean) => stampText(c.created, live ? c.updated : null, now);
  const none = (text: string) => (
    <ThemedText type="small" themeColor="textSecondary">
      {searching ? `Nothing here matches “${q.trim()}”.` : text}
    </ThemedText>
  );

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  return (
    <View style={[styles.page, { backgroundColor: theme.background }]}>
      <Screen subtitle="Matches, tournaments and auctions on TapTurf: live, paused, coming up and finished." refreshing={refreshing} onRefresh={refresh}>
        {!data && !error ? <Loading /> : null}
        {error && !data ? <Notice title="Could not load live matches" body={error} onRetry={load} /> : null}
        {data ? (
          <>
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder="Search teams, auctions, places"
              placeholderTextColor={theme.textSecondary}
              returnKeyType="search"
              clearButtonMode="while-editing"
              accessibilityLabel="Search live matches, tournaments, auctions and results"
              style={[styles.search, { color: theme.text, backgroundColor: theme.backgroundElement, borderColor: theme.border }]}
            />
            {!q.trim() ? <RecentChips recent={recent} onPick={setQ} onClear={clear} /> : null}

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

            <Fold title="Active" count={n.live} sub="Being scored or run right now, or on a short break" icon="live" tint="#D64545" open={isOpen('live')} onToggle={() => toggle('live')} />
            {isOpen('live') ? (
              <View style={styles.section}>
                <Kind label="MATCHES" items={g.live.matches} heads={kinds(g.live)}>
                  {(m) => <MatchCard key={m.code} m={m} stamp={matchStamp(m, true)} views />}
                </Kind>
                <Kind label="TOURNAMENTS" items={g.live.tours} heads={kinds(g.live)}>
                  {(t) => <TournamentCard key={t.code} t={t} stamp={tourStamp(t, true)} views />}
                </Kind>
                <Kind label="AUCTIONS" items={g.live.aucs} heads={kinds(g.live)}>
                  {(c) => <LiveCard key={c.code} c={c} block={blocks[c.code]} stamp={aucStamp(c, true)} views />}
                </Kind>
                {!n.live ? (
                  searching || tab !== 'all' ? (
                    none('Nothing live here right now.')
                  ) : (
                    <Notice title="Nothing live right now" body="Pull down to check again, or score your own match and share it live." actionLabel="Score a match" onRetry={() => setPicking(true)} />
                  )
                ) : null}
              </View>
            ) : null}

            <Fold
              title="Paused"
              count={n.paused}
              sub="Auctions with no update for 15 min, matches with no score for 30 min"
              icon="hourglass"
              tint={PAUSED_PILL}
              open={isOpen('paused')}
              onToggle={() => toggle('paused')}
            />
            {isOpen('paused') ? (
              <View style={styles.section}>
                <Kind label="MATCHES" items={g.paused.matches} heads={kinds(g.paused)}>
                  {(m) => <MatchCard key={m.code} m={m} paused stamp={matchStamp(m, true)} views />}
                </Kind>
                <Kind label="AUCTIONS" items={g.paused.aucs} heads={kinds(g.paused)}>
                  {(c) => <LiveCard key={c.code} c={c} block={blocks[c.code]} stamp={aucStamp(c, true)} longPaused views />}
                </Kind>
                {!n.paused ? none('Nothing is paused.') : null}
              </View>
            ) : null}

            <Fold title="Coming up" count={n.soon} sub="Auctions not started yet, tournaments between matches" icon="calendar" open={isOpen('soon')} onToggle={() => toggle('soon')} />
            {isOpen('soon') ? (
              <View style={styles.section}>
                <Kind label="TOURNAMENTS" items={g.soon.tours} heads={kinds(g.soon)}>
                  {(t) => <TournamentCard key={t.code} t={t} stamp={tourStamp(t, false)} />}
                </Kind>
                <Kind label="AUCTIONS" items={g.soon.aucs.slice(0, tab === 'auctions' ? 50 : 8)} heads={kinds(g.soon)}>
                  {(c) => <SoonCard key={c.code} c={c} now={now} stamp={aucStamp(c, false)} />}
                </Kind>
                {!n.soon ? none('Nothing coming up yet.') : null}
                {show('auctions') ? (
                  <Pressable onPress={() => router.push('/auctions')} accessibilityRole="link" hitSlop={8} style={styles.moreLink}>
                    <ThemedText type="smallBold" style={{ color: theme.text, textDecorationLine: 'underline' }}>
                      All auctions
                    </ThemedText>
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            <Fold title="Finished" count={n.done} sub="Results of the last week, finished tournaments and auctions" icon="archive" open={isOpen('done')} onToggle={() => toggle('done')} />
            {isOpen('done') ? (
              <View style={styles.section}>
                {g.done.matches.length ? (
                  <>
                    <ThemedText type="small" themeColor="textSecondary" style={styles.sub}>
                      MATCH RESULTS
                    </ThemedText>
                    {g.done.matches.map((m) => (
                      <MatchCard key={m.code} m={m} stamp={matchStamp(m, false)} />
                    ))}
                  </>
                ) : null}
                {g.done.tours.length ? (
                  <>
                    <ThemedText type="small" themeColor="textSecondary" style={styles.sub}>
                      FINISHED TOURNAMENTS
                    </ThemedText>
                    {g.done.tours.map((t) => (
                      <TournamentCard key={t.code} t={t} stamp={tourStamp(t, false)} />
                    ))}
                  </>
                ) : null}
                {g.done.aucs.length ? (
                  <>
                    <ThemedText type="small" themeColor="textSecondary" style={styles.sub}>
                      FINISHED AUCTIONS
                    </ThemedText>
                    {g.done.aucs.slice(0, 20).map((c) => (
                      <SoonCard key={c.code} c={c} now={now} stamp={aucStamp(c, false)} />
                    ))}
                  </>
                ) : null}
                {!n.done ? none('Nothing finished this week.') : null}
              </View>
            ) : null}

            {n.archived ? (
              <>
                <Fold title="Archived" count={n.archived} sub="Tournaments with no update in the last 3 days" icon="archive" open={isOpen('archived')} onToggle={() => toggle('archived')} />
                {isOpen('archived') ? (
                  <View style={styles.section}>
                    {archived.map((t) => (
                      <TournamentCard key={t.code} t={t} stamp={tourStamp(t, true)} />
                    ))}
                  </View>
                ) : null}
              </>
            ) : null}

            {n.demo || (show('auctions') && !searching) ? (
              <>
                <Fold title="Demos and tests" count={n.demo} sub="Auctions that look like a try-out: named demo or test, very small, or an older copy" icon="tag" open={isOpen('demo')} onToggle={() => toggle('demo')} />
                {isOpen('demo') ? (
                  <View style={styles.section}>
                    {demos.slice(0, 40).map((c) => (
                      <SoonCard key={c.code} c={c} now={now} stamp={aucStamp(c, c.status === 'live')} />
                    ))}
                    {!n.demo ? none('No demo auctions right now.') : null}
                  </View>
                ) : null}
              </>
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
  kicker: { flex: 1, ...Type.label },
  team: { ...Type.cardTitle },
  line: { marginTop: 4, fontWeight: 600 },
  livePill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#B33535', borderRadius: Radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#FFFFFF' },
  livePillText: { color: '#FFFFFF', fontSize: 11, lineHeight: 15, fontWeight: 800 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginVertical: 4 },
  bar: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  count: { fontSize: 12 },

  drop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, borderWidth: 1, borderRadius: 18, padding: Spacing.three, minHeight: 56, marginTop: Spacing.two },
  dropIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  chev: { fontSize: 24, lineHeight: 28 },
  dropTitleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  dropTitle: { ...Type.cardTitle },
  dropCount: { minWidth: 22, height: 20, borderRadius: 10, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  stampRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 },
  stamp: { ...Type.caption, fontWeight: 500 },
  moreLink: { alignSelf: 'flex-start', paddingVertical: 4 },
});
