import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { fetchOpenGames, gameCity, gamePoint, ownTitle, skillWords, todayIST, type GameRow } from '@/lib/games';
import { distanceKm, whereAmI } from '@/lib/location';
import { readKey, writeKey } from '@/lib/store';
import { km } from '@/lib/turfs';
import { filterNonExpiredGames } from '@/shared/games/expiry';

const cap = (s: string | null) => (s ? s.replace(/_/g, ' ')[0].toUpperCase() + s.replace(/_/g, ' ').slice(1) : '');

/** YYYY-MM-DD plus n days (calendar arithmetic, no time zones involved). */
function addDays(day: string, n: number) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** "Today", "Tomorrow", or "Sat 13 Dec", by India's calendar. */
function dayTitle(day: string, today: string) {
  if (day === today) return 'Today';
  if (day === addDays(today, 1)) return 'Tomorrow';
  const d = new Date(`${day}T00:00:00Z`);
  return isNaN(d.getTime()) ? day : d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
}

/** "7:30 pm" from "19:30:00". */
function clock(t: string | null) {
  if (!t) return null;
  const [h, m] = t.split(':').map(Number);
  if (!Number.isFinite(h)) return null;
  const ampm = h >= 12 ? 'pm' : 'am';
  const h12 = h % 12 || 12;
  return m ? `${h12}:${String(m).padStart(2, '0')} ${ampm}` : `${h12} ${ampm}`;
}

type Place = { kind: 'all' } | { kind: 'near' } | { kind: 'city'; id: string };
const PLACE_KEY = 'tapturf_games_place_v1';
const RADII = [5, 10, 25, 50];

const SPORT_ICON: Record<string, string> = { cricket: '🏏', 'box cricket': '🏏', box_cricket: '🏏', football: '⚽', badminton: '🏸', pickleball: '🏓', tennis: '🎾', basketball: '🏀', volleyball: '🏐' };

function GameCard({ g, away }: { g: GameRow; away?: number }) {
  const theme = useTheme();
  const venue = g.turf?.name ?? g.venue_name ?? 'Venue to be confirmed';
  const area = g.turf?.area ?? g.venue_area ?? g.turf?.city ?? g.venue_city;
  const max = g.max_players ?? null;
  const have = g.current_players ?? 0;
  const left = max != null ? Math.max(0, max - have) : null;
  const time = clock(g.start_time);
  const end = clock(g.end_time);
  const sport = (g.sport ?? '').toLowerCase();
  const title = ownTitle(g.title, g.sport);
  const sportLine = `${SPORT_ICON[sport] ?? '🎯'} ${cap(g.sport) || 'Game'}`;
  return (
    <Card onPress={() => router.push({ pathname: '/game/[id]', params: { id: g.id } })} accessibilityLabel={`${title ?? `${cap(g.sport)} game`}${time ? ` at ${time}` : ''}`}>
      <View style={styles.cardRow}>
        <View style={[styles.timeBox, { backgroundColor: theme.backgroundSelected }]}>
          <ThemedText style={styles.timeText}>{time ?? 'Any'}</ThemedText>
          {end ? (
            <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
              to {end}
            </ThemedText>
          ) : null}
        </View>
        <View style={styles.body}>
          {title ? (
            <>
              <ThemedText type="small" themeColor="textSecondary">
                {[sportLine, skillWords(g.skill_level)].filter(Boolean).join(' · ')}
              </ThemedText>
              <ThemedText type="smallBold" numberOfLines={2}>
                {title}
              </ThemedText>
            </>
          ) : (
            <ThemedText type="smallBold" numberOfLines={2}>
              {sportLine}
              {g.skill_level ? (
                <ThemedText type="small" themeColor="textSecondary">
                  {`  ·  ${skillWords(g.skill_level)}`}
                </ThemedText>
              ) : null}
            </ThemedText>
          )}
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            📍 {[venue, area].filter(Boolean).join(', ')}
          </ThemedText>
          {away != null ? (
            <ThemedText type="small" style={{ color: theme.primary, fontWeight: 700 }}>
              {km(away)}
            </ThemedText>
          ) : null}
          {max != null ? (
            <View style={styles.spots}>
              <View style={[styles.bar, { backgroundColor: theme.backgroundSelected }]}>
                <View style={[styles.fill, { width: `${Math.min(100, (have / Math.max(1, max)) * 100)}%`, backgroundColor: left === 0 ? theme.textSecondary : theme.primary }]} />
              </View>
              <ThemedText type="small" style={{ color: left === 0 ? theme.textSecondary : left! <= 2 ? theme.accent : theme.primary, fontWeight: 700 }}>
                {left === 0 ? 'Full' : `${left} ${left === 1 ? 'spot' : 'spots'} left`}
              </ThemedText>
            </View>
          ) : null}
          {g.price_per_player ? (
            <ThemedText type="small" themeColor="textSecondary">
              ₹{g.price_per_player} each
            </ThemedText>
          ) : null}
        </View>
      </View>
    </Card>
  );
}

export default function GamesScreen() {
  const theme = useTheme();
  const [games, setGames] = useState<GameRow[] | null>(null);
  const [sport, setSport] = useState<string | null>(null);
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
  const bySport = useMemo(() => (sport ? inPlace.filter((g) => cap(g.sport) === sport) : inPlace), [inPlace, sport]);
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
    await load();
    setRefreshing(false);
  };

  return (
    <Screen title="Games" subtitle="Pickup games looking for players." refreshing={refreshing} onRefresh={refresh}>
      <Pressable
        onPress={() => router.push('/game/new')}
        accessibilityRole="button"
        style={({ pressed }) => [styles.host, { backgroundColor: theme.primary }, pressed && { opacity: 0.85 }]}>
        <ThemedText style={styles.hostText}>＋  Host a game</ThemedText>
      </Pressable>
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
      {games && !games.length ? <Notice title="No open games right now" body="Pull down to check again." /> : null}
      {games && games.length > 0 && !inPlace.length ? (
        <Notice
          title={place.kind === 'near' ? `No games within ${radius} km` : `No games in ${placeName} right now`}
          body={place.kind === 'near' ? (radius < RADII[RADII.length - 1] ? 'Try a bigger distance, or pick a city.' : 'Pick a city above to see games there.') : 'Pick another city, or All cities.'}
        />
      ) : null}
      {inPlace.length > 0 && !bySport.length ? <Notice title={`No ${sport} games ${place.kind === 'all' ? 'right now' : place.kind === 'near' ? `within ${radius} km` : `in ${placeName}`}`} /> : null}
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
    </Screen>
  );
}

const styles = StyleSheet.create({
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
