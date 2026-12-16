import * as WebBrowser from 'expo-web-browser';
import { router } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/app-text';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Sheet } from '@/components/filter-bar';
import { TextField } from '@/components/inputs';
import { MyTurfsButtons } from '@/components/my-turfs';
import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { SportChip } from '@/components/sport-chip';
import { ThemedText } from '@/components/themed-text';
import { TurfTile } from '@/components/turf-tile';
import { WhereSheet } from '@/components/where-sheet';
import { Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { loadMapTurfs, playsSport, type MapTurf } from '@/lib/map';
import { areaRows, courtRows, ownersNear, placeAll, sportsNear } from '@/lib/turfList';
import { centreOf, locateMe, pickCity, placeName, useTurfPlace } from '@/lib/turfPlace';
import { CITIES } from '@/shared/cities';
import { AskButton } from '@/components/ask-panel';
import { Icon } from '@/components/icons';

const TILE_W = 250;

/**
 * Turfs, Explore: a search pill (opens the search screen with its map and list), sport chips ending in 🔥 Trending
 * (asks: near you or India, then opens the Trending page), and rows of turfs
 * around where you are: Owner-managed, one row for each nearby area with the most turfs, then a row per court sport
 * (badminton, pickleball, basketball and more) within 25 km. Every turf
 * comes from the map's list (lib/turfList.ts); a row's → opens the search screen on that row.
 */
export default function TurfsScreen() {
  const theme = useTheme();
  const { source, starting } = useTurfPlace();
  const [all, setAll] = useState<MapTurf[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [sport, setSport] = useState<string | null>(null);
  const [whereOpen, setWhereOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const fetchAll = async () => {
    const t = await loadMapTurfs();
    if (t) {
      setAll(t);
      setFailed(false);
    } else setFailed(true);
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

  const centre = source ? centreOf(source) : null;
  const centreKey = centre ? `${centre.lat},${centre.lng}` : '';
  const placed = useMemo(() => {
    if (!all || !centreKey) return null;
    const [lat, lng] = centreKey.split(',').map(Number);
    return placeAll(all, { lat, lng });
  }, [all, centreKey]);
  const sports = useMemo(() => (placed ? sportsNear(placed) : []), [placed]);
  const pool = useMemo(() => (placed && sport ? placed.filter((t) => playsSport(t, sport)) : placed), [placed, sport]);
  const areas = useMemo(() => (pool ? areaRows(pool) : []), [pool]);
  const owners = useMemo(() => (pool ? ownersNear(pool) : []), [pool]);
  // With a sport chip on, every row is already that sport: the court rows are for browsing all.
  const courts = useMemo(() => (placed && !sport ? courtRows(placed) : []), [placed, sport]);
  const [trendAsk, setTrendAsk] = useState(false);
  const within = pool ? pool.filter((t) => t.km <= 25).length : 0;

  const search = (params: Record<string, string> = {}) => {
    haptic.tap();
    router.push({ pathname: '/turf-search', params: { ...(sport ? { sport } : {}), ...params } });
  };

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await fetchAll();
        setRefreshing(false);
      }}>
      <View style={styles.topRow}>
        <Pressable
          onPress={() => search({})}
          accessibilityRole="search"
          accessibilityLabel="Find a turf"
          style={({ pressed }) => [styles.pill, { backgroundColor: theme.background, borderColor: theme.border }, pressed && styles.pressed]}>
          <Icon name="search" size={20} color={theme.text} />
          <View style={styles.flex}>
            <ThemedText type="smallBold" style={styles.pillTitle}>
              Find a turf
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
              {source ? (source.kind === 'gps' ? 'Near you' : source.city.label) : 'Anywhere'} · {sport ?? 'Any sport'} · Name or area
            </ThemedText>
          </View>
        </Pressable>
        <MyTurfsButtons />
      </View>
      <AskButton title="Ask TapTurf: turfs, prices, free hours" city={source?.kind === 'city' ? source.city.id : null} />

      {sports.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chips}>
          <SportChip label="All" on={!sport} onPress={() => setSport(null)} />
          {sports.map((s) => (
            <SportChip key={s} label={s} on={sport === s} onPress={() => setSport(sport === s ? null : s)} />
          ))}
          <SportChip label="Trending" icon="flame" on={false} onPress={() => setTrendAsk(true)} />
        </ScrollView>
      ) : null}

      {source ? (
        <Pressable onPress={() => setWhereOpen(true)} accessibilityRole="button" accessibilityLabel={`Showing turfs ${placeName(source)}. Change`} hitSlop={6} style={styles.whereRow}>
          <ThemedText type="small" themeColor="textSecondary">
            Showing turfs {placeName(source)}
          </ThemedText>
          <ThemedText type="smallBold" style={{ color: theme.link }}>
            Change
          </ThemedText>
        </Pressable>
      ) : null}
      <WhereSheet open={whereOpen} onClose={() => setWhereOpen(false)} source={source} />
      <Sheet title="See what's trending" open={trendAsk} onClose={() => setTrendAsk(false)}>
        {(
          [
            ['near', source ? `Trending ${placeName(source)}` : 'Trending near you', 'The most viewed turfs around you'],
            ['india', 'Trending in India', 'The 10 most viewed turfs this week'],
          ] as const
        ).map(([view, label, sub]) => (
          <Pressable
            key={view}
            onPress={() => {
              haptic.tap();
              setTrendAsk(false);
              router.push({ pathname: '/trending', params: { view, ...(source?.kind === 'city' ? { city: source.city.id } : {}) } });
            }}
            accessibilityRole="button"
            style={({ pressed }) => [styles.askItem, { backgroundColor: theme.backgroundElement }, pressed && styles.pressed]}>
            <ThemedText type="smallBold">{label}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {sub}
            </ThemedText>
          </Pressable>
        ))}
      </Sheet>

      {starting ? <Loading kind="turfs" /> : null}
      {!starting && !source ? <Chooser /> : null}
      {source && failed && !all ? <Notice title="Could not load turfs" body="Check your connection." onRetry={() => void fetchAll()} /> : null}
      {source && !all && !failed ? <Loading kind="turfs" /> : null}

      {source && pool ? (
        <>
          {owners.length ? (
            <Row title="Owner-managed" hint="Run by the turf’s own team on TapTurf" onMore={() => search({ owner: '1' })}>
              {owners.map((t) => (
                <TurfTile key={t.k} t={t} width={TILE_W} />
              ))}
            </Row>
          ) : null}
          {areas.map(({ area, turfs }) => (
            <Row key={area} title={`Turfs in ${area}`} onMore={() => search({ q: area })}>
              {turfs.map((t) => (
                <TurfTile key={t.k} t={t} width={TILE_W} />
              ))}
            </Row>
          ))}
          {courts.map((c) => (
            <Row key={c.sport} title={`${c.title} ${source.kind === 'gps' ? 'near you' : `in ${source.city.label}`}`} onMore={() => search({ sport: c.sport })}>
              {c.turfs.map((t) => (
                <TurfTile key={t.k} t={t} width={TILE_W} />
              ))}
            </Row>
          ))}
          {!owners.length && !areas.length && !courts.length ? (
            <Notice
              title={sport ? `No ${sport.toLowerCase()} turfs on the app here yet` : 'No turfs on the app here yet'}
              body="The app lists turfs whose owners run their page on TapTurf. Find more turfs on tapturf.in, or pick another city."
              actionLabel="Find more turfs on tapturf.in"
              onRetry={() => moreTurfs(source)}
            />
          ) : (
            <Pressable
              onPress={() => moreTurfs(source)}
              accessibilityRole="link"
              accessibilityLabel="Find more turfs on tapturf.in, opens the website"
              style={({ pressed }) => [styles.moreLink, { borderColor: theme.border }, pressed && styles.pressed]}>
              <Text style={[styles.moreText, { color: theme.text }]}>Find more turfs on tapturf.in</Text>
              <Text style={[styles.moreSub, { color: theme.textSecondary }]}>The app lists turfs run by their owners on TapTurf. The website lists more.</Text>
            </Pressable>
          )}
          <Pressable onPress={() => search()} accessibilityRole="button" style={({ pressed }) => [styles.mapBtn, { backgroundColor: theme.text }, pressed && styles.pressed]}>
            <Text style={[styles.mapBtnText, { color: theme.background }]}>
              {within === 1
                ? `Show this ${sport ? `${sport.toLowerCase()} ` : ''}turf on the map`
                : `Show ${within ? `all ${within.toLocaleString('en-IN')}` : 'all'} ${sport ? `${sport.toLowerCase()} ` : ''}turfs on the map`}
            </Text>
          </Pressable>
        </>
      ) : null}
    </Screen>
  );
}

function Row({ title, hint, onMore, children }: { title: string; hint?: string; onMore: () => void; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={styles.row}>
      <Pressable
        onPress={() => {
          haptic.select();
          onMore();
        }}
        accessibilityRole="button"
        accessibilityLabel={`${title}, see all`}
        style={styles.rowHead}>
        <View style={styles.flex}>
          <ThemedText style={styles.rowTitle} numberOfLines={1}>
            {title}
          </ThemedText>
          {hint ? (
            <ThemedText type="small" themeColor="textSecondary">
              {hint}
            </ThemedText>
          ) : null}
        </View>
        <View style={[styles.arrow, { backgroundColor: theme.backgroundElement }]}>
          <Text style={[styles.arrowText, { color: theme.text }]}>→</Text>
        </View>
      </Pressable>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.tiles} snapToInterval={TILE_W + Spacing.three} decelerationRate="fast">
        {children}
      </ScrollView>
    </View>
  );
}

function Chooser() {
  const theme = useTheme();
  const [filter, setFilter] = useState('');
  const [busy, setBusy] = useState(false);
  const [denied, setDenied] = useState(false);
  const q = filter.trim().toLowerCase();
  const cities = q ? CITIES.filter((c) => c.label.toLowerCase().includes(q)) : CITIES.slice(0, 12);
  return (
    <>
      <Card>
        <ThemedText type="smallBold">Find turfs near you</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          TapTurf uses your location once to sort turfs by distance. It is not stored.
        </ThemedText>
        <View style={styles.btnRow}>
          <Button
            label="Use my location"
            loading={busy}
            onPress={async () => {
              setBusy(true);
              const r = await locateMe();
              setBusy(false);
              if (r !== 'ok') setDenied(true);
            }}
          />
        </View>
        {denied ? (
          <ThemedText type="small" style={{ color: theme.danger }}>
            Could not use your location. Pick your city below, or turn location on in Settings.
          </ThemedText>
        ) : null}
      </Card>
      <ThemedText type="smallBold">Or pick your city</ThemedText>
      <TextField label="Search cities" value={filter} onChangeText={setFilter} placeholder="Pune" autoCorrect={false} />
      <View style={styles.cityChips}>
        {cities.map((c) => (
          <Pressable key={c.id} onPress={() => pickCity(c)} accessibilityRole="button" style={[styles.cityChip, { backgroundColor: theme.backgroundSelected }]}>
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
}

/**
 * The website's turfs for the city on screen (the site owner, 16 Dec 2026: the app lists claimed turfs only; "say to
 * find more turfs and give the link"). Opened in the in-app browser, which never hands a tapturf.in link back to the
 * app, so the website's other turfs stay on the website.
 */
function moreTurfs(source: { kind: string; city?: { id: string } } | null) {
  const city = source && source.kind === 'city' && source.city && /^[a-z-]{2,40}$/.test(source.city.id) ? source.city.id : null;
  void WebBrowser.openBrowserAsync(city ? `https://www.tapturf.in/${city}` : 'https://www.tapturf.in/turfs');
}

const styles = StyleSheet.create({
  moreLink: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 2 },
  moreText: { fontSize: 16, fontWeight: '700' },
  moreSub: { fontSize: 13 },
  flex: { flex: 1 },
  pressed: { opacity: 0.85 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  pill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.four,
    paddingVertical: 12,
    boxShadow: '0 4px 16px rgba(0,0,0,0.12)',
  },
  pillIcon: { fontSize: 18 },
  pillTitle: { fontSize: 16 },
  bleed: { marginHorizontal: -Spacing.three, flexGrow: 0 },
  chips: { gap: Spacing.two, paddingHorizontal: Spacing.three, paddingVertical: 4 },
  whereRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: -Spacing.one },
  row: { gap: Spacing.two },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  rowTitle: { ...Type.section, letterSpacing: -0.3 },
  arrow: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  arrowText: { fontSize: 18, fontWeight: 700 },
  tiles: { gap: Spacing.three, paddingHorizontal: Spacing.three },
  mapBtn: { alignSelf: 'center', borderRadius: 999, paddingHorizontal: Spacing.four, paddingVertical: 14, marginTop: Spacing.two },
  mapBtnText: { fontSize: 15, fontWeight: 800 },
  btnRow: { flexDirection: 'row', marginTop: Spacing.two },
  cityChips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  askItem: { borderRadius: 16, padding: Spacing.three, gap: 2, marginBottom: Spacing.two },
  cityChip: { borderRadius: Radius.pill, paddingHorizontal: 14, paddingVertical: 8 },
});
