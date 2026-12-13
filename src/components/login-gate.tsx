import { Image } from 'expo-image';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { askSignIn } from '@/components/live-panel';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { readKey, writeKey } from '@/lib/store';
import { supabase } from '@/lib/supabase';

/** Set once the first-start screen is done: signed in, or skipped. */
export const GATE_KEY = 'tapturf_first_start_done_v1';

const SITE = 'https://www.tapturf.in';

/**
 * Should the first-start screen show? Only when it was never done on this
 * phone and nobody is signed in (people already signed in skip it).
 */
export async function needsGate(): Promise<boolean> {
  if ((await readKey(GATE_KEY)) === '1') return false;
  const { data } = await supabase().auth.getSession();
  if (data.session) {
    await writeKey(GATE_KEY, '1');
    return false;
  }
  return true;
}

/**
 * The first-start screen: nothing but signing in (which also makes a new
 * TapTurf account) and a small Skip for now, since the tools and the scorer
 * work without an account. It sits over the app, so a link the app was
 * opened with is still there underneath once it is done.
 */
export function LoginGate({ onDone }: { onDone: () => void }) {
  const theme = useTheme();
  const [busy, setBusy] = useState(false);

  const finish = async () => {
    await writeKey(GATE_KEY, '1');
    onDone();
  };

  const google = async () => {
    setBusy(true);
    try {
      if (await askSignIn()) await finish();
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.background }]}>
      <SafeAreaView style={styles.fill}>
        <View style={styles.middle}>
          <Image source={require('@/assets/images/tapturf-logo.webp')} style={styles.logo} contentFit="contain" accessibilityLabel="TapTurf" />
          <ThemedText themeColor="textSecondary" style={styles.center}>
            Sign in or create your account
          </ThemedText>
        </View>
        <View style={styles.bottom}>
          <Button label="Continue with Google" onPress={google} loading={busy} />
          <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
            New to TapTurf? The same button makes your account.
          </ThemedText>
          <Pressable onPress={() => void finish()} accessibilityRole="button" hitSlop={12} style={styles.skip}>
            <ThemedText type="small" style={{ color: theme.textSecondary, textDecorationLine: 'underline' }}>
              Skip for now
            </ThemedText>
          </Pressable>
          <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
            By continuing you agree to the{' '}
            <ThemedText type="small" style={{ color: theme.primary }} onPress={() => void WebBrowser.openBrowserAsync(`${SITE}/terms`).catch(() => {})}>
              Terms
            </ThemedText>{' '}
            and{' '}
            <ThemedText type="small" style={{ color: theme.primary }} onPress={() => void WebBrowser.openBrowserAsync(`${SITE}/privacy`).catch(() => {})}>
              Privacy policy
            </ThemedText>
            .
          </ThemedText>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, paddingHorizontal: Spacing.four, justifyContent: 'space-between' },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.two },
  bottom: { gap: Spacing.three, paddingBottom: Spacing.four, alignItems: 'stretch' },
  logo: { width: 240, height: 215 },
  center: { textAlign: 'center' },
  skip: { alignSelf: 'center', padding: Spacing.one },
});
