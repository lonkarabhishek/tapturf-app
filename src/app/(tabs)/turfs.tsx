import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { FilterBar, FilterChip, FilterPicker } from '@/components/filter-bar';
import { Segmented, TextField } from '@/components/inputs';
import { MyTurfs } from '@/components/my-turfs';
import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { TurfCard } from '@/components/turf-card';
import { TurfMap } from '@/components/turf-map';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { whereAmI } from '@/lib/location';
import { loadTrending } from '@/lib/map';
import { readKey, writeKey } from '@/lib/store';
import { trendingCards, type TrendCard } from '@/lib/turfExtras';
import { fetchNearTurfs, remember, type NearAnswer, type TurfCard as Turf } from '@/lib/turfs';
import { CITIES, type City } from '@/shared/cities';

const CITY_KEY = 'tapturf_near_city_v1';

type Sort = 'near' | 'cheap' | 'rated';
const PRICE_CAPS = [800, 1200, 1600, 2000];
const TREND_W = 280;

/** The lowest price a turf lists (any time, any day), or null. */
function lowest(t: Turf): number | null {
  const p = [t.morning_price, t.afternoon_price, t.evening_price, t.weekend_morning_price, t.weekend_afternoon_price, t.weekend_evening_price].filter((x): x is number => typeof x === 'number' && x > 0);
  return p.length ? Math.min(...p) : null;
}
const sportName = (s: string) =>
  s
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\w/, (m) => m.toUpperCase());

type Source = { kind: 'gps'; lat: number; lng: number } | { kind: 'city'; city: City };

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
  const [search, setSearch] = useState('');
  const [sport, setSport] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>('near');
  const [cap, setCap] = useState<number | null>(null);
  const [lights, setLights] = useState(false);
  // List or Map. "?view=map" opens the map (from Home or a link).
  const params = useLocalSearchParams<{ view?: string }>();
  const [view, setView] = useState<'list' | 'map'>(params.view === 'map' ? 'map' : 'list');
  const [askedView, setAskedView] = useState(params.view);
  if (params.view !== askedView) {
    setAskedView(params.view);
    if (params.view === 'map' || params.view === 'list') setView(params.view);
  }
  const insets = useSafeAreaInsets();
  // Trending: the carousel above the list, and a chip on any card in the top 10 (GET /api/map/trending).
  const [trend, setTrend] = useState<{ cards: TrendCard[]; local: boolean } | null>(null);
  const [ranks, setRanks] = useState<Map<string, number>>(new Map());
  const trendKey = source ? (source.kind === 'gps' ? `${source.lat.toFixed(2)},${source.lng.toFixed(2)}` : source.city.id) : '';
  useEffect(() => {
    if (!trendKey) return;
    let live = true;
    const [a, b] = trendKey.includes(',') ? trendKey.split(',').map(Number) : [NaN, NaN];
    const city = CITIES.find((c) => c.id === trendKey);
    const near = city ? { lat: city.lat, lng: city.lng } : Number.isFinite(a) ? { lat: a, lng: b } : null;
    void trendingCards(near).then((r) => live && setTrend(r));
    void loadTrending().then((t) => live && t && setRanks(new Map(t.list.map((x) => [x.k, x.r]))));
    return () => {
      live = false;
    };
  }, [trendKey]);

  const load = useCallback(async (s: Source) => {
    const { lat, lng } = s.kind === 'gps' ? s : s.city;
    const r = await fetchNearTurfs(lat, lng, 24);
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

  const turfs = useMemo(() => answer?.turfs ?? [], [answer]);
  const sports = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of turfs) for (const x of new Set((t.sports ?? []).map(sportName))) if (x) m.set(x, (m.get(x) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([x]) => x);
  }, [turfs]);
  const shown = useMemo(() => {
    const q2 = search.trim().toLowerCase();
    const list = turfs.filter((t) => {
      if (q2 && ![t.name, t.area, t.address].some((x) => x?.toLowerCase().includes(q2))) return false;
      if (sport && !(t.sports ?? []).some((x) => sportName(x) === sport)) return false;
      if (cap != null) {
        const p = lowest(t);
        if (p == null || p > cap) return false;
      }
      if (lights && !t.has_floodlights) return false;
      return true;
    });
    if (sort === 'cheap') return [...list].sort((a, b) => (lowest(a) ?? Infinity) - (lowest(b) ?? Infinity));
    if (sort === 'rated') return [...list].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.total_reviews ?? 0) - (a.total_reviews ?? 0));
    return list;
  }, [turfs, search, sport, cap, lights, sort]);
  const narrowed = !!(search.trim() || sport || cap != null || lights);
  const clear = () => {
    setSearch('');
    setSport(null);
    setCap(null);
    setLights(false);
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

  const filters = source ? (
    <>
      <View style={[styles.search, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
        <ThemedText themeColor="textSecondary">⌕</ThemedText>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search by name or area"
          placeholderTextColor={theme.textSecondary}
          style={[styles.searchInput, { color: theme.text }]}
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel="Search turfs by name or area"
          clearButtonMode="while-editing"
        />
      </View>
      <FilterBar>
        <FilterPicker
          title="Where"
          label={locating ? 'Finding you…' : source.kind === 'gps' ? '📍 Near me' : `📍 ${source.city.label}`}
          on
          value={source.kind === 'gps' ? 'gps' : source.city.id}
          options={[{ value: 'gps', label: 'Near me', sub: 'Uses your location once, not stored' }, ...CITIES.map((c) => ({ value: c.id, label: c.label, group: 'Cities' }))]}
          onPick={(v) => {
            if (v === 'gps') void locate();
            else {
              const c = CITIES.find((x) => x.id === v);
              if (c) choose({ kind: 'city', city: c });
            }
          }}
        />
        {sports.length > 1 || sport ? (
          <FilterPicker
            title="Sport"
            label={sport ?? 'All sports'}
            on={!!sport}
            value={sport ?? ''}
            options={[{ value: '', label: 'All sports' }, ...sports.map((x) => ({ value: x, label: x }))]}
            onPick={(v) => setSport(v || null)}
          />
        ) : null}
        {view === 'list' ? (
          <FilterPicker
            title="Sort by"
            label={sort === 'near' ? 'Nearest' : sort === 'cheap' ? 'Cheapest' : 'Top rated'}
            on={sort !== 'near'}
            value={sort}
            options={[
              { value: 'near', label: 'Nearest' },
              { value: 'cheap', label: 'Cheapest', sub: 'By the lowest price the turf lists' },
              { value: 'rated', label: 'Top rated', sub: 'By Google rating' },
            ]}
            onPick={setSort}
          />
        ) : null}
        <FilterPicker
          title="Price"
          label={cap == null ? 'Any price' : `Up to ₹${cap.toLocaleString('en-IN')}`}
          on={cap != null}
          value={cap ?? 0}
          options={[{ value: 0, label: 'Any price' }, ...PRICE_CAPS.map((c) => ({ value: c, label: `Up to ₹${c.toLocaleString('en-IN')}`, sub: 'Lowest listed price' }))]}
          onPick={(v) => setCap(v || null)}
        />
        {view === 'list' ? <FilterChip label="Floodlights" on={lights} onPress={() => setLights(!lights)} /> : null}
        {narrowed ? <FilterChip label="Clear" on={false} onPress={clear} /> : null}
      </FilterBar>
    </>
  ) : null;

  const toggle = (
    <Segmented
      options={[
        { value: 'list', label: '☰  List' },
        { value: 'map', label: '🗺️  Map' },
      ]}
      value={view}
      onChange={(v) => {
        haptic.select();
        setView(v);
      }}
    />
  );

  if (view === 'map') {
    const center = source ? (source.kind === 'gps' ? source : source.city) : null;
    return (
      <SafeAreaView edges={['top']} style={[styles.mapScreen, { backgroundColor: theme.background }]}>
        <View style={styles.mapHead}>
          <ThemedText type="subtitle">Turfs</ThemedText>
          {toggle}
          {filters}
          {!source && !starting ? (
            <ThemedText type="small" themeColor="textSecondary">
              Showing all of India. Use 📍 on the map, or pick a city in the list view.
            </ThemedText>
          ) : null}
        </View>
        <TurfMap center={center ? { lat: center.lat, lng: center.lng } : null} sport={sport} search={search} cap={cap} bottomInset={Platform.OS === 'ios' ? insets.bottom + 56 : Spacing.two} />
      </SafeAreaView>
    );
  }

  return (
    <Screen title="Turfs" subtitle="Grounds near you. Call or ask for a slot in one tap." refreshing={refreshing} onRefresh={source && !choosing ? refresh : undefined}>
      {toggle}
      {!choosing ? <MyTurfs /> : null}
      {starting ? <Loading /> : null}
      {!starting && (!source || choosing) ? chooser : null}
      {source && !choosing ? (
        <>
          {filters}
          {denied ? (
            <ThemedText type="small" style={{ color: theme.accent }}>
              Location is off for TapTurf. Pick your city in Where, or turn location on in Settings.
            </ThemedText>
          ) : null}
          {answer ? (
            <ThemedText type="small" themeColor="textSecondary">
              {narrowed
                ? `${shown.length} of ${turfs.length} turfs`
                : source.kind === 'gps'
                  ? `Nearest ${turfs.length} to you · ${answer.within10} within 10 km`
                  : `Nearest ${turfs.length} to the centre of ${source.city.label}`}
            </ThemedText>
          ) : null}
          {!answer && !error ? <Loading /> : null}
          {error && !answer ? <Notice title="Could not load turfs" body={error} onRetry={() => load(source)} /> : null}
          {answer && !turfs.length ? <Notice title="No turfs found near here yet" body="Pick another city in Where." /> : null}
          {answer && turfs.length > 0 && !shown.length ? (
            <View style={[styles.empty, { borderColor: theme.border }]}>
              <ThemedText type="smallBold" style={styles.centerText}>
                No turfs match these filters
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
                {cap != null ? 'Prices often go up in the evening and at weekends. Try a higher price, or clear the filters.' : 'Try fewer filters, or another city.'}
              </ThemedText>
              <Button label="Clear filters" onPress={clear} />
            </View>
          ) : null}
          {trend && !narrowed && answer ? (
            <View style={styles.trendBlock}>
              <View style={styles.trendHead}>
                <ThemedText style={styles.trendTitle}>🔥 {trend.local ? 'Trending near you' : 'Trending across India'}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Most viewed · last 7 days
                </ThemedText>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.trendRow} snapToInterval={TREND_W + Spacing.three} decelerationRate="fast">
                {trend.cards.map((t) => (
                  <TurfCard key={t.id} t={t} rank={t.rank} width={TREND_W} />
                ))}
              </ScrollView>
              <ThemedText style={[styles.trendTitle, styles.padH]}>{source.kind === 'gps' ? 'Near you' : `In ${source.city.label}`}</ThemedText>
            </View>
          ) : null}
          {shown.map((t) => (
            <TurfCard key={t.id} t={t} rank={ranks.get(t.id) ?? ranks.get(t.slug) ?? null} />
          ))}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', marginTop: Spacing.two },
  flex: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { borderRadius: Radius.pill, paddingHorizontal: 14, paddingVertical: 8 },
  search: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: Spacing.three, minHeight: 44 },
  searchInput: { flex: 1, fontSize: 16, paddingVertical: 10 },
  empty: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 20, padding: Spacing.four, alignItems: 'center', gap: Spacing.two },
  centerText: { textAlign: 'center' },
  mapScreen: { flex: 1 },
  trendBlock: { gap: Spacing.two, marginHorizontal: -Spacing.three },
  trendHead: { paddingHorizontal: Spacing.three, gap: 0 },
  trendTitle: { fontSize: 20, lineHeight: 26, fontWeight: 800, letterSpacing: -0.3 },
  padH: { paddingHorizontal: Spacing.three },
  trendRow: { gap: Spacing.three, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two },
  mapHead: { paddingHorizontal: Spacing.three, paddingTop: Spacing.two, paddingBottom: Spacing.two, gap: Spacing.two },
});
