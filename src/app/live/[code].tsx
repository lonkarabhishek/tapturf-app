import { router, Stack, useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import { useLiveCard } from '@/lib/liveCard';
import { feedLiveMatch } from '@/lib/widgets';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Alert, AppState, Share, StyleSheet, View } from 'react-native';

import { AskButton } from '@/components/ask-panel';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { InningsCard, inningsLines, Row, type PlayerTap } from '@/components/cricket';
import { Drop } from '@/components/drop';
import { Segmented } from '@/components/inputs';
import { openPlayer } from '@/components/player-stats-sheet';
import { useSquads, withSquads } from '@/lib/squadLinks';
import { ReportLink } from '@/components/report-link';
import { ScoredBy } from '@/components/scored-by';
import { AwardCards, PointsTable, TournamentStrip, type AwardCard } from '@/components/tournament-parts';
import { fetchLiveBrowse } from '@/lib/live';
import { fetchTournament, validTournamentCode } from '@/lib/tournament';
import { fixtureTitle } from '@/shared/tournament/format';
import { resolve, type Resolution } from '@/shared/tournament/standings';
import type { Tournament } from '@/shared/tournament/types';
import { BallByBall, BoardHero, BoardTimeline, CricketHero, OverBars } from '@/components/live-board';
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
import { noteRecentLive } from '@/lib/recentLive';
import { countPageView } from '@/lib/siteCounts';
import { freshness, nextPoll } from '@/shared/live/follow';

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

/** A finished match's awards as cards: player of the match first, then top scorer and best bowler. */
function matchAwardCards(v: MatchView): AwardCard[] {
  const card = (key: string, title: string, a: AwardLine | null): AwardCard | null => {
    if (!a) return null;
    const team = v.teams[a.side]?.name ?? null;
    const figures = (a.text.startsWith(a.name) ? a.text.slice(a.name.length) : a.text).replace(/^[\s,·:-]+/, '').trim();
    return { key, title, name: a.name, sub: [team, figures].filter(Boolean).join(' · ') || null, tag: a.tag?.u ?? null };
  };
  return [card('potm', 'Player of the match', v.awards.potm), card('top', 'Top scorer', v.awards.topScorer), card('bowl', 'Best bowler', v.awards.bestBowler)].filter((c): c is AwardCard => !!c);
}

/**
 * A cricket score as good score apps lay it out (the site owner, 16 Dec 2026: "Score cards can be nicely shown with
 * switch, instead of scrolling to the end", "Ball by ball can be a drop down", "important things should be obvious to
 * see"): the score and result first, then the awards, then a switch between the innings, each with its batting and
 * bowling, and the rest (ball by ball, runs per over, the points table) folded away below. Every player's name opens
 * the player.
 */
function CricketView({ v, table, strip, title }: { v: MatchView; table?: ReactNode; strip?: ReactNode; title?: string | null }) {
  const played = v.innings.filter((i) => i.legalBalls > 0 || i.batters.length > 0);
  const [pick, setPick] = useState<number | null>(null);
  const shown = played.find((i) => i.index === pick) ?? v.current;
  const matchName = title ?? `${v.teams.a.name} v ${v.teams.b.name}`;
  // A player's lines from the whole match (both innings), for anyone not on TapTurf.
  const tap: PlayerTap = (p) => openPlayer({ tag: p.tag, name: p.name, team: null, lines: v.innings.flatMap((i) => inningsLines(i, p.id)), match: matchName });
  const balls = shown.commentary.filter((l) => l.kind === 'ball').length;
  return (
    <>
      {/* The score and, once finished, the result. */}
      <CricketHero v={v} />
      {v.status === 'done' ? <AwardCards cards={matchAwardCards(v)} heading="Match awards" /> : null}
      {strip}
      <Card>
        {played.length > 1 ? (
          <Segmented
            options={played.map((i) => ({ value: String(i.index), label: `${i.battingName} ${i.score}` }))}
            value={String(shown.index)}
            onChange={(x) => {
              haptic.select();
              setPick(Number(x));
            }}
          />
        ) : null}
        <InningsCard inn={shown} onPlayer={tap} plain />
      </Card>
      {balls ? (
        <Drop title="Ball by ball" summary={`${shown.battingName} innings · ${balls} ${balls === 1 ? 'ball' : 'balls'}`}>
          <BallByBall lines={shown.commentary} count={240} />
        </Drop>
      ) : null}
      {shown.byOver.length ? (
        <Drop title="Runs per over" summary={`${shown.byOver.length} ${shown.byOver.length === 1 ? 'over' : 'overs'}`}>
          <OverBars inn={shown} />
        </Drop>
      ) : null}
      {table ? (
        <Drop title="Points table" summary="The tournament's table, with this match's teams marked">
          {table}
        </Drop>
      ) : null}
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

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: data?.status === 'done' ? 'Result' : 'Live score' }} />
      {!ok ? <Notice title="This is not a live link" /> : null}
      {ok && !data && !error ? <Loading kind="stage" /> : null}
      {error && !data ? <Notice title="Could not load the score" body={error} onRetry={refresh} /> : null}
      {data?.status === 'waiting' ? <Notice title="Waiting for the first ball" body="The scorer has not sent a score yet. Pull down to check again." /> : null}
      {data && (data.status === 'stopped' || data.status === 'expired') ? <Notice title="This live score has ended" body="The scorer turned the link off or deleted it." /> : null}
      {fresh ? (
        <ThemedText type="small" style={{ color: fresh.tone === 'live' ? theme.primary : theme.textSecondary }}>
          {fresh.text}
          {data?.status === 'live' ? `${fresh.text.endsWith('.') ? '' : '.'} Updates by itself.` : ''}
        </ThemedText>
      ) : null}
      {ok && view ? <ScoredBy code={code} /> : null}
      {view?.cricket ? <CricketView v={view.cricket} table={tourTable} strip={tourStrip} title={tour?.title ?? null} /> : null}
      {view?.board ? <BoardViewCard v={view.board} table={tourTable} strip={tourStrip} /> : null}
      {ok && view ? <AskButton title="Ask about this match" ctx={{ live: code }} /> : null}
      {ok && data?.match ? <ReportLink what="live score" url={`https://www.tapturf.in/live/${code}`} /> : null}
      {data?.match && !view ? <Notice title="This score could not be shown in the app" body="Open it on tapturf.in instead." /> : null}
      {ok ? (
        <View style={styles.row}>
          <Button label="Share link" variant="secondary" onPress={() => Share.share({ message: link }).catch(() => {})} />
        </View>
      ) : null}
      {!navigation.canGoBack() ? (
        // Opened from a link with nothing behind it: a way into the rest of the app.
        <View style={styles.row}>
          <Button label="Open TapTurf home" variant="secondary" onPress={() => router.replace('/')} />
        </View>
      ) : null}
      {ok && secret && data && data.status !== 'stopped' && data.status !== 'expired' ? (
        <View style={styles.owner}>
          <ThemedText type="small" themeColor="textSecondary">
            You started this live score on this phone.
          </ThemedText>
          <View style={styles.row}>
            <Button label="Delete live score" variant="danger" loading={deleting} onPress={askDelete} />
          </View>
        </View>
      ) : null}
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
});
