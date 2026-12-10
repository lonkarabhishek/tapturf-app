import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { TextField } from '@/components/inputs';
import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { TurfCard } from '@/components/turf-card';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { readKey, writeKey } from '@/lib/store';
import { fetchNearTurfs, remember, type NearAnswer } from '@/lib/turfs';
import { CITIES, type City } from '@/shared/cities';

const CITY_KEY = 'tapturf_near_city_v1';

type Source = { kind: 'gps'; lat: number; lng: number } | { kind: 'city'; city: City };

/** Where the phone is, or null when it cannot say. Asks for permission only when `ask` is set (after a tap). */
async function whereAmI(ask: boolean): Promise<{ lat: number; lng: number } | 'denied' | null> {
  let perm = await Location.getForegroundPermissionsAsync();
  if (!perm.granted && ask && perm.canAskAgain) perm = await Location.requestForegroundPermissionsAsync();
  if (!perm.granted) return ask ? 'denied' : null;
  try {
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return { lat: pos.coords.latitude, lng: pos.coords.longitude };
  } catch {
    const last = await Location.getLastKnownPositionAsync();
    return last ? { lat: last.coords.latitude, lng: last.coords.longitude } : null;
  }
}

export default function TurfsScreen() {
  const theme = useTheme();
  const [source, setSource] = useState<Source | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [starting, setStarting] = useState(true);
  const [locating, setLocating] = useState(false);
  const [denied, setDenied] = useState(false);
  const [answer, setAnswer] = useState<NearAnswer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState('');

  const load = useCallback(async (s: Source) => {
    const { lat, lng } = s.kind === 'gps' ? s : s.city;
    const r = await fetchNearTurfs(lat, lng);
    if (r.ok) {
      remember(r.body.turfs);
      setAnswer(r.body);
      setError(null);
    } else setError(r.error);
  }, []);

  const choose = useCallback(
    (s: Source) => {
      setSource(s);
      setChoosing(false);
      setAnswer(null);
      setError(null);
      if (s.kind === 'city') writeKey(CITY_KEY, s.city.id);
      load(s);
    },
    [load],
  );

  // On open: the phone's location if already allowed, else the city picked last time, else ask how to find turfs.
  useEffect(() => {
    (async () => {
      const here = await whereAmI(false);
      if (here && here !== 'denied') choose({ kind: 'gps', ...here });
      else {
        const savedId = await readKey(CITY_KEY);
        const saved = CITIES.find((c) => c.id === savedId);
        if (saved) choose({ kind: 'city', city: saved });
      }
      setStarting(false);
    })();
  }, [choose]);

  const locate = async () => {
    setLocating(true);
    const here = await whereAmI(true);
    setLocating(false);
    if (here === 'denied') setDenied(true);
    else if (here) choose({ kind: 'gps', ...here });
    else setError('Could not find your location. Pick your city instead.');
  };

  const refresh = async () => {
    if (!source) return;
    setRefreshing(true);
    await load(source);
    setRefreshing(false);
  };

  const q = filter.trim().toLowerCase();
  const cities = q ? CITIES.filter((c) => c.label.toLowerCase().includes(q)) : CITIES.slice(0, 12);

  const chooser = (
    <>
      <Card>
        <ThemedText type="smallBold">Find turfs near you</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          TapTurf uses your location once to sort turfs by distance. It is not stored.
        </ThemedText>
        <View style={styles.row}>
          <Button label="Use my location" onPress={locate} loading={locating} />
        </View>
        {denied ? (
          <ThemedText type="small" style={{ color: theme.accent }}>
            Location is off for TapTurf. Pick your city below, or turn location on in Settings.
          </ThemedText>
        ) : null}
      </Card>
      <ThemedText type="smallBold">Or pick your city</ThemedText>
      <TextField label="Search cities" value={filter} onChangeText={setFilter} placeholder="Pune" autoCorrect={false} />
      <View style={styles.chips}>
        {cities.map((c) => (
          <Pressable key={c.id} onPress={() => choose({ kind: 'city', city: c })} accessibilityRole="button" style={[styles.chip, { backgroundColor: theme.backgroundSelected }]}>
            <ThemedText type="small">{c.label}</ThemedText>
          </Pressable>
        ))}
        {!cities.length ? (
          <ThemedText type="small" themeColor="textSecondary">
            No city by that name on TapTurf yet.
          </ThemedText>
        ) : null}
      </View>
    </>
  );

  return (
    <Screen title="Turfs" subtitle="Turfs near you, with a Call button." refreshing={refreshing} onRefresh={source && !choosing ? refresh : undefined}>
      {starting ? <Loading /> : null}
      {!starting && (!source || choosing) ? chooser : null}
      {source && !choosing ? (
        <>
          <View style={styles.between}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
              {source.kind === 'gps' ? 'Nearest to you' : `Nearest to the centre of ${source.city.label}`}
              {answer ? ` · ${answer.within10} within 10 km` : ''}
            </ThemedText>
            <Pressable onPress={() => setChoosing(true)} accessibilityRole="button">
              <ThemedText type="smallBold" style={{ color: theme.primary }}>
                Change
              </ThemedText>
            </Pressable>
          </View>
          {!answer && !error ? <Loading /> : null}
          {error && !answer ? <Notice title="Could not load turfs" body={error} onRetry={() => load(source)} /> : null}
          {answer && !answer.turfs.length ? <Notice title="No turfs found near here yet" /> : null}
          {answer?.turfs.map((t) => <TurfCard key={t.id} t={t} />)}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', marginTop: Spacing.two },
  between: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { borderRadius: Radius.pill, paddingHorizontal: 14, paddingVertical: 8 },
});
