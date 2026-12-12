import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { FilterBar, FilterChip, FilterPicker } from '@/components/filter-bar';
import { Segmented, TextField } from '@/components/inputs';
import { MyTurfsButtons } from '@/components/my-turfs';
import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { TurfCard } from '@/components/turf-card';
import { TurfMap } from '@/components/turf-map';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { whereAmI } from '@/lib/location';
import { loadMapTurfs, loadTrending, turfIdFor, type MapTurf } from '@/lib/map';
import { readKey, writeKey } from '@/lib/store';
import { floodlitKeys, hotNear, mapCard, narrowList, placeAll, type Hot, type Sort } from '@/lib/turfList';
import { cityLabel, fetchNearTurfs, remember, type NearAnswer, type TurfCard as Turf } from '@/lib/turfs';
import { CITIES, type City } from '@/shared/cities';

const CITY_KEY = 'tapturf_near_city_v1';

const PRICE_CAPS = [800, 1200, 1600, 2000];
const PAGE = 10;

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
  // A Trending #n chip on any card in India's top 10 of the last 7 days (GET /api/map/trending).
  const [ranks, setRanks] = useState<Map<string, number>>(new Map());
  // Every turf (the map's list, lib/turfList.ts): the list past the first 24, search across India, Trending near you.
  const [all, setAll] = useState<MapTurf[] | null>(null);
  const [allFailed, setAllFailed] = useState(false);
  useEffect(() => {
    let live = true;
    void loadTrending().then((t) => live && t && setRanks(new Map(t.list.map((x) => [x.k, x.r]))));
    void loadMapTurfs().then((t) => {
      if (!live) return;
      if (t) setAll(t);
      else setAllFailed(true);
    });
    return () => {
      live = false;
    };
  }, []);
  const centre = source ? (source.kind === 'gps' ? { lat: source.lat, lng: source.lng } : { lat: source.city.lat, lng: source.city.lng }) : null;
  const centreKey = centre ? `${centre.lat},${centre.lng}` : '';
  const placed = useMemo(() => {
    if (!all || !centreKey) return null;
    const [lat, lng] = centreKey.split(',').map(Number);
    return placeAll(all, { lat, lng });
  }, [all, centreKey]);
  const [hot, setHot] = useState<Hot[]>([]);
  useEffect(() => {
    let live = true;
    if (placed) void hotNear(placed).then((h) => live && setHot(h));
    return () => {
      live = false;
    };
  }, [placed]);
  const [owner, setOwner] = useState(false);
  // Floodlights is not in the map's list: the keys of lit turfs are read once, when the filter is first turned on.
  const [lit, setLit] = useState<Set<string> | null>(null);
  const [litFailed, setLitFailed] = useState(false);
  useEffect(() => {
    if (!lights || lit) return;
    let live = true;
    void floodlitKeys().then((k) => {
      if (!live) return;
      if (k) setLit(k);
      else setLitFailed(true);
    });
    return () => {
      live = false;
    };
  }, [lights, lit]);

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
    const [, t] = await Promise.all([load(source), all ? Promise.resolve(all) : loadMapTurfs()]);
    if (t) {
      setAll(t);
      setAllFailed(false);
    }
    setRefreshing(false);
  };

  const turfs = useMemo(() => answer?.turfs ?? [], [answer]);
  const sports = useMemo(() => {
    const m = new Map<string, number>();
    const pool: { sports?: string[] }[] = placed ? placed.slice(0, 300) : turfs;
    for (const t of pool) for (const x of new Set((t.sports ?? []).map(sportName))) if (x) m.set(x, (m.get(x) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([x]) => x);
  }, [turfs, placed]);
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
      if (owner && !t.claimed) return false;
      return true;
    });
    if (sort === 'cheap') return [...list].sort((a, b) => (lowest(a) ?? Infinity) - (lowest(b) ?? Infinity));
    if (sort === 'rated') return [...list].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.total_reviews ?? 0) - (a.total_reviews ?? 0));
    return list;
  }, [turfs, search, sport, cap, lights, owner, sort]);
  const narrowed = !!(search.trim() || sport || cap != null || lights || owner);
  const clear = () => {
    setSearch('');
    setSport(null);
    setCap(null);
    setLights(false);
    setOwner(false);
  };

  // Every turf once the map's list is in (filters and sorting over all of them), else the first 24 from /api/turfs/near.
  // Shown 10 at a time; 10 more load near the end of the page. A card the near answer has keeps its fuller data.
  const full = useMemo(() => (placed && (!lights || lit) ? narrowList(placed, { search, sport, cap, owner, lit: lights ? lit : null }, sort) : null), [placed, search, sport, cap, owner, lights, lit, sort]);
  const nearByKey = useMemo(() => {
    const m = new Map<string, Turf>();
    for (const t of turfs) {
      m.set(t.id, t);
      if (t.slug) m.set(t.slug, t);
    }
    return m;
  }, [turfs]);
  const listKey = `${centreKey}|${search}|${sport}|${cap}|${lights}|${owner}|${sort}`;
  const [count, setCount] = useState(PAGE);
  const [countKey, setCountKey] = useState(listKey);
  if (countKey !== listKey) {
    setCountKey(listKey);
    setCount(PAGE);
  }
  const total = full ? full.length : shown.length;
  const visible: Turf[] = full ? full.slice(0, count).map((t) => ({ ...mapCard(t), ...(nearByKey.get(t.k) ?? {}), distanceKm: t.km, claimed: t.claimed })) : shown.slice(0, count);
  const more = () => setCount((c) => (c < total ? Math.min(c + PAGE, total) : c));
  const waitingLit = lights && !lit && !!placed;
  const rest = allFailed ? '(could not load the rest: pull down to try again)' : '(loading the rest…)';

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
        {view === 'list' ? <FilterChip label="✓ Owner-managed" on={owner} onPress={() => setOwner(!owner)} /> : null}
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
          <View style={styles.mapTitle}>
            <ThemedText type="subtitle" style={styles.flex}>
              Turfs
            </ThemedText>
            <MyTurfsButtons />
          </View>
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
    <Screen
      title="Turfs"
      titleRight={<MyTurfsButtons />}
      subtitle="Grounds near you. Call or ask for a slot in one tap."
      refreshing={refreshing}
      onRefresh={source && !choosing ? refresh : undefined}
      onNearEnd={source && !choosing ? more : undefined}>
      {toggle}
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
          {answer || full ? (
            <ThemedText type="small" themeColor="textSecondary">
              {full
                ? narrowed
                  ? `${full.length.toLocaleString('en-IN')} ${full.length === 1 ? 'turf matches' : 'turfs match'}${search.trim() ? ' across India' : ''}, ${sort === 'near' ? 'nearest first' : sort === 'cheap' ? 'cheapest first' : 'top rated first'}`
                  : `${full.length.toLocaleString('en-IN')} turfs on TapTurf, ${source.kind === 'gps' ? 'nearest to you first' : `nearest to ${source.city.label} first`}${answer && source.kind === 'gps' ? ` · ${answer.within10} within 10 km` : ''}`
                : narrowed
                  ? `${shown.length} of the nearest ${turfs.length} turfs ${rest}`
                  : source.kind === 'gps'
                    ? `Nearest ${turfs.length} to you · ${answer?.within10 ?? 0} within 10 km ${rest}`
                    : `Nearest ${turfs.length} to the centre of ${source.city.label} ${rest}`}
            </ThemedText>
          ) : null}
          {litFailed && lights ? <Notice title="Could not check floodlights" body="Showing every turf instead. Try the filter again in a moment." /> : null}
          {!answer && !error ? <Loading /> : null}
          {error && !answer ? <Notice title="Could not load turfs" body={error} onRetry={() => load(source)} /> : null}
          {answer && !turfs.length ? <Notice title="No turfs found near here yet" body="Pick another city in Where." /> : null}
          {(full ? full.length === 0 && narrowed : answer && turfs.length > 0 && !shown.length) && !waitingLit ? (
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
          {hot.length && !narrowed && sort === 'near' ? <TrendingNear hot={hot} /> : null}
          {hot.length && !narrowed && sort === 'near' && visible.length ? <ThemedText style={styles.listTitle}>{source.kind === 'gps' ? 'All turfs near you' : `All turfs near ${source.city.label}`}</ThemedText> : null}
          {waitingLit ? <Loading /> : null}
          {visible.map((t) => (
            <TurfCard key={t.id} t={t} rank={ranks.get(t.id) ?? ranks.get(t.slug) ?? null} />
          ))}
          {visible.length && count < total ? (
            <Pressable onPress={more} accessibilityRole="button" style={styles.moreBtn}>
              <ThemedText type="smallBold" style={{ color: theme.primary }}>
                Show more ({(total - count).toLocaleString('en-IN')} left)
              </ThemedText>
            </Pressable>
          ) : null}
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
  mapTitle: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  listTitle: { fontSize: 20, lineHeight: 26, fontWeight: 800, letterSpacing: -0.3, marginTop: Spacing.two },
  moreBtn: { alignSelf: 'center', paddingVertical: Spacing.three, paddingHorizontal: Spacing.four },
  hotCard: { borderRadius: Radius.card + 4, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  hotHead: { paddingHorizontal: Spacing.three, paddingTop: Spacing.three, paddingBottom: Spacing.two, gap: 2 },
  hotTitle: { fontSize: 20, lineHeight: 26, fontWeight: 800, letterSpacing: -0.3 },
  hotRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingHorizontal: Spacing.three, paddingVertical: 10 },
  hotNum: { width: 30, fontSize: 26, fontWeight: 900, textAlign: 'center', fontVariant: ['tabular-nums'] },
  hotPhoto: { width: 64, height: 64, borderRadius: 14 },
  hotNoPhoto: { alignItems: 'center', justifyContent: 'center' },
  hotText: { flex: 1, gap: 2 },
  hotTag: { alignSelf: 'flex-start', borderRadius: Radius.pill, paddingHorizontal: 8, paddingVertical: 2, marginTop: 2 },
  hotTagText: { fontSize: 11.5, fontWeight: 800 },
  mapHead: { paddingHorizontal: Spacing.three, paddingTop: Spacing.two, paddingBottom: Spacing.two, gap: Spacing.two },
});

const MEDAL = ['#E0A800', '#9AA5B1', '#C07A3E'];

/** Trending near you: a numbered list of at most 5 (lib/turfList.ts hotNear says how they are picked). */
function TrendingNear({ hot }: { hot: Hot[] }) {
  const theme = useTheme();
  const open = (k: string) => {
    haptic.tap();
    void turfIdFor(k).then((id) => id && router.push({ pathname: '/turf/[id]', params: { id } }));
  };
  return (
    <View style={[styles.hotCard, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      <View style={styles.hotHead}>
        <ThemedText style={styles.hotTitle}>🔥 Trending near you</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Most viewed on TapTurf around here, last 7 to 30 days
        </ThemedText>
      </View>
      {hot.map(({ t, rank, level }, i) => {
        const tag = rank ? `#${rank} in India this week` : level === 5 ? 'Very popular this month' : 'Popular this month';
        const place = [t.place, cityLabel(t.city)].filter(Boolean).join(', ');
        const away = t.km < 1 ? `${Math.round(t.km * 1000)} m` : `${t.km.toFixed(t.km < 10 ? 1 : 0)} km`;
        return (
          <Pressable
            key={t.k}
            onPress={() => open(t.k)}
            accessibilityRole="button"
            accessibilityLabel={`Number ${i + 1}, ${t.name}, ${place}, ${away} away, ${tag}${t.claimed ? ', owner-managed' : ''}`}
            style={({ pressed }) => [styles.hotRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border }, pressed && { opacity: 0.7 }]}>
            <Text style={[styles.hotNum, { color: MEDAL[i] ?? theme.textSecondary }]}>{i + 1}</Text>
            {t.photo ? (
              <Image source={t.photo} style={styles.hotPhoto} contentFit="cover" transition={150} />
            ) : (
              <View style={[styles.hotPhoto, styles.hotNoPhoto, { backgroundColor: theme.backgroundSelected }]}>
                <Text style={{ fontSize: 24 }}>🏟️</Text>
              </View>
            )}
            <View style={styles.hotText}>
              <ThemedText type="smallBold" numberOfLines={1}>
                {t.name}
                {t.claimed ? <Text style={{ color: '#00A699' }}> ✓</Text> : null}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                {away} · {place}
              </ThemedText>
              <View style={[styles.hotTag, { backgroundColor: rank ? '#FFECE6' : '#FFF4D6' }]}>
                <Text style={[styles.hotTagText, { color: rank ? '#D84315' : '#9A6B00' }]}>
                  {rank ? '🔥 ' : '⭐ '}
                  {tag}
                </Text>
              </View>
            </View>
            <ThemedText themeColor="textSecondary">›</ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}
