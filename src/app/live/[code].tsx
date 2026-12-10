import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Share, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { fetchFollowed, isLiveBoard, validCode, type Followed } from '@/lib/follow';
import { deriveBoard } from '@/shared/board/index';
import type { Board, BoardView } from '@/shared/board/types';
import { derive, type BallChip, type InningsView, type MatchView, type Match } from '@/shared/cricket/scoring';
import { freshness } from '@/shared/live/follow';

const CHIP_COLORS: Record<BallChip['tone'], string | null> = { dot: null, run: null, four: '#2E7D32', six: '#6A1B9A', wicket: '#FF385C', extra: '#B26A00' };

function Chip({ c }: { c: BallChip }) {
  const theme = useTheme();
  const bg = CHIP_COLORS[c.tone] ?? theme.backgroundSelected;
  const fg = CHIP_COLORS[c.tone] ? '#fff' : theme.text;
  return (
    <View style={[styles.chip, { backgroundColor: bg }]}>
      <Text style={[styles.chipText, { color: fg }]}>{c.chip}</Text>
    </View>
  );
}

function Row({ cells, bold, dim }: { cells: string[]; bold?: boolean; dim?: boolean }) {
  return (
    <View style={styles.tr}>
      {cells.map((c, i) => (
        <ThemedText key={i} type={bold ? 'smallBold' : 'small'} themeColor={dim ? 'textSecondary' : undefined} style={i === 0 ? styles.tdName : styles.tdNum} numberOfLines={1}>
          {c}
        </ThemedText>
      ))}
    </View>
  );
}

function InningsCard({ inn }: { inn: InningsView }) {
  return (
    <Card>
      <ThemedText type="smallBold">{inn.summary}</ThemedText>
      <Row cells={['Batter', 'R', 'B', '4s', '6s']} dim />
      {inn.batters.map((b) => (
        <View key={b.id}>
          <Row cells={[`${b.name}${b.status === 'batting' ? '*' : ''}`, String(b.runs), String(b.balls), String(b.fours), String(b.sixes)]} bold={b.status === 'batting'} />
          <ThemedText type="small" themeColor="textSecondary" style={styles.howOut}>
            {b.howOut}
          </ThemedText>
        </View>
      ))}
      <ThemedText type="small" themeColor="textSecondary">
        {inn.extrasText}
      </ThemedText>
      {inn.yetToBat.length ? (
        <ThemedText type="small" themeColor="textSecondary">
          Yet to bat: {inn.yetToBat.map((p) => p.name).join(', ')}
        </ThemedText>
      ) : null}
      <View style={styles.gap} />
      <Row cells={['Bowler', 'O', 'M', 'R', 'W']} dim />
      {inn.bowlers.map((b) => (
        <Row key={b.id} cells={[b.name, b.overs, String(b.maidens), String(b.runs), String(b.wickets)]} />
      ))}
    </Card>
  );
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
            {i.battingName} {i.score} <ThemedText type="small" themeColor="textSecondary">({i.overs} ov)</ThemedText>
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
          {[cur.striker, cur.nonStriker].filter((b) => b !== null).map((b) => (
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
          <View style={styles.chips}>
            {cur.thisOver.balls.map((c, i) => (
              <Chip key={i} c={c} />
            ))}
          </View>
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

  const apply = useCallback((r: Awaited<ReturnType<typeof fetchFollowed>>) => {
    if (r.ok) {
      setData(r.value);
      setError(null);
    } else setError(r.error);
  }, []);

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

  const fresh =
    data && data.updatedAt !== null && (data.status === 'live' || data.status === 'done') ? freshness(data.status, Math.max(0, data.fetchedAt - data.updatedAt)) : null;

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
          {fresh.text}{data?.status === 'live' ? `${fresh.text.endsWith('.') ? '' : '.'} Pull down to refresh.` : ''}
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
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: Spacing.one },
  score: { fontSize: 30, lineHeight: 38, fontWeight: 800 },
  scoreSmall: { fontSize: 18, lineHeight: 24, fontWeight: 600 },
  tr: { flexDirection: 'row', alignItems: 'center', minHeight: 24, gap: Spacing.two },
  tdName: { flex: 1 },
  tdNum: { minWidth: 34, textAlign: 'right' },
  howOut: { marginTop: -2, marginBottom: 4 },
  gap: { height: Spacing.two },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: Spacing.one },
  chip: { minWidth: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  chipText: { fontSize: 13, fontWeight: 700 },
  sides: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, marginVertical: Spacing.two, alignSelf: 'stretch' },
  side: { flex: 1, alignItems: 'center' },
  sideName: { textAlign: 'center' },
  boardScore: { fontSize: 44, lineHeight: 52, fontWeight: 800 },
  row: { flexDirection: 'row' },
});
