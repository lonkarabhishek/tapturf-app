import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Alert, Animated, FlatList, PanResponder, type PanResponderInstance, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/app-text';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Sheet } from '@/components/filter-bar';
import { Notice } from '@/components/notice';
import { SportChip } from '@/components/sport-chip';
import { ThemedText } from '@/components/themed-text';
import { TurfMap } from '@/components/turf-map';
import { TurfTile } from '@/components/turf-tile';
import { TurfVideoCard } from '@/components/turf-video-card';
import { Segmented } from '@/components/inputs';
import { WhereSheet } from '@/components/where-sheet';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { loadMapTurfs, loadTrending, type MapTurf } from '@/lib/map';
import { readKey, writeKey } from '@/lib/store';
import { floodlitKeys, narrowList, placeAll, sportLabel, sportsNear, type Sort } from '@/lib/turfList';
import { centreOf, locateMe, placeName, useTurfPlace } from '@/lib/turfPlace';
import { Icon } from '@/components/icons';

const PAGE = 10;
const PEEK = 92;
const PRICE_CAPS = [800, 1000, 1200, 1600, 2000];
type Snap = 'peek' | 'half' | 'full';
/** Map (the map with its pull-up list, as before) or List (big cards, no map); the last one picked is kept on the phone. */
type SearchView = 'map' | 'list';
const VIEW_KEY = 'tapturf_turf_search_view_v1';

/**
 * Find a turf: the map (price pins, the results only) under a floating search header, and the results in a sheet
 * that is dragged up over it (or down to see the map). Opened from Explore's search pill, a row's →, or Show all.
 * Params: q (a name or area), sport, owner=1, focus=1 (opens the keyboard).
 */
export default function TurfSearchScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { height: H } = useWindowDimensions();
  const params = useLocalSearchParams<{ q?: string; sport?: string; owner?: string; focus?: string }>();
  const { source } = useTurfPlace();
  const [all, setAll] = useState<MapTurf[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState(params.q ?? '');
  const [sport, setSport] = useState<string | null>(params.sport ?? null);
  const [owner, setOwner] = useState(params.owner === '1');
  const [lights, setLights] = useState(false);
  const [open24, setOpen24] = useState(false);
  const [cap, setCap] = useState<number | null>(null);
  const [sort, setSort] = useState<Sort>('near');
  const [lit, setLit] = useState<Set<string> | null>(null);
  const [litFailed, setLitFailed] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [whereOpen, setWhereOpen] = useState(false);
  const [headH, setHeadH] = useState(180);
  const [count, setCount] = useState(PAGE);
  // The site owner, 28 Dec 2026: "give a list option for turf searching alongside the map option / Add a toggle at the
  // top for ease". Map stays the first view; the last one picked comes back next time.
  const [view, setViewState] = useState<SearchView>('map');
  useEffect(() => {
    void readKey(VIEW_KEY).then((v) => v === 'list' && setViewState('list'));
  }, []);
  const setView = (v: SearchView) => {
    haptic.select();
    setViewState(v);
    void writeKey(VIEW_KEY, v);
  };
  // Trending #N on a card: India's top ten by page views, the map's own answer (read once per app run).
  const [trend, setTrend] = useState<Map<string, number>>(() => new Map());
  useEffect(() => {
    let live = true;
    void loadTrending().then((tr) => live && tr && setTrend(new Map(tr.list.map((x) => [x.k, x.r]))));
    return () => {
      live = false;
    };
  }, []);
  const [now] = useState(() => Date.now());
  // "Turfs near me should be ease": one tap, and the phone asks for the location only then.
  const [finding, setFinding] = useState(false);
  const nearMe = async () => {
    haptic.tap();
    setFinding(true);
    const r = await locateMe();
    setFinding(false);
    if (r !== 'ok') Alert.alert(r === 'denied' ? 'Location is off for TapTurf' : 'Could not find you', r === 'denied' ? 'Turn it on in Settings, or pick a city.' : 'Pick a city instead.');
  };

  useEffect(() => {
    let live = true;
    void loadMapTurfs().then((t) => {
      if (!live) return;
      if (t) setAll(t);
      else setFailed(true);
    });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!lights || lit) return;
    let live = true;
    void floodlitKeys().then((k) => {
      if (!live) return;
      if (k) setLit(k);
      else {
        setLitFailed(true);
        setLights(false);
      }
    });
    return () => {
      live = false;
    };
  }, [lights, lit]);

  const centre = source ? centreOf(source) : null;
  const centreKey = centre ? `${centre.lat},${centre.lng}` : '';
  const placed = useMemo(() => {
    if (!all) return null;
    const [lat, lng] = centreKey ? centreKey.split(',').map(Number) : [22.5, 79];
    return placeAll(all, { lat, lng });
  }, [all, centreKey]);
  const sports = useMemo(() => (placed ? sportsNear(placed, 10) : []), [placed]);
  const searching = q.trim().length > 0;
  // A search looks through all of India; otherwise turfs within 25 km (100 km when fewer than 10 are that close).
  const results = useMemo(() => {
    if (!placed) return null;
    const list = narrowList(placed, { search: q, sport, cap, owner, lit: lights ? lit : null, open24 }, sort);
    if (searching || owner || !centreKey) return list;
    const close = list.filter((t) => t.km <= 25);
    return close.length >= 10 ? close : list.filter((t) => t.km <= 100);
  }, [placed, q, sport, cap, owner, lights, lit, open24, sort, searching, centreKey]);
  const radius = !results || searching || owner || !centreKey ? null : results.every((t) => t.km <= 25) ? 25 : 100;
  const listKey = `${centreKey}|${q}|${sport}|${cap}|${owner}|${lights}|${open24}|${sort}`;
  const [countKey, setCountKey] = useState(listKey);
  if (countKey !== listKey) {
    setCountKey(listKey);
    setCount(PAGE);
  }
  const keys = useMemo(() => (results ? new Set(results.map((t) => t.k)) : null), [results]);
  const mapCentre = searching && results?.length ? { lat: results[0].lat, lng: results[0].lng } : centre;

  // The sheet: its top is `headH`; translateY 0 is full, then half, then peek (only its handle and count showing).
  const sheetH = H - headH;
  const snaps = { full: 0, half: Math.max(0, sheetH * 0.48), peek: Math.max(0, sheetH - PEEK - insets.bottom) };
  const [snap, setSnap] = useState<Snap>('half');
  const [y] = useState(() => new Animated.Value(H * 0.4));
  const base = useRef(0);
  const snapsRef = useRef(snaps);
  useEffect(() => {
    snapsRef.current = snaps;
  });
  const go = (to: Snap) => {
    setSnap(to);
    Animated.spring(y, { toValue: snapsRef.current[to], useNativeDriver: true, bounciness: 4, speed: 14 }).start();
  };
  const goRef = useRef(go);
  useEffect(() => {
    goRef.current = go;
  });
  useEffect(() => {
    y.setValue(snaps[snap]);
    // Only when the layout changes (header measured, rotation): keep the sheet at its snap.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [headH, H]);
  // Made after the first render (it reads refs); until then the handle still opens and closes the sheet on tap.
  const [pan, setPan] = useState<PanResponderInstance | null>(null);
  useEffect(() => {
    const id = setTimeout(() => setPan(makePan(y, base, snapsRef, goRef)), 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const input = useRef<ComponentRef<typeof TextInput>>(null);
  useEffect(() => {
    if (params.focus !== '1') return;
    const id = setTimeout(() => input.current?.focus(), 350);
    return () => clearTimeout(id);
  }, [params.focus]);

  const narrowed = !!(sport || owner || lights || open24 || cap != null || sort !== 'near');
  const clear = () => {
    setSport(null);
    setOwner(false);
    setLights(false);
    setOpen24(false);
    setCap(null);
    setSort('near');
  };
  const n = results?.length ?? 0;
  const countText = !results
    ? failed
      ? 'Could not load turfs'
      : 'Loading turfs…'
    : `${n.toLocaleString('en-IN')} ${n === 1 ? 'turf' : 'turfs'}${searching ? ` for “${q.trim()}”` : radius ? ` within ${radius} km` : ''}`;

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      {view === 'list' ? (
        <FlatList
          style={StyleSheet.absoluteFill}
          data={results ? results.slice(0, count) : []}
          keyExtractor={(t) => t.k}
          renderItem={({ item }) => <TurfVideoCard t={item} trend={trend.get(item.k) ?? null} now={now} />}
          contentContainerStyle={[styles.list, { paddingTop: headH + Spacing.three, paddingBottom: insets.bottom + 40 }]}
          ItemSeparatorComponent={BigGap}
          onEndReached={() => setCount((c) => (results && c < results.length ? c + PAGE : c))}
          onEndReachedThreshold={1.2}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          ListHeaderComponent={
            <ThemedText type="smallBold" style={styles.listCount}>
              {countText}
            </ThemedText>
          }
          ListEmptyComponent={
            results ? (
              <View style={styles.empty}>
                <ThemedText type="smallBold" style={styles.center}>
                  No turfs match
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
                  {searching ? 'Try another name or area.' : 'Try fewer filters, or another place.'}
                </ThemedText>
                {narrowed ? (
                  <Pressable onPress={clear} accessibilityRole="button" style={[styles.clearBtn, { borderColor: theme.text }]}>
                    <ThemedText type="smallBold">Clear filters</ThemedText>
                  </Pressable>
                ) : null}
              </View>
            ) : failed ? (
              <Notice
                title="Could not load turfs"
                body="Check your connection."
                onRetry={() => {
                  setFailed(false);
                  void loadMapTurfs().then((t) => (t ? setAll(t) : setFailed(true)));
                }}
              />
            ) : undefined
          }
        />
      ) : null}
      <View style={[StyleSheet.absoluteFill, view === 'list' && styles.gone]} pointerEvents={view === 'list' ? 'none' : 'auto'}>
        <TurfMap center={mapCentre} keys={keys} topInset={headH} bottomInset={snap === 'peek' ? PEEK + insets.bottom : sheetH - snaps.half} />
      </View>

      <SafeAreaView edges={['top']} style={[styles.head, { backgroundColor: theme.background }]} onLayout={(e) => setHeadH(e.nativeEvent.layout.height)}>
        <View style={styles.headRow}>
          <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back" style={styles.round}>
            <Text style={[styles.roundText, { color: theme.text }]}>←</Text>
          </Pressable>
          <View style={[styles.pill, { backgroundColor: theme.background, borderColor: theme.border }]}>
            <TextInput
              ref={input}
              value={q}
              onChangeText={setQ}
              placeholder="Turf name or area"
              placeholderTextColor={theme.textSecondary}
              style={[styles.input, { color: theme.text }]}
              autoCorrect={false}
              returnKeyType="search"
              clearButtonMode="while-editing"
              accessibilityLabel="Search turfs by name or area"
              onSubmitEditing={() => go('half')}
            />
            <Pressable onPress={() => setWhereOpen(true)} hitSlop={6} accessibilityRole="button" accessibilityLabel="Change where">
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={styles.pillSub}>
                {searching
                  ? 'All of India'
                  : source
                    ? `${placeName(source)
                        .replace(/^in /, '')
                        .replace(/^near you$/, 'Near you')}`
                    : 'Pick where'}{' '}
                · {sport ?? 'Any sport'}
              </ThemedText>
            </Pressable>
          </View>
          <Pressable
            onPress={() => setFiltersOpen(true)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={narrowed ? 'Filters, some on' : 'Filters'}
            style={[styles.round, { borderColor: theme.border, borderWidth: 1 }]}>
            <Icon name="settings" size={20} color={theme.text} />
            {narrowed ? <View style={[styles.dot, { backgroundColor: theme.primary }]} /> : null}
          </Pressable>
        </View>
        <View style={styles.viewRow}>
          <View style={styles.flex}>
            <Segmented<SearchView>
              options={[
                { value: 'map', label: 'Map' },
                { value: 'list', label: 'List' },
              ]}
              value={view}
              onChange={setView}
            />
          </View>
          <Pressable
            onPress={() => void nearMe()}
            disabled={finding}
            accessibilityRole="button"
            accessibilityLabel={source?.kind === 'gps' ? 'Showing turfs near you. Find me again' : 'Show turfs near me'}
            style={({ pressed }) => [
              styles.near,
              { borderColor: source?.kind === 'gps' ? theme.text : theme.border, backgroundColor: source?.kind === 'gps' ? theme.backgroundSelected : theme.background },
              pressed && { opacity: 0.7 },
            ]}>
            <Icon name="pin" size={18} color={theme.text} />
            <ThemedText type="smallBold">{finding ? 'Finding…' : 'Near me'}</ThemedText>
          </Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} keyboardShouldPersistTaps="handled">
          <SportChip label="All sports" on={!sport} onPress={() => setSport(null)} />
          {sports.map((s) => (
            <SportChip key={s} label={s} on={sport === s} onPress={() => setSport(sport === s ? null : s)} />
          ))}
          {sport && !sports.includes(sport) ? <SportChip label={sportLabel(sport)} on onPress={() => setSport(null)} /> : null}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} keyboardShouldPersistTaps="handled">
          <SportChip label="Floodlights" on={lights} onPress={() => setLights(!lights)} />
          <SportChip label="Under ₹1,000/hr" on={cap === 1000} onPress={() => setCap(cap === 1000 ? null : 1000)} />
          <SportChip label="Top rated" on={sort === 'rated'} onPress={() => setSort(sort === 'rated' ? 'near' : 'rated')} />
          <SportChip label="Open 24x7" on={open24} onPress={() => setOpen24(!open24)} />
        </ScrollView>
      </SafeAreaView>

      <Animated.View
        pointerEvents={view === 'list' ? 'none' : 'auto'}
        style={[styles.sheet, view === 'list' && styles.gone, { top: headH, height: sheetH, backgroundColor: theme.background, transform: [{ translateY: y }] }]}>
        <View {...(pan?.panHandlers ?? {})} style={styles.handleArea}>
          <Pressable
            onPress={() => go(snap === 'peek' ? 'half' : snap === 'half' ? 'full' : 'half')}
            accessibilityRole="button"
            accessibilityLabel={`${countText}. ${snap === 'full' ? 'Show the map' : 'Show more of the list'}`}
            style={styles.handlePress}>
            <View style={[styles.grab, { backgroundColor: theme.border }]} />
            <ThemedText type="smallBold" style={styles.count}>
              {countText}
            </ThemedText>
            {lights && !lit ? (
              <ThemedText type="small" themeColor="textSecondary">
                Checking floodlights…
              </ThemedText>
            ) : null}
          </Pressable>
        </View>
        {failed && !all ? (
          <Notice
            title="Could not load turfs"
            body="Check your connection."
            onRetry={() => {
              setFailed(false);
              void loadMapTurfs().then((t) => (t ? setAll(t) : setFailed(true)));
            }}
          />
        ) : null}
        {litFailed ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.note}>
            Could not check floodlights just now. Showing every turf.
          </ThemedText>
        ) : null}
        <FlatList
          data={results ? results.slice(0, count) : []}
          keyExtractor={(t) => t.k}
          renderItem={({ item }) => <TurfTile t={item} />}
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 120 }]}
          ItemSeparatorComponent={Gap}
          onEndReached={() => setCount((c) => (results && c < results.length ? c + PAGE : c))}
          onEndReachedThreshold={1.2}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          ListEmptyComponent={
            results ? (
              <View style={styles.empty}>
                <ThemedText type="smallBold" style={styles.center}>
                  No turfs match
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
                  {searching ? 'Try another name or area.' : 'Try fewer filters, or another place.'}
                </ThemedText>
                {narrowed ? (
                  <Pressable onPress={clear} accessibilityRole="button" style={[styles.clearBtn, { borderColor: theme.text }]}>
                    <ThemedText type="smallBold">Clear filters</ThemedText>
                  </Pressable>
                ) : null}
              </View>
            ) : undefined
          }
        />
      </Animated.View>

      {snap === 'full' && view === 'map' ? (
        <Pressable onPress={() => go('peek')} accessibilityRole="button" style={[styles.mapPill, { bottom: insets.bottom + Spacing.four, backgroundColor: theme.text }]}>
          <Text style={[styles.mapPillText, { color: theme.background }]}>Map</Text>
        </Pressable>
      ) : null}

      <WhereSheet open={whereOpen} onClose={() => setWhereOpen(false)} source={source} />
      <Sheet title="Filters" open={filtersOpen} onClose={() => setFiltersOpen(false)}>
        <ThemedText type="smallBold" style={styles.groupTitle}>
          Where
        </ThemedText>
        <Choice
          label={source ? (source.kind === 'gps' ? 'Near me' : source.city.label) : 'Pick where'}
          sub="Change"
          on={false}
          onPress={() => {
            setFiltersOpen(false);
            setTimeout(() => setWhereOpen(true), 350);
          }}
        />
        <ThemedText type="smallBold" style={styles.groupTitle}>
          Sort by
        </ThemedText>
        {(
          [
            ['near', 'Nearest'],
            ['cheap', 'Cheapest'],
            ['rated', 'Top rated'],
          ] as [Sort, string][]
        ).map(([v, l]) => (
          <Choice key={v} label={l} on={sort === v} onPress={() => setSort(v)} />
        ))}
        <ThemedText type="smallBold" style={styles.groupTitle}>
          Price an hour
        </ThemedText>
        <Choice label="Any price" on={cap == null} onPress={() => setCap(null)} />
        {PRICE_CAPS.map((c) => (
          <Choice key={c} label={`Up to ₹${c.toLocaleString('en-IN')}`} sub="Lowest listed price" on={cap === c} onPress={() => setCap(c)} />
        ))}
        {narrowed ? <Choice label="Clear all filters" on={false} onPress={clear} /> : null}
      </Sheet>
    </View>
  );
}

function makePan(y: Animated.Value, base: { current: number }, snapsRef: { current: Record<Snap, number> }, goRef: { current: (to: Snap) => void }) {
  return PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 6,
    onPanResponderGrant: () => {
      y.stopAnimation((v) => {
        base.current = v;
      });
    },
    onPanResponderMove: (_, g) => {
      const s = snapsRef.current;
      y.setValue(Math.min(s.peek, Math.max(0, base.current + g.dy)));
    },
    onPanResponderRelease: (_, g) => {
      const s = snapsRef.current;
      const at = Math.min(s.peek, Math.max(0, base.current + g.dy + g.vy * 120));
      const near = (['full', 'half', 'peek'] as Snap[]).reduce((a, b) => (Math.abs(s[b] - at) < Math.abs(s[a] - at) ? b : a));
      haptic.select();
      goRef.current(near);
    },
  });
}

function BigGap() {
  return <View style={styles.bigGap} />;
}

function Gap() {
  return <View style={styles.gap} />;
}

function Choice({ label, sub, on, onPress }: { label: string; sub?: string; on: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => {
        haptic.select();
        onPress();
      }}
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      style={[styles.choice, on && { backgroundColor: theme.backgroundSelected }]}>
      <View style={styles.flex}>
        <ThemedText type="small" style={{ fontWeight: on ? 800 : 500 }}>
          {label}
        </ThemedText>
        {sub ? (
          <ThemedText type="small" themeColor="textSecondary">
            {sub}
          </ThemedText>
        ) : null}
      </View>
      {on ? <ThemedText style={{ color: theme.link, fontWeight: 800 }}>✓</ThemedText> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  head: { position: 'absolute', left: 0, right: 0, top: 0, zIndex: 5, paddingBottom: Spacing.two, gap: Spacing.two, boxShadow: '0 4px 14px rgba(0,0,0,0.08)' },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingHorizontal: Spacing.three, paddingTop: Spacing.two },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  roundText: { fontSize: 20, fontWeight: 700 },
  dot: { position: 'absolute', top: 6, right: 6, width: 9, height: 9, borderRadius: 5 },
  pill: { flex: 1, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: Spacing.four, paddingVertical: 8, boxShadow: '0 4px 14px rgba(0,0,0,0.12)' },
  input: { fontSize: 16, fontWeight: 700, paddingVertical: 2, textAlign: 'center' },
  pillSub: { textAlign: 'center' },
  chips: { gap: Spacing.two, paddingHorizontal: Spacing.three },
  sheet: { position: 'absolute', left: 0, right: 0, zIndex: 4, borderTopLeftRadius: 28, borderTopRightRadius: 28, boxShadow: '0 -6px 20px rgba(0,0,0,0.15)' },
  handleArea: { paddingTop: 10, paddingBottom: Spacing.two },
  handlePress: { alignItems: 'center', gap: 6 },
  grab: { width: 44, height: 5, borderRadius: 3 },
  count: { fontSize: 16 },
  note: { textAlign: 'center', paddingHorizontal: Spacing.three },
  list: { paddingHorizontal: Spacing.three, paddingTop: Spacing.two },
  gap: { height: Spacing.four },
  bigGap: { height: Spacing.five },
  gone: { opacity: 0 },
  listCount: { fontSize: 16, marginBottom: Spacing.three },
  viewRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingHorizontal: Spacing.three },
  near: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, borderRadius: 999, borderWidth: 1, paddingHorizontal: Spacing.three },
  empty: { alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.five },
  center: { textAlign: 'center' },
  clearBtn: { borderWidth: 1, borderRadius: 999, paddingHorizontal: Spacing.four, paddingVertical: 10, marginTop: Spacing.two },
  mapPill: { position: 'absolute', alignSelf: 'center', zIndex: 6, borderRadius: 999, paddingHorizontal: 22, paddingVertical: 13, boxShadow: '0 6px 18px rgba(0,0,0,0.3)' },
  mapPillText: { fontSize: 15, fontWeight: 800 },
  groupTitle: { marginTop: Spacing.three, marginBottom: 4, marginLeft: Spacing.two },
  choice: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderRadius: 14, paddingHorizontal: Spacing.three, paddingVertical: 12, minHeight: 48 },
});
