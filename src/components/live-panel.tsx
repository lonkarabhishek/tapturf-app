import { useState } from 'react';
import { Alert, Pressable, Share, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { appleAvailable, returnUrl, signInWithApple, signInWithGoogle, signOut, type SignInResult } from '@/lib/auth';
import { openPhoneSheet } from '@/components/phone-sign-in';
import { liveLinkUrl, type useLiveLink } from '@/lib/liveSend';

/**
 * "Live on tapturf.in" for the cricket scorer and the sport scoreboards:
 * Go live (Google sign-in first when needed), then the link, whether
 * followers have the latest, Share link and Stop live.
 */

/** On an iPhone with Sign in with Apple ready: Apple or Google, the person's choice. Otherwise Google. */
async function chooseSignIn(): Promise<SignInResult> {
  const apple = await appleAvailable();
  const pick = await new Promise<'apple' | 'google' | 'phone' | null>((resolve) =>
    Alert.alert('Sign in to TapTurf', 'New to TapTurf? Any of these makes your account. Signed up on tapturf.in with your number? Use phone.', [
      ...(apple ? [{ text: 'Continue with Apple', onPress: () => resolve('apple') }] : []),
      { text: 'Continue with Google', onPress: () => resolve('google') },
      { text: 'Continue with phone number', onPress: () => resolve('phone') },
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) },
    ]),
  );
  if (pick === 'phone') return (await openPhoneSheet('signin')) ? { ok: true, created: false, name: null } : { cancelled: true };
  return pick === 'apple' ? signInWithApple() : pick === 'google' ? signInWithGoogle() : { cancelled: true };
}

/** Ask for sign-in (Apple or Google on an iPhone, Google elsewhere), saying plainly why it did not work. True when signed in. */
export async function askSignIn(): Promise<boolean> {
  return handleSignIn(await chooseSignIn());
}

/** Google straight away (the Me tab's own Google button), with the same answers. */
export async function askGoogle(): Promise<boolean> {
  return handleSignIn(await signInWithGoogle());
}

function handleSignIn(r: SignInResult): boolean {
  if ('ok' in r) {
    // A brand-new TapTurf account was just made for this Google account.
    if (r.created) Alert.alert(`Welcome to TapTurf${r.name ? `, ${r.name.split(' ')[0]}` : ''}`, 'Your account is ready. You can change your name, photo and username in Settings and profile, from the Me tab.');
    return true;
  }
  if ('cancelled' in r) return false;
  if ('notBack' in r) {
    Alert.alert(
      'Sign-in did not come back',
      __DEV__
        ? `If Google sent you to the tapturf.in website, Supabase does not allow this app's return address yet. Add it under Authentication, URL Configuration, Redirect URLs:\n\n${returnUrl()}`
        : 'Please try again. If it keeps happening, sign in from the Me tab first.',
    );
    return false;
  }
  Alert.alert('Could not sign in', r.error);
  return false;
}

export function LivePanel({ live, signedInAs, what }: { live: ReturnType<typeof useLiveLink>; signedInAs: string | null; what: string }) {
  const theme = useTheme();
  const [busy, setBusy] = useState(false);
  const s = live.state;

  const goLive = async () => {
    setBusy(true);
    try {
      if (!signedInAs && !(await askSignIn())) return;
      const r = await live.start();
      if (r === 'login') {
        Alert.alert('Sign-in not accepted', 'Sign out and sign in again. If it keeps happening, tell us from Settings, Help and feedback.');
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
          {what} Needs Google sign-in.
        </ThemedText>
        <View style={styles.row}>
          <Button label={s.kind === 'starting' || busy ? 'Starting...' : 'Go live'} onPress={goLive} disabled={s.kind === 'starting' || busy} />
        </View>
        {/* Setup help for the developer only, players never need to see it. */}
        {__DEV__ && !signedInAs ? (
          <ThemedText type="small" themeColor="textSecondary" selectable>
            Sign-in return address: {returnUrl()}
          </ThemedText>
        ) : null}
        {signedInAs ? (
          <Pressable
            onPress={() =>
              Alert.alert('Sign out?', 'You can sign in again any time.', [
                { text: 'Stay', style: 'cancel' },
                {
                  text: 'Sign out',
                  style: 'destructive',
                  onPress: () => signOut(),
                },
              ])
            }
            accessibilityRole="button"
            hitSlop={8}>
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
      <ThemedText type="smallBold" style={{ color: theme.link }}>
        Live · {url.replace(/^https:\/\/(www\.)?/, '')}
      </ThemedText>
      <ThemedText type="small" style={{ color: s.problem ? theme.danger : theme.textSecondary }}>
        {s.link.closed ? 'Closed.' : (s.problem ?? (s.synced ? 'Followers have the latest score.' : 'Sending...'))}
      </ThemedText>
      <View style={styles.row}>
        <Button label="Share link" variant="secondary" onPress={() => Share.share({ message: `Follow the match live: ${url}` }).catch(() => {})} />
        <Button
          label="Stop live"
          variant="secondary"
          onPress={() =>
            Alert.alert('Stop the live link?', 'Followers will see the match has stopped. Scoring carries on here.', [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Stop',
                style: 'destructive',
                onPress: () => void live.stop(),
              },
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

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.two },
});
