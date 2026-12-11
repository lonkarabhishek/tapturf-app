import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Dimensions, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card } from '@/components/card';
import { Loading, Notice } from '@/components/notice';
import { ThemedText } from '@/components/themed-text';
import { Brand, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { SlotAskSheet } from '@/components/slot-ask-sheet';
import { haptic } from '@/lib/haptics';
import { call, cityLabel, directions, fetchTurf, km, rememberedTurf, rupees, type TurfDetail } from '@/lib/turfs';
import { noteViewed, toggleFav, useMyTurfs } from '@/lib/myTurfs';
import { fetchTurfGames, ownTitle, todayIST, addDaysIST, type GameRow } from '@/lib/games';
import { filterNonExpiredGames } from '@/shared/games/expiry';

const PHOTO_H = 230;

function PriceTable({ t }: { t: TurfDetail }) {
  const rows: [string, number | null | undefined, number | null | undefined][] = [
    ['Morning', t.morning_price, t.weekend_morning_price],
    ['Afternoon', t.afternoon_price, t.weekend_afternoon_price],
    ['Evening', t.evening_price, t.weekend_evening_price],
  ];
  const shown = rows.filter(([, a, b]) => (a ?? 0) > 0 || (b ?? 0) > 0);
  if (!shown.length) return null;
  const cell = (n: number | null | undefined) => (n && n > 0 ? rupees(n) : '–');
  return (
    <Card>
      <ThemedText type="smallBold">Prices{t.price_unit === 'per_hour' || !t.price_unit ? ' an hour' : ''}</ThemedText>
      <View style={styles.tr}>
        <ThemedText type="small" themeColor="textSecondary" style={styles.th} />
        <ThemedText type="small" themeColor="textSecondary" style={styles.td}>
          Weekdays
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.td}>
          Weekends
        </ThemedText>
      </View>
      {shown.map(([label, a, b]) => (
        <View key={label} style={styles.tr}>
          <ThemedText type="small" style={styles.th}>
            {label}
          </ThemedText>
          <ThemedText type="smallBold" style={styles.td}>
            {cell(a)}
          </ThemedText>
          <ThemedText type="smallBold" style={styles.td}>
            {cell(b)}
          </ThemedText>
        </View>
      ))}
      <ThemedText type="small" themeColor="textSecondary">
        As listed. Confirm with the turf before you go.
      </ThemedText>
    </Card>
  );
}

function hoursLines(h: Record<string, string> | null): string[] {
  if (!h) return [];
  const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
  return Object.entries(h)
    .filter(([, v]) => typeof v === 'string' && v.trim())
    .map(([k, v]) => (k === 'daily' ? `Every day: ${v}` : `${cap(k)}: ${v}`));
}

/** "Today, 8 pm", "Tomorrow, 7:30 pm", "Sat 13 Dec, 6 am". */
function gameWhen(g: GameRow): string {
  const today = todayIST();
  const day =
    g.date === today ? 'Today' : g.date === addDaysIST(today, 1) ? 'Tomorrow' : new Date(`${g.date}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  if (!g.start_time) return day;
  const [h, m] = g.start_time.split(':').map(Number);
  return `${day}, ${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h >= 12 ? 'pm' : 'am'}`;
}

export default function TurfScreen() {
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const card = rememberedTurf(id);
  const [turf, setTurf] = useState<TurfDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [photo, setPhoto] = useState(0);
  const [asking, setAsking] = useState(false);

  const load = useCallback(async () => {
    const r = await fetchTurf(id);
    if (r.data) setTurf(r.data);
    setError(r.error);
  }, [id]);

  useEffect(() => {
    let live = true;
    fetchTurf(id).then((r) => {
      if (!live) return;
      if (r.data) setTurf(r.data);
      setError(r.error);
    });
    return () => {
      live = false;
    };
  }, [id]);

  const name = turf?.name ?? card?.name ?? 'Turf';
  const width = Math.min(Dimensions.get('window').width, MaxContentWidth);
  const images = turf?.images ?? card?.images ?? [];
  const hours = hoursLines(turf?.opening_hours ?? null);
  const away = km(card?.distanceKm);
  const mine = useMyTurfs();
  // Open games coming up here.
  const [games, setGames] = useState<GameRow[]>([]);
  useEffect(() => {
    let live = true;
    fetchTurfGames(id).then((g) => live && setGames(filterNonExpiredGames(g)));
    return () => {
      live = false;
    };
  }, [id]);
  const fav = !!mine?.favs.some((f) => f.id === id);
  // What a saved tile shows, kept on this phone (lib/myTurfs.ts).
  const tile = turf ? { id, name: turf.name, place: [turf.area, cityLabel(turf.city)].filter(Boolean).join(', '), photo: turf.images?.[0] ?? null } : null;
  const tileKey = tile ? JSON.stringify(tile) : '';
  useEffect(() => {
    if (tileKey) void noteViewed(JSON.parse(tileKey));
  }, [tileKey]);

  const action = (label: string, onPress: () => void, primary: boolean) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.action, primary ? { backgroundColor: Brand.primary } : { backgroundColor: theme.backgroundSelected }, pressed && { opacity: 0.7 }]}>
      <Text style={[styles.actionText, { color: primary ? '#fff' : theme.text }]}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <Stack.Screen
        options={{
          title: name,
          headerRight: tile
            ? () => (
                <Pressable
                  onPress={() => {
                    haptic.select();
                    void toggleFav(tile);
                  }}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={fav ? `${name} is in your favourites. Tap to take it out` : `Add ${name} to your favourites`}>
                  <Text style={styles.heart}>{fav ? '❤️' : '🤍'}</Text>
                </Pressable>
              )
            : undefined,
        }}
      />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.scroll}>
        {images.length ? (
          <View>
            <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={(e) => setPhoto(Math.round(e.nativeEvent.contentOffset.x / width))}>
              {images.slice(0, 8).map((u) => (
                <Image key={u} source={u} style={{ width, height: PHOTO_H }} contentFit="cover" transition={150} />
              ))}
            </ScrollView>
            {images.length > 1 ? (
              <View style={styles.dots}>
                {images.slice(0, 8).map((u, i) => (
                  <View key={u} style={[styles.dot, { backgroundColor: i === photo ? '#fff' : 'rgba(255,255,255,0.5)' }]} />
                ))}
              </View>
            ) : null}
          </View>
        ) : null}

        <View style={styles.inner}>
          <View style={styles.head}>
            <ThemedText style={styles.title}>{name}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {turf?.address ?? card?.address ?? [card?.area, cityLabel(card?.city)].filter(Boolean).join(', ')}
            </ThemedText>
            <View style={styles.meta}>
              {away ? (
                <ThemedText type="small" style={{ color: theme.primary }}>
                  {away}
                </ThemedText>
              ) : null}
              {(turf?.rating ?? card?.rating) ? (
                <ThemedText type="small" themeColor="textSecondary">
                  ★ {(turf?.rating ?? card?.rating)!.toFixed(1)}
                  {(turf?.total_reviews ?? card?.total_reviews) ? ` (${turf?.total_reviews ?? card?.total_reviews} Google reviews)` : ''}
                </ThemedText>
              ) : null}
            </View>
          </View>

          {!turf && !error ? <Loading /> : null}
          {error && !turf ? <Notice title="Could not load this turf" body={error} onRetry={load} /> : null}

          {turf ? (
            <>
              {turf.sports?.length || turf.has_floodlights ? (
                <View style={styles.chips}>
                  {turf.sports?.map((s) => (
                    <View key={s} style={[styles.chip, { backgroundColor: theme.backgroundSelected }]}>
                      <ThemedText type="small">{s.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())}</ThemedText>
                    </View>
                  ))}
                  {turf.has_floodlights ? (
                    <View style={[styles.chip, { backgroundColor: theme.backgroundSelected }]}>
                      <ThemedText type="small">Floodlights</ThemedText>
                    </View>
                  ) : null}
                </View>
              ) : null}
              <PriceTable t={turf} />
              {hours.length ? (
                <Card>
                  <ThemedText type="smallBold">Hours</ThemedText>
                  {hours.map((l) => (
                    <ThemedText key={l} type="small">
                      {l}
                    </ThemedText>
                  ))}
                </Card>
              ) : null}
              {turf.amenities.length ? (
                <Card>
                  <ThemedText type="smallBold">Amenities</ThemedText>
                  <ThemedText type="small">{turf.amenities.join(' · ')}</ThemedText>
                </Card>
              ) : null}
              {turf.description ? (
                <Card>
                  <ThemedText type="smallBold">About</ThemedText>
                  <ThemedText type="small">{turf.description}</ThemedText>
                </Card>
              ) : null}
              {games.length ? (
                <Card>
                  <ThemedText type="smallBold">Games here</ThemedText>
                  {games.slice(0, 5).map((g) => (
                    <Pressable
                      key={g.id}
                      onPress={() => router.push({ pathname: '/game/[id]', params: { id: g.id } })}
                      accessibilityRole="button"
                      style={({ pressed }) => [styles.gameRow, { borderTopColor: theme.border }, pressed && { opacity: 0.7 }]}>
                      <View style={styles.flex}>
                        <ThemedText type="small" style={{ fontWeight: 700 }} numberOfLines={1}>
                          {ownTitle(g.title, g.sport) ?? (g.sport ? g.sport.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()) : 'Game')}
                        </ThemedText>
                        <ThemedText type="small" themeColor="textSecondary">
                          {gameWhen(g)}
                        </ThemedText>
                      </View>
                      <ThemedText type="small" style={{ color: theme.primary, fontWeight: 700 }}>
                        {g.max_players ? `${Math.max(0, g.max_players - (g.current_players ?? 0))} left ›` : 'Open ›'}
                      </ThemedText>
                    </Pressable>
                  ))}
                </Card>
              ) : null}
              {typeof turf.lat === 'number' && typeof turf.lng === 'number' ? (
                <Card onPress={() => router.push({ pathname: '/map', params: { lat: String(turf.lat), lng: String(turf.lng), k: turf.slug || id } })} accessibilityLabel="See this turf on the map">
                  <ThemedText type="smallBold">🗺️ On the map</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    See where it is, and the turfs around it with their prices.
                  </ThemedText>
                </Card>
              ) : null}
              <Card onPress={() => router.push({ pathname: '/game/new', params: { turfId: id, turfName: turf.name } })} accessibilityLabel="Host a game here">
                <ThemedText type="smallBold">⚽ Host a game here</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Put up a game at this turf and let players ask to join.
                </ThemedText>
              </Card>
              {!turf.call && !turf.whatsapp ? <Notice title="No phone number yet" body="TapTurf does not have a number for this turf. Directions still work." /> : null}
            </>
          ) : null}
        </View>
      </ScrollView>

      <SafeAreaView edges={['bottom']} style={[styles.bar, { backgroundColor: theme.background, borderTopColor: theme.border }]}>
        <View style={styles.barInner}>
          {turf?.call ? action('Call', () => call(turf.call!).catch(() => {}), true) : null}
          {turf?.whatsapp ? action('Ask for a slot', () => setAsking(true), !turf.call) : null}
          {turf || card ? action('Directions', () => directions((turf ?? card)!).catch(() => {}), !turf?.call && !turf?.whatsapp) : null}
        </View>
      </SafeAreaView>
      {turf?.whatsapp ? <SlotAskSheet open={asking} onClose={() => setAsking(false)} turfName={name} slug={turf.slug ?? null} sports={turf.sports ?? []} whatsapp={turf.whatsapp} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  heart: { fontSize: 22, paddingHorizontal: 4 },
  gameRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingTop: Spacing.two, marginTop: Spacing.one, borderTopWidth: StyleSheet.hairlineWidth },
  scroll: { paddingBottom: Spacing.six },
  inner: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', padding: Spacing.three, gap: Spacing.three },
  head: { gap: 2 },
  title: { fontSize: 26, lineHeight: 32, fontWeight: 700 },
  meta: { flexDirection: 'row', gap: Spacing.three, marginTop: 2 },
  dots: { position: 'absolute', bottom: 10, alignSelf: 'center', flexDirection: 'row', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { borderRadius: Radius.pill, paddingHorizontal: 12, paddingVertical: 6 },
  tr: { flexDirection: 'row', alignItems: 'center', minHeight: 28 },
  th: { flex: 1.2 },
  td: { flex: 1, textAlign: 'right' },
  bar: { borderTopWidth: StyleSheet.hairlineWidth },
  barInner: { flexDirection: 'row', gap: Spacing.two, padding: Spacing.three, paddingBottom: Spacing.two, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  action: { flex: 1, borderRadius: Radius.pill, minHeight: 50, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontSize: 16, fontWeight: 700 },
});
