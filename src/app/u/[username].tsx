import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState } from 'react';
import { Platform, Share, StyleSheet, View } from 'react-native';
import { WebView, type WebViewNavigation } from 'react-native-webview';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { MEDAL_BY_ID, MedalCoin, TONE } from '@/components/medal';
import { Loading, Notice } from '@/components/notice';
import { TennisBall } from '@/components/tennis-ball';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { fetchPublicProfile, joined, profileUrl, type PublicProfile } from '@/lib/profile';
import { shortDay } from '@/lib/passport';
import { Icon } from '@/components/icons';

/**
 * A player's full profile, in the app: the website's own /u/<username> page
 * (every number, medal and cricket stat; the website works those out on its
 * server with a key the app must not hold), shown in an app screen with the
 * website's top bar, bottom bar, footer and Ask button hidden. Links that
 * leave the profile open in the browser sheet. If the page cannot load (or
 * on web, which has no WebView), the app's own summary shows instead.
 */

// Hides the website's own navigation inside the app: the sticky top bar, the bottom bar and Ask button (data-bottom-bar) and the footer.
const HIDE_SITE_CHROME = `(function(){var s=document.createElement('style');s.textContent='body>div header.sticky,header.sticky,[data-bottom-bar],footer{display:none!important}main{padding-bottom:24px!important}';(document.head||document.documentElement).appendChild(s);})();true;`;

const isProfileUrl = (url: string) => /^https:\/\/(www\.)?tapturf\.in\/u\/[A-Za-z0-9_]+\/?(\?.*)?(#.*)?$/.test(url);

export default function ProfileScreen() {
  const params = useLocalSearchParams<{ username: string }>();
  const username = String(params.username ?? '');
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);

  if (Platform.OS === 'web' || failed || !USERNAME_OK.test(username)) return <ProfileSummary />;

  const onRequest = (r: WebViewNavigation) => {
    // Frames inside the page, the profile itself, and Vercel's own visitor check stay in the app.
    if ((r as WebViewNavigation & { isTopFrame?: boolean }).isTopFrame === false) return true;
    if (isProfileUrl(r.url) || r.url === 'about:blank' || /^https:\/\/(www\.)?tapturf\.in\/\.well-known\/vercel\//.test(r.url)) return true;
    if (/^https?:\/\//.test(r.url)) void WebBrowser.openBrowserAsync(r.url);
    return false;
  };

  return (
    <View style={styles.webWrap}>
      <Stack.Screen options={{ title: 'Profile' }} />
      <WebView
        source={{ uri: profileUrl(username) }}
        style={styles.web}
        injectedJavaScriptBeforeContentLoaded={HIDE_SITE_CHROME}
        injectedJavaScript={HIDE_SITE_CHROME}
        onShouldStartLoadWithRequest={onRequest}
        onLoadEnd={() => setLoading(false)}
        onError={() => setFailed(true)}
        onHttpError={(e) => {
          if (e.nativeEvent.statusCode >= 500) setFailed(true);
        }}
        pullToRefreshEnabled
        allowsBackForwardNavigationGestures={false}
        setSupportMultipleWindows={false}
      />
      {loading ? (
        <View style={styles.webLoading} pointerEvents="none">
          <TennisBall size={30} />
        </View>
      ) : null}
    </View>
  );
}

const USERNAME_OK = /^[A-Za-z][A-Za-z0-9_]{2,19}$/;

/**
 * The app's own summary of a public profile: photo, name, verified tick,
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

function ProfileSummary() {
  const params = useLocalSearchParams<{ username: string; medal?: string; medals?: string; together?: string; last?: string }>();
  const username = String(params.username ?? '');
  const medal = params.medal && MEDAL_BY_ID.has(params.medal) ? MEDAL_BY_ID.get(params.medal)! : null;
  const medals = num(params.medals);
  const together = num(params.together);
  const theme = useTheme();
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
              <Icon name="people" size={20} color={theme.text} />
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
            <Button label="Share profile" variant="secondary" onPress={() => Share.share({ message: `${state.profile.name} on TapTurf: ${profileUrl(state.profile.u)}` }).catch(() => {})} />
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
  const colors: [string, string, string] = tone ? [tone[0], tone[1], '#17211C'] : ['#4E7A5E', '#2A3B30', '#16211A'];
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
  webWrap: { flex: 1 },
  web: { flex: 1 },
  webLoading: { ...StyleSheet.absoluteFill, alignItems: 'center', paddingTop: 120 },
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
