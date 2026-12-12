import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, Platform, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { TextField } from '@/components/inputs';
import { askSignIn } from '@/components/live-panel';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { useSession } from '@/lib/auth';
import { askToJoin, readJoin, type JoinState } from '@/lib/join';
import { callOff, postUpdate, UPDATE_CHARS } from '@/lib/host';
import { withdrawRequest } from '@/lib/me';

function confirm(title: string, body: string, yes: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(globalThis.confirm?.(`${title}\n\n${body}`) ?? false);
  return new Promise((done) =>
    Alert.alert(title, body, [
      { text: 'Cancel', style: 'cancel', onPress: () => done(false) },
      { text: yes, onPress: () => done(true) },
    ]),
  );
}

/**
 * Ask to join, in the app: signed out, sign in first; signed in, a short
 * note for the host and Ask to join, then where the request stands (waiting,
 * accepted, declined) with Take back while it waits. The host sees a link
 * to answer requests in Me.
 */
export function JoinPanel({ gameId, full, link, onChange }: { gameId: string; full: boolean; link: string; onChange: () => void }) {
  const theme = useTheme();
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

  if (session === undefined) return null;

  if (!session) {
    return (
      <Card>
        <ThemedText type="smallBold">Want to play?</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Sign in with Google to ask the host. You will see their answer in Me.
        </ThemedText>
        <View style={styles.row}>
          <Button
            label="Sign in to ask to join"
            loading={busy}
            onPress={async () => {
              setBusy(true);
              try {
                await askSignIn();
              } finally {
                setBusy(false);
              }
            }}
          />
        </View>
      </Card>
    );
  }

  if (!state) return null;

  if (state.kind === 'host') return <HostPanel gameId={gameId} onChange={onChange} />;

  if (state.kind === 'login' || state.kind === 'error') {
    return (
      <Card>
        <ThemedText type="smallBold">{state.kind === 'login' ? 'TapTurf did not accept this sign-in' : 'Could not check your request'}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {state.kind === 'login' ? 'Log in once on tapturf.in with the same Google account so it has a TapTurf account.' : state.error}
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
        <ThemedText type="smallBold" style={s === 'accepted' ? { color: theme.primary } : undefined}>
          {s === 'accepted' ? "You're in! 🎉" : s === 'declined' ? 'The host said no this time' : 'Request sent'}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {s === 'accepted' ? 'See you on the turf. The host may post updates here.' : s === 'declined' ? 'Find another game in the Games tab.' : 'Waiting for the host to answer. You will get an alert in Me.'}
        </ThemedText>
        {s === 'pending' ? (
          <View style={styles.row}>
            <Button
              label="Take back"
              variant="secondary"
              loading={busy}
              onPress={async () => {
                if (!(await confirm('Take back your request?', 'The host will no longer see it.', 'Take back'))) return;
                setBusy(true);
                const err = await withdrawRequest(state.id);
                setBusy(false);
                if (err) Alert.alert('That did not go through', err);
                await read();
              }}
            />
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
        <ThemedText type="small" themeColor="textSecondary">
          Find another one in the Games tab.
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
      <TextField label="Note for the host (optional)" value={note} onChangeText={setNote} placeholder="I can bring a ball" maxLength={280} />
      <View style={styles.row}>
        <Button
          label="Ask to join"
          loading={busy}
          onPress={async () => {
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
          }}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', marginTop: Spacing.two },
});

/** The host's own tools: requests, post an update to the players, call the game off. */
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
        <ThemedText type="small" style={{ color: theme.primary }}>
          {said}
        </ThemedText>
      ) : null}
      <View style={styles.row}>
        <Button label="Call off this game" variant="danger" onPress={() => void cancel()} loading={busy === 'cancel'} disabled={busy !== null} />
      </View>
    </Card>
  );
}
