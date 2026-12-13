import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Segmented, SwitchRow, TextField } from '@/components/inputs';
import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { askSignIn } from '@/components/live-panel';
import { useSession } from '@/lib/auth';
import { fetchProfile } from '@/lib/me';
import { errorText, register } from '@/lib/auctionApi';
import { useAuction } from '@/lib/useAuction';
import { AUCTION_CODE_RE, NOTE_MAX, PLAYER_MAX, ROLE_LABEL, ROLES, type Role, type Stats } from '@/shared/auction/types';

/**
 * A player puts their own name in (website /auction/<code>/register). The
 * website asks for sign-in first; the name waits for the organiser's yes and
 * is shown to nobody until then. A photo is not offered here yet.
 */

type RoleChoice = Role | 'none';
const ROLE_OPTIONS: { value: RoleChoice; label: string }[] = [
  { value: 'none', label: 'Any' },
  ...ROLES.map((r) => ({ value: r as RoleChoice, label: ROLE_LABEL[r].replace('Wicketkeeper', 'Keeper').replace('All-rounder', 'All-round') })),
];
const num = (x: string) => (x.trim() === '' ? undefined : Math.min(99_999, Number(x.replace(/[^0-9]/g, '')) || 0));

export default function AuctionRegisterScreen() {
  const theme = useTheme();
  const { code } = useLocalSearchParams<{ code: string }>();
  const ok = !!code && AUCTION_CODE_RE.test(code);
  const { view: a, gone } = useAuction(ok ? code : null);
  const session = useSession();
  const [name, setName] = useState('');
  const [role, setRole] = useState<RoleChoice>('none');
  const [matches, setMatches] = useState('');
  const [runs, setRuns] = useState('');
  const [wickets, setWickets] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  // "Show my TapTurf profile and medals on my player card": offered only when the profile can be tagged (website RegisterForm).
  const [me, setMe] = useState<{ username: string } | null>(null);
  const [tagMe, setTagMe] = useState(true);
  const uid = session?.user?.id ?? null;
  useEffect(() => {
    if (!uid) return;
    let on = true;
    void fetchProfile().then((p) => {
      if (on && p.ok && p.data.username && p.data.taggable !== false) setMe({ username: p.data.username });
    });
    return () => {
      on = false;
    };
  }, [uid]);

  if (!ok || gone) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Register' }} />
        <Notice title="Auction not found" body="It may have been taken down." />
      </Screen>
    );
  }
  if (!a || session === undefined) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Register' }} />
        <Loading />
      </Screen>
    );
  }
  if (!a.settings.registration || a.status === 'done' || a.status === 'removed') {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Register' }} />
        <Notice title="Registration is closed" body={`${a.name} is not taking new players.`} />
      </Screen>
    );
  }
  if (done) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Register' }} />
        <Card>
          <ThemedText type="smallBold">You are in the queue</ThemedText>
          <ThemedText type="small">The organiser of {a.name} will see your name and add you to the list. Nobody else sees it until then.</ThemedText>
        </Card>
        <View style={styles.row}>
          <Button label="Back to the auction" onPress={() => router.back()} />
        </View>
      </Screen>
    );
  }

  const submit = async () => {
    setError(null);
    if (!name.trim()) {
      setError('Put in your name.');
      return;
    }
    if (!session && !(await askSignIn())) return;
    setBusy(true);
    const stats: Stats = {};
    const m = num(matches);
    const r = num(runs);
    const w = num(wickets);
    if (m !== undefined) stats.matches = m;
    if (r !== undefined) stats.runs = r;
    if (w !== undefined) stats.wickets = w;
    if (note.trim()) stats.note = note.trim().slice(0, NOTE_MAX);
    const res = await register(code, { name: name.trim().slice(0, PLAYER_MAX), role: role === 'none' ? null : role, stats, ...(me && uid && tagMe ? { profile: true as const } : {}) });
    setBusy(false);
    if ('ok' in res) setDone(true);
    else if (res.error === 'mine') setError('This account has already put in 5 names for this auction.');
    else if (res.error === 'login') setError('TapTurf did not accept this sign-in. Sign out and sign in again. If it keeps happening, tell us from Settings, Help and feedback.');
    else setError(errorText(res.error, res.field));
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Register' }} />
      <ThemedText type="subtitle">{a.name}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Put your name in for this auction. The organiser adds you to the list. Needs Google sign-in.
      </ThemedText>
      <TextField label="Your name" value={name} onChangeText={setName} maxLength={PLAYER_MAX} />
      <ThemedText type="smallBold">You play as</ThemedText>
      <Segmented options={ROLE_OPTIONS} value={role} onChange={setRole} />
      <View style={styles.row}>
        <View style={styles.flex}>
          <TextField label="Matches" value={matches} onChangeText={setMatches} keyboardType="number-pad" />
        </View>
        <View style={styles.flex}>
          <TextField label="Runs" value={runs} onChangeText={setRuns} keyboardType="number-pad" />
        </View>
        <View style={styles.flex}>
          <TextField label="Wickets" value={wickets} onChangeText={setWickets} keyboardType="number-pad" />
        </View>
      </View>
      <TextField label="A line about you (optional)" value={note} onChangeText={setNote} maxLength={NOTE_MAX} placeholder="Opening bat, left arm spin" />
      {me && uid ? (
        <>
          <SwitchRow label="Show my TapTurf profile and medals on my player card" value={tagMe} onChange={setTagMe} />
          <ThemedText type="small" themeColor="textSecondary">{`Anyone watching the auction can open @${me.username} from your card. Turn it off for a friend's name.`}</ThemedText>
        </>
      ) : null}
      {error ? <ThemedText style={{ color: theme.danger }}>{error}</ThemedText> : null}
      <View style={styles.row}>
        <Button label={busy ? 'Sending...' : session ? 'Put my name in' : 'Sign in and put my name in'} onPress={submit} disabled={busy} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.two },
  flex: { flex: 1 },
});
