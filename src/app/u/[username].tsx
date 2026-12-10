import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { MEDAL_BY_ID, MedalCoin, TONE } from '@/components/medal';
import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { fetchPublicProfile, joined, profileUrl, type PublicProfile } from '@/lib/profile';
import { shortDay } from '@/lib/passport';

/**
 * A player's public profile in the app: photo, name, verified tick,
 * @username and when they joined (profile_get), dressed in their top
 * medal's colours when the page that opened it knew it (the Turfers list,
 * an auction player card). From the Turfers list it also says how many
 * games you played together. The full profile (numbers, every medal,
 * cricket stats) is on tapturf.in, one tap away.
 *
 * Params: username; medal (a medal id), medals (how many), together, last (India date): all optional.
 */

type State = { kind: 'loading' } | { kind: 'ok'; profile: PublicProfile } | { kind: 'error'; missing: boolean; error: string };

const num = (v: string | undefined) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : 0;
};

export default function ProfileScreen() {
  const params = useLocalSearchParams<{ username: string; medal?: string; medals?: string; together?: string; last?: string }>();
  const username = String(params.username ?? '');
  const medal = params.medal && MEDAL_BY_ID.has(params.medal) ? MEDAL_BY_ID.get(params.medal)! : null;
  const medals = num(params.medals);
  const together = num(params.together);
  const last = typeof params.last === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(params.last) ? params.last : '';
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const r = await fetchPublicProfile(username);
    if (r.ok && 'movedTo' in r) {
      router.setParams({ username: r.movedTo });
      return;
    }
    setState(r.ok ? { kind: 'ok', profile: r.profile } : { kind: 'error', missing: r.missing, error: r.error });
  }, [username]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const openFull = () => void WebBrowser.openBrowserAsync(profileUrl(state.kind === 'ok' ? state.profile.u : username));

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: 'Profile' }} />
      {state.kind === 'loading' ? <Loading /> : null}
      {state.kind === 'error' ? (
        state.missing ? (
          <Notice title="No profile to show" body="This player has no public profile, or turned it off." />
        ) : (
          <Notice title="Could not load" body={state.error} onRetry={() => void load()} />
        )
      ) : null}
      {state.kind === 'ok' ? (
        <>
          <Hero p={state.profile} tone={medal ? (TONE[medal.art.tone] ?? null) : null} medalId={medal?.id ?? null} />

          {together ? (
            <Card style={styles.row}>
              <ThemedText style={styles.rowIcon}>🤝</ThemedText>
              <View style={styles.flex}>
                <ThemedText style={styles.rowTitle}>{together === 1 ? 'You played 1 game together' : `You played ${together} games together`}</ThemedText>
                {last ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    Last on {shortDay(last)}
                  </ThemedText>
                ) : null}
              </View>
            </Card>
          ) : null}

          {medal ? (
            <Card style={styles.row}>
              <MedalCoin id={medal.id} size={56} />
              <View style={styles.flex}>
                <ThemedText type="small" themeColor="textSecondary">
                  TOP MEDAL
                </ThemedText>
                <ThemedText style={styles.rowTitle}>{medal.name}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {medal.blurb}
                  {medals > 1 ? ` · ${medals} medals in all` : ''}
                </ThemedText>
              </View>
            </Card>
          ) : null}

          <View style={styles.buttons}>
            <Button label="Full profile on TapTurf" onPress={openFull} />
          </View>
          <View style={styles.buttons}>
            <Button
              label="Share profile"
              variant="secondary"
              onPress={() => Share.share({ message: `${state.profile.name} on TapTurf: ${profileUrl(state.profile.u)}` }).catch(() => {})}
            />
          </View>
          <ThemedText type="small" themeColor="textSecondary" style={styles.note}>
            Their games, Turfers, every medal and cricket stats are on the full profile.
          </ThemedText>
        </>
      ) : null}
    </Screen>
  );
}

function Hero({ p, tone, medalId }: { p: PublicProfile; tone: [string, string] | null; medalId: string | null }) {
  const since = joined(p.since);
  const colors: [string, string, string] = tone ? [tone[0], tone[1], '#0B1F1D'] : ['#14C2B2', '#00877C', '#0B4D47'];
  return (
    <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
      <View>
        <View style={styles.ring}>
          {p.photo ? (
            <Image source={{ uri: p.photo }} style={styles.photo} contentFit="cover" />
          ) : (
            <View style={[styles.photo, styles.initialWrap]}>
              <ThemedText style={styles.initial}>{p.name.slice(0, 1).toUpperCase()}</ThemedText>
            </View>
          )}
        </View>
        {medalId ? (
          <View style={styles.corner}>
            <MedalCoin id={medalId} size={34} />
          </View>
        ) : null}
      </View>
      <View style={styles.nameRow}>
        <ThemedText style={styles.name} numberOfLines={2}>
          {p.name}
        </ThemedText>
        {p.verified ? (
          <View style={styles.tick} accessibilityLabel="Verified">
            <ThemedText style={styles.tickText}>✓</ThemedText>
          </View>
        ) : null}
      </View>
      <ThemedText style={styles.handle}>@{p.u}</ThemedText>
      {since ? <ThemedText style={styles.since}>{since}</ThemedText> : null}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: 24, paddingVertical: Spacing.five, paddingHorizontal: Spacing.four, alignItems: 'center', gap: 4 },
  ring: { padding: 4, borderRadius: 64, backgroundColor: 'rgba(255,255,255,0.35)', marginBottom: Spacing.two },
  photo: { width: 112, height: 112, borderRadius: 56 },
  initialWrap: { backgroundColor: 'rgba(0,0,0,0.25)', alignItems: 'center', justifyContent: 'center' },
  initial: { color: '#fff', fontSize: 44, lineHeight: 52, fontWeight: 800 },
  corner: { position: 'absolute', right: -2, bottom: 6 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%' },
  name: { color: '#fff', fontSize: 26, lineHeight: 32, fontWeight: 800, textAlign: 'center', flexShrink: 1, textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } },
  tick: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#1D9BF0', alignItems: 'center', justifyContent: 'center' },
  tickText: { color: '#fff', fontSize: 13, lineHeight: 16, fontWeight: 900 },
  handle: { color: '#fff', fontSize: 16, fontWeight: 600, textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } },
  since: { color: 'rgba(255,255,255,0.9)', fontSize: 13, textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  rowIcon: { fontSize: 28, lineHeight: 34 },
  rowTitle: { fontSize: 16, fontWeight: 700 },
  flex: { flex: 1, gap: 2 },
  buttons: { flexDirection: 'row' },
  note: { textAlign: 'center' },
});
