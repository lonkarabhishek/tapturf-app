import { router, Stack, useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import { useLiveCard } from '@/lib/liveCard';
import { feedLiveMatch } from '@/lib/widgets';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Alert, AppState, Pressable, Share, StyleSheet, View } from 'react-native';

import { AskButton } from '@/components/ask-panel';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { InningsCard, inningsLines, Row, type PlayerTap } from '@/components/cricket';
import { Drop } from '@/components/drop';
import { Icon } from '@/components/icons';
import { InfoRow } from '@/components/info-row';
import { OverCards } from '@/components/over-cards';
import { ScrollTabs, useTabScroll, type TabScroll } from '@/components/scroll-tabs';
import { Segmented } from '@/components/inputs';
import { openPlayer } from '@/components/player-stats-sheet';
import { useSquads, withSquads } from '@/lib/squadLinks';
import { ReportLink } from '@/components/report-link';
import { HighlightsWebLink } from '@/components/highlights-link';
import { ScoredBy } from '@/components/scored-by';
import { ViewsLine } from '@/components/views-line';

import { AwardCards, PointsTable, TournamentStrip, type AwardCard } from '@/components/tournament-parts';
import { fetchLiveBrowse } from '@/lib/live';
import { fetchTournament, validTournamentCode } from '@/lib/tournament';
import { fixtureTitle } from '@/shared/tournament/format';
import { resolve, type Resolution } from '@/shared/tournament/standings';
import type { Tournament } from '@/shared/tournament/types';
import { BoardHero, BoardTimeline, CricketHero, OverBars } from '@/components/live-board';
import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { deleteLive, ownedSecret } from '@/lib/liveSend';
import { fetchFollowed, isLiveBoard, validCode, type Followed } from '@/lib/follow';
import { deriveBoard } from '@/shared/board/index';
import type { Board, BoardView } from '@/shared/board/types';
import { derive, type AwardLine, type MatchView, type Match } from '@/shared/cricket/scoring';
import { kindLabel } from '@/shared/cricket/kind';
import { noteRecentLive } from '@/lib/recentLive';
import { countPageView } from '@/lib/siteCounts';
import { freshness, nextPoll } from '@/shared/live/follow';

/** The scoreboard sports the website makes a Mini for (its lib/minis/boardStory.ts BOARD_MINI_SPORTS). */
const BOARD_MINI_SPORTS: readonly string[] = ['football', 'padel', 'tennis', 'badminton', 'table-tennis', 'pickleball'];

/**
 * What the phone feels when a followed score moves: a six celebrates, a
 * wicket knocks, a four bumps, any other new score taps, and the result
 * buzzes once. Only for a newer answer about the same match; never for the
 * first read.
 */
function feelLive(before: Followed | null, next: Followed) {
  if (!before?.match || !next.match || next.rev <= before.rev) return;
  if (next.status === 'done' && before.status !== 'done') return haptic.success();
  const a = (before.match as { events?: unknown[]; id?: unknown }) ?? {};
  const b = (next.match as { events?: unknown[]; id?: unknown }) ?? {};
  if (!Array.isArray(a.events) || !Array.isArray(b.events) || a.id !== b.id || b.events.length <= a.events.length) return;
  const added = b.events.slice(a.events.length) as { type?: unknown; runs?: unknown; extra?: unknown; wicket?: unknown }[];
  if (isLiveBoard(next.match)) return haptic.bump();
  const balls = added.filter((e) => e?.type === 'ball');
  if (!balls.length) return;
  if (balls.some((e) => !!e.wicket)) return haptic.wicket();
  const bat = (e: (typeof balls)[number]) => (e.extra === 'none' || e.extra === 'noBall' ? Number(e.runs) || 0 : 0);
  if (balls.some((e) => bat(e) >= 6)) return haptic.celebrate();
  if (balls.some((e) => bat(e) === 4)) return haptic.bump();
  haptic.tap();
}

type MatchTournament = { t: Tournament; res: Resolution; title: string | null; teams: number[] };

/**
 * The tournament a live score belongs to. A live score does not say, so: the tournament passed in (?t=, from the
 * tournament page or the Live list), else the Live list's own note for this code (it covers the last week). Then the
 * tournament is read and its fixture for this code found. Read-only; null when there is none or a read fails.
 */
function useMatchTournament(code: string | null, given?: string): MatchTournament | null {
  const [got, setGot] = useState<MatchTournament | null>(null);
  useEffect(() => {
    if (!code) return;
    let on = true;
    void (async () => {
      let tcode = given && validTournamentCode(given) ? given : null;
      if (!tcode) {
        const b = await fetchLiveBrowse();
        if (b.ok) tcode = [...b.body.live, ...b.body.results].find((m) => m.code === code)?.tournament?.code ?? null;
      }
      if (!tcode || !validTournamentCode(tcode)) return;
      const r = await fetchTournament(tcode);
      if (!r.ok || !on) return;
      try {
        const res = resolve(r.body.tournament, r.body.live);
        const fx = res.fixtures.find((x) => x.fixture.live === code) ?? null;
        const title = fx ? fixtureTitle(fx.fixture, r.body.tournament.fixtures, r.body.tournament.settings.playoffs) : null;
        const teams = fx ? [fx.home, fx.away].filter((x): x is number => x != null) : [];
        setGot({ t: r.body.tournament, res, title, teams });
      } catch {
        // A tournament this app cannot read: the score shows without it.
      }
    })();
    return () => {
      on = false;
    };
  }, [code, given]);
  return got;
}

/**
 * A match's awards as cards: player of the match first, then top scorer and best bowler. While it is being played each
 * says "Leading" (the site owner, 22 Dec 2026: "if match is live, awards should show as leading awardee like that", as a
 * tournament's do before its end); once it is finished they are the match's.
 */
function matchAwardCards(v: MatchView): AwardCard[] {
  const leading = v.status !== 'done';
  const card = (key: string, title: string, a: AwardLine | null): AwardCard | null => {
    if (!a) return null;
    const team = v.teams[a.side]?.name ?? null;
    const figures = (a.text.startsWith(a.name) ? a.text.slice(a.name.length) : a.text).replace(/^[\s,·:-]+/, '').trim();
    return { key, title, name: a.name, sub: [team, figures].filter(Boolean).join(' · ') || null, tag: a.tag?.u ?? null, label: leading ? 'Leading' : null };
  };
  return [card('potm', 'Player of the match', v.awards.potm), card('top', 'Top scorer', v.awards.topScorer), card('bowl', 'Best bowler', v.awards.bestBowler)].filter((c): c is AwardCard => !!c);
}

type MatchTab = 'live' | 'scorecard' | 'overs' | 'info' | 'squads' | 'table';

/** "Tue 22 Dec, 7:30 pm" in India time. */
const startedWords = (ms: number) => new Date(ms).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });

/**
 * A cricket match in tabs (the site owner, 22 Dec 2026: "make the live match, and tournament pages like this ... with
 * our design language? Everything should be crystal clear. Also, add tabs like ball by ball okay and in that show it
 * over wise"). The score stays in the top bar on every tab. Live: the score card, what was just bowled and the quick
 * links. Scorecard: each innings' batting and bowling, with a switch. Ball by ball: every over as a card, newest first.
 * Info: the match's details. Squads: both teams. Table: the tournament's, when it is a tournament's match. Every
 * player's name opens the player.
 */
function CricketView({
  v,
  code,
  tour,
  table,
  strip,
  createdAt,
  fresh,
  about,
  ask,
  end,
  home,
  scroll,
  mini,
}: {
  v: MatchView;
  code: string;
  tour: MatchTournament | null;
  table?: ReactNode;
  strip?: ReactNode;
  createdAt: number | null;
  fresh?: ReactNode;
  /** Who scored it and the share button: on Info while live, on Summary once finished. */
  about?: ReactNode;
  /** Ask TapTurf about the match. */
  ask?: ReactNode;
  /** Report and, for the phone that started it, delete. */
  end?: ReactNode;
  /** The way into the app when the page was opened from a link. */
  home?: ReactNode;
  /** The page's scroll (useTabScroll): a tab tapped keeps the page where it is. */
  scroll: TabScroll;
  /** Make a Mini on tapturf.in, under the score of a finished match. */
  mini?: ReactNode;
}) {
  const theme = useTheme();
  const [tab, setTab] = useState<MatchTab>('live');
  const played = v.innings.filter((i) => i.legalBalls > 0 || i.batters.length > 0);
  const [pick, setPick] = useState<number | null>(null);
  // At the innings break the current innings has nothing yet: show the one just played until the next one starts.
  const shown = played.find((i) => i.index === pick) ?? (played.includes(v.current) ? v.current : played[played.length - 1]) ?? v.current;
  const matchName = tour?.title ?? `${v.teams.a.name} v ${v.teams.b.name}`;
  // A player's lines from the whole match (both innings), for anyone not on TapTurf.
  const tap: PlayerTap = (p) => openPlayer({ tag: p.tag, name: p.name, team: null, lines: v.innings.flatMap((i) => inningsLines(i, p.id)), match: matchName });
  const done = v.status === 'done';
  // A finished match has no Info tab: its details are on Summary, under the awards (the site owner, 22 Dec 2026: "This
  // info can go under summary of the match if its finished", "Remove Info tab", "Below awards section").
  const tabs: { key: MatchTab; label: string }[] = [
    { key: 'live', label: done ? 'Summary' : 'Live' },
    { key: 'scorecard', label: 'Scorecard' },
    { key: 'overs', label: 'Ball by ball' },
    ...(done ? [] : [{ key: 'info' as const, label: 'Info' }]),
    { key: 'squads', label: 'Squads' },
    ...(table ? [{ key: 'table' as const, label: 'Points table' }] : []),
  ];
  // Info open when the match finished: Summary, which has its details now.
  const open: MatchTab = tabs.some((x) => x.key === tab) ? tab : 'live';
  useEffect(() => scroll.bring(), [open, scroll]);
  const inningsSwitch =
    played.length > 1 ? (
      <Segmented
        options={played.map((i) => ({ value: String(i.index), label: `${i.battingName.length > 14 ? `${i.battingName.slice(0, 13)}…` : i.battingName} ${i.score}` }))}
        value={String(shown.index)}
        onChange={(x) => {
          haptic.select();
          setPick(Number(x));
        }}
      />
    ) : null;
  const chip = (label: string, to: MatchTab) => (
    <Pressable
      key={to}
      onPress={() => {
        haptic.select();
        setTab(to);
      }}
      accessibilityRole="button"
      style={({ pressed }) => [styles.quick, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && styles.pressed]}>
      <ThemedText type="smallBold">{label}</ThemedText>
    </Pressable>
  );
  const team = (side: 'a' | 'b') => v.teams[side];
  const details = (
    <Card>
      <ThemedText type="smallBold">Match details</ThemedText>
      <InfoRow k="Teams" v={`${team('a').name} vs ${team('b').name}`} />
      {tour ? <InfoRow k="Tournament" v={tour.t.name} onPress={() => router.push({ pathname: '/tournament/[code]', params: { code: tour.t.code } })} /> : v.setup.title ? <InfoRow k="Series" v={v.setup.title} /> : null}
      {tour?.title ? <InfoRow k="Match" v={tour.title} /> : null}
      {v.setup.kind ? <InfoRow k="Match type" v={kindLabel(v.setup.kind)} /> : null}
      <InfoRow k="Overs" v={`${v.setup.overs} per innings`} />
      <InfoRow k="Players" v={`${v.setup.playersPerSide} per team`} />
      <InfoRow k="Batted first" v={team(v.setup.battingFirst).name} />
      {createdAt ? <InfoRow k="Started" v={startedWords(createdAt)} /> : null}
      {/* The venue always (his ask, 22 Dec 2026: "Match details and tournament details should also show venue"): the scorer's own,
          else the tournament's turf, which opens its page. */}
      {v.setup.venue ? (
        <InfoRow k="Venue" v={v.setup.venue} />
      ) : tour?.t.settings.venue ? (
        <InfoRow
          k="Venue"
          v={`${tour.t.settings.venue.name}${tour.t.settings.venue.area ? `, ${tour.t.settings.venue.area}` : ''}`}
          onPress={tour.t.settings.venue.id ? () => router.push({ pathname: '/turf/[id]', params: { id: tour.t.settings.venue!.slug || tour.t.settings.venue!.id } }) : undefined}
        />
      ) : (
        <InfoRow k="Venue" v="Not given" />
      )}
      <InfoRow k="Status" v={done ? (v.result?.text ?? 'Finished') : 'Live'} />
      <InfoRow k="Match ID" v={code} />
    </Card>
  );
  const awards = matchAwardCards(v);
  return (
    <>
      <ScrollTabs tabs={tabs} tab={open} setTab={setTab} rowRef={scroll.rowRef} />
      <View style={[styles.body, { minHeight: scroll.minHeight }]}>
        {open === 'live' ? (
          <>
            {fresh}
            <CricketHero v={v} />
            {done ? mini : null}
            {/* The last 8 balls are gone (the site owner, 22 Dec 2026: "the latest 8 balls can be removed not needed"): the
              score card has this over, and Ball by ball has every over. */}
            {awards.length ? <AwardCards cards={awards} heading="Match awards" /> : null}
            {done ? details : null}
            <View style={styles.quickRow}>
              {chip('Scorecard', 'scorecard')}
              {chip('Ball by ball', 'overs')}
              {table ? chip('Points table', 'table') : chip('Squads', 'squads')}
            </View>
            {strip}
            {done ? about : null}
            {ask}
            {done ? end : null}
            {home}
          </>
        ) : open === 'scorecard' ? (
          <>
            {inningsSwitch}
            <Card>
              <InningsCard inn={shown} onPlayer={tap} plain />
            </Card>
            {shown.byOver.length ? (
              <Drop title="Runs per over" summary={`${shown.battingName} · ${shown.byOver.length} ${shown.byOver.length === 1 ? 'over' : 'overs'}`}>
                <OverBars inn={shown} />
              </Drop>
            ) : null}
          </>
        ) : open === 'overs' ? (
          <>
            {inningsSwitch}
            <ThemedText type="small" themeColor="textSecondary">
              {`${shown.battingName} batting · newest over first`}
            </ThemedText>
            <OverCards inn={shown} />
          </>
        ) : open === 'info' ? (
          <>
            {details}
            {about}
            {end}
          </>
        ) : open === 'squads' ? (
          <View style={styles.squads}>
            {(['a', 'b'] as const).map((side) => (
              <Card key={side}>
                <ThemedText type="smallBold">{team(side).name}</ThemedText>
                {team(side).players.length ? (
                  team(side).players.map((pl) => (
                    <Pressable
                      key={pl.id}
                      onPress={() => tap({ id: pl.id, name: pl.name, tag: pl.tag?.u ?? null, side: 'bat' })}
                      accessibilityRole="button"
                      accessibilityLabel={`${pl.name}. Open the player`}
                      style={({ pressed }) => [styles.player, { borderTopColor: theme.border }, pressed && styles.pressed]}>
                      <ThemedText style={pl.tag ? { color: theme.link, fontWeight: '700' } : null} numberOfLines={1}>
                        {pl.name}
                      </ThemedText>
                      <ThemedText themeColor="textSecondary">›</ThemedText>
                    </Pressable>
                  ))
                ) : (
                  <ThemedText type="small" themeColor="textSecondary">
                    No players named.
                  </ThemedText>
                )}
              </Card>
            ))}
          </View>
        ) : (
          table
        )}
      </View>
    </>
  );
}

function BoardViewCard({ v, table, strip }: { v: BoardView; table?: ReactNode; strip?: ReactNode }) {
  return (
    <>
      <BoardHero v={v} />
      {strip}
      {v.sets.length > 1 || (v.sets.length === 1 && v.sets[0].winner) ? (
        <Card>
          <ThemedText type="smallBold">Sets</ThemedText>
          {v.sets.map((s, i) => (
            <Row key={i} cells={[`${s.matchTiebreak ? 'Match tiebreak' : `Set ${i + 1}`}`, `${s.a}-${s.b}${s.tiebreak ? ` (${s.tiebreak.a}-${s.tiebreak.b})` : ''}`]} />
          ))}
        </Card>
      ) : null}
      {v.players.length ? (
        <Card>
          {v.players.map((p, i) => (
            <Row key={i} cells={[p.name, p.text]} />
          ))}
        </Card>
      ) : null}
      {v.stats.length ? (
        <Card>
          <Row cells={['', v.teams.a.name, v.teams.b.name]} dim />
          {v.stats.map((s) => (
            <Row key={s.label} cells={[s.label, s.a, s.b]} />
          ))}
        </Card>
      ) : null}
      <BoardTimeline lines={v.timeline} />
      {table}
    </>
  );
}

export default function FollowScreen() {
  const theme = useTheme();
  const navigation = useNavigation();
  const { code, t: tParam } = useLocalSearchParams<{ code: string; t?: string }>();
  const tour = useMatchTournament(validCode(code) ? code : null, tParam);
  const squads = useSquads(tour?.t.code ?? null);
  const [data, setData] = useState<Followed | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const scroll = useTabScroll();

  const ok = validCode(code);
  // This phone started it: the organiser can delete it from here.
  const [secret, setSecret] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!ok) return;
    let live = true;
    ownedSecret(code).then((s) => live && setSecret(s));
    return () => {
      live = false;
    };
  }, [ok, code]);

  const askDelete = () => {
    if (!secret) return;
    Alert.alert('Delete this live score?', 'The score is removed from TapTurf and anyone following the link sees it has ended. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setDeleting(true);
          const r = await deleteLive(code, secret);
          setDeleting(false);
          if (r !== 'ok') {
            Alert.alert('Could not delete', r);
            return;
          }
          setSecret(null);
          if (router.canGoBack()) router.back();
          else apply(await fetchFollowed(code));
        },
      },
    ]);
  };

  const [polls, setPolls] = useState(0);
  const apply = useCallback((r: Awaited<ReturnType<typeof fetchFollowed>>) => {
    if (r.ok) {
      setData((before) => {
        feelLive(before, r.value);
        return r.value;
      });
      setError(null);
    } else setError(r.error);
    setPolls((n) => n + 1);
  }, []);

  // Keep the score moving by itself, by the website's follower rules (shared/live/follow.ts nextPoll), only while this
  // screen is open and the app is in front.
  const [focused, setFocused] = useState(true);
  const [active, setActive] = useState(AppState.currentState === 'active');
  const [openedAt] = useState(() => Date.now());
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => setActive(st === 'active'));
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!ok || !focused || !active || !data) return;
    const now = Date.now();
    const wait = nextPoll(data.status, data.updatedAt ? now - data.updatedAt : null, now - openedAt);
    if (wait === null || wait === 'stop') return;
    let live = true;
    const t = setTimeout(() => void fetchFollowed(code).then((r) => live && apply(r)), wait);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [ok, focused, active, data, code, apply, openedAt, polls]);

  useEffect(() => {
    if (!ok) return;
    let live = true;
    fetchFollowed(code).then((r) => live && apply(r));
    return () => {
      live = false;
    };
  }, [ok, code, apply]);

  const refresh = async () => {
    if (!ok) return;
    setRefreshing(true);
    apply(await fetchFollowed(code));
    setRefreshing(false);
  };

  const view = useMemo(() => {
    if (!data?.match) return null;
    try {
      // A tournament's match: its players linked through the tournament's auction too (src/lib/squadLinks.ts).
      if (isLiveBoard(data.match)) return { board: deriveBoard(data.match as Board) };
      const v = derive(withSquads(data.match as Match, squads));
      // A match of a tournament that says its type of cricket shows that type (the match itself may not carry it).
      const tk = tour?.t.settings.kind;
      return { cricket: tk && !v.setup.kind ? { ...v, setup: { ...v.setup, kind: tk } } : v };
    } catch {
      return null;
    }
  }, [data, squads, tour]);

  // The lock-screen live card (src/lib/liveCard.ts): the score line, while the match is live.
  const cardState = useMemo(() => {
    const line = view?.cricket?.headline ?? view?.board?.headline ?? null;
    if (!line) return null;
    const names = view?.cricket ? `${view.cricket.teams.a.name} v ${view.cricket.teams.b.name}` : view?.board ? `${view.board.teams.a.name} v ${view.board.teams.b.name}` : '';
    return { title: line, subtitle: tour ? `${names} · ${tour.t.name}` : names };
  }, [view, tour]);
  useLiveCard(ok ? `live:${code}` : null, cardState, data?.status === 'live', `/live/${code}`);
  // A view, counted as the website counts one (src/lib/siteCounts.ts).
  useEffect(() => {
    if (ok) countPageView('live', code);
  }, [ok, code]);
  // Home's "last live" card (src/lib/recentLive.ts).
  const recentTitle = view?.cricket ? `${view.cricket.teams.a.name} v ${view.cricket.teams.b.name}` : view?.board ? `${view.board.teams.a.name} v ${view.board.teams.b.name}` : '';
  const recentSub = (view?.cricket?.headline ?? view?.board?.headline ?? (data?.status === 'done' ? 'Finished' : 'Live score')) || '';
  useEffect(() => {
    if (ok && recentTitle) noteRecentLive({ kind: 'live', code, title: recentTitle, sub: recentSub });
  }, [ok, code, recentTitle, recentSub]);
  // The Live score widget (src/lib/widgets.ts): the match last followed, with the line, the overs or the chase, and the last balls.
  useEffect(() => {
    if (!ok || !cardState || !view) return;
    const c = view.cricket;
    const cur = c?.current;
    const balls = c ? c.innings.flatMap((i) => i.byOver.flatMap((o) => o.balls.map((b) => b.chip))).slice(-6) : [];
    const detail = c ? (c.chase && c.status === 'live' ? c.chase.text : cur ? `${cur.battingName} ${cur.score} (${cur.overs} ov)` : '') : '';
    feedLiveMatch({ code, title: cardState.subtitle || 'Live score', line: cardState.title, detail, balls, live: data?.status === 'live' });
  }, [ok, code, cardState, view, data?.status]);

  const fresh = data && data.updatedAt !== null && (data.status === 'live' || data.status === 'done') ? freshness(data.status, Math.max(0, data.fetchedAt - data.updatedAt)) : null;

  const link = `https://www.tapturf.in/live/${code}`;
  const tourStrip = tour ? <TournamentStrip code={tour.t.code} name={tour.t.name} match={tour.title} /> : null;
  const tourTable =
    tour && tour.res.table.length ? (
      <PointsTable res={tour.res} t={tour.t} mark={tour.teams} title={`${tour.t.name} · table`} onMore={() => router.push({ pathname: '/tournament/[code]', params: { code: tour.t.code } })} />
    ) : null;

  const freshLine = fresh ? (
    <ThemedText type="small" style={{ color: fresh.tone === 'live' ? theme.link : theme.textSecondary }}>
      {fresh.text}
      {data?.status === 'live' ? `${fresh.text.endsWith('.') ? '' : '.'} Updates by itself.` : ''}
    </ThemedText>
  ) : null;
  const shareIt = () => void Share.share({ message: link }).catch(() => {});
  const goHome = !navigation.canGoBack() ? (
    // Opened from a link with nothing behind it: a way into the rest of the app.
    <View style={styles.row}>
      <Button label="Open TapTurf home" variant="secondary" onPress={() => router.replace('/')} />
    </View>
  ) : null;
  const owner =
    ok && secret && data && data.status !== 'stopped' && data.status !== 'expired' ? (
      <View style={styles.owner}>
        <ThemedText type="small" themeColor="textSecondary">
          You started this live score on this phone.
        </ThemedText>
        <View style={styles.row}>
          <Button label="Delete live score" variant="danger" loading={deleting} onPress={askDelete} />
        </View>
      </View>
    ) : null;
  const c = view?.cricket ?? null;
  // The score in the top bar, on every tab: "Titans 98/3 (12.4)", a red dot while live.
  const pill = c
    ? c.result
      ? c.result.kind === 'tie'
        ? 'Match tied'
        : c.result.kind === 'noResult'
          ? 'No result'
          : `${c.result.winnerName} won by ${c.result.margin} ${c.result.kind === 'runs' ? (c.result.margin === 1 ? 'run' : 'runs') : c.result.margin === 1 ? 'wkt' : 'wkts'}`
      : (() => {
          const inn = c.inningsBreak ? (c.innings.filter((i) => i.legalBalls > 0).at(-1) ?? c.current) : c.current;
          return `${inn.battingName} ${inn.score} (${inn.overs} ov)${c.inningsBreak ? ' · break' : ''}`;
        })()
    : null;
  const createdAt = data?.match && typeof (data.match as { createdAt?: unknown }).createdAt === 'number' ? ((data.match as { createdAt: number }).createdAt as number) : null;

  return (
    <Screen refreshing={refreshing} onRefresh={refresh} scrollRef={scroll.scrollRef} onScrollY={scroll.onScrollY}>
      <Stack.Screen
        options={{
          title: data?.status === 'done' ? 'Result' : 'Live score',
          headerTitle: pill
            ? () => (
                <View style={[styles.pill, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]} accessible accessibilityLabel={`${pill}${data?.status === 'live' ? ', live' : ''}`}>
                  {data?.status === 'live' ? <View style={[styles.liveDot, { backgroundColor: theme.danger }]} /> : null}
                  <ThemedText type="smallBold" numberOfLines={1} style={styles.pillText}>
                    {pill}
                  </ThemedText>
                </View>
              )
            : undefined,
          headerRight: ok
            ? () => (
                <Pressable onPress={shareIt} accessibilityRole="button" accessibilityLabel="Share this live score" hitSlop={12} style={styles.headBtn}>
                  <Icon name="share" size={20} color={theme.link} />
                </Pressable>
              )
            : undefined,
        }}
      />
      {!ok ? <Notice title="This is not a live link" /> : null}
      {ok && !data && !error ? <Loading kind="stage" /> : null}
      {error && !data ? <Notice title="Could not load the score" body={error} onRetry={refresh} /> : null}
      {data?.status === 'waiting' ? <Notice title="Waiting for the first ball" body="The scorer has not sent a score yet. Pull down to check again." /> : null}
      {data && (data.status === 'stopped' || data.status === 'expired') ? <Notice title="This live score has ended" body="The scorer turned the link off or deleted it." /> : null}
      {c ? (
        <CricketView
          v={c}
          code={code}
          tour={tour}
          table={tourTable}
          strip={tourStrip}
          createdAt={createdAt}
          fresh={freshLine}
          scroll={scroll}
          ask={<AskButton title="Ask about this match" ctx={{ live: code }} />}
          mini={<HighlightsWebLink kind="match" code={code} />}
          home={goHome}
          about={
            <>
              <ScoredBy code={code} />
              <ViewsLine kind="live" code={code} />
              <View style={styles.row}>
                <Button label="Share link" variant="secondary" onPress={shareIt} />
              </View>
            </>
          }
          end={
            <>
              {data?.match ? <ReportLink what="live score" url={`https://www.tapturf.in/live/${code}`} /> : null}
              {owner}
            </>
          }
        />
      ) : null}
      {view?.board ? (
        <>
          {freshLine}
          {ok ? <ScoredBy code={code} /> : null}
          {ok ? <ViewsLine kind="live" code={code} /> : null}
          <BoardViewCard v={view.board} table={tourTable} strip={tourStrip} />
          {/* A finished scoreboard of a sport with a Mini (the site owner, 1 Jan 2027; the website's lib/minis/boardStory.ts
              BOARD_MINI_SPORTS): the same Make a Mini row as a cricket scorecard's, made in the app. */}
          {data?.status === 'done' && view.board.status === 'done' && BOARD_MINI_SPORTS.includes(view.board.sport) ? <HighlightsWebLink kind="match" code={code} /> : null}
          <AskButton title="Ask about this match" ctx={{ live: code }} />
          {data?.match ? <ReportLink what="live score" url={`https://www.tapturf.in/live/${code}`} /> : null}
          <View style={styles.row}>
            <Button label="Share link" variant="secondary" onPress={shareIt} />
          </View>
          {goHome}
          {owner}
        </>
      ) : null}
      {data?.match && !view ? <Notice title="This score could not be shown in the app" body="Open it on tapturf.in instead." /> : null}
      {data?.match && !view ? <ReportLink what="live score" url={`https://www.tapturf.in/live/${code}`} /> : null}
      {!view ? goHome : null}
      {!view ? owner : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: Spacing.one },
  score: { fontSize: 30, lineHeight: 38, fontWeight: 800 },
  scoreSmall: { fontSize: 18, lineHeight: 24, fontWeight: 600 },
  sides: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, marginVertical: Spacing.two, alignSelf: 'stretch' },
  side: { flex: 1, alignItems: 'center' },
  sideName: { textAlign: 'center' },
  boardScore: { fontSize: 44, lineHeight: 52, fontWeight: 800 },
  row: { flexDirection: 'row' },
  owner: { gap: Spacing.two, marginTop: Spacing.two },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, maxWidth: 240 },
  pillText: { fontVariant: ['tabular-nums'] },
  liveDot: { width: 8, height: 8, borderRadius: 4 },
  headBtn: { paddingHorizontal: 4, minHeight: 44, justifyContent: 'center' },
  quickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  quick: { minHeight: 44, paddingHorizontal: 14, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  squads: { gap: Spacing.three },
  body: { gap: Spacing.three },
  more: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  player: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two, borderTopWidth: StyleSheet.hairlineWidth, minHeight: 44 },
});
