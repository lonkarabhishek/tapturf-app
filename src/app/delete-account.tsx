import { router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { askSignIn } from '@/components/live-panel';
import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { signOut, useSession } from '@/lib/auth';
import { deletionAsk, deletionCheck, deletionKeep, type Deletion } from '@/lib/deletion';
import { haptic } from '@/lib/haptics';
import { CLOSE_COPY, doneLine, effectLines, errorLine, gateLine } from '@/shared/account/close';

/**
 * Delete my account (the website's /delete-account, the same three calls
 * and words: shared/account/close.ts). It first asks what deleting this
 * account would do and says only what is true, then one tick and one
 * button. Asking stops this phone's notifications and signs it out; the
 * account is erased after 7 days unless Keep my account is tapped.
 */
export default function DeleteAccountScreen() {
  const theme = useTheme();
  const session = useSession();
  const [state, setState] = useState<Deletion | null>(null);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;
    let live = true;
    void deletionCheck().then((d) => live && setState(d));
    return () => {
      live = false;
    };
  }, [session]);

  const ask = async () => {
    if (!agree || busy) return;
    setBusy(true);
    setError(null);
    const r = await deletionAsk();
    if ('state' in r && r.state === 'waiting') {
      haptic.success();
      setDone(r.due);
      // Signing out brings the sign-in screen back over everything, so say when it will be erased first.
      const due = r.due;
      if (Platform.OS === 'web') await signOut();
      else Alert.alert(CLOSE_COPY.doneTitle, `${doneLine(due)} ${CLOSE_COPY.doneKeep}`, [{ text: 'OK', onPress: () => void signOut() }], { cancelable: false });
    } else {
      setError(errorLine('error' in r ? r.error : null));
    }
    setBusy(false);
  };

  const keep = async () => {
    setBusy(true);
    setError(null);
    const r = await deletionKeep();
    if ('state' in r && r.state === 'none') {
      haptic.success();
      setState(await deletionCheck());
      setError(CLOSE_COPY.kept);
    } else setError(errorLine('error' in r ? r.error : null));
    setBusy(false);
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: CLOSE_COPY.title }} />
      {done ? (
        <Card>
          <ThemedText type="subtitle">{CLOSE_COPY.doneTitle}</ThemedText>
          <ThemedText>{doneLine(done)}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {`${CLOSE_COPY.doneOut} Notifications on this phone are off. ${CLOSE_COPY.doneKeep}`}
          </ThemedText>
          <Button label="Done" onPress={() => router.replace('/')} />
        </Card>
      ) : session === undefined ? (
        <Loading />
      ) : !session ? (
        <Card>
          <ThemedText>{CLOSE_COPY.lead}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {CLOSE_COPY.outLead}
          </ThemedText>
          <Button label="Continue with Google" onPress={() => void askSignIn()} />
        </Card>
      ) : !state ? (
        <Loading />
      ) : 'error' in state ? (
        <Notice title="Could not check your account" body={errorLine(state.error)} onRetry={() => void deletionCheck().then(setState)} />
      ) : state.state === 'waiting' ? (
        <Card>
          <ThemedText type="subtitle">{CLOSE_COPY.gateTitle}</ThemedText>
          <ThemedText>{gateLine(state.due)}</ThemedText>
          <Button label={busy ? CLOSE_COPY.keeping : CLOSE_COPY.back} onPress={() => void keep()} loading={busy} />
        </Card>
      ) : 'can' in state && state.can === false ? (
        <Notice title="This account can't be deleted here" body={CLOSE_COPY.team} />
      ) : (
        <>
          <ThemedText>{CLOSE_COPY.lead}</ThemedText>
          {'effects' in state && effectLines(state.effects).length ? (
            <Card>
              {effectLines(state.effects).map((l) => (
                <ThemedText key={l} type="small">
                  {`• ${l}`}
                </ThemedText>
              ))}
            </Card>
          ) : null}
          <Card>
            {[
              [CLOSE_COPY.nowHead, `${CLOSE_COPY.now} Notifications on this phone stop.`],
              [CLOSE_COPY.waitHead, CLOSE_COPY.wait],
              [CLOSE_COPY.thenHead, CLOSE_COPY.then],
            ].map(([h, b]) => (
              <View key={h} style={styles.step}>
                <ThemedText type="smallBold">{h}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {b}
                </ThemedText>
              </View>
            ))}
            <ThemedText type="small" themeColor="textSecondary">
              {CLOSE_COPY.stays}
            </ThemedText>
          </Card>
          <Pressable onPress={() => setAgree((v) => !v)} accessibilityRole="checkbox" accessibilityState={{ checked: agree }} style={styles.agree}>
            <View
              style={[
                styles.box,
                {
                  borderColor: theme.text,
                  backgroundColor: agree ? theme.danger : 'transparent',
                },
              ]}>
              {agree ? <ThemedText style={styles.tick}>✓</ThemedText> : null}
            </View>
            <ThemedText type="small" style={styles.flex}>
              {CLOSE_COPY.agree}
            </ThemedText>
          </Pressable>
          <Button label={busy ? CLOSE_COPY.asking : CLOSE_COPY.ask} variant="danger" onPress={() => void ask()} disabled={!agree} loading={busy} />
        </>
      )}
      {error ? (
        <ThemedText
          type="small"
          style={{
            color: error === CLOSE_COPY.kept ? theme.primary : theme.danger,
          }}>
          {error}
        </ThemedText>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  step: { gap: 2, marginBottom: Spacing.two },
  agree: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: 48,
  },
  box: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tick: { color: '#fff', fontWeight: '800', fontSize: 14, lineHeight: 18 },
});
