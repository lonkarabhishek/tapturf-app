import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, AppState, Share, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Chips, InningsCard, Row } from '@/components/cricket';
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
import { derive, type MatchView, type Match } from '@/shared/cricket/scoring';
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

function CricketView({ v }: { v: MatchView }) {
  const theme = useTheme();
  const cur = v.current;
  return (
    <>
      <Card style={styles.center}>
        <ThemedText type="small" themeColor="textSecondary">
          {v.setup.teamA} vs {v.setup.teamB} · {v.setup.overs} overs
        </ThemedText>
        {v.innings.map((i) => (
          <ThemedText key={i.index} style={i === cur && v.status === 'live' ? styles.score : styles.scoreSmall}>
            {i.battingName} {i.score}{' '}
            <ThemedText type="small" themeColor="textSecondary">
              ({i.overs} ov)
            </ThemedText>
          </ThemedText>
        ))}
        <ThemedText type="smallBold" style={{ color: v.result ? theme.primary : theme.text, textAlign: 'center' }}>
          {v.result ? v.result.text : (v.chase?.text ?? v.headline)}
        </ThemedText>
        {v.status === 'live' && cur.crr != null ? (
          <ThemedText type="small" themeColor="textSecondary">
            Run rate {cur.crr.toFixed(2)}
            {v.chase?.rrr != null ? ` · Required ${v.chase.rrr.toFixed(2)}` : ''}
          </ThemedText>
        ) : null}
        {v.freeHit && v.status === 'live' ? <ThemedText style={{ color: theme.accent, fontWeight: 700 }}>Free hit</ThemedText> : null}
      </Card>

      {v.status === 'live' && (cur.striker || cur.bowler) ? (
        <Card>
          {[cur.striker, cur.nonStriker]
            .filter((b) => b !== null)
            .map((b) => (
              <Row key={b!.id} cells={[`${b!.name}${b!.onStrike ? '*' : ''}`, `${b!.runs} (${b!.balls})`]} bold={b!.onStrike} />
            ))}
          {cur.bowler ? <Row cells={[cur.bowler.name, `${cur.bowler.wickets}/${cur.bowler.runs} (${cur.bowler.overs})`]} dim /> : null}
          {cur.partnership ? (
            <ThemedText type="small" themeColor="textSecondary">
              Partnership {cur.partnership.runs} ({cur.partnership.balls})
            </ThemedText>
          ) : null}
        </Card>
      ) : null}

      {cur.thisOver && v.status === 'live' ? (
        <Card>
          <ThemedText type="small" themeColor="textSecondary">
            Over {cur.thisOver.number}
            {cur.thisOver.bowlerName ? ` · ${cur.thisOver.bowlerName}` : ''}
          </ThemedText>
          <Chips balls={cur.thisOver.balls} />
        </Card>
      ) : null}

      {v.status === 'done' && (v.awards.potm || v.awards.topScorer || v.awards.bestBowler) ? (
        <Card>
          {v.awards.potm ? <Row cells={['Player of the match', v.awards.potm.name]} bold /> : null}
          {v.awards.topScorer ? <Row cells={['Top scorer', v.awards.topScorer.text]} /> : null}
          {v.awards.bestBowler ? <Row cells={['Best bowler', v.awards.bestBowler.text]} /> : null}
        </Card>
      ) : null}

      {[...v.innings].reverse().map((i) => (
        <InningsCard key={i.index} inn={i} />
      ))}

      {cur.commentary.length ? (
        <Card>
          <ThemedText type="smallBold">Ball by ball</ThemedText>
          {cur.commentary
            .slice(-15)
            .reverse()
            .map((l) => (
              <ThemedText key={l.key} type={l.kind === 'over' ? 'smallBold' : 'small'} style={l.wicket ? { color: theme.accent } : undefined}>
                {l.line}
              </ThemedText>
            ))}
        </Card>
      ) : null}
    </>
  );
}

function BoardViewCard({ v }: { v: BoardView }) {
  const theme = useTheme();
  const side = (s: 'a' | 'b') => (
    <View style={styles.side}>
      <ThemedText type="smallBold" numberOfLines={2} style={styles.sideName}>
        {v.teams[s].name}
      </ThemedText>
      {/* Racquet and set sports: the points in the game being played are the big number, games or sets under them. */}
      <ThemedText style={styles.boardScore}>{v.current ? v.current[s] : v.teams[s].score}</ThemedText>
      {v.current ? (
        <ThemedText type="small" themeColor="textSecondary">
          {v.scoreUnit} {v.teams[s].score}
        </ThemedText>
      ) : null}
    </View>
  );
  return (
    <>
      <Card style={styles.center}>
        <ThemedText type="small" themeColor="textSecondary">
          {[v.sportName, v.period?.label, v.currentLabel].filter(Boolean).join(' · ')}
        </ThemedText>
        <View style={styles.sides}>
          {side('a')}
          <ThemedText type="small" themeColor="textSecondary">
            {v.current ? 'vs' : v.scoreUnit}
          </ThemedText>
          {side('b')}
        </View>
        {v.result ? (
          <ThemedText type="smallBold" style={{ color: theme.primary }}>
            {v.result.text}
          </ThemedText>
        ) : null}
        {v.notices.map((n) => (
          <ThemedText key={n} type="smallBold" style={{ color: theme.accent }}>
            {n}
          </ThemedText>
        ))}
      </Card>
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
    </>
  );
}

export default function FollowScreen() {
  const theme = useTheme();
  const { code } = useLocalSearchParams<{ code: string }>();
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
      return isLiveBoard(data.match) ? { board: deriveBoard(data.match as Board) } : { cricket: derive(data.match as Match) };
    } catch {
      return null;
    }
  }, [data]);

  const fresh = data && data.updatedAt !== null && (data.status === 'live' || data.status === 'done') ? freshness(data.status, Math.max(0, data.fetchedAt - data.updatedAt)) : null;

  const link = `https://www.tapturf.in/live/${code}`;

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: 'Live score' }} />
      {!ok ? <Notice title="This is not a live link" /> : null}
      {ok && !data && !error ? <Loading /> : null}
      {error && !data ? <Notice title="Could not load the score" body={error} onRetry={refresh} /> : null}
      {data?.status === 'waiting' ? <Notice title="Waiting for the first ball" body="The scorer has not sent a score yet. Pull down to check again." /> : null}
      {data && (data.status === 'stopped' || data.status === 'expired') ? <Notice title="This live score has ended" body="The scorer turned the link off." /> : null}
      {fresh ? (
        <ThemedText type="small" style={{ color: fresh.tone === 'live' ? theme.primary : theme.textSecondary }}>
          {fresh.text}
          {data?.status === 'live' ? `${fresh.text.endsWith('.') ? '' : '.'} Pull down to refresh.` : ''}
        </ThemedText>
      ) : null}
      {view?.cricket ? <CricketView v={view.cricket} /> : null}
      {view?.board ? <BoardViewCard v={view.board} /> : null}
      {data?.match && !view ? <Notice title="This score could not be shown in the app" body="Open it on tapturf.in instead." /> : null}
      {ok ? (
        <View style={styles.row}>
          <Button label="Share link" variant="secondary" onPress={() => Share.share({ message: link }).catch(() => {})} />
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
