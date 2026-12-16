import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import MapView, { Circle, Marker } from 'react-native-maps';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { whereAmI } from '@/lib/location';
import { loadHeat, loadMapTurfs, loadTrending, matchesSearch, playsSport, turfIdFor, type HeatPoint, type MapTurf, type Trending } from '@/lib/map';
import { buildIndex, openZoom, regionAt, spotsIn, zoomOf, type Region, type Spot } from '@/lib/mapClusters';
import { MAP_COLORS, avgPriceShort, avgPriceWords, countText } from '@/shared/map/clusters';
import { trendLegend } from '@/shared/map/trendWire';
import { Icon } from '@/components/icons';
import { ownerPhoto, ownerPhotos } from '@/lib/turfPhotos';

/**
 * The turf map (the website's /map, drawn with the phone's own map: Apple
 * Maps on iPhone, Google Maps on Android). Every active turf as a pin,
 * grouped into count bubbles with their average hourly price when zoomed
 * out; tap a bubble to open it, a pin for its card. Two layers, off until
 * turned on: Popular (each turf's level, 1 to 5, by page views over 30
 * days: warm rings and a glow, never a count) and Trending (the top ten
 * by views in the window the website picks, as #1, #2 ...). The Turfs
 * tab's search, Sport and price filters narrow the pins.
 */

export type MapFocus = { lat: number; lng: number; k?: string | null; zoom?: number };

type Props = {
  center: { lat: number; lng: number } | null;
  focus?: MapFocus | null;
  sport?: string | null;
  search?: string;
  cap?: number | null;
  bottomInset?: number;
  /** Only these turfs (keys), when given: the search screen's results. */
  keys?: Set<string> | null;
  /** Room for a header floating over the map's top. */
  topInset?: number;
};

const INDIA = regionAt(22.5, 79, 4.2);
/** Popular rings only from this zoom (a city), so the country view stays readable. */
const HEAT_ZOOM = 9;
const HEAT_MAX = 300;
const HEAT_FILL = ['', 'rgba(255,56,92,0.10)', 'rgba(255,56,92,0.15)', 'rgba(255,56,92,0.21)', 'rgba(255,56,92,0.28)', 'rgba(255,56,92,0.36)'];
const HEAT_RING = ['', '#F7B6A3', '#F8977E', '#F77A5E', '#FF5A4E', MAP_COLORS.hot];

export function TurfMap({ center, focus, sport, search = '', cap = null, bottomInset = 0, keys = null, topInset = 0 }: Props) {
  const theme = useTheme();
  const map = useRef<MapView>(null);
  const [turfs, setTurfs] = useState<MapTurf[] | null | 'error'>(null);
  const [popular, setPopular] = useState(false);
  const [trending, setTrending] = useState(false);
  const [heat, setHeat] = useState<HeatPoint[] | null>(null);
  const [trend, setTrend] = useState<Trending | null>(null);
  const [layerBusy, setLayerBusy] = useState(false);
  const [layerNote, setLayerNote] = useState<string | null>(null);
  const first = focus ? regionAt(focus.lat, focus.lng, focus.zoom ?? 15) : center ? regionAt(center.lat, center.lng, 11.5) : INDIA;
  const [region, setRegion] = useState<Region>(first);
  const [picked, setPicked] = useState<MapTurf | null>(null);
  const [fresh, setFresh] = useState(true);
  const [here, setHere] = useState(false);

  useEffect(() => {
    let live = true;
    void loadMapTurfs().then((t) => live && setTurfs(t ?? 'error'));
    return () => {
      live = false;
    };
  }, []);

  // The Turfs tab's Where moved: follow it.
  const centerKey = center ? `${center.lat.toFixed(4)},${center.lng.toFixed(4)}` : '';
  const lastCenter = useRef(centerKey);
  useEffect(() => {
    if (!center || centerKey === lastCenter.current || focus) return;
    lastCenter.current = centerKey;
    map.current?.animateToRegion(regionAt(center.lat, center.lng, 11.5), 600);
  }, [center, centerKey, focus]);

  // Opened on one turf ("On the map" from its page): its card shows once the turfs are in.
  const focusKey = focus?.k ?? null;
  useEffect(() => {
    if (!focusKey || !Array.isArray(turfs)) return;
    const t = turfs.find((x) => x.k === focusKey);
    if (!t) return;
    const id = setTimeout(() => setPicked(t), 0);
    return () => clearTimeout(id);
  }, [focusKey, turfs]);

  const shown = useMemo(() => {
    if (!Array.isArray(turfs)) return [];
    return turfs.filter((t) => (keys ? keys.has(t.k) : (!sport || playsSport(t, sport)) && matchesSearch(t, search) && (cap == null || (t.hourly != null && t.hourly <= cap))));
  }, [turfs, sport, search, cap, keys]);

  const trendRank = useMemo(() => new Map(trending && trend ? trend.list.map((t) => [t.k, t.r] as const) : []), [trending, trend]);
  const heatLevel = useMemo(() => new Map(popular && heat ? heat.map((h) => [h.k, h.level] as const) : []), [popular, heat]);
  const index = useMemo(() => buildIndex(shown, trendRank, heatLevel), [shown, trendRank, heatLevel]);
  const spots = useMemo(() => spotsIn(index, region), [index, region]);
  const zoom = zoomOf(region);
  const inView = useMemo(() => spots.reduce((n, s) => n + (s.kind === 'bubble' ? s.count : 1), 0), [spots]);

  // Custom marker views are drawn once and kept still (smooth with many pins); they are redrawn for a moment when the set changes.
  const spotsKey = spots.map((s) => (s.kind === 'bubble' ? `b${s.id}:${s.count}:${s.trending}:${s.heat}` : `p${s.turf.k}:${s.trend ?? ''}:${s.heat}`)).join('|') + (picked?.k ?? '');
  useEffect(() => {
    const on = setTimeout(() => setFresh(true), 0);
    const off = setTimeout(() => setFresh(false), 700);
    return () => {
      clearTimeout(on);
      clearTimeout(off);
    };
  }, [spotsKey]);

  const heatShown = useMemo(() => {
    if (!popular || !heat || zoom < HEAT_ZOOM) return [];
    const { latitude: la, longitude: lo, latitudeDelta: dy, longitudeDelta: dx } = region;
    const keep = new Set(shown.map((t) => t.k));
    return heat.filter((h) => keep.has(h.k) && Math.abs(h.lat - la) < dy && Math.abs(h.lng - lo) < dx).slice(0, HEAT_MAX);
  }, [popular, heat, zoom, region, shown]);

  const toggleLayer = async (which: 'popular' | 'trending') => {
    haptic.select();
    setLayerNote(null);
    if (which === 'popular') {
      if (popular) return setPopular(false);
      setPopular(true);
      if (!heat) {
        setLayerBusy(true);
        const h = await loadHeat();
        setLayerBusy(false);
        if (!h) setLayerNote('Could not load Popular. Try again.');
        else if (!h.length) setLayerNote('Not enough page views yet to show what is popular.');
        setHeat(h ?? null);
      }
      return;
    }
    if (trending) return setTrending(false);
    setTrending(true);
    if (!trend) {
      setLayerBusy(true);
      const t = await loadTrending();
      setLayerBusy(false);
      if (!t) setLayerNote('Could not load Trending. Try again.');
      else if (!t.list.length) setLayerNote('Not enough views yet to call anything trending.');
      setTrend(t ?? null);
    }
  };

  const tapSpot = (s: Spot) => {
    if (s.kind === 'bubble') {
      haptic.tap();
      setPicked(null);
      map.current?.animateToRegion(regionAt(s.lat, s.lng, Math.max(openZoom(index, s.id), zoom + 1.5)), 450);
      return;
    }
    haptic.select();
    setPicked(s.turf);
  };

  const goTo = (t: MapTurf) => {
    haptic.select();
    setPicked(t);
    map.current?.animateToRegion(regionAt(t.lat, t.lng, Math.max(zoom, 14)), 600);
  };

  const locate = async () => {
    haptic.tap();
    const p = await whereAmI(true);
    if (p && p !== 'denied') {
      setHere(true);
      map.current?.animateToRegion(regionAt(p.lat, p.lng, 12.5), 600);
    } else if (p === 'denied') setLayerNote('Location is off for TapTurf. Turn it on in Settings to see turfs around you.');
  };

  const trendTurfs = useMemo(() => {
    if (!trending || !trend || !Array.isArray(turfs)) return [];
    const byKey = new Map(turfs.map((t) => [t.k, t]));
    return trend.list.map((x) => ({ rank: x.r, turf: byKey.get(x.k) })).filter((x): x is { rank: number; turf: MapTurf } => !!x.turf);
  }, [trending, trend, turfs]);

  return (
    <View style={styles.fill}>
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        initialRegion={first}
        onRegionChangeComplete={(r) => setRegion(r)}
        onPress={(e) => {
          if (e.nativeEvent.action !== 'marker-press') setPicked(null);
        }}
        showsUserLocation={here}
        showsMyLocationButton={false}
        showsPointsOfInterests={false}
        showsCompass={false}
        toolbarEnabled={false}
        moveOnMarkerPress={false}
        rotateEnabled={false}
        pitchEnabled={false}
        mapPadding={{ top: topInset, left: 0, right: 0, bottom: bottomInset }}>
        {heatShown.map((h) => (
          <Circle key={`h${h.k}`} center={{ latitude: h.lat, longitude: h.lng }} radius={250 + h.level * 220} fillColor={HEAT_FILL[h.level]} strokeColor="transparent" strokeWidth={0} zIndex={1} />
        ))}
        {spots.map((s) =>
          s.kind === 'bubble' ? (
            <Marker
              key={`b${s.id}`}
              coordinate={{ latitude: s.lat, longitude: s.lng }}
              onPress={() => tapSpot(s)}
              tracksViewChanges={fresh}
              anchor={{ x: 0.5, y: 0.5 }}
              zIndex={10}
              accessibilityLabel={`${s.count} turfs${s.avg ? `, about ${avgPriceWords(s.avg)} an hour on average` : ''}. Tap to zoom in`}>
              <BubbleView count={s.count} avg={s.avg} trending={trending ? s.trending : 0} heat={popular ? s.heat : 0} />
            </Marker>
          ) : (
            <Marker
              key={`p${s.turf.k}${picked?.k === s.turf.k ? '*' : ''}`}
              coordinate={{ latitude: s.lat, longitude: s.lng }}
              onPress={() => tapSpot(s)}
              tracksViewChanges={fresh}
              anchor={{ x: 0.5, y: 1 }}
              zIndex={picked?.k === s.turf.k ? 30 : s.trend ? 20 : 15}
              accessibilityLabel={`${s.turf.name}${s.turf.hourly ? `, from ${avgPriceWords(s.turf.hourly)} an hour` : ''}${s.trend ? `, trending number ${s.trend}` : ''}`}>
              <PinView t={s.turf} on={picked?.k === s.turf.k} trend={trending ? s.trend : null} heat={popular ? s.heat : 0} names={zoom >= 13} />
            </Marker>
          ),
        )}
      </MapView>

      {/* Top: what is in view, and the layers. */}
      <View style={[styles.top, { top: topInset + Spacing.two }]} pointerEvents="box-none">
        <View style={[styles.countPill, { backgroundColor: theme.background }]}>
          {turfs === null ? <ActivityIndicator size="small" color={theme.link} /> : null}
          <ThemedText type="smallBold">
            {turfs === null ? 'Loading turfs…' : turfs === 'error' ? 'Could not load turfs' : inView ? `${countText(inView)} ${inView === 1 ? 'turf' : 'turfs'} here` : 'No turfs in this area'}
          </ThemedText>
        </View>
        <View style={styles.layers}>
          <LayerChip label="Popular" on={popular} onPress={() => void toggleLayer('popular')} />
          <LayerChip label="Trending" on={trending} onPress={() => void toggleLayer('trending')} />
          {layerBusy ? <ActivityIndicator size="small" color={theme.link} /> : null}
        </View>
        {popular && heat?.length ? (
          <View style={[styles.legend, { backgroundColor: theme.background }]}>
            <ThemedText type="small" themeColor="textSecondary">
              Popular · page views, 30 days
            </ThemedText>
            <View style={styles.scale}>
              {HEAT_RING.slice(1).map((c) => (
                <View key={c} style={[styles.scaleDot, { backgroundColor: c }]} />
              ))}
            </View>
            {zoom < HEAT_ZOOM ? (
              <ThemedText type="small" themeColor="textSecondary">
                Zoom in to a city to see the glow
              </ThemedText>
            ) : null}
          </View>
        ) : null}
        {trending && trend?.list.length ? (
          <View style={[styles.legend, { backgroundColor: theme.background }]}>
            <ThemedText type="small" style={{ color: MAP_COLORS.trend, fontWeight: 700 }}>
              {trendLegend(trend.window)}
            </ThemedText>
          </View>
        ) : null}
        {layerNote ? (
          <Pressable onPress={() => setLayerNote(null)} style={[styles.legend, { backgroundColor: theme.background }]} accessibilityRole="button" accessibilityLabel={`${layerNote} Tap to hide`}>
            <ThemedText type="small">{layerNote}</ThemedText>
          </Pressable>
        ) : null}
        {turfs === 'error' ? (
          <Pressable
            onPress={() => {
              setTurfs(null);
              void loadMapTurfs().then((t) => setTurfs(t ?? 'error'));
            }}
            style={[styles.legend, { backgroundColor: theme.background }]}
            accessibilityRole="button">
            <ThemedText type="smallBold" style={{ color: theme.link }}>
              Try again
            </ThemedText>
          </Pressable>
        ) : null}
      </View>

      {/* Bottom: locate, the trending strip and the picked turf's card. */}
      <View style={[styles.bottom, { paddingBottom: bottomInset + Spacing.two }]} pointerEvents="box-none">
        <Pressable onPress={() => void locate()} style={[styles.locate, { backgroundColor: theme.background }]} accessibilityRole="button" accessibilityLabel="Show turfs around me">
          <Icon name="compass" size={22} color={theme.text} />
        </Pressable>
        {picked ? (
          <TurfCardSheet t={picked} rank={trending ? (trendRank.get(picked.k) ?? null) : null} level={popular ? (heatLevel.get(picked.k) ?? 0) : 0} onClose={() => setPicked(null)} />
        ) : trendTurfs.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
            {trendTurfs.map(({ rank, turf }) => (
              <Pressable key={turf.k} onPress={() => goTo(turf)} style={[styles.trendChip, { backgroundColor: theme.background }]} accessibilityRole="button" accessibilityLabel={`Trending number ${rank}, ${turf.name}`}>
                <View style={[styles.rank, { backgroundColor: MAP_COLORS.trend }]}>
                  <ThemedText style={styles.rankText}>{`#${rank}`}</ThemedText>
                </View>
                <View style={styles.flexShrink}>
                  <ThemedText type="smallBold" numberOfLines={1}>
                    {turf.name}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                    {[turf.place, cityName(turf.city)].filter(Boolean).join(', ')}
                  </ThemedText>
                </View>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
      </View>
    </View>
  );
}

const cityName = (id: string) => id.replace(/-/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase());

function LayerChip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      style={[styles.layerChip, { backgroundColor: on ? theme.primary : theme.background, borderColor: on ? theme.primary : theme.border }]}>
      <ThemedText type="smallBold" style={{ color: on ? '#fff' : theme.text }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

function BubbleView({ count, avg, trending, heat }: { count: number; avg: number | null; trending: number; heat: number }) {
  const size = count < 10 ? 34 : count < 100 ? 40 : count < 1000 ? 48 : 54;
  return (
    <View style={styles.bubbleWrap}>
      <View style={[styles.bubble, { width: size, height: size, borderRadius: size / 2, borderColor: heat ? HEAT_RING[heat] : '#fff', borderWidth: heat ? 4 : 2.5 }]}>
        <ThemedText style={styles.bubbleText}>{countText(count)}</ThemedText>
      </View>
      {avg ? (
        <View style={styles.tag}>
          <ThemedText style={styles.tagText}>
            <ThemedText style={styles.tagMuted}>avg </ThemedText>
            {`${avgPriceShort(avg)}/hr`}
          </ThemedText>
        </View>
      ) : null}
      {trending ? (
        <View style={[styles.badge, { backgroundColor: MAP_COLORS.trend }]}>
          <ThemedText style={styles.badgeText}>{`#${trending}`}</ThemedText>
        </View>
      ) : null}
    </View>
  );
}

function PinView({ t, on, trend, heat, names }: { t: MapTurf; on: boolean; trend: number | null; heat: number; names: boolean }) {
  const price = t.hourly ? `${avgPriceShort(t.hourly)}/hr` : t.reported ? `~${avgPriceShort(t.reported)}` : null;
  const face = on ? MAP_COLORS.deep : trend ? MAP_COLORS.trend : '#fff';
  const ink = on || trend ? '#fff' : MAP_COLORS.deep;
  const name = t.name.length > 16 ? `${t.name.slice(0, 15).trim()}…` : t.name;
  const text = [trend ? `#${trend}` : null, names || on ? name : null, price].filter(Boolean).join(' · ');
  return (
    <View style={styles.pinWrap}>
      {text ? (
        <View style={[styles.pill, { backgroundColor: face, borderColor: heat ? HEAT_RING[heat] : on || trend ? face : 'rgba(0,0,0,0.12)', borderWidth: heat ? 2.5 : 1 }]}>
          <ThemedText numberOfLines={1} style={[styles.pillText, { color: ink }]}>
            {text}
          </ThemedText>
        </View>
      ) : null}
      <View style={[styles.dot, { backgroundColor: on ? MAP_COLORS.deep : trend ? MAP_COLORS.trend : MAP_COLORS.face, borderColor: heat ? HEAT_RING[heat] : '#fff' }]} />
    </View>
  );
}

function TurfCardSheet({ t, rank, level, onClose }: { t: MapTurf; rank: number | null; level: number; onClose: () => void }) {
  const theme = useTheme();
  const [opening, setOpening] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const open = async () => {
    haptic.tap();
    setOpening(true);
    setProblem(null);
    const id = await turfIdFor(t.k);
    setOpening(false);
    if (id) router.push({ pathname: '/turf/[id]', params: { id } });
    else setProblem('Could not open this turf. Try again.');
  };
  const directions = () => {
    haptic.tap();
    const q = encodeURIComponent(t.name);
    const url = Platform.OS === 'ios' ? `http://maps.apple.com/?daddr=${t.lat},${t.lng}&q=${q}` : `https://www.google.com/maps/dir/?api=1&destination=${t.lat},${t.lng}`;
    void Linking.openURL(url).catch(() => {});
  };
  const sports = t.sports.slice(0, 3).join(' · ');
  return (
    <View style={[styles.card, { backgroundColor: theme.background, borderColor: theme.border }]}>
      <Pressable onPress={() => void open()} style={styles.cardRow} accessibilityRole="button" accessibilityLabel={`Open ${t.name}`}>
        {ownerPhoto(t.photo) ? (
          <Image source={{ uri: ownerPhoto(t.photo)! }} style={styles.photo} contentFit="cover" />
        ) : (
          <View style={[styles.photo, styles.noPhoto, { backgroundColor: theme.backgroundSelected }]}>
            <Icon name="venue" size={18} color={theme.textSecondary} />
          </View>
        )}
        <View style={styles.flexShrink}>
          <ThemedText type="smallBold" numberOfLines={2}>
            {t.name}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {[t.place, cityName(t.city)].filter(Boolean).join(', ')}
          </ThemedText>
          <ThemedText type="small" numberOfLines={1}>
            {[
              t.rating ? `★ ${t.rating.toFixed(1)}${t.reviews ? ` (${t.reviews})` : ''}` : null,
              t.hourly ? `from ${avgPriceWords(t.hourly)}/hr` : t.reported ? `~${avgPriceWords(t.reported)} reported` : 'Price not listed',
            ]
              .filter(Boolean)
              .join('  ·  ')}
          </ThemedText>
          {sports ? (
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
              {sports}
            </ThemedText>
          ) : null}
          {rank || level ? (
            <ThemedText type="small" style={{ color: MAP_COLORS.trend, fontWeight: 700 }}>
              {[rank ? `Trending #${rank}` : null, level ? `Popular ${level} of 5` : null].filter(Boolean).join('  ·  ')}
            </ThemedText>
          ) : null}
        </View>
        <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
          <ThemedText themeColor="textSecondary">✕</ThemedText>
        </Pressable>
      </Pressable>
      <View style={styles.cardActions}>
        <Pressable onPress={() => void open()} style={[styles.action, { backgroundColor: theme.primary }]} accessibilityRole="button">
          {opening ? <ActivityIndicator size="small" color="#fff" /> : <ThemedText style={styles.actionText}>See turf · Call</ThemedText>}
        </Pressable>
        <Pressable onPress={directions} style={[styles.action, { backgroundColor: theme.backgroundSelected }]} accessibilityRole="button">
          <ThemedText type="smallBold">Directions</ThemedText>
        </Pressable>
      </View>
      {problem ? (
        <ThemedText type="small" style={{ color: theme.danger }}>
          {problem}
        </ThemedText>
      ) : null}
    </View>
  );
}

const shadow = { shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 4 };

const styles = StyleSheet.create({
  fill: { flex: 1, overflow: 'hidden' },
  flexShrink: { flexShrink: 1, flex: 1 },
  top: { position: 'absolute', top: Spacing.two, left: Spacing.three, right: Spacing.three, gap: Spacing.two, alignItems: 'flex-start' },
  countPill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: Radius.pill, paddingHorizontal: 12, paddingVertical: 6, ...shadow },
  layers: { flexDirection: 'row', gap: Spacing.two, alignItems: 'center' },
  layerChip: { borderRadius: Radius.pill, borderWidth: 1, paddingHorizontal: 12, minHeight: 34, justifyContent: 'center', ...shadow },
  legend: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6, gap: 4, maxWidth: 300, ...shadow },
  scale: { flexDirection: 'row', gap: 4 },
  scaleDot: { width: 18, height: 8, borderRadius: 4 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, gap: Spacing.two },
  locate: { alignSelf: 'flex-end', marginRight: Spacing.three, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', ...shadow },
  locateIcon: { fontSize: 20 },
  strip: { gap: Spacing.two, paddingHorizontal: Spacing.three },
  trendChip: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderRadius: 16, padding: 10, width: 230, ...shadow },
  rank: { borderRadius: 10, paddingHorizontal: 7, paddingVertical: 3 },
  rankText: { color: '#fff', fontWeight: 800, fontSize: 13, lineHeight: 17 },
  card: { marginHorizontal: Spacing.three, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: Spacing.three, gap: Spacing.two, ...shadow },
  cardRow: { flexDirection: 'row', gap: Spacing.three, alignItems: 'flex-start' },
  photo: { width: 76, height: 76, borderRadius: 14 },
  noPhoto: { alignItems: 'center', justifyContent: 'center' },
  cardActions: { flexDirection: 'row', gap: Spacing.two },
  action: { flex: 1, minHeight: 44, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
  actionText: { color: '#fff', fontWeight: 700 },
  bubbleWrap: { alignItems: 'center', padding: 4 },
  bubble: { alignItems: 'center', justifyContent: 'center', backgroundColor: MAP_COLORS.face },
  bubbleText: { color: '#fff', fontWeight: 800, fontSize: 14, lineHeight: 18 },
  tag: { marginTop: -4, backgroundColor: '#fff', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 1, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(0,0,0,0.15)' },
  tagText: { fontSize: 11, lineHeight: 14, fontWeight: 700, color: MAP_COLORS.deep },
  tagMuted: { fontSize: 11, lineHeight: 14, color: MAP_COLORS.muted },
  badge: { position: 'absolute', top: 0, right: -6, borderRadius: 9, paddingHorizontal: 5, paddingVertical: 1 },
  badgeText: { color: '#fff', fontSize: 11, lineHeight: 14, fontWeight: 800 },
  pinWrap: { alignItems: 'center', padding: 2 },
  pill: { borderRadius: 12, paddingHorizontal: 8, paddingVertical: 3, marginBottom: 3, maxWidth: 200 },
  pillText: { fontSize: 12, lineHeight: 16, fontWeight: 700 },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
});
