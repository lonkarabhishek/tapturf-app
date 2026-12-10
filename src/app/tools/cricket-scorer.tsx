import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, Share, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Chips, InningsCard, Row } from '@/components/cricket';
import { Segmented, Stepper, SwitchRow, TextField } from '@/components/inputs';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { signInWithGoogle, signOut, useSession } from '@/lib/auth';
import { liveLinkUrl, useLiveLink } from '@/lib/liveSend';
import { readKey, writeKey } from '@/lib/store';
import {
  allowedWicketKinds,
  apply,
  check,
  derive,
  newMatch,
  newPlayerId,
  restoreMatch,
  shareText,
  undo,
  WICKET_LABELS,
  type BallEvent,
  type BallWicketKind,
  type End,
  type Extra,
  type Match,
  type MatchEvent,
  type MatchView,
  type Need,
} from '@/shared/cricket/scoring';

/** The match being scored, kept on this phone after every ball. */
const MATCH_KEY = 'tapturf_app_match_v1';
const KEEP_AWAKE_TAG = 'cricket-scorer';

/** The time of a tap (called only from tap handlers). */
const wallNow = () => Date.now();

const names = (text: string) =>
  text
    .split(/\r?\n|,/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 15);

function Setup({ onStart }: { onStart: (m: Match) => void }) {
  const [teamA, setTeamA] = useState('');
  const [teamB, setTeamB] = useState('');
  const [overs, setOvers] = useState<number | null>(6);
  const [players, setPlayers] = useState<number | null>(8);
  const [first, setFirst] = useState<'a' | 'b'>('a');
  const [wideRun, setWideRun] = useState(true);
  const [freeHit, setFreeHit] = useState(true);
  const [lastMan, setLastMan] = useState(false);
  const [namesA, setNamesA] = useState('');
  const [namesB, setNamesB] = useState('');
  const a = teamA.trim() || 'Team A';
  const b = teamB.trim() || 'Team B';
  const start = () =>
    onStart(
      newMatch(
        {
          teamA: a,
          teamB: b,
          overs: overs ?? 6,
          playersPerSide: players ?? 8,
          battingFirst: first,
          rules: { wideRuns: wideRun ? 1 : 0, noBallRuns: 1, freeHit, lastManStands: lastMan },
          players: { a: names(namesA), b: names(namesB) },
        },
        { now: wallNow() },
      ),
    );
  return (
    <>
      <TextField label="Team A" value={teamA} onChangeText={setTeamA} placeholder="Team A" autoCapitalize="words" />
      <TextField label="Team B" value={teamB} onChangeText={setTeamB} placeholder="Team B" autoCapitalize="words" />
      <Card>
        <Stepper label="Overs an innings" value={overs} min={1} max={50} onChange={setOvers} />
        <Stepper label="Players a side" value={players} min={2} max={11} onChange={setPlayers} />
        <ThemedText type="smallBold">Batting first</ThemedText>
        <Segmented options={[{ value: 'a', label: a }, { value: 'b', label: b }]} value={first} onChange={setFirst} />
      </Card>
      <Card>
        <SwitchRow label="A wide gives a run" value={wideRun} onChange={setWideRun} />
        <SwitchRow label="Free hit after a no-ball" value={freeHit} onChange={setFreeHit} />
        <SwitchRow label="Last man stands" value={lastMan} onChange={setLastMan} />
      </Card>
      <TextField label={`${a} players (optional)`} value={namesA} onChangeText={setNamesA} multiline placeholder={'One per line, in batting order'} autoCapitalize="words" />
      <TextField label={`${b} players (optional)`} value={namesB} onChangeText={setNamesB} multiline placeholder={'Names can be added as they come in too'} autoCapitalize="words" />
      <View style={styles.row}>
        <Button label="Start match" onPress={start} />
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        Scored on this phone. Sharing a live link comes with TapTurf sign-in in the app.
      </ThemedText>
    </>
  );
}

const NEED_TITLE: Record<Need, string> = { striker: 'Who is on strike?', nonStriker: 'Who is the non-striker?', bowler: 'Who bowls this over?' };

/** Pick a batter or bowler from the engine's list, or type a new name. */
function Picker({ match, view, need, onEvent }: { match: Match; view: MatchView; need: Need; onEvent: (e: MatchEvent) => void }) {
  const theme = useTheme();
  const [name, setName] = useState('');
  const side = need === 'bowler' ? view.current.bowling : view.current.batting;
  const add = () => {
    const n = name.trim();
    if (!n) return;
    const player = newPlayerId(match, side);
    onEvent(need === 'bowler' ? { type: 'setBowler', player, name: n } : { type: 'setBatter', player, name: n, end: need === 'striker' ? 'striker' : 'nonStriker' });
    setName('');
  };
  const options =
    need === 'bowler'
      ? view.bowlerOptions.map((o) => ({ id: o.id, label: o.name, sub: o.balls ? `${o.overs} ov, ${o.wickets}/${o.runs}` : '', blocked: o.blocked }))
      : view.batterOptions.map((o) => ({ id: o.id, label: o.name, sub: o.retiredHurt ? `retired hurt, ${o.runs} (${o.balls})` : '', blocked: null as null | string }));
  return (
    <Card>
      <ThemedText type="smallBold">{NEED_TITLE[need]}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {need === 'bowler' ? view.current.bowlingName : view.current.battingName}
      </ThemedText>
      <View style={styles.chips}>
        {options.map((o) => (
          <Pressable
            key={o.id}
            onPress={() => onEvent(need === 'bowler' ? { type: 'setBowler', player: o.id } : { type: 'setBatter', player: o.id, end: need === 'striker' ? 'striker' : 'nonStriker' })}
            accessibilityRole="button"
            style={[styles.pick, { backgroundColor: theme.backgroundSelected }, o.blocked && { opacity: 0.5 }]}>
            <ThemedText type="smallBold">{o.label}</ThemedText>
            {o.sub || o.blocked ? (
              <ThemedText type="small" themeColor="textSecondary">
                {o.blocked === 'lastOver' ? 'bowled the last over' : o.blocked === 'quota' ? 'out of overs' : o.sub}
              </ThemedText>
            ) : null}
          </Pressable>
        ))}
      </View>
      <View style={styles.addRow}>
        <View style={styles.flex}>
          <TextField label="New player" value={name} onChangeText={setName} placeholder="Name" autoCapitalize="words" onSubmitEditing={add} returnKeyType="done" />
        </View>
        <View style={styles.addBtn}>
          <Button label="Add" onPress={add} disabled={!name.trim()} />
        </View>
      </View>
    </Card>
  );
}

const EXTRAS: { value: Extra; label: string }[] = [
  { value: 'none', label: 'Normal' },
  { value: 'wide', label: 'Wide' },
  { value: 'noBall', label: 'No ball' },
  { value: 'bye', label: 'Bye' },
  { value: 'legBye', label: 'Leg bye' },
];

/** The ball as the engine takes it: runs off the bat on a fair ball or a no-ball, else runs taken as extras. */
function ballOf(extra: Extra, runs: number): BallEvent {
  if (extra === 'none' || extra === 'noBall') return { type: 'ball', extra, runs };
  return { type: 'ball', extra, runs: 0, extraRuns: runs };
}

function WicketPanel({ view, extra, onBall, onClose }: { view: MatchView; extra: Extra; onBall: (e: BallEvent) => void; onClose: () => void }) {
  const theme = useTheme();
  const [out, setOut] = useState<End>('striker');
  const [runs, setRuns] = useState(0);
  const [fielder, setFielder] = useState('');
  const kinds = allowedWicketKinds(extra, { freeHit: view.freeHit, out, runs });
  const [kind, setKind] = useState<BallWicketKind | null>(null);
  const chosen = kind && kinds.includes(kind) ? kind : null;
  const striker = view.current.striker?.name ?? 'Striker';
  const non = view.current.nonStriker?.name ?? 'Non-striker';
  const needsFielder = chosen === 'caught' || chosen === 'runOut' || chosen === 'stumped';
  const go = () => {
    if (!chosen) return;
    const base = ballOf(extra, runs);
    onBall({ ...base, wicket: { kind: chosen, out, ...(fielder.trim() ? { fielder: fielder.trim() } : {}) } });
  };
  return (
    <Card>
      <ThemedText type="smallBold">Wicket{extra !== 'none' ? ` on a ${EXTRAS.find((e) => e.value === extra)!.label.toLowerCase()}` : ''}</ThemedText>
      {view.current.nonStriker ? <Segmented options={[{ value: 'striker', label: striker }, { value: 'nonStriker', label: non }]} value={out} onChange={setOut} /> : null}
      <ThemedText type="small" themeColor="textSecondary">
        Runs completed before the wicket
      </ThemedText>
      <Segmented options={[0, 1, 2, 3].map((n) => ({ value: String(n), label: String(n) }))} value={String(runs)} onChange={(v) => setRuns(Number(v))} />
      <View style={styles.chips}>
        {kinds.map((k) => {
          const on = k === chosen;
          return (
            <Pressable key={k} onPress={() => setKind(k)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[styles.chip, { backgroundColor: on ? theme.accent : theme.backgroundSelected }]}>
              <ThemedText type="small" style={{ color: on ? '#fff' : theme.text }}>
                {WICKET_LABELS[k]}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
      {needsFielder ? <TextField label={chosen === 'stumped' ? 'Keeper (optional)' : 'Fielder (optional)'} value={fielder} onChangeText={setFielder} autoCapitalize="words" /> : null}
      <View style={styles.row}>
        <Button label="Cancel" variant="secondary" onPress={onClose} />
        <Button label="Out" onPress={go} disabled={!chosen} />
      </View>
    </Card>
  );
}

/** Ask for Google sign-in, saying plainly why it did not work. True when signed in. */
async function askSignIn(): Promise<boolean> {
  const r = await signInWithGoogle();
  if ('ok' in r) return true;
  if ('cancelled' in r) return false;
  if ('notBack' in r) {
    Alert.alert('Sign-in did not come back', 'Google sign-in finished in the browser but did not return to the app. TapTurf has to allow this app as a sign-in return address first.');
    return false;
  }
  Alert.alert('Could not sign in', r.error);
  return false;
}

function LivePanel({ live, signedInAs }: { live: ReturnType<typeof useLiveLink>; signedInAs: string | null }) {
  const theme = useTheme();
  const [busy, setBusy] = useState(false);
  const s = live.state;

  const goLive = async () => {
    setBusy(true);
    try {
      if (!signedInAs && !(await askSignIn())) return;
      const r = await live.start();
      if (r === 'login') {
        Alert.alert('Sign-in not accepted', 'TapTurf did not accept this sign-in. Log in once on tapturf.in with the same Google account so it has a TapTurf account, then try again.');
      } else if (r !== 'ok') {
        Alert.alert('Could not go live', r);
      }
    } finally {
      setBusy(false);
    }
  };

  const signInAgain = async () => {
    if (await askSignIn()) live.retry();
  };

  if (s.kind !== 'on') {
    return (
      <Card>
        <ThemedText type="smallBold">Live on tapturf.in</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Send every ball to a link anyone can follow. Needs Google sign-in.
        </ThemedText>
        <View style={styles.row}>
          <Button label={s.kind === 'starting' || busy ? 'Starting...' : 'Go live'} onPress={goLive} disabled={s.kind === 'starting' || busy} />
        </View>
        {signedInAs ? (
          <Pressable onPress={() => signOut()} accessibilityRole="button">
            <ThemedText type="small" themeColor="textSecondary">
              Signed in as {signedInAs} · Sign out
            </ThemedText>
          </Pressable>
        ) : null}
      </Card>
    );
  }

  const url = liveLinkUrl(s.link.code);
  return (
    <Card>
      <ThemedText type="smallBold" style={{ color: theme.primary }}>
        Live · {url.replace(/^https:\/\/(www\.)?/, '')}
      </ThemedText>
      <ThemedText type="small" style={{ color: s.problem ? theme.accent : theme.textSecondary }}>
        {s.link.closed ? 'Closed.' : (s.problem ?? (s.synced ? 'Followers have the latest ball.' : 'Sending...'))}
      </ThemedText>
      <View style={styles.row}>
        <Button label="Share link" variant="secondary" onPress={() => Share.share({ message: `Follow the match live: ${url}` }).catch(() => {})} />
        <Button
          label="Stop live"
          variant="secondary"
          onPress={() =>
            Alert.alert('Stop the live link?', 'Followers will see the match has stopped. Scoring carries on here.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Stop', style: 'destructive', onPress: () => void live.stop() },
            ])
          }
        />
      </View>
      {s.problem && s.problem.startsWith('Sign in') ? (
        <View style={styles.row}>
          <Button label="Sign in again" onPress={signInAgain} />
        </View>
      ) : null}
    </Card>
  );
}

export default function CricketScorerScreen() {
  const theme = useTheme();
  const [match, setMatch] = useState<Match | null | undefined>(undefined);
  const [extra, setExtra] = useState<Extra>('none');
  const [wicket, setWicket] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);

  useEffect(() => {
    readKey(MATCH_KEY).then((raw) => {
      let m: Match | null = null;
      try {
        m = raw ? restoreMatch(JSON.parse(raw)) : null;
      } catch {
        m = null;
      }
      setMatch(m);
    });
  }, []);

  const view = useMemo(() => {
    if (!match) return null;
    try {
      return derive(match);
    } catch {
      return null;
    }
  }, [match]);

  useEffect(() => {
    if (!match || view?.status === 'done') return;
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
    return () => {
      deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
    };
  }, [match, view?.status]);

  const session = useSession();
  const signedInAs = session ? (session.user.email ?? session.user.user_metadata?.full_name ?? 'Google') : null;
  const liveLink = useLiveLink(match ?? null, view ? `${view.status}-${view.innings.length}` : '');

  const save = (m: Match | null) => {
    if (!m) {
      // A cleared match takes its live link down with it.
      if (liveLink.state.kind === 'on') void liveLink.stop().then((ok) => (ok ? null : liveLink.forget()));
    }
    setMatch(m);
    writeKey(MATCH_KEY, m ? JSON.stringify(m) : '');
  };

  const send = (e: MatchEvent) => {
    if (!match) return;
    const ev = { ...e, at: wallNow() } as MatchEvent;
    const c = check(match, ev);
    if (c.error) {
      Alert.alert('Not now', c.error);
      return;
    }
    setWarning(c.warnings[0] ?? null);
    save(apply(match, ev));
    setExtra('none');
    setWicket(false);
    Haptics.impactAsync(e.type === 'ball' && e.wicket ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  };

  const confirm = (title: string, body: string, yes: string, run: () => void) =>
    Alert.alert(title, body, [
      { text: 'Cancel', style: 'cancel' },
      { text: yes, style: 'destructive', onPress: run },
    ]);

  if (match === undefined) return <Screen>{null}</Screen>;
  if (!match || !view) return <Screen>{<Setup onStart={save} />}</Screen>;

  const cur = view.current;
  const need = view.needs[0] ?? null;
  const live = view.status === 'live';

  return (
    <Screen>
      <Card style={styles.center}>
        <ThemedText type="small" themeColor="textSecondary">
          {view.setup.teamA} vs {view.setup.teamB} · {view.setup.overs} overs
        </ThemedText>
        <ThemedText style={styles.score}>
          {cur.battingName} {cur.score}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {cur.overs} of {view.setup.overs} overs{cur.crr != null ? ` · RR ${cur.crr.toFixed(2)}` : ''}
          {view.chase?.rrr != null ? ` · Req ${view.chase.rrr.toFixed(2)}` : ''}
        </ThemedText>
        <ThemedText type="smallBold" style={{ color: view.result ? theme.primary : theme.text, textAlign: 'center' }}>
          {view.result ? view.result.text : (view.chase?.text ?? (view.innings.length > 1 ? `${view.innings[0].battingName} ${view.innings[0].score}` : ''))}
        </ThemedText>
        {view.freeHit && live ? <ThemedText style={{ color: theme.accent, fontWeight: 700 }}>Free hit</ThemedText> : null}
        {view.onHatTrick && live ? <ThemedText style={{ color: theme.accent, fontWeight: 700 }}>On a hat-trick</ThemedText> : null}
      </Card>

      {live && (cur.striker || cur.bowler) ? (
        <Card>
          {[cur.striker, cur.nonStriker]
            .filter((b) => b !== null)
            .map((b) => (
              <Row key={b!.id} cells={[`${b!.name}${b!.onStrike ? '*' : ''}`, `${b!.runs} (${b!.balls})`]} bold={b!.onStrike} />
            ))}
          {cur.bowler ? <Row cells={[cur.bowler.name, `${cur.bowler.wickets}/${cur.bowler.runs} (${cur.bowler.overs})`]} dim /> : null}
          {cur.thisOver ? <Chips balls={cur.thisOver.balls} /> : null}
        </Card>
      ) : null}

      {warning && live ? (
        <ThemedText type="small" style={{ color: theme.accent }}>
          {warning}
        </ThemedText>
      ) : null}
      {view.retireDue.length && live ? (
        <ThemedText type="small" style={{ color: theme.accent }}>
          Due to retire: {view.retireDue.join(', ')}
        </ThemedText>
      ) : null}

      {live && need ? <Picker key={`${need}-${match.events.length}`} match={match} view={view} need={need} onEvent={send} /> : null}

      {live && view.ready && !wicket ? (
        <>
          <Segmented options={EXTRAS} value={extra} onChange={setExtra} />
          <View style={styles.pad}>
            {[0, 1, 2, 3, 4, 6].map((r) => (
              <Pressable
                key={r}
                onPress={() => send(ballOf(extra, r))}
                accessibilityRole="button"
                accessibilityLabel={`${r} ${r === 1 ? 'run' : 'runs'}${extra !== 'none' ? `, ${extra}` : ''}`}
                style={({ pressed }) => [styles.runBtn, { backgroundColor: r === 4 || r === 6 ? Brand.primary : theme.backgroundSelected }, pressed && styles.pressed]}>
                <Text style={[styles.runText, { color: r === 4 || r === 6 ? '#fff' : theme.text }]}>{r === 0 && extra === 'none' ? '•' : r}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.row}>
            <Button label="5" variant="secondary" onPress={() => send(ballOf(extra, 5))} />
            <Button label="Wicket" onPress={() => setWicket(true)} />
          </View>
          {extra !== 'none' ? (
            <ThemedText type="small" themeColor="textSecondary">
              {extra === 'wide' ? 'Tap the runs taken on the wide (0 if none). The penalty is added.' : extra === 'noBall' ? 'Tap the runs off the bat (0 if none). The penalty is added.' : 'Tap the runs taken.'}
            </ThemedText>
          ) : null}
        </>
      ) : null}
      {live && view.ready && wicket ? <WicketPanel view={view} extra={extra} onBall={send} onClose={() => setWicket(false)} /> : null}

      <View style={styles.row}>
        <Button label={view.lastAction ? `Undo: ${view.lastAction}` : 'Undo'} variant="secondary" onPress={() => save(undo(match))} disabled={!match.events.length} />
      </View>
      {live ? (
        <View style={styles.row}>
          <Button label="Swap strike" variant="secondary" onPress={() => send({ type: 'swapStrike' })} disabled={!cur.striker || !cur.nonStriker} />
          <Button label="End innings" variant="secondary" onPress={() => confirm('End this innings?', `${cur.battingName} stop at ${cur.score}.`, 'End innings', () => send({ type: 'endInnings', reason: 'declared' }))} />
        </View>
      ) : null}
      <View style={styles.row}>
        <Button label="Share score" variant="secondary" onPress={() => Share.share({ message: shareText(view) }).catch(() => {})} />
        {live ? (
          <Button label="Abandon" variant="secondary" onPress={() => confirm('Abandon the match?', 'It ends with no result.', 'Abandon', () => send({ type: 'endInnings', reason: 'abandoned' }))} />
        ) : (
          <Button label="New match" variant="secondary" onPress={() => confirm('New match', 'Clear this match from the phone?', 'Clear it', () => save(null))} />
        )}
      </View>
      {live ? (
        <Pressable onPress={() => confirm('New match', 'Clear this match from the phone? It cannot be brought back.', 'Clear it', () => save(null))} accessibilityRole="button">
          <ThemedText type="small" style={{ color: theme.accent }}>
            Start a new match instead
          </ThemedText>
        </Pressable>
      ) : null}

      <LivePanel live={liveLink} signedInAs={signedInAs} />

      {[...view.innings].reverse().map((i) => (
        <InningsCard key={i.index} inn={i} />
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.two },
  flex: { flex: 1 },
  center: { alignItems: 'center', gap: Spacing.one },
  score: { fontSize: 30, lineHeight: 38, fontWeight: 800, textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { borderRadius: Radius.pill, paddingHorizontal: 14, paddingVertical: 8 },
  pick: { borderRadius: Radius.card, paddingHorizontal: 14, paddingVertical: 10 },
  addRow: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.two },
  addBtn: { width: 90, flexDirection: 'row' },
  pad: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  runBtn: { width: '31.5%', height: 72, borderRadius: Radius.card, alignItems: 'center', justifyContent: 'center' },
  runText: { fontSize: 28, fontWeight: 800 },
  pressed: { opacity: 0.75, transform: [{ scale: 0.97 }] },
});
