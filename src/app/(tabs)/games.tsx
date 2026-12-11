import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { Segmented } from '@/components/inputs';
import { MyGames } from '@/components/my-games';
import { cap, dayTitle, GameCard } from '@/components/game-card';
import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { fetchOpenGames, gameCity, gamePoint, todayIST, type GameRow } from '@/lib/games';
import { distanceKm, whereAmI } from '@/lib/location';
import { readKey, writeKey } from '@/lib/store';
import { filterNonExpiredGames } from '@/shared/games/expiry';

type Place = { kind: 'all' } | { kind: 'near' } | { kind: 'city'; id: string };
const PLACE_KEY = 'tapturf_games_place_v1';
const RADII = [5, 10, 25, 50];

/** When there is nothing to join: ways on instead of a blank page. */
function EmptyGames({ title, body }: { title: string; body: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.empty, { borderColor: theme.border }]}>
      <ThemedText style={styles.emptyIcon}>🏟️</ThemedText>
      <ThemedText type="smallBold" style={styles.center}>
        {title}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
        {body}
      </ThemedText>
      <Pressable onPress={() => router.push('/game/new')} accessibilityRole="button" style={[styles.emptyBtn, { backgroundColor: theme.primary }]}>
        <ThemedText style={styles.hostText}>Host a game</ThemedText>
      </Pressable>
      <Pressable onPress={() => router.navigate('/turfs')} accessibilityRole="button" hitSlop={8}>
        <ThemedText type="smallBold" style={{ color: theme.primary }}>
          Find a turf near you ›
        </ThemedText>
      </Pressable>
    </View>
  );
}

export default function GamesScreen() {
  const theme = useTheme();
  const [games, setGames] = useState<GameRow[] | null>(null);
  const [sport, setSport] = useState<string | null>(null);
  const [view, setView] = useState<'discover' | 'mine'>('discover');
  // Level: a game for all levels suits every level picked. Spots: only games with room.
  const [level, setLevel] = useState<'beginner' | 'intermediate' | 'advanced' | null>(null);
  const [openOnly, setOpenOnly] = useState(false);
  const [mineKey, setMineKey] = useState(0);
  const [day, setDay] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  // Where: every game, one city, or near the phone (within `radius` km).
  const [place, setPlace] = useState<Place>({ kind: 'all' });
  const [radius, setRadius] = useState<number>(10);
  const [here, setHere] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [denied, setDenied] = useState(false);

  // The choice from last time. Near me comes back only if the phone already allows location (no prompt on open).
  useEffect(() => {
    (async () => {
      const saved = await readKey(PLACE_KEY);
      if (!saved) return;
      try {
        const v = JSON.parse(saved) as { place?: string; radius?: number };
        if (typeof v.radius === 'number' && RADII.includes(v.radius)) setRadius(v.radius);
        if (v.place === 'near') {
          const p = await whereAmI(false);
          if (p && p !== 'denied') {
            setHere(p);
            setPlace({ kind: 'near' });
          }
        } else if (typeof v.place === 'string' && v.place.startsWith('city:')) setPlace({ kind: 'city', id: v.place.slice(5) });
      } catch {
        /* an old record */
      }
    })();
  }, []);

  const pick = useCallback(
    (p: Place, r: number = radius) => {
      setPlace(p);
      setRadius(r);
      setDay(null);
      setSport(null);
      setDenied(false);
      writeKey(PLACE_KEY, JSON.stringify({ place: p.kind === 'city' ? `city:${p.id}` : p.kind, radius: r }));
    },
    [radius],
  );

  const nearMe = useCallback(async () => {
    setLocating(true);
    setDenied(false);
    const p = await whereAmI(true);
    setLocating(false);
    if (p === 'denied') {
      setDenied(true);
      return;
    }
    if (!p) {
      setError('Could not find where you are. Try again outside, or pick a city.');
      return;
    }
    setError(null);
    setHere(p);
    pick({ kind: 'near' });
  }, [pick]);

  const load = useCallback(async () => {
    const r = await fetchOpenGames();
    if (r.error) setError(r.error);
    else {
      // As the website lists them: a game drops off 30 minutes after it starts.
      setGames(filterNonExpiredGames(r.data));
      setError(null);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Cities with games, most games first.
  const cities = useMemo(() => {
    const m = new Map<string, { id: string; label: string; n: number }>();
    for (const g of games ?? []) {
      const c = gameCity(g);
      if (c) m.set(c.id, { ...c, n: (m.get(c.id)?.n ?? 0) + 1 });
    }
    return [...m.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
  }, [games]);
  // How far each game is from the phone (games at a TapTurf turf with a pin).
  const away = useMemo(() => {
    const m = new Map<string, number>();
    if (!here) return m;
    for (const g of games ?? []) {
      const pt = gamePoint(g);
      if (pt) m.set(g.id, distanceKm(here, pt));
    }
    return m;
  }, [games, here]);
  const inPlace = useMemo(() => {
    const all = games ?? [];
    if (place.kind === 'city') return all.filter((g) => gameCity(g)?.id === place.id);
    if (place.kind === 'near') return all.filter((g) => (away.get(g.id) ?? Infinity) <= radius);
    return all;
  }, [games, place, away, radius]);
  const unplaced = place.kind === 'near' ? (games ?? []).filter((g) => !away.has(g.id)).length : 0;
  const sports = useMemo(() => [...new Set(inPlace.map((g) => cap(g.sport)).filter(Boolean))].sort(), [inPlace]);
  const bySportOnly = useMemo(() => (sport ? inPlace.filter((g) => cap(g.sport) === sport) : inPlace), [inPlace, sport]);
  const bySport = useMemo(
    () =>
      bySportOnly.filter((g) => {
        const lv = (g.skill_level ?? 'all').toLowerCase();
        if (level && lv !== 'all' && lv !== level) return false;
        if (openOnly && g.max_players != null && (g.current_players ?? 0) >= g.max_players) return false;
        return true;
      }),
    [bySportOnly, level, openOnly],
  );
  const today = todayIST();
  // Days in order, each with its games by start time (the query already sorts them).
  const days = useMemo(() => {
    const m = new Map<string, GameRow[]>();
    for (const g of bySport) m.set(g.date, [...(m.get(g.date) ?? []), g]);
    // Near me: nearest first within each day.
    const order = place.kind === 'near' ? (list: GameRow[]) => [...list].sort((a, b) => (away.get(a.id) ?? 0) - (away.get(b.id) ?? 0)) : (list: GameRow[]) => list;
    return [...m.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([d, list]) => [d, order(list)] as [string, GameRow[]]);
  }, [bySport, place, away]);
  const placeName = place.kind === 'city' ? (cities.find((c) => c.id === place.id)?.label ?? 'this city') : place.kind === 'near' ? `${radius} km` : '';
  const shownDays = day ? days.filter(([d]) => d === day) : days;

  const refresh = async () => {
    setRefreshing(true);
    setMineKey((k) => k + 1);
    await load();
    setRefreshing(false);
  };

  return (
    <Screen title="Games" subtitle="Pickup games looking for players." refreshing={refreshing} onRefresh={refresh}>
      <Pressable onPress={() => router.push('/game/new')} accessibilityRole="button" style={({ pressed }) => [styles.host, { backgroundColor: theme.primary }, pressed && { opacity: 0.85 }]}>
        <ThemedText style={styles.hostText}>＋ Host a game</ThemedText>
      </Pressable>
      <Segmented
        options={[
          { value: 'discover', label: 'Discover' },
          { value: 'mine', label: 'My games' },
        ]}
        value={view}
        onChange={setView}
      />
      {view === 'mine' ? <MyGames key={mineKey} /> : null}
      {view === 'discover' ? (
        <>
          {!games && !error ? <Loading /> : null}
          {error && !games ? <Notice title="Could not load games" body={error} onRetry={load} /> : null}
          {games && games.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dayStrip}>
              <Pressable
                onPress={() => void nearMe()}
                accessibilityRole="radio"
                accessibilityState={{ selected: place.kind === 'near' }}
                style={[styles.chip, { backgroundColor: place.kind === 'near' ? theme.primary : theme.backgroundSelected }]}>
                <ThemedText type="small" style={{ color: place.kind === 'near' ? '#fff' : theme.text, fontWeight: 700 }}>
                  {locating ? 'Finding you…' : '📍 Near me'}
                </ThemedText>
              </Pressable>
              {[{ id: '', label: 'All cities', n: games.length }, ...cities].map((c) => {
                const on = c.id ? place.kind === 'city' && place.id === c.id : place.kind === 'all';
                return (
                  <Pressable
                    key={c.id || 'all'}
                    onPress={() => pick(c.id ? { kind: 'city', id: c.id } : { kind: 'all' })}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    style={[styles.chip, { backgroundColor: on ? theme.primary : theme.backgroundSelected }]}>
                    <ThemedText type="small" style={{ color: on ? '#fff' : theme.text }}>
                      {c.id ? `${c.label} · ${c.n}` : c.label}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}
          {place.kind === 'near' ? (
            <View style={[styles.chips, styles.center2]}>
              <ThemedText type="small" themeColor="textSecondary">
                Within
              </ThemedText>
              {RADII.map((r) => {
                const on = r === radius;
                return (
                  <Pressable
                    key={r}
                    onPress={() => pick({ kind: 'near' }, r)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    style={[styles.radius, { borderColor: on ? theme.primary : theme.border, backgroundColor: on ? theme.primary : 'transparent' }]}>
                    <ThemedText type="small" style={{ color: on ? '#fff' : theme.text, fontWeight: on ? 700 : 500 }}>
                      {`${r} km`}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          {error && games ? (
            <ThemedText type="small" style={{ color: theme.accent }}>
              {error}
            </ThemedText>
          ) : null}
          {denied ? (
            <Card>
              <ThemedText type="smallBold">Location is off for TapTurf</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {"Allow location in your phone's settings to see games near you, or pick a city above."}
              </ThemedText>
              <Pressable onPress={() => void Linking.openSettings()} accessibilityRole="button" hitSlop={8}>
                <ThemedText type="smallBold" style={{ color: theme.primary }}>
                  Open settings ›
                </ThemedText>
              </Pressable>
            </Card>
          ) : null}
          {sports.length > 1 ? (
            <View style={styles.chips}>
              {[null, ...sports].map((s) => {
                const on = s === sport;
                return (
                  <Pressable
                    key={s ?? 'all'}
                    onPress={() => {
                      setSport(s);
                      setDay(null);
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    style={[styles.chip, { backgroundColor: on ? theme.primary : theme.backgroundSelected }]}>
                    <ThemedText type="small" style={{ color: on ? '#fff' : theme.text }}>
                      {s ?? 'All sports'}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          {inPlace.length ? (
            <View style={styles.chips}>
              {(['beginner', 'intermediate', 'advanced'] as const).map((lv) => {
                const on = level === lv;
                return (
                  <Pressable
                    key={lv}
                    onPress={() => {
                      setLevel(on ? null : lv);
                      setDay(null);
                    }}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    style={[styles.radius, { borderColor: on ? theme.primary : theme.border, backgroundColor: on ? theme.primary : 'transparent' }]}>
                    <ThemedText type="small" style={{ color: on ? '#fff' : theme.text, fontWeight: on ? 700 : 500 }}>
                      {lv[0].toUpperCase() + lv.slice(1)}
                    </ThemedText>
                  </Pressable>
                );
              })}
              <Pressable
                onPress={() => {
                  setOpenOnly(!openOnly);
                  setDay(null);
                }}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: openOnly }}
                style={[styles.radius, { borderColor: openOnly ? theme.primary : theme.border, backgroundColor: openOnly ? theme.primary : 'transparent' }]}>
                <ThemedText type="small" style={{ color: openOnly ? '#fff' : theme.text, fontWeight: openOnly ? 700 : 500 }}>
                  Spots open
                </ThemedText>
              </Pressable>
            </View>
          ) : null}
          {days.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dayStrip}>
              {[null, ...days.map(([d]) => d)].map((d) => {
                const on = d === day;
                const n = d ? (days.find(([x]) => x === d)?.[1].length ?? 0) : bySport.length;
                return (
                  <Pressable
                    key={d ?? 'all'}
                    onPress={() => setDay(d)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    style={[styles.dayChip, { backgroundColor: on ? theme.primary : theme.backgroundSelected }]}>
                    <ThemedText type="smallBold" style={{ color: on ? '#fff' : theme.text }}>
                      {d ? dayTitle(d, today) : 'All days'}
                    </ThemedText>
                    <ThemedText type="small" style={{ color: on ? '#fff' : theme.textSecondary }}>
                      {n} {n === 1 ? 'game' : 'games'}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}
          {games && !games.length ? <EmptyGames title="No open games right now" body="Be the first: host a game and TapTurf players can find it." /> : null}
          {games && games.length > 0 && !inPlace.length ? (
            <EmptyGames
              title={place.kind === 'near' ? `No games within ${radius} km yet` : `No games in ${placeName} yet`}
              body={
                place.kind === 'near'
                  ? radius < RADII[RADII.length - 1]
                    ? 'Try a bigger distance, or host the first one near you.'
                    : 'Host the first one near you, or pick a city above.'
                  : 'Host the first one here, or look at All cities.'
              }
            />
          ) : null}
          {inPlace.length > 0 && !bySport.length ? (
            <EmptyGames
              title={`No ${[level, sport].filter(Boolean).join(' ').toLowerCase() || 'open'} games ${openOnly ? 'with spots ' : ''}${place.kind === 'all' ? 'right now' : place.kind === 'near' ? `within ${radius} km` : `in ${placeName}`}`}
              body="Clear a filter above, or host one for exactly what you want."
            />
          ) : null}
          {shownDays.map(([d, list]) => (
            <View key={d} style={styles.dayGroup}>
              <View style={styles.dayHead}>
                <ThemedText type="subtitle" style={styles.dayTitle}>
                  {dayTitle(d, today)}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {list.length} {list.length === 1 ? 'game' : 'games'}
                </ThemedText>
              </View>
              {list.map((g) => (
                <GameCard key={g.id} g={g} away={away.get(g.id)} />
              ))}
            </View>
          ))}
          {place.kind === 'near' && unplaced > 0 ? (
            <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
              {unplaced === 1 ? '1 game is' : `${unplaced} games are`} at a venue without a map pin, so not shown here. Pick its city to see {unplaced === 1 ? 'it' : 'them'}.
            </ThemedText>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  empty: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 20, padding: Spacing.four, alignItems: 'center', gap: Spacing.two },
  emptyIcon: { fontSize: 32, lineHeight: 40 },
  emptyBtn: { borderRadius: Radius.pill, paddingVertical: 12, paddingHorizontal: 24, minHeight: 48, justifyContent: 'center', marginTop: Spacing.one },
  host: { borderRadius: Radius.pill, paddingVertical: 12, alignItems: 'center' },
  hostText: { color: '#fff', fontWeight: 800, fontSize: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { borderRadius: Radius.pill, paddingHorizontal: 14, paddingVertical: 8 },
  center2: { alignItems: 'center' },
  radius: { borderRadius: Radius.pill, paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1 },
  dayStrip: { gap: Spacing.two, paddingVertical: 2 },
  dayChip: { borderRadius: Radius.card, paddingHorizontal: 14, paddingVertical: 8, alignItems: 'center', minWidth: 84 },
  dayGroup: { gap: Spacing.two },
  dayHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: Spacing.two },
  dayTitle: { fontSize: 20, lineHeight: 26 },
  cardRow: { flexDirection: 'row', gap: Spacing.three },
  timeBox: { width: 76, borderRadius: Radius.card / 1.5, alignItems: 'center', justifyContent: 'center', paddingVertical: 10, paddingHorizontal: 4 },
  timeText: { fontSize: 16, fontWeight: 800, textAlign: 'center' },
  center: { textAlign: 'center' },
  body: { flex: 1, gap: 2 },
  spots: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginTop: 4 },
  bar: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
});
