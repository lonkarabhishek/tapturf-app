import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { useColorScheme } from '@/hooks/use-color-scheme';

import { LoginGate, needsGate } from '@/components/login-gate';
import { Colors } from '@/constants/theme';
import { listenForTaps } from '@/lib/push';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const c = Colors[scheme];

  // A tapped notification opens its game or the inbox.
  useEffect(() => listenForTaps(), []);

  // First start: the sign-in screen over the app until signed in or skipped. The splash stays up while this is read.
  const [gate, setGate] = useState<boolean | null>(null);
  useEffect(() => {
    needsGate()
      .catch(() => false)
      .then((show) => {
        setGate(show);
        SplashScreen.hideAsync();
      });
  }, []);

  return (
    <ThemeProvider value={{ ...base, colors: { ...base.colors, primary: c.primary, background: c.background, card: c.background, text: c.text, border: c.border } }}>
      <Stack screenOptions={{ headerTintColor: c.primary, headerTitleStyle: { color: c.text }, headerBackButtonDisplayMode: 'minimal' }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="tools/cricket-toss" options={{ title: 'Cricket toss' }} />
        <Stack.Screen name="tools/umpire-counter" options={{ title: 'Umpire counter' }} />
        <Stack.Screen name="tools/nrr-calculator" options={{ title: 'NRR calculator' }} />
        <Stack.Screen name="tools/team-generator" options={{ title: 'Team generator' }} />
        <Stack.Screen name="tools/expense-splitter" options={{ title: 'Expense splitter' }} />
        <Stack.Screen name="tools/sport-scoreboard" options={{ title: 'Scoreboard' }} />
        <Stack.Screen name="tools/cricket-scorer" options={{ title: 'Cricket scorer' }} />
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
        <Stack.Screen name="delete-account" options={{ title: 'Delete your account' }} />
        <Stack.Screen name="turf-search" options={{ headerShown: false, title: 'Find a turf' }} />
        <Stack.Screen name="edit-turf/[id]" options={{ title: 'Edit your page' }} />
        <Stack.Screen name="turf-photos/[id]" options={{ title: 'Photos' }} />
      </Stack>
      {gate ? <LoginGate onDone={() => setGate(false)} /> : null}
    </ThemeProvider>
  );
}
