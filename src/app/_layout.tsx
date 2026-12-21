import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider, type ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { loadClearedPhotos } from '@/lib/turfPhotos';
import { useColorScheme } from '@/hooks/use-color-scheme';

import { GATE_KEY, LoginGate, needsGate } from '@/components/login-gate';
import { WhatsNewSheet } from '@/components/whats-new';
import { familyOf, useFontPref } from '@/lib/fontPref';
import { readKey } from '@/lib/store';
import { markWhatsNewSeen, whatsNewToShow, type WhatsNewEntry } from '@/lib/whatsNew';
import { Colors } from '@/constants/theme';
import { Alert, Platform, Pressable, View } from 'react-native';
import { Text } from '@/components/app-text';
import { listenForTaps, markPushAsked, pushNeverAsked, resumePush, turnPushOn } from '@/lib/push';
import { PlayerStatsHost } from '@/components/player-stats-sheet';
import { PhoneSheetHost } from '@/components/phone-sign-in';
import { askAfterSignIn } from '@/lib/profileAsks';
import { afterWelcome } from '@/lib/welcome';
import { currentAuth, onAuthChange } from '@/lib/auth';
import { freshStartUpdate } from '@/lib/launchUpdate';

SplashScreen.preventAutoHideAsync();

/**
 * The tabs are always the bottom of the stack (the site owner, 21 Dec 2026: "if link is opened in the app we dont get
 * any back option", "No way to come out from tournament like to go to home or any other tab!"). A tapturf.in or
 * tapturf:// link that opens the app straight onto a tournament, a live score or a turf puts Home under it, so the
 * header's back arrow is there and leads to the tabs.
 */
export const unstable_settings = { initialRouteName: '(tabs)' };

/** A screen that fails to draw shows this instead of a blank page: try again, or go Home. */
export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16, backgroundColor: Colors.light.background }}>
      <Text style={{ fontSize: 22, fontWeight: '800', color: Colors.light.text, textAlign: 'center' }}>Something went wrong</Text>
      <Text style={{ fontSize: 15, color: Colors.light.textSecondary, textAlign: 'center' }}>This screen could not open. Your matches and scores on this phone are safe.</Text>
      <Pressable onPress={() => void retry()} accessibilityRole="button" style={{ backgroundColor: Colors.light.primary, borderRadius: 999, paddingHorizontal: 28, paddingVertical: 14 }}>
        <Text style={{ color: '#F6F1E7', fontWeight: '700', fontSize: 16 }}>Try again</Text>
      </Pressable>
      <Pressable onPress={() => router.replace('/')} accessibilityRole="button" style={{ padding: 10 }}>
        <Text style={{ color: Colors.light.text, textDecorationLine: 'underline' }}>Go to Home</Text>
      </Pressable>
    </View>
  );
}

export default function RootLayout() {
  const fontFamily = familyOf(useFontPref().face);
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const c = Colors[scheme];

  // A tapped notification opens its game or the inbox.
  useEffect(() => listenForTaps(), []);
  // Which owner photos are cleared to show (src/lib/turfPhotos.ts): none until this answers.
  useEffect(() => {
    void loadClearedPhotos();
  }, []);

  // Signed in (at start, or a sign-in now): notifications back on if this phone wanted them; with no choice made yet,
  // ask once. A sign-out stops this phone's notifications for the account but keeps the choice (src/lib/push.ts).
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let asking = false;
    const onSignedIn = async () => {
      await resumePush();
      // Not over the welcome (src/components/welcome.tsx): its first time in the app, an account sees that first.
      const who = await currentAuth();
      if (who) await afterWelcome(who.userId);
      // The one-time asks for a missing phone number or email (src/lib/profileAsks.ts): after the notifications
      // question when that is asked now, else once the sign-in settles. Never two questions at once.
      if (asking || !(await pushNeverAsked())) {
        setTimeout(() => void askAfterSignIn(), 2500);
        return;
      }
      asking = true;
      await markPushAsked();
      setTimeout(
        () =>
          Alert.alert('Turn on notifications?', 'Get a notification when someone asks to join your game, when you are let in, and when a game you are in changes.', [
            { text: 'Not now', style: 'cancel', onPress: () => setTimeout(() => void askAfterSignIn(), 800) },
            { text: 'Turn on', onPress: () => void turnPushOn().finally(() => setTimeout(() => void askAfterSignIn(), 800)) },
          ]),
        1200,
      );
    };
    void currentAuth().then((a) => {
      if (a) void onSignedIn();
    });
    return onAuthChange((event) => {
      if (event === 'SIGNED_IN') void onSignedIn();
    });
  }, []);

  // First start: the sign-in screen over the app until signed in or skipped. The splash stays up while this is read.
  const [gate, setGate] = useState<boolean | null>(null);
  // What's New: read before the gate decides (a first start has no gate key yet), shown once the gate is gone.
  const [news, setNews] = useState<WhatsNewEntry | null>(null);
  useEffect(() => {
    readKey(GATE_KEY)
      .then((k) => whatsNewToShow(k !== '1'))
      .then(setNews)
      .catch(() => {});
  }, []);
  const closeNews = () => {
    if (news) void markWhatsNewSeen(news.id);
    setNews(null);
  };
  useEffect(() => {
    // Read before needsGate, which marks it: is this the phone's first start?
    const first = readKey(GATE_KEY)
      .then((k) => k !== '1')
      .catch(() => false);
    first
      .then(() => needsGate())
      .catch(() => false)
      // The sign-in screen is the first thing a new install shows: get today's version first (src/lib/launchUpdate.ts).
      .then(async (show) => {
        if (show && (await first) && Platform.OS !== 'web') await freshStartUpdate();
        return show;
      })
      .then((show) => {
        setGate(show);
        SplashScreen.hideAsync();
      });
  }, []);

  // Signing out brings the sign-in screen back, over the Home tab.
  useEffect(() => {
    return onAuthChange((event) => {
      if (event !== 'SIGNED_OUT') return;
      if (router.canDismiss()) router.dismissAll();
      setGate(true);
    });
  }, []);

  return (
    <ThemeProvider
      value={{
        ...base,
        colors: {
          ...base.colors,
          primary: c.primary,
          background: c.background,
          card: c.background,
          text: c.text,
          border: c.border,
        },
      }}>
      <Stack
        screenOptions={({ navigation }) => ({
          headerTintColor: c.primary,
          headerTitleStyle: { color: c.text, ...(fontFamily ? { fontFamily } : null) },
          headerBackButtonDisplayMode: 'minimal',
          // Nothing under this screen (a link opened it on its own): a Home button where the back arrow would be.
          ...(navigation.canGoBack()
            ? null
            : {
                headerLeft: () => (
                  <Pressable onPress={() => router.replace('/')} accessibilityRole="button" accessibilityLabel="Home" hitSlop={10} style={{ paddingRight: 12, paddingVertical: 6 }}>
                    <Text style={{ color: c.primary, fontSize: 17, fontWeight: '600' }}>Home</Text>
                  </Pressable>
                ),
              }),
        })}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Home' }} />
        <Stack.Screen name="tools/cricket-toss" options={{ title: 'Cricket toss' }} />
        <Stack.Screen name="tools/umpire-counter" options={{ title: 'Umpire counter' }} />
        <Stack.Screen name="tools/nrr-calculator" options={{ title: 'NRR calculator' }} />
        <Stack.Screen name="tools/team-generator" options={{ title: 'Team generator' }} />
        <Stack.Screen name="tools/expense-splitter" options={{ title: 'Expense splitter' }} />
        <Stack.Screen name="tools/sport-scoreboard" options={{ title: 'Scoreboard' }} />
        <Stack.Screen name="tools/cricket-scorer" options={{ title: 'Score a match' }} />
        <Stack.Screen name="turf/[id]" options={{ title: 'Turf' }} />
        <Stack.Screen name="live/index" options={{ title: 'Live' }} />
        <Stack.Screen name="live/[code]" options={{ title: 'Live score' }} />
        <Stack.Screen name="tournament/[code]" options={{ title: 'Tournament' }} />
        <Stack.Screen name="tournament/new" options={{ title: 'Host a tournament' }} />
        <Stack.Screen name="tools/scorecard-maker" options={{ title: 'Scorecard maker' }} />
        <Stack.Screen name="auctions" options={{ title: 'Auctions' }} />
        <Stack.Screen name="auction/new" options={{ title: 'New auction' }} />
        <Stack.Screen name="auction/[code]/index" options={{ title: 'Auction' }} />
        <Stack.Screen name="auction/[code]/bid" options={{ title: 'Bid' }} />
        <Stack.Screen name="auction/[code]/register" options={{ title: 'Register' }} />
        <Stack.Screen name="auction/[code]/manage" options={{ title: 'Run auction' }} />
        <Stack.Screen name="game/[id]" options={{ title: 'Game' }} />
        <Stack.Screen name="game/new" options={{ title: 'Host a game' }} />
        <Stack.Screen name="game/edit/[id]" options={{ title: 'Edit game' }} />
        <Stack.Screen name="u/[username]" options={{ title: 'Profile' }} />
        <Stack.Screen name="calendar" options={{ title: 'Calendar' }} />
        <Stack.Screen name="passport" options={{ title: 'Your games' }} />
        <Stack.Screen name="stats" options={{ title: 'Your stats' }} />
        <Stack.Screen name="map" options={{ title: 'Map' }} />
        <Stack.Screen name="trending" options={{ title: 'Trending' }} />
        <Stack.Screen name="inbox" options={{ title: 'Requests and alerts' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings and profile' }} />
        <Stack.Screen name="edit-profile" options={{ title: 'Edit profile' }} />
        <Stack.Screen name="blocked" options={{ title: 'Blocked players' }} />
        <Stack.Screen name="link-account" options={{ title: 'Link another account' }} />
        <Stack.Screen name="sign-ins" options={{ title: 'Ways to log in' }} />
        <Stack.Screen name="support" options={{ title: 'Help and feedback' }} />
        <Stack.Screen name="delete-account" options={{ title: 'Delete your account' }} />
        <Stack.Screen name="turf-search" options={{ headerShown: false, title: 'Find a turf' }} />
        <Stack.Screen name="edit-turf/[id]" options={{ title: 'Edit your page' }} />
        <Stack.Screen name="turf-photos/[id]" options={{ title: 'Photos' }} />
      </Stack>
      {gate ? <LoginGate onDone={() => setGate(false)} /> : null}
      <PhoneSheetHost />
      <PlayerStatsHost />
      {gate === false ? <WhatsNewSheet entry={news} onClose={closeNews} /> : null}
    </ThemeProvider>
  );
}
