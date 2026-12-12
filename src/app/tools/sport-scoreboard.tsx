import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, Share, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { TextField } from '@/components/inputs';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { LivePanel } from '@/components/live-panel';
import { haptic } from '@/lib/haptics';
import { useSession } from '@/lib/auth';
import { useLiveLink } from '@/lib/liveSend';
import { readKey, writeKey } from '@/lib/store';
import { applyBoard, boardShareText, checkBoard, deriveBoard, newBoard, padFor, sanitizeBoard, SPORT_ENGINES, SPORT_LIST, undoBoard } from '@/shared/board/index';
import { clockLabel, guardMs, padParts, stamp, timeUp } from '@/shared/board/pad';
import type { AnyRules, Board, BoardSport, PadAction, RulePreset, Side } from '@/shared/board/types';

/** The board being scored, kept on this phone after every tap. */
const BOARD_KEY = 'tapturf_app_board_v1';
const KEEP_AWAKE_TAG = 'sport-scoreboard';

/** The wall clock of a tap (called only from tap handlers). */
const wallNow = () => Date.now();
/** The copy sent to a live link carries the phone's clock at send, so followers' clocks tick from it (website LiveScoreboard). */
const forLive = (b: { id: string }) => ({ ...b, sentAt: wallNow() });

const optionOn = (rules: AnyRules, option: RulePreset<AnyRules>['options'][number]) => Object.entries(option.rules).every(([k, v]) => (rules as Record<string, unknown>)[k] === v);

function Setup({ onStart, first }: { onStart: (b: Board) => void; first?: BoardSport }) {
  const theme = useTheme();
  const [sport, setSport] = useState<BoardSport>(first ?? 'football');
  const [teamA, setTeamA] = useState('');
  const [teamB, setTeamB] = useState('');
  const engine = SPORT_ENGINES[sport];
  const [rules, setRules] = useState<AnyRules>(() => ({ ...engine.defaults }));
  const presets = engine.presets as RulePreset<AnyRules>[];
  const pick = (s: BoardSport) => {
    setSport(s);
    setRules({ ...SPORT_ENGINES[s].defaults });
  };

  return (
    <>
      <ThemedText type="smallBold">Sport</ThemedText>
      <View style={styles.chips}>
        {SPORT_LIST.map((s) => {
          const on = s.sport === sport;
          return (
            <Pressable
              key={s.sport}
              onPress={() => pick(s.sport)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              style={[styles.chip, { backgroundColor: on ? theme.primary : theme.backgroundSelected }]}>
              <ThemedText type="small" style={{ color: on ? '#fff' : theme.text }}>
                {s.label}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
      <TextField label="Team or player 1" value={teamA} onChangeText={setTeamA} placeholder="Red" autoCapitalize="words" />
      <TextField label="Team or player 2" value={teamB} onChangeText={setTeamB} placeholder="Blue" autoCapitalize="words" />
      {presets.map((p) => (
        <View key={p.key} style={styles.preset}>
          <ThemedText type="smallBold">{p.label}</ThemedText>
          <View style={styles.chips}>
            {p.options.map((o) => {
              const on = optionOn(rules, o);
              return (
                <Pressable
                  key={o.label}
                  onPress={() => setRules(engine.normalizeRules({ ...rules, ...o.rules }))}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  style={[styles.chip, { backgroundColor: on ? theme.primary : theme.backgroundSelected }]}>
                  <ThemedText type="small" style={{ color: on ? '#fff' : theme.text }}>
                    {o.label}
                  </ThemedText>
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
      <View style={styles.row}>
        <Button label="Start scoring" onPress={() => onStart(newBoard(sport, { teamA: teamA.trim() || undefined, teamB: teamB.trim() || undefined, rules }, { now: wallNow() }))} />
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        Scored on this phone. Sharing a live link comes with TapTurf sign-in in the app.
      </ThemedText>
    </>
  );
}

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
  const params = useLocalSearchParams<{ sport?: string }>();
  // ?sport= from a sport's tile or the Live page picks it on the setup screen; a match in progress stays as it is.
  const first = SPORT_LIST.find((x) => x.sport === params.sport)?.sport;
  const [board, setBoard] = useState<Board | null | undefined>(undefined);
  const [now, setNow] = useState(0);
  const lastTap = useRef(0);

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

  const save = (b: Board | null) => {
    // A cleared match takes its live link down with it.
    if (!b && liveLink.state.kind === 'on') void liveLink.stop().then((ok) => (ok ? null : liveLink.forget()));
    setBoard(b);
    setNow(wallNow());
    writeKey(BOARD_KEY, b ? JSON.stringify(b) : '');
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
    Alert.alert('New match', 'Clear this score from the phone and set up a new match?', [
      { text: 'Keep it', style: 'cancel' },
      { text: 'Clear it', style: 'destructive', onPress: () => save(null) },
    ]);

  if (board === undefined) return <Screen>{null}</Screen>;
  if (!board || !view)
    return (
      <Screen>
        <Stack.Screen options={{ title: first ? `${SPORT_LIST.find((x) => x.sport === first)?.label ?? 'Sport'} scoreboard` : 'Scoreboards' }} />
        <Setup onStart={save} first={first} />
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
          <ThemedText type="smallBold" style={{ color: theme.primary }}>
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
        <Button label="New match" variant="secondary" onPress={newMatch} />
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
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { borderRadius: Radius.pill, paddingHorizontal: 14, paddingVertical: 8 },
  preset: { gap: Spacing.one },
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
