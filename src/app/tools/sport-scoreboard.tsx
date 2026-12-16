import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router, useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, Share, StyleSheet, View } from 'react-native';
import { useHasScores, YourScores } from '@/components/yours-box';
import { Text } from '@/components/app-text';

import { BoardSetup } from '@/components/board-setup';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ResumedNote, resumedText } from '@/components/resumed-note';
import { LivePanel } from '@/components/live-panel';
import { haptic } from '@/lib/haptics';
import { useSession } from '@/lib/auth';
import { linkRecordFor, restoreLinkRecord, useLiveLink } from '@/lib/liveSend';
import { boardShelf } from '@/lib/matchShelf';
import { YourMatches } from '@/components/your-matches';
import { readKey, writeKey } from '@/lib/store';
import { applyBoard, boardShareText, checkBoard, deriveBoard, padFor, sanitizeBoard, SPORT_LIST, undoBoard } from '@/shared/board/index';
import { clockLabel, guardMs, padParts, stamp, timeUp } from '@/shared/board/pad';
import { logToolUse } from '@/lib/toolUse';
import type { Board, PadAction, Side } from '@/shared/board/types';

/** The board being scored, kept on this phone after every tap. */
const BOARD_KEY = 'tapturf_app_board_v1';
const KEEP_AWAKE_TAG = 'sport-scoreboard';

/** The wall clock of a tap (called only from tap handlers). */
const wallNow = () => Date.now();
/** The copy sent to a live link carries the phone's clock at send, so followers' clocks tick from it (website LiveScoreboard). */
const forLive = (b: { id: string }) => ({ ...b, sentAt: wallNow() });

function PadButton({ a, onTap, big }: { a: PadAction; onTap: (a: PadAction) => void; big?: boolean }) {
  const theme = useTheme();
  const bg = a.tone === 'primary' ? theme.primary : a.tone === 'danger' ? theme.danger : a.tone === 'warn' ? '#F5C542' : theme.backgroundSelected;
  const fg = a.tone === 'primary' || a.tone === 'danger' ? '#fff' : a.tone === 'warn' ? '#222' : theme.text;
  return (
    <Pressable
      onPress={() => (a.disabled ? Alert.alert(a.label, a.disabled) : onTap(a))}
      accessibilityRole="button"
      accessibilityLabel={`${a.label}${a.sub ? `, ${a.sub}` : ''}`}
      accessibilityState={{ disabled: !!a.disabled }}
      style={({ pressed }) => [styles.pad, big && styles.padBig, { backgroundColor: bg }, (pressed || a.disabled) && { opacity: a.disabled ? 0.4 : 0.75 }]}>
      <Text style={[styles.padText, big && styles.padTextBig, { color: fg }]}>{a.label}</Text>
      {a.sub ? <Text style={[styles.padSub, { color: fg }]}>{a.sub}</Text> : null}
    </Pressable>
  );
}

export default function SportScoreboardScreen() {
  const theme = useTheme();
  const params = useLocalSearchParams<{ sport?: string; fresh?: string }>();
  // ?sport= from a sport's tile or the Live page picks it on the setup screen; a match in progress stays as it is.
  const first = SPORT_LIST.find((x) => x.sport === params.sport)?.sport;
  const [keptCount, setKeptCount] = useState(0);
  const hasScores = useHasScores('boards');
  // Setup shows at once with nothing of yours to list, or after Score a new match (or New match on a match).
  const [starting, setStarting] = useState(!!first || params.fresh === '1');
  const [board, setBoard] = useState<Board | null | undefined>(undefined);
  // The header names the sport: the one being scored, else the one picked to start with.
  const navigation = useNavigation();
  const headSport = board?.sport ?? first;
  useLayoutEffect(() => {
    const label = SPORT_LIST.find((x) => x.sport === headSport)?.label;
    navigation.setOptions({ title: label && headSport !== 'other' ? label : 'Scoreboard' });
  }, [navigation, headSport]);
  const [now, setNow] = useState(0);
  const lastTap = useRef(0);
  /** Set when the screen opened on a match kept from last time; gone after the first change. */
  const [resumed, setResumed] = useState<string | null>(null);

  useEffect(() => {
    readKey(BOARD_KEY).then((raw) => {
      let b: Board | null = null;
      try {
        b = raw ? sanitizeBoard(JSON.parse(raw)) : null;
      } catch {
        b = null;
      }
      setBoard(b);
      setNow(Date.now());
      if (b) void linkRecordFor(b.id).then((l) => boardShelf.shelve(b!, l));
      if (b) {
        const v = deriveBoard(b);
        const last = [...b.events].reverse().find((e) => typeof (e as { at?: number }).at === 'number') as { at?: number } | undefined;
        setResumed(resumedText(`${v.teams.a.name} vs ${v.teams.b.name}`, last?.at ?? b.createdAt, 'New match'));
      }
    });
  }, []);

  const view = useMemo(() => (board ? deriveBoard(board) : null), [board]);
  const pad = useMemo(() => (board && view ? padFor(board, view) : []), [board, view]);
  const parts = useMemo(() => padParts(pad), [pad]);
  const running = !!view?.clock?.running;

  // A running clock re-renders twice a second; nothing ticks otherwise.
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [running]);

  // The clock reaching its time buzzes once (a countdown at zero, or a period's length reached).
  const isLate = view ? timeUp(view, now) : false;
  const wasLate = useRef(isLate);
  useEffect(() => {
    if (isLate && !wasLate.current) haptic.countdown();
    wasLate.current = isLate;
  }, [isLate]);

  useEffect(() => {
    if (!board || view?.status === 'done') return;
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
    return () => {
      deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
    };
  }, [board, view?.status]);

  const session = useSession();
  const signedInAs = session ? (session.user.email ?? session.user.user_metadata?.full_name ?? 'Google') : null;
  const liveLink = useLiveLink(board ?? null, view?.status ?? '', forLive);
  const liveCode = liveLink.state.kind === 'on' ? liveLink.state.link.code : null;
  useEffect(() => {
    if (board && view?.status === 'done') logToolUse('live_scoreboard', 'finished', { once: board.id, code: liveCode, detail: board.sport });
  }, [board, view?.status, liveCode]);

  const save = (b: Board | null) => {
    // A cleared match leaves its live link on (the site owner, 16 Dec 2026: matches were being lost): followers keep
    // its score, and TapTurf keeps its scorecard. This phone just stops sending to it.
    if (!b && liveLink.state.kind === 'on') liveLink.forget();
    setBoard(b);
    setResumed(null);
    setNow(wallNow());
    writeKey(BOARD_KEY, b ? JSON.stringify(b) : '');
    if (b) void linkRecordFor(b.id).then((l) => boardShelf.shelve(b, l));
  };

  // Kept matches (the site owner, 16 Dec 2026, "Do both": other sports keep every match too, as cricket does).
  const [shelfTick, setShelfTick] = useState(0);
  // Back from a board started on its own screen: the list reads the phone's boards again.
  useFocusEffect(
    useCallback(() => {
      setShelfTick((n) => n + 1);
    }, []),
  );
  /** Put the board away to start another: it stays in Your matches, its live link left on. */
  const putAway = async () => {
    if (board) await boardShelf.shelve(board, await linkRecordFor(board.id));
    liveLink.forget();
    setBoard(null);
    setResumed(null);
    await writeKey(BOARD_KEY, '');
    setStarting(true);
    setShelfTick((n) => n + 1);
  };
  /** Open a kept board, with its live link. */
  const openKept = async (id: string) => {
    const got = await boardShelf.open(id);
    if (!got) {
      Alert.alert('Could not open that match', 'It may have been deleted on this phone.');
      setShelfTick((n) => n + 1);
      return;
    }
    liveLink.forget();
    await restoreLinkRecord(got.link);
    await writeKey(BOARD_KEY, JSON.stringify(got.item));
    haptic.tap();
    setBoard(got.item);
    setResumed(null);
    setNow(wallNow());
  };

  const tap = (a: PadAction) => {
    if (!board) return;
    const t = wallNow();
    if (t - lastTap.current < guardMs(a)) return;
    lastTap.current = t;
    const ev = stamp(a.event, t);
    const why = checkBoard(board, ev);
    if (why) {
      Alert.alert(a.label, why);
      return;
    }
    const commit = () => {
      save(applyBoard(board, ev));
      if (a.tone === 'warn' || a.tone === 'danger') haptic.warning();
      else if (a.tone === 'primary') haptic.bump();
      else haptic.tap();
    };
    // Ending, abandoning or a retirement is one stray tap from ruining a match: ask first.
    if (a.tone === 'warn' || a.tone === 'danger') {
      Alert.alert(a.label, a.sub ? `${a.sub}. Are you sure?` : 'Are you sure?', [
        { text: 'Cancel', style: 'cancel' },
        { text: a.label, style: a.tone === 'danger' ? 'destructive' : 'default', onPress: commit },
      ]);
      return;
    }
    commit();
  };

  const newMatch = () =>
    liveLink.state.kind === 'on' && !liveLink.state.synced
      ? Alert.alert('Some of the score is not online yet', 'The live link has not got the latest score (no internet?). This match stays in Your matches, and it is sent when you open it again with a connection.', [
          { text: 'Cancel', style: 'cancel' },
          { text: 'New match', onPress: () => void putAway() },
        ])
      : void putAway();

  if (board === undefined) return <Screen>{null}</Screen>;
  if (!board || !view)
    return (
      <Screen>
        {/* Mine first (his ask, 16 Dec 2026: "Put them in one screen and have a button to score another"): your matches, then the button, then setup. */}
        <YourMatches shelf="board" current={null} onOpen={(id) => void openKept(id)} reload={shelfTick} onCount={setKeptCount} />
        <YourScores kind="boards" />
        {(keptCount || hasScores) && !starting ? (
          <Button label="Score a new match" onPress={() => router.push({ pathname: '/tools/sport-scoreboard', params: { fresh: '1' } })} />
        ) : (
          <BoardSetup onStart={save} first={first} wallNow={wallNow} />
        )}
      </Screen>
    );

  const clock = clockLabel(view, now);
  const late = timeUp(view, now);
  const side = (s: Side) => (
    <View style={styles.side}>
      <View style={styles.nameRow}>
        {view.server === s ? <View style={[styles.serve, { backgroundColor: '#F5C542' }]} /> : null}
        <ThemedText type="smallBold" numberOfLines={1} style={styles.center}>
          {view.teams[s].name}
        </ThemedText>
      </View>
      <ThemedText style={styles.score}>{view.current ? view.current[s] : view.teams[s].score}</ThemedText>
      {view.current ? (
        <ThemedText type="small" themeColor="textSecondary">
          {view.scoreUnit} {view.teams[s].score}
        </ThemedText>
      ) : null}
    </View>
  );
  const wide = [...parts.wide.values()];

  return (
    <Screen>
      {resumed ? <ResumedNote text={resumed} /> : null}
      <Card style={styles.header}>
        <ThemedText type="small" themeColor="textSecondary">
          {[view.sportName, view.period?.label, view.currentLabel].filter(Boolean).join(' · ')}
        </ThemedText>
        {clock ? <ThemedText style={[styles.clock, late && { color: theme.danger }]}>{clock}</ThemedText> : null}
        <View style={styles.sides}>
          {side('a')}
          {side('b')}
        </View>
        {view.serveNote ? (
          <ThemedText type="small" themeColor="textSecondary">
            {view.serveNote}
          </ThemedText>
        ) : null}
        {view.result ? (
          <ThemedText type="smallBold" style={{ color: theme.link }}>
            {view.result.text}
          </ThemedText>
        ) : null}
        {[...view.notices, ...(view.gameJustEnded ? [view.gameJustEnded.label] : [])].map((n) => (
          <ThemedText key={n} type="smallBold" style={{ color: theme.danger }}>
            {n}
          </ThemedText>
        ))}
      </Card>

      {view.status === 'live' ? (
        <>
          <View style={styles.cols}>
            {(['a', 'b'] as const).map((s) => (
              <View key={s} style={styles.col}>
                {parts[s].map((a, i) => (
                  <PadButton key={a.id} a={a} onTap={tap} big={i === 0 && a.tone === 'primary'} />
                ))}
                {parts.timeout[s] ? <PadButton a={parts.timeout[s]!} onTap={tap} /> : null}
              </View>
            ))}
          </View>
          {wide.length ? (
            <View style={styles.wide}>
              {wide.map((a) => (
                <PadButton key={a.id} a={a} onTap={tap} />
              ))}
            </View>
          ) : null}
        </>
      ) : null}

      <View style={styles.row}>
        <Button label={view.lastAction ? `Undo: ${view.lastAction}` : 'Undo'} variant="secondary" onPress={() => save(undoBoard(board))} disabled={!board.events.length} />
      </View>
      <View style={styles.row}>
        <Button label="Share score" variant="secondary" onPress={() => Share.share({ message: boardShareText(view, { now: wallNow() }) }).catch(() => {})} />
      </View>

      <LivePanel live={liveLink} signedInAs={signedInAs} what="Send every point to a link anyone can follow." />

      {view.timeline.length ? (
        <Card>
          <ThemedText type="smallBold">Timeline</ThemedText>
          {[...view.timeline]
            .reverse()
            .slice(0, 20)
            .map((l) => (
              <ThemedText key={l.key} type="small">
                {l.text}
              </ThemedText>
            ))}
        </Card>
      ) : null}
      {/* At the very bottom, away from the scoring buttons. */}
      <View style={styles.row}>
        <Button label="New match" variant="secondary" onPress={newMatch} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.two },
  header: { alignItems: 'center', gap: Spacing.one },
  clock: { fontSize: 28, lineHeight: 34, fontWeight: 700, fontVariant: ['tabular-nums'] },
  sides: { flexDirection: 'row', alignSelf: 'stretch', marginVertical: Spacing.one },
  side: { flex: 1, alignItems: 'center' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%' },
  center: { textAlign: 'center', flexShrink: 1 },
  serve: { width: 10, height: 10, borderRadius: 5 },
  score: { fontSize: 56, lineHeight: 64, fontWeight: 800 },
  cols: { flexDirection: 'row', gap: Spacing.two },
  col: { flex: 1, gap: Spacing.two },
  wide: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  pad: { borderRadius: Radius.card, minHeight: 56, paddingHorizontal: Spacing.two, paddingVertical: Spacing.two, alignItems: 'center', justifyContent: 'center', flexGrow: 1 },
  padBig: { minHeight: 120 },
  padText: { fontSize: 16, fontWeight: 700, textAlign: 'center' },
  padTextBig: { fontSize: 24 },
  padSub: { fontSize: 12, fontWeight: 600, opacity: 0.85 },
});
