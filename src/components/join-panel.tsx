import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/app-text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Icon } from '@/components/icons';
import { TextField } from '@/components/inputs';
import { askSignIn } from '@/components/live-panel';
import { TennisBall } from '@/components/tennis-ball';
import { ThemedText } from '@/components/themed-text';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { useSession } from '@/lib/auth';
import { askToJoin, readJoin, type JoinState } from '@/lib/join';
import { callOff, postUpdate, UPDATE_CHARS } from '@/lib/host';
import { withdrawRequest } from '@/lib/me';
import { joinWaitlist, leaveWaitlist, readWaitlist, type Waitlist } from '@/lib/waitlist';

export function confirm(title: string, body: string, yes: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(globalThis.confirm?.(`${title}\n\n${body}`) ?? false);
  return new Promise((done) =>
    Alert.alert(title, body, [
      { text: 'Cancel', style: 'cancel', onPress: () => done(false) },
      { text: yes, onPress: () => done(true) },
    ]),
  );
}

export type Join = ReturnType<typeof useJoin>;

/**
 * Where you stand with one game (signed out, host, your request, or free to
 * ask), shared by the pinned join bar and the panel on the game page. The
 * server decides everything: this only reads it and sends the request.
 */
export function useJoin(gameId: string, onChange: () => void) {
  const session = useSession();
  const [state, setState] = useState<JoinState | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const read = useCallback(async () => {
    const next = await readJoin(gameId);
    // You were waiting and the host said yes: the best news this screen gives.
    setState((before) => {
      if (before?.kind === 'mine' && before.status === 'pending' && next.kind === 'mine' && next.status === 'accepted') haptic.celebrate();
      return next;
    });
  }, [gameId]);

  useEffect(() => {
    if (!session) return;
    const t = setTimeout(() => void read(), 0);
    return () => clearTimeout(t);
  }, [session, read]);

  const signIn = async () => {
    setBusy(true);
    try {
      await askSignIn();
    } finally {
      setBusy(false);
    }
  };

  const ask = async () => {
    setBusy(true);
    const err = await askToJoin(gameId, note);
    setBusy(false);
    if (err) {
      haptic.error();
      Alert.alert('Could not send your request', err);
    } else {
      haptic.success();
      setNote('');
    }
    await read();
    onChange();
  };

  const takeBack = async (id: string) => {
    if (!(await confirm('Take back your request?', 'The host will no longer see it.', 'Take back'))) return;
    setBusy(true);
    const err = await withdrawRequest(id);
    setBusy(false);
    if (err) Alert.alert('That did not go through', err);
    await read();
  };

  return { gameId, session, state, read, note, setNote, busy, signIn, ask, takeBack, onChange };
}

/**
 * Ask to join, in the app: signed out, sign in first; signed in, a short
 * note for the host, then where the request stands (waiting, accepted,
 * declined) with Take back while it waits. The pinned bar (JoinBar) holds
 * the main button; this panel holds the note and the details. The host
 * gets their own tools.
 */
export function JoinPanel({ join, full, link }: { join: Join; full: boolean; link: string }) {
  const theme = useTheme();
  const { gameId, session, state, read, note, setNote, busy, takeBack, onChange } = join;

  // Signed out: the bar's Sign in button is all there is to do.
  if (!session) return null;
  if (!state) return null;

  if (state.kind === 'host') return <HostPanel gameId={gameId} onChange={onChange} />;

  if (state.kind === 'login' || state.kind === 'error') {
    return (
      <Card>
        <ThemedText type="smallBold">{state.kind === 'login' ? 'TapTurf did not accept this sign-in' : 'Could not check your request'}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {state.kind === 'login' ? 'Sign out and sign in again. If it keeps happening, tell us from Settings, Help and feedback.' : state.error}
        </ThemedText>
        <View style={styles.row}>
          <Button label="Try again" variant="secondary" onPress={() => void read()} />
        </View>
        <View style={styles.row}>
          <Button label="Open on tapturf.in" variant="secondary" onPress={() => Linking.openURL(link).catch(() => {})} />
        </View>
      </Card>
    );
  }

  if (state.kind === 'mine') {
    const s = state.status;
    return (
      <Card>
        <ThemedText type="smallBold" style={s === 'accepted' ? { color: theme.link } : undefined}>
          {s === 'accepted' ? "You're in" : s === 'declined' ? 'The host said no this time' : 'Request sent'}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {s === 'accepted' ? 'See you on the turf. The host may post updates here.' : s === 'declined' ? 'Find another game in the Games tab.' : 'Waiting for the host to answer. You will get an alert in Me.'}
        </ThemedText>
        {s === 'pending' ? (
          <View style={styles.row}>
            <Button label="Take back" variant="secondary" loading={busy} onPress={() => void takeBack(state.id)} />
          </View>
        ) : null}
        {s === 'declined' ? (
          <View style={styles.row}>
            <Button label="Find another game" variant="secondary" onPress={() => router.navigate('/games')} />
          </View>
        ) : null}
      </Card>
    );
  }

  if (full) {
    return (
      <Card>
        <ThemedText type="smallBold">This game is full</ThemedText>
        <WaitlistLine gameId={gameId} />
        <ThemedText type="small" themeColor="textSecondary">
          Or find another one in the Games tab.
        </ThemedText>
        <View style={styles.row}>
          <Button label="Find another game" variant="secondary" onPress={() => router.navigate('/games')} />
        </View>
      </Card>
    );
  }

  return (
    <Card>
      <ThemedText type="smallBold">Want to play?</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Ask with the button below. The host says yes or no, and you see the answer here and in Me.
      </ThemedText>
      <TextField label="Note for the host (optional)" value={note} onChangeText={setNote} placeholder="I can bring a ball" maxLength={280} />
    </Card>
  );
}

const styles = StyleSheet.create({
  waitlist: { gap: Spacing.two },
  row: { flexDirection: 'row', marginTop: Spacing.two },
  bar: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingHorizontal: Spacing.three, paddingTop: Spacing.two, borderTopWidth: StyleSheet.hairlineWidth },
  barText: { flex: 1, minWidth: 0 },
  barPrice: { fontSize: 20, lineHeight: 26, fontWeight: 800 },
  barButton: { borderRadius: Radius.pill, minHeight: 50, paddingHorizontal: Spacing.four, alignItems: 'center', justifyContent: 'center', flexShrink: 0, minWidth: 150 },
  barLabel: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  barButtonText: { fontSize: 16, fontWeight: 700 },
  pressed: { opacity: 0.7 },
});

/** The host's own tools: edit (and delete) the game, requests, post an update to the players, call the game off. */
function HostPanel({ gameId, onChange }: { gameId: string; onChange?: () => void }) {
  const theme = useTheme();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState<'update' | 'cancel' | null>(null);
  const [said, setSaid] = useState<string | null>(null);

  const send = async () => {
    setBusy('update');
    setSaid(null);
    const r = await postUpdate(gameId, text);
    setBusy(null);
    if (r.ok) {
      haptic.success();
      setText('');
      setSaid(r.notified ? `Posted. ${r.notified} ${r.notified === 1 ? 'player was' : 'players were'} told.` : 'Posted.');
      onChange?.();
    } else setSaid(r.error);
  };

  const cancel = async () => {
    if (!(await confirm('Call off this game?', 'Everyone in it and everyone waiting is told. This cannot be undone.', 'Call off'))) return;
    setBusy('cancel');
    const r = await callOff(gameId);
    setBusy(null);
    if (r.ok) onChange?.();
    else setSaid(r.error);
  };

  return (
    <Card>
      <ThemedText type="smallBold">You are hosting this game</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Players who ask to join show up in Me, under Requests.
      </ThemedText>
      <View style={styles.row}>
        <Button label="Edit game" variant="secondary" onPress={() => router.push({ pathname: '/game/edit/[id]', params: { id: gameId } })} />
      </View>
      <View style={styles.row}>
        <Button label="Open requests" variant="secondary" onPress={() => router.push({ pathname: '/inbox', params: { tab: 'requests' } })} />
      </View>
      <TextField
        label="Post an update"
        value={text}
        onChangeText={setText}
        placeholder="Bring a white tee. We start 10 minutes late."
        maxLength={UPDATE_CHARS}
        multiline
        hint={`Your players and anyone waiting are told. ${text.length}/${UPDATE_CHARS}`}
      />
      <View style={styles.row}>
        <Button label="Post update" onPress={() => void send()} loading={busy === 'update'} disabled={!text.trim() || busy !== null} />
      </View>
      {said ? (
        <ThemedText type="small" style={{ color: theme.link }}>
          {said}
        </ThemedText>
      ) : null}
      <View style={styles.row}>
        <Button label="Call off this game" variant="danger" onPress={() => void cancel()} loading={busy === 'cancel'} disabled={busy !== null} />
      </View>
    </Card>
  );
}

/**
 * The game page's pinned bottom bar: the price and spots on the left, the
 * one thing to do next on the right (sign in, ask to join, open requests).
 * What it shows comes from the server's answer (useJoin); a hidden or
 * disabled button is never the only guard.
 */
/** A full game's waitlist: join the line, see your place, leave (lib/waitlist.ts). Nothing before the website has it. */
function WaitlistLine({ gameId }: { gameId: string }) {
  const theme = useTheme();
  const [w, setW] = useState<Waitlist | null>(null);
  const [off, setOff] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void readWaitlist(gameId).then((r) => {
      if (!live) return;
      if (r.ok) setW(r.data);
      else if (r.notYet) setOff(true);
    });
    return () => {
      live = false;
    };
  }, [gameId]);
  if (off || !w) return null;
  const act = async (join: boolean) => {
    setBusy(true);
    setError(null);
    const r = join ? await joinWaitlist(gameId) : await leaveWaitlist(gameId);
    setBusy(false);
    if (r.ok) {
      setW(r.data);
      haptic.tap();
    } else setError(r.error);
  };
  return (
    <View style={styles.waitlist}>
      <ThemedText type="small" themeColor="textSecondary">
        {w.mine
          ? `You're number ${w.place} in line. If a spot opens, we'll tell you here and in your alerts, then ask to join as usual.`
          : w.waiting
            ? `${w.waiting} ${w.waiting === 1 ? 'person is' : 'people are'} waiting. Join the line and we'll tell you if a spot opens.`
            : "Join the waitlist and we'll tell you if a spot opens."}
      </ThemedText>
      <View style={styles.row}>
        <Button label={w.mine ? 'Leave the waitlist' : 'Join the waitlist'} variant={w.mine ? 'secondary' : 'primary'} onPress={() => void act(!w.mine)} loading={busy} disabled={busy} />
      </View>
      {error ? (
        <ThemedText type="small" style={{ color: theme.danger }}>
          {error}
        </ThemedText>
      ) : null}
    </View>
  );
}

export function JoinBar({ join, full, price, spots }: { join: Join; full: boolean; price: string; spots: string | null }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { session, state, busy, signIn, ask, read } = join;

  let label = 'Ask to join';
  let action: (() => void) | null = () => void ask();
  let tone: 'go' | 'done' | 'quiet' = 'go';
  if (session === undefined || (session && !state)) action = null;
  else if (!session) {
    label = 'Sign in to join';
    action = () => void signIn();
  } else if (state?.kind === 'host') {
    label = 'Open requests';
    tone = 'quiet';
    action = () => router.push({ pathname: '/inbox', params: { tab: 'requests' } });
  } else if (state?.kind === 'login' || state?.kind === 'error') {
    label = 'Try again';
    tone = 'quiet';
    action = () => void read();
  } else if (state?.kind === 'mine') {
    if (state.status === 'accepted') {
      label = "You're in";
      tone = 'done';
      action = null;
    } else if (state.status === 'declined') {
      label = 'Find another game';
      tone = 'quiet';
      action = () => router.navigate('/games');
    } else {
      label = 'Request sent';
      tone = 'quiet';
      action = null;
    }
  } else if (full) {
    label = 'Game full';
    tone = 'quiet';
    action = null;
  }
  const waiting = session === undefined || (!!session && !state);
  const bg = tone === 'go' ? theme.accent : tone === 'done' ? theme.primary : theme.backgroundSelected;
  const fg = tone === 'go' ? Brand.onAccent : tone === 'done' ? Brand.onPrimary : theme.text;

  return (
    <View style={[styles.bar, { backgroundColor: theme.backgroundElement, borderColor: theme.border, paddingBottom: Math.max(insets.bottom, Spacing.two) + Spacing.one }]}>
      <View style={styles.barText}>
        <ThemedText style={styles.barPrice} numberOfLines={1}>
          {price}
        </ThemedText>
        {spots ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {spots}
          </ThemedText>
        ) : null}
      </View>
      <Pressable
        onPress={action ?? undefined}
        disabled={!action || busy}
        accessibilityRole="button"
        accessibilityState={{ disabled: !action || busy }}
        style={({ pressed }) => [styles.barButton, { backgroundColor: bg }, pressed && styles.pressed]}>
        {busy || waiting ? (
          <TennisBall size={20} bounce={false} />
        ) : (
          <View style={styles.barLabel}>
            {tone === 'done' ? <Icon name="check" size={18} color={fg} /> : null}
            <Text style={[styles.barButtonText, { color: fg }]}>{label}</Text>
          </View>
        )}
      </Pressable>
    </View>
  );
}
