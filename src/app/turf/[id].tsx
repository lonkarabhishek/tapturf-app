import { AskButton } from '@/components/ask-panel';
import { Image } from 'expo-image';
import { SportScene } from '@/components/sport-scene';
import { UnclaimedTurf } from '@/components/unclaimed-turf';
import { LinearGradient } from 'expo-linear-gradient';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { HeaderHeightContext } from 'expo-router/build/react-navigation/elements/Header/HeaderHeightContext';
import { use, useCallback, useEffect, useState, type ReactNode } from 'react';
import { Alert, Animated, Dimensions, Modal, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { Text } from '@/components/app-text';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Loading, Notice } from '@/components/notice';
import { SlotAskSheet } from '@/components/slot-ask-sheet';
import { RequestSheet } from '@/components/request-sheet';
import { ReviewSheet } from '@/components/review-sheet';
import { FLAG_REASONS, flagReview, myReview, voteReview } from '@/lib/reviews';
import { useSession } from '@/lib/auth';
import { takesRequests } from '@/lib/bookings';
import { ThemedText } from '@/components/themed-text';
import { TurfCard } from '@/components/turf-card';
import { openTurfPage, TurfWebLink } from '@/components/turf-web-link';
import { Bone } from '@/components/skeleton';
import { CITIES } from '@/shared/cities';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { addDaysIST, fetchTurfGames, ownTitle, todayIST, type GameRow } from '@/lib/games';
import { haptic } from '@/lib/haptics';
import { noteViewed, toggleFav, useMyTurfs } from '@/lib/myTurfs';
import { fetchExtras, fetchFreeHours, trendRank, type Review, type TurfExtras } from '@/lib/turfExtras';
import { call, cityLabel, directions, fetchManagers, fetchTurf, resolveTurfId, km, pitchFirst, remember, rememberedTurf, rupees, type TurfCard as Turf, type TurfDetail } from '@/lib/turfs';
import { filterNonExpiredGames } from '@/shared/games/expiry';
import { aspectShort } from '@/shared/reviews/catalog';
import type { Slot, SlotDay } from '@/shared/availability/slots';
import { markStep } from '@/lib/started';
import { countContactTap, countTurfView } from '@/lib/turfCounts';
import { signedInOrAsk } from '@/lib/signedIn';
import { Icon, sportIconName } from '@/components/icons';
import { ownerPhotos } from '@/lib/turfPhotos';
import { loadMapTurfs } from '@/lib/map';
import { mapCard, placeAll } from '@/lib/turfList';
import { amenityLabels, hourLines, managedByParts, ownerPriceLine, type Managers } from '@/lib/turfDetails';

/**
 * A turf's page: its photos big at the top (they stretch when pulled, drift when scrolled, and open full screen),
 * then everything a player decides on, in one scroll: badges (owner-managed, trending), quick facts, free hours today,
 * prices, what players say, games here, hours, amenities, about, the map, and turfs nearby. Call, Ask for a slot and
 * Directions stay pinned at the foot. All read only, from the same public data the website's turf page reads.
 */

const HERO_H = 360;
const SITE = 'https://www.tapturf.in';

const cap = (s: string) => s.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** ", updated November 2026" for a note's date in India; "" when it has none. */
function monthYear(iso: string | null): string {
  const t = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(t)) return '';
  const d = new Date(t + 330 * 60_000);
  return `, updated ${MONTH_NAMES[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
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

const clock = (t: string | null) => {
  if (!t) return null;
  const [h, m] = t.split(':').map(Number);
  if (!Number.isFinite(h)) return null;
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h >= 12 && h < 24 ? 'pm' : 'am'}`;
};

function ago(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return iso;
  const d = Math.floor((Date.now() - t) / 86_400_000);
  if (d < 1) return 'today';
  if (d < 30) return `${d} day${d === 1 ? '' : 's'} ago`;
  const m = Math.floor(d / 30);
  return m < 12 ? `${m} month${m === 1 ? '' : 's'} ago` : `${Math.floor(m / 12)} year${m >= 24 ? 's' : ''} ago`;
}

/** A website link (/turf/<slug>) is turned into the turf's id first, then the screen opens again with it. */
export default function TurfScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const ok = typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    if (ok || typeof id !== 'string') return;
    let live = true;
    void resolveTurfId(id).then((real) => {
      if (!live) return;
      if (real) router.replace({ pathname: '/turf/[id]', params: { id: real } });
      else setMissing(true);
    });
    return () => {
      live = false;
    };
  }, [id, ok]);
  if (ok) return <TurfView />;
  return missing ? <Notice title="Turf not found" body="This turf is not on TapTurf any more, or the link is not complete." /> : <Loading kind="turf" />;
}

function TurfView() {
  useEffect(() => markStep('turf'), []);
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const card = rememberedTurf(id);
  const [turf, setTurf] = useState<TurfDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [photo, setPhoto] = useState(0);
  const [viewer, setViewer] = useState<number | null>(null);
  const [asking, setAsking] = useState(false);
  const [askPick, setAskPick] = useState<{ date: string; start: number } | null>(null);
  const [extras, setExtras] = useState<TurfExtras | null>(null);
  const [rank, setRank] = useState<number | null>(null);
  const [free, setFree] = useState<{ day: SlotDay; free: Slot[]; booked: string[] } | null>(null);
  // The turf takes booking requests on TapTurf: a free hour opens the request sheet instead of WhatsApp.
  const [takes, setTakes] = useState(false);
  const [reqAt, setReqAt] = useState<string | null>(null);
  const [nearby, setNearby] = useState<Turf[]>([]);
  // 'loading' until the nearby read answers; 'none' when it can't (no place to measure from, or the read failed).
  const [nearState, setNearState] = useState<'loading' | 'done' | 'none'>('loading');
  const [games, setGames] = useState<GameRow[]>([]);
  // Who runs a claimed turf (public profiles only), for the owner banner's "Managed by" line.
  const [managers, setManagers] = useState<Managers | null>(null);
  const [solid, setSolid] = useState(false);
  const headerHeight = use(HeaderHeightContext) ?? 0;
  const [scrollY] = useState(() => new Animated.Value(0));

  const load = useCallback(async () => {
    const r = await fetchTurf(id);
    if (r.data) setTurf(r.data);
    setError(r.error);
  }, [id]);

  useEffect(() => {
    let live = true;
    void fetchTurf(id).then((r) => {
      if (!live) return;
      if (r.data) setTurf(r.data);
      setError(r.error);
    });
    void fetchExtras(id).then((x) => live && setExtras(x));
    void fetchTurfGames(id).then((g) => live && setGames(filterNonExpiredGames(g)));
    return () => {
      live = false;
    };
  }, [id]);

  // Once the row is in: trending, free hours (claimed turfs only have any), and turfs nearby.
  const slug = turf?.slug ?? card?.slug ?? null;
  // Where to measure "nearby" from: the turf's own point, else the card it was opened from, else its city's centre.
  const cityPoint = CITIES.find((c) => c.id === (turf?.city ?? card?.city ?? '').toLowerCase().replace(/\s+/g, '-'));
  const lat = turf?.lat ?? card?.lat ?? cityPoint?.lat ?? null;
  const lng = turf?.lng ?? card?.lng ?? cityPoint?.lng ?? null;
  const turfUuid = turf?.id ?? null;
  useEffect(() => {
    if (!turfUuid || !extras?.claimed) return;
    let live = true;
    void fetchManagers(turfUuid).then((m) => live && setManagers(m));
    return () => {
      live = false;
    };
  }, [turfUuid, extras?.claimed]);
  // Counted as the website counts a turf page view (src/lib/turfCounts.ts).
  useEffect(() => countTurfView(turfUuid), [turfUuid]);
  const hoursKey = turf ? JSON.stringify([turf.opening_hours, turf.start_time, turf.end_time, turf.is_24x7, turf.closed_days]) : '';
  useEffect(() => {
    let live = true;
    void trendRank([id, slug]).then((r) => live && setRank(r));
    return () => {
      live = false;
    };
  }, [id, slug]);
  useEffect(() => {
    if (!hoursKey || !extras?.claimed) return;
    let live = true;
    const [opening_hours, start_time, end_time, is_24x7, closed_days] = JSON.parse(hoursKey);
    void fetchFreeHours(id, { opening_hours, start_time, end_time, is_24x7, closed_days }).then((f) => {
      if (!live) return;
      setFree(f);
      if (f && turfUuid) void takesRequests(turfUuid).then((t) => live && setTakes(t));
    });
    return () => {
      live = false;
    };
  }, [id, hoursKey, extras?.claimed, turfUuid]);
  useEffect(() => {
    if (lat == null || lng == null) return;
    let live = true;
    // Claimed turfs only (the map's list, src/lib/map.ts), as the Turfs tab shows; within 100 km.
    void loadMapTurfs().then((all) => {
      if (!live) return;
      if (!all) return setNearState('none');
      const list = placeAll(all, { lat, lng })
        .filter((t) => t.km <= 100 && t.k !== id && t.k !== turfUuid && (!slug || t.k !== slug))
        .slice(0, 8)
        .map(mapCard);
      remember(list);
      setNearby(list);
      setNearState(list.length ? 'done' : 'none');
    });
    return () => {
      live = false;
    };
  }, [id, lat, lng, turfUuid, slug]);

  const name = turf?.name ?? card?.name ?? 'Turf';
  const width = Math.min(Dimensions.get('window').width, MaxContentWidth);
  const images = pitchFirst(ownerPhotos(turf?.images ?? card?.images ?? [])).slice(0, 12);
  const hours = turf ? hourLines(turf) : [];
  const amenities = turf ? amenityLabels(turf) : [];
  const away = km(card?.distanceKm);
  const mine = useMyTurfs();
  const fav = !!mine?.favs.some((f) => f.id === id);
  const place = [turf?.area ?? card?.area, cityLabel(turf?.city ?? card?.city)].filter(Boolean).join(', ');
  // What a saved tile shows, kept on this phone (lib/myTurfs.ts).
  const tile = turf ? { id, name: turf.name, place, photo: images[0] ?? null } : null;
  const tileKey = tile ? JSON.stringify(tile) : '';
  useEffect(() => {
    if (tileKey) void noteViewed(JSON.parse(tileKey));
  }, [tileKey]);

  const rating = turf?.rating ?? card?.rating ?? null;
  const googleN = turf?.total_reviews ?? card?.total_reviews ?? null;
  const sports = turf?.sports ?? card?.sports ?? [];
  const pageUrl = `${SITE}/turf/${slug ?? id}`;

  // The header fades in as the photos scroll away; over the photos the back button and heart are white.
  const fadeFrom = HERO_H - headerHeight - 60;
  const headerBg = scrollY.interpolate({ inputRange: [fadeFrom, fadeFrom + 50], outputRange: [0, 1], extrapolate: 'clamp' });
  const heroShift = scrollY.interpolate({ inputRange: [-200, 0, HERO_H], outputRange: [-100, 0, HERO_H * 0.45], extrapolate: 'clamp' });
  const heroScale = scrollY.interpolate({ inputRange: [-200, 0], outputRange: [1.6, 1], extrapolate: 'clamp' });
  const onScroll = Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
    useNativeDriver: true,
    listener: (e: { nativeEvent: { contentOffset: { y: number } } }) => {
      const s = e.nativeEvent.contentOffset.y > fadeFrom + 25;
      if (s !== solid) setSolid(s);
    },
  });

  const roundBtn = (label: string, icon: ReactNode, onPress: () => void) => (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button" accessibilityLabel={label} style={[styles.round, solid && { backgroundColor: 'transparent' }]}>
      {icon}
    </Pressable>
  );

  const action = (label: string, onPress: () => void, primary: boolean, a11y?: string) => (
    <Pressable
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
      style={({ pressed }) => [
        styles.action,
        a11y && styles.actionIcon,
        primary ? { backgroundColor: theme.primary } : { backgroundColor: theme.backgroundSelected },
        pressed && { opacity: 0.75, transform: [{ scale: 0.98 }] },
      ]}>
      {a11y ? <Icon name="compass" size={22} color={primary ? '#fff' : theme.text} /> : <Text style={[styles.actionText, { color: primary ? '#fff' : theme.text }]}>{label}</Text>}
    </Pressable>
  );

  const facts: string[] = [];
  if (turf) {
    if (turf.has_floodlights) facts.push('Floodlights');
    if (turf.roof === 'covered') facts.push('Covered');
    else if (turf.roof === 'partly') facts.push('Partly covered');
    else if (turf.roof === 'open') facts.push('Open air');
    if (turf.is_24x7) facts.push('Open 24 hours');
    // The Hours section below says the opening and closing time when it has them.
    else if (turf.start_time && turf.end_time && !hours.length) facts.push(`${clock(turf.start_time)} to ${clock(turf.end_time)}`);
    if (turf.number_of_grounds && turf.number_of_grounds > 1) facts.push(`${turf.number_of_grounds} grounds`);
    if (turf.surface_type) facts.push(`${cap(turf.surface_type)}`);
    for (const f of turf.formats.slice(0, 4)) facts.push(`${cap(f)}`);
  }

  // A turf its owner has not claimed (the site owner, 19 Dec 2026: "Do the safe version" of listing every turf): its
  // public listing facts only, drawn with its sport, with the "About this listing" notice, Report this turf and Claim this turf
  // (src/components/unclaimed-turf.tsx). Never a photo, never its Google copy.
  if (turf && turf.claimed !== true) return <UnclaimedTurf turf={turf} id={turf.id} name={name} />;

  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <Stack.Screen
        options={{
          title: solid ? name : '',
          headerTransparent: true,
          headerTintColor: solid ? theme.link : '#fff',
          headerShadowVisible: false,
          headerBackground: () => (
            <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: theme.background, opacity: headerBg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border }]} />
          ),
          headerRight: () => (
            <View style={styles.headRight}>
              {roundBtn('Share this turf', <Icon name="share" size={19} color={solid ? theme.link : '#fff'} />, () => {
                haptic.select();
                void Share.share({ message: `${name} on TapTurf: ${pageUrl}` }).catch(() => {});
              })}
              {tile
                ? roundBtn(
                    fav ? `${name} is in your favourites. Tap to take it out` : `Add ${name} to your favourites`,
                    <Icon name="heart" size={20} filled={fav} color={fav ? '#E5484D' : solid ? theme.link : '#fff'} />,
                    () => {
                      haptic.select();
                      void toggleFav(tile);
                    },
                  )
                : null}
            </View>
          ),
        }}
      />
      <Animated.ScrollView contentInsetAdjustmentBehavior="never" contentContainerStyle={styles.scroll} onScroll={onScroll} scrollEventThrottle={16}>
        <Animated.View style={[styles.hero, { transform: [{ translateY: heroShift }, { scale: heroScale }] }]}>
          {images.length ? (
            <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={(e) => setPhoto(Math.round(e.nativeEvent.contentOffset.x / width))}>
              {images.map((u, i) => (
                <Pressable key={u} onPress={() => setViewer(i)} accessibilityRole="imagebutton" accessibilityLabel={`Photo ${i + 1} of ${images.length}. Opens full screen`}>
                  <Image source={u} style={{ width, height: HERO_H }} contentFit="cover" transition={200} />
                </Pressable>
              ))}
            </ScrollView>
          ) : (
            // No owner photo: the turf's main sport, drawn (src/components/sport-scene.tsx).
            <View style={{ width, height: HERO_H }}>
              <SportScene sport={sports[0] ?? null} />
            </View>
          )}
          <LinearGradient colors={['rgba(0,0,0,0.45)', 'rgba(0,0,0,0)']} style={[styles.heroTopFade, { height: headerHeight + 30 }]} pointerEvents="none" />
          <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.55)']} style={styles.heroFade} pointerEvents="none" />
          {images.length > 1 ? (
            <View style={styles.counter} pointerEvents="none">
              <Text style={styles.counterText}>
                {photo + 1} / {images.length}
              </Text>
            </View>
          ) : null}
        </Animated.View>

        <View style={[styles.sheet, { backgroundColor: theme.background }]}>
          <View style={styles.inner}>
            <View style={styles.head}>
              <View style={styles.badges}>
                {rank ? (
                  <Pressable
                    onPress={() => {
                      haptic.tap();
                      router.push('/trending');
                    }}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={`Trending number ${rank} in India. See what is trending`}>
                    <Badge text={`Trending #${rank}  ›`} bg="#FFECE6" fg="#D84315" />
                  </Pressable>
                ) : null}
                {free ? <Badge text="Free hours today" bg="#E8F5E9" fg="#2E7D32" /> : null}
              </View>
              <ThemedText style={styles.title}>{name}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {turf?.address ?? card?.address ?? place}
                {away ? `  ·  ${away}` : ''}
              </ThemedText>
              <View style={styles.askRow}>
                <AskButton
                  title={`Ask about ${name}`}
                  ctx={{ turf: name, turfId: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(turf?.id ?? id ?? '') ? (turf?.id ?? id) : undefined, city: turf?.city ?? card?.city ?? null }}
                  compact
                />
              </View>
              {rating || extras?.reviews.count ? (
                <View style={styles.ratingRow}>
                  {rating ? (
                    <View style={[styles.ratingPill, { backgroundColor: theme.backgroundElement }]}>
                      <Text style={styles.star}>★</Text>
                      <ThemedText type="smallBold">{rating.toFixed(1)}</ThemedText>
                      <ThemedText type="small" themeColor="textSecondary">
                        {googleN ? `${googleN} on Google` : 'Google'}
                      </ThemedText>
                    </View>
                  ) : null}
                  {extras?.reviews.count ? (
                    <View style={[styles.ratingPill, { backgroundColor: theme.backgroundElement }]}>
                      <Text style={styles.star}>★</Text>
                      <ThemedText type="smallBold">{extras.reviews.average.toFixed(1)}</ThemedText>
                      <ThemedText type="small" themeColor="textSecondary">
                        {extras.reviews.count} on TapTurf
                      </ThemedText>
                    </View>
                  ) : null}
                </View>
              ) : null}
            </View>

            {extras?.claimed ? (
              <LinearGradient colors={['#063F3A', '#00897B', '#00C9B7']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.ownerBanner}>
                <View style={styles.ownerSeal}>
                  <Text style={styles.ownerSealText}>✓</Text>
                </View>
                <View style={styles.ownerBody}>
                  <Text style={styles.ownerTitle}>The owner is on TapTurf</Text>
                  <Text style={styles.ownerLine}>This turf’s own team runs this page on TapTurf. They can update its prices, hours and photos, and mark the hours that are free.</Text>
                  {free ? <Text style={styles.ownerFree}>The owner has marked free hours today. See Free today below.</Text> : null}
                  {managers && managedByParts(managers) ? (
                    <View style={styles.managedRow}>
                      <Text style={styles.ownerLine}>Managed by</Text>
                      {managedByParts(managers)!.map((p, i) =>
                        typeof p === 'string' ? (
                          <Text key={i} style={styles.ownerLine}>
                            {p.trim()}
                          </Text>
                        ) : (
                          <Pressable
                            key={p.u}
                            onPress={() => router.push({ pathname: '/u/[username]', params: { username: p.u } })}
                            accessibilityRole="link"
                            accessibilityLabel={`@${p.u}${p.v ? ', verified' : ''}. Opens their profile`}
                            hitSlop={6}
                            style={({ pressed }) => [styles.managedName, pressed && { opacity: 0.7 }]}>
                            <Text style={styles.managedNameText}>{`@${p.u}${p.v ? ' ✓' : ''}`}</Text>
                          </Pressable>
                        ),
                      )}
                    </View>
                  ) : null}
                </View>
              </LinearGradient>
            ) : null}

            {sports.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sportRow}>
                {sports.map((x) => (
                  <View key={x} style={[styles.sportTile, { backgroundColor: theme.backgroundElement }]}>
                    <Icon name={sportIconName(x)} size={24} color={theme.text} />
                    <ThemedText type="small" style={styles.sportName}>
                      {cap(x)}
                    </ThemedText>
                  </View>
                ))}
              </ScrollView>
            ) : null}

            {!turf && !error ? <Loading kind="turf" /> : null}
            {error && !turf ? <Notice title="Could not load this turf" body={error} onRetry={load} /> : null}

            {turf ? (
              <>
                {facts.length ? (
                  <View style={styles.facts}>
                    {facts.map((f) => (
                      <View key={f} style={[styles.fact, { borderColor: theme.border }]}>
                        <ThemedText type="small">{f}</ThemedText>
                      </View>
                    ))}
                  </View>
                ) : null}

                {free ? (
                  <Section
                    title={`Free ${free.day.chip === 'Today' ? 'today' : free.day.chip.toLowerCase()}`}
                    hint={
                      takes
                        ? 'The owner marked these hours free in the last 24 hours. Tap one to send a request; the turf confirms it.'
                        : turf.whatsapp
                          ? 'The owner marked these hours free in the last 24 hours. Tap one to ask for it.'
                          : 'The owner marked these hours free in the last 24 hours. Call the turf to ask for one.'
                    }>
                    <View style={styles.slots}>
                      {free.free.slice(0, 12).map((sl) => (
                        <Pressable
                          key={sl.key}
                          disabled={!turf.whatsapp && !takes}
                          onPress={() => {
                            haptic.select();
                            if (takes) {
                              setReqAt(sl.key);
                              return;
                            }
                            // The sheet's day is the calendar date; an after-midnight hour is the night of the business day.
                            const [, hm] = sl.key.split('T');
                            const [h, m] = hm.split(':').map(Number);
                            setAskPick({ date: free.day.date, start: (sl.afterMidnight ? 1440 : 0) + h * 60 + m });
                            setAsking(true);
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={`${sl.range} is free${takes ? '. Send a request' : turf.whatsapp ? '. Ask for it' : ''}`}
                          style={({ pressed }) => [styles.slot, { borderColor: '#2E7D32' }, !turf.whatsapp && !takes && styles.slotOff, pressed && { opacity: 0.7 }]}>
                          <Text style={styles.slotText}>{sl.label}</Text>
                        </Pressable>
                      ))}
                    </View>
                  </Section>
                ) : null}

                <Prices t={turf} claimed={extras?.claimed === true} />

                <PlayersSay extras={extras} sports={sports} pageUrl={pageUrl} turfId={turfUuid} turfName={name} onSaved={() => void fetchExtras(id).then(setExtras)} />

                {games.length ? (
                  <Section title="Games here">
                    {games.slice(0, 5).map((g) => (
                      <Pressable
                        key={g.id}
                        onPress={() => router.push({ pathname: '/game/[id]', params: { id: g.id } })}
                        accessibilityRole="button"
                        style={({ pressed }) => [styles.gameRow, { backgroundColor: theme.backgroundElement }, pressed && { opacity: 0.7 }]}>
                        <Icon name={sportIconName(g.sport)} size={22} color={theme.text} />
                        <View style={styles.flex}>
                          <ThemedText type="smallBold" numberOfLines={1}>
                            {ownTitle(g.title, g.sport) ?? (g.sport ? cap(g.sport) : 'Game')}
                          </ThemedText>
                          <ThemedText type="small" themeColor="textSecondary">
                            {gameWhen(g)}
                          </ThemedText>
                        </View>
                        <ThemedText type="small" style={{ color: theme.link, fontWeight: 800 }}>
                          {g.max_players ? `${Math.max(0, g.max_players - (g.current_players ?? 0))} spots ›` : 'Open ›'}
                        </ThemedText>
                      </Pressable>
                    ))}
                  </Section>
                ) : null}

                {hours.length ? (
                  <Section title="Hours">
                    {hours.map((l) => (
                      <ThemedText key={l} type="small">
                        {l}
                      </ThemedText>
                    ))}
                  </Section>
                ) : null}

                {amenities.length ? (
                  <Section title="Amenities">
                    <View style={styles.amenities}>
                      {amenities.map((a) => (
                        <View key={a} style={[styles.amenity, { backgroundColor: theme.backgroundElement }]}>
                          <Icon name="check" size={16} color={theme.link} />
                          <ThemedText type="small" numberOfLines={2} style={styles.flex}>
                            {a}
                          </ThemedText>
                        </View>
                      ))}
                    </View>
                  </Section>
                ) : null}

                {turf.good_to_know ? (
                  <Section title="Good to know" hint={`From public reviews${monthYear(turf.good_to_know_updated_at)}. ${turf.call || turf.whatsapp ? 'Confirm with the turf' : 'Check at the turf'}.`}>
                    <ThemedText type="small" style={styles.about}>
                      {turf.good_to_know}
                    </ThemedText>
                  </Section>
                ) : null}

                {turf.description ? (
                  <Section title="About">
                    <ThemedText type="small" style={styles.about}>
                      {turf.description}
                    </ThemedText>
                  </Section>
                ) : null}

                {typeof turf.lat === 'number' && typeof turf.lng === 'number' ? (
                  <Pressable
                    onPress={() => router.push({ pathname: '/map', params: { lat: String(turf.lat), lng: String(turf.lng), k: turf.slug || id } })}
                    accessibilityRole="button"
                    accessibilityLabel="See this turf on the map"
                    style={({ pressed }) => [styles.bigLink, pressed && { opacity: 0.85 }]}>
                    <LinearGradient colors={['#2A3B30', '#7A68A8']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.bigLinkInner}>
                      <Icon name="map" size={28} color="#fff" />
                      <View style={styles.flex}>
                        <Text style={styles.bigLinkTitle}>See it on the map</Text>
                        <Text style={styles.bigLinkSub}>And the turfs around it, with their prices.</Text>
                      </View>
                      <Text style={styles.bigLinkTitle}>›</Text>
                    </LinearGradient>
                  </Pressable>
                ) : null}

                <Pressable
                  onPress={() => router.push({ pathname: '/game/new', params: { turfId: id, turfName: turf.name } })}
                  accessibilityRole="button"
                  accessibilityLabel="Host a game here"
                  style={({ pressed }) => [styles.bigLink, pressed && { opacity: 0.85 }]}>
                  <LinearGradient colors={['#FF7A45', '#FF4D6D']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.bigLinkInner}>
                    <Icon name="plus" size={28} color="#fff" />
                    <View style={styles.flex}>
                      <Text style={styles.bigLinkTitle}>Host a game here</Text>
                      <Text style={styles.bigLinkSub}>Put up a game and let players ask to join.</Text>
                    </View>
                    <Text style={styles.bigLinkTitle}>›</Text>
                  </LinearGradient>
                </Pressable>

                <TurfWebLink url={pageUrl} />

                {!turf.call && !turf.whatsapp ? <Notice title="No phone number yet" body="TapTurf does not have a number for this turf. Directions still work." /> : null}
              </>
            ) : null}

            {/* Turfs nearby at the foot of the page (the site owner, 14 Dec 2026: "put turfs nearby at the bottom of the turf page"). */}
            {!nearby.length && nearState === 'loading' && lat != null && lng != null ? (
              <View style={styles.nearTop}>
                <ThemedText style={[styles.sectionTitle, styles.padH]}>Turfs nearby</ThemedText>
                <View style={[styles.nearRow, styles.nearSkel]}>
                  <Bone w={260} h={200} r={18} />
                  <Bone w={260} h={200} r={18} />
                </View>
              </View>
            ) : null}
            {nearby.length ? (
              <View style={styles.nearTop}>
                <ThemedText style={[styles.sectionTitle, styles.padH]}>Turfs nearby</ThemedText>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.nearRow} snapToInterval={260 + Spacing.three} decelerationRate="fast">
                  {nearby.map((t) => (
                    <TurfCard key={t.id} t={t} width={260} />
                  ))}
                </ScrollView>
              </View>
            ) : null}
          </View>
        </View>
      </Animated.ScrollView>

      <SafeAreaView edges={['bottom']} style={[styles.bar, { backgroundColor: theme.background, borderTopColor: theme.border }]}>
        <View style={styles.barInner}>
          {turf?.call
            ? action(
                'Call',
                () => {
                  void signedInOrAsk().then((ok) => {
                    if (!ok) return;
                    countContactTap(turf.id, 'call', 'turf_bar');
                    call(turf.call!).catch(() => {});
                  });
                },
                true,
              )
            : null}
          {turf?.whatsapp ? action('WhatsApp for a slot', () => setAsking(true), !turf.call) : null}
          {turf || card
            ? turf?.call || turf?.whatsapp
              ? action('Directions', () => directions((turf ?? card)!).catch(() => {}), false, 'Directions')
              : action('Directions', () => directions((turf ?? card)!).catch(() => {}), true)
            : null}
        </View>
      </SafeAreaView>
      {reqAt && free && turf?.id ? <RequestSheet turfId={turf.id} turfName={name} whatsapp={turf.whatsapp?.digits ?? null} day={free.day} booked={new Set(free.booked)} at={reqAt} onClose={() => setReqAt(null)} /> : null}
      {turf?.whatsapp ? <SlotAskSheet open={asking} onClose={() => setAsking(false)} turfId={turf.id} turfName={name} slug={turf.slug ?? null} sports={turf.sports ?? []} whatsapp={turf.whatsapp} pick={askPick} /> : null}

      <Modal visible={viewer != null} animationType="fade" onRequestClose={() => setViewer(null)} supportedOrientations={['portrait', 'landscape']}>
        <View style={styles.viewer}>
          <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} contentOffset={{ x: (viewer ?? 0) * Dimensions.get('window').width, y: 0 }}>
            {images.map((u) => (
              <Image key={u} source={u} style={{ width: Dimensions.get('window').width, height: '100%' }} contentFit="contain" />
            ))}
          </ScrollView>
          <SafeAreaView style={styles.viewerClose} edges={['top']}>
            <Pressable onPress={() => setViewer(null)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close photos" style={styles.round}>
              <Text style={styles.roundText}>✕</Text>
            </Pressable>
          </SafeAreaView>
        </View>
      </Modal>
    </View>
  );
}

function Badge({ text, bg, fg }: { text: string; bg: string; fg: string }) {
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={[styles.badgeText, { color: fg }]}>{text}</Text>
    </View>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <ThemedText style={styles.sectionTitle}>{title}</ThemedText>
      {hint ? (
        <ThemedText type="small" themeColor="textSecondary">
          {hint}
        </ThemedText>
      ) : null}
      {children}
    </View>
  );
}

function Prices({ t, claimed }: { t: TurfDetail; claimed: boolean }) {
  const theme = useTheme();
  const [now] = useState(() => Date.now());
  const rows: [string, number | null | undefined, number | null | undefined][] = [
    ['Morning', t.morning_price, t.weekend_morning_price],
    ['Afternoon', t.afternoon_price, t.weekend_afternoon_price],
    ['Evening', t.evening_price, t.weekend_evening_price],
  ];
  const shown = rows.filter(([, a, b]) => (a ?? 0) > 0 || (b ?? 0) > 0);
  if (!shown.length) return null;
  const cell = (n: number | null | undefined) => (n && n > 0 ? rupees(n) : '–');
  // The owner's own prices say so, with the day they set them (the website's "From the owner, set on 21 Oct 2026").
  const owner = ownerPriceLine(t, claimed, true, now);
  const unit = t.price_unit === 'per_hour' || !t.price_unit ? 'an hour' : t.price_unit === 'per_slot' ? `a ${t.slot_minutes ? `${t.slot_minutes}-minute ` : ''}slot` : 'a person';
  return (
    <Section title="Prices" hint={owner ? `${cap(unit)}. ${owner}.` : `${cap(unit)}, as listed. Confirm with the turf before you go.`}>
      <View style={[styles.priceBox, { backgroundColor: theme.backgroundElement }]}>
        <View style={styles.tr}>
          <View style={styles.th} />
          <ThemedText type="small" themeColor="textSecondary" style={styles.td}>
            Weekdays
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={styles.td}>
            Weekends
          </ThemedText>
        </View>
        {shown.map(([label, a, b]) => (
          <View key={label} style={[styles.tr, { borderTopColor: theme.border }, styles.trLine]}>
            <ThemedText type="small" style={styles.th}>
              {label}
            </ThemedText>
            <ThemedText style={[styles.td, styles.price]}>{cell(a)}</ThemedText>
            <ThemedText style={[styles.td, styles.price]}>{cell(b)}</ThemedText>
          </View>
        ))}
      </View>
    </Section>
  );
}

function Stars({ n, size = 14 }: { n: number; size?: number }) {
  return (
    <Text style={{ fontSize: size, color: '#FFB400', letterSpacing: 1 }} accessibilityLabel={`${n} out of 5`}>
      {'★'.repeat(Math.round(n))}
      <Text style={{ color: 'rgba(150,150,150,0.4)' }}>{'★'.repeat(5 - Math.round(n))}</Text>
    </Text>
  );
}

function PlayersSay({ extras, sports, pageUrl, turfId, turfName, onSaved }: { extras: TurfExtras | null; sports: string[]; pageUrl: string; turfId: string | null; turfName: string; onSaved: () => void }) {
  const theme = useTheme();
  const session = useSession();
  const [all, setAll] = useState(false);
  const [writing, setWriting] = useState(false);
  const [voted, setVoted] = useState<string[]>([]);
  useEffect(() => {
    if (!session || !turfId) return;
    let live = true;
    void myReview(turfId).then((m) => live && m && setVoted(m.voted));
    return () => {
      live = false;
    };
  }, [session, turfId]);
  if (!extras) return null;
  const r = extras.reviews;
  // Written in the app when the turf's id is known; else on tapturf.in as before.
  const write = () => (turfId ? setWriting(true) : openTurfPage(pageUrl));
  const sheet = writing && turfId ? <ReviewSheet turfId={turfId} turfName={turfName} sports={sports} onClose={() => setWriting(false)} onSaved={onSaved} /> : null;
  if (!r.count && !r.reviews.length)
    return (
      <Section title="Players say">
        <Pressable onPress={write} accessibilityRole="link" style={[styles.emptyReviews, { borderColor: theme.border }]}>
          <ThemedText type="smallBold">No player reviews yet</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Played here? Be the first to review it ›
          </ThemedText>
        </Pressable>
        {sheet}
      </Section>
    );
  const [yes, maybe, no] = r.playAgain;
  const said = yes + maybe + no;
  const max = Math.max(1, ...r.histogram);
  const list = all ? r.reviews : r.reviews.slice(0, 3);
  return (
    <Section title="Players say">
      <View style={[styles.sayBox, { backgroundColor: theme.backgroundElement }]}>
        <View style={styles.sayLeft}>
          <Text style={[styles.bigRating, { color: theme.text }]}>{r.average.toFixed(1)}</Text>
          <Stars n={r.average} />
          <ThemedText type="small" themeColor="textSecondary">
            {r.count} {r.count === 1 ? 'review' : 'reviews'}
          </ThemedText>
        </View>
        <View style={styles.sayRight}>
          {[5, 4, 3, 2, 1].map((s) => (
            <View key={s} style={styles.histRow}>
              <ThemedText type="small" themeColor="textSecondary" style={styles.histN}>
                {s}
              </ThemedText>
              <View style={[styles.histTrack, { backgroundColor: theme.border }]}>
                <View style={[styles.histFill, { width: `${(r.histogram[s - 1] / max) * 100}%` }]} />
              </View>
            </View>
          ))}
        </View>
      </View>
      {said ? (
        <ThemedText type="small">
          <Text style={{ fontWeight: 800, color: theme.link }}>{Math.round((yes / said) * 100)}%</Text> of players who answered would play here again
        </ThemedText>
      ) : null}
      {r.aspects.length ? (
        <View style={styles.aspects}>
          {r.aspects.map((a) => {
            const t = Math.max(1, a.great + a.okay + a.needsWork);
            return (
              <View key={a.aspect} style={styles.aspectRow}>
                <ThemedText type="small" style={styles.aspectName}>
                  {aspectShort(a.aspect, null, sports)}
                </ThemedText>
                <View style={[styles.aspectBar, { backgroundColor: theme.border }]}>
                  <View style={{ flex: a.great / t, backgroundColor: '#2E9E5B' }} />
                  <View style={{ flex: a.okay / t, backgroundColor: '#F5B700' }} />
                  <View style={{ flex: a.needsWork / t, backgroundColor: '#E5484D' }} />
                </View>
                <ThemedText type="small" themeColor="textSecondary" style={styles.aspectN}>
                  {a.great ? `${a.great} great` : a.okay ? `${a.okay} okay` : `${a.needsWork} poor`}
                </ThemedText>
              </View>
            );
          })}
        </View>
      ) : null}
      {list.map((rv) => (
        <ReviewCard key={rv.id} r={rv} votedOn={voted.includes(rv.id)} />
      ))}
      {r.reviews.length > 3 ? (
        <Pressable onPress={() => setAll(!all)} accessibilityRole="button" hitSlop={6}>
          <ThemedText type="smallBold" style={{ color: theme.link }}>
            {all ? 'Show fewer' : `Show all ${r.reviews.length} reviews`}
          </ThemedText>
        </Pressable>
      ) : null}
      <Pressable onPress={write} accessibilityRole="button" hitSlop={6}>
        <ThemedText type="smallBold" style={{ color: theme.link }}>
          Played here? Write a review ›
        </ThemedText>
      </Pressable>
      {sheet}
    </Section>
  );
}

function ReviewCard({ r, votedOn }: { r: Review; votedOn: boolean }) {
  const theme = useTheme();
  const [vote, setVote] = useState<{ on: boolean; n: number } | null>(null);
  const on = vote?.on ?? votedOn;
  const n = vote?.n ?? r.upvotes;
  const helpful = async () => {
    haptic.select();
    const res = await voteReview(r.id, !on);
    if (typeof res === 'string') Alert.alert('Helpful', res);
    else setVote({ on: res.on, n: res.upvotes });
  };
  const report = () =>
    Alert.alert('Report this review', 'Why should TapTurf look at it?', [
      ...FLAG_REASONS.map((f) => ({ text: f.label, onPress: async () => Alert.alert('Report', await flagReview(r.id, f.id)) })),
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  return (
    <View style={[styles.review, { borderColor: theme.border }]}>
      <View style={styles.reviewHead}>
        {r.avatar ? (
          <Image source={r.avatar} style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, { backgroundColor: theme.primary }]}>
            <Text style={styles.avatarText}>{r.name.slice(0, 1).toUpperCase()}</Text>
          </View>
        )}
        <View style={styles.flex}>
          <ThemedText type="smallBold" numberOfLines={1}>
            {r.name}
          </ThemedText>
          <View style={styles.reviewMeta}>
            <Stars n={r.rating} size={12} />
            <ThemedText type="small" themeColor="textSecondary">
              {r.google ? r.at || 'Google' : ago(r.at)}
              {r.sport ? ` · ${r.sport}` : ''}
            </ThemedText>
          </View>
        </View>
        {r.google ? <Badge text="Google" bg="#EEF2FF" fg="#3949AB" /> : r.playAgain === 1 ? <Badge text="Would play again" bg="#E8F5E9" fg="#2E7D32" /> : null}
      </View>
      {r.comment ? (
        <ThemedText type="small" numberOfLines={6}>
          {r.comment}
        </ThemedText>
      ) : null}
      {!r.google ? (
        <View style={styles.reviewActions}>
          <Pressable onPress={() => void helpful()} accessibilityRole="button" accessibilityState={{ selected: on }} hitSlop={8}>
            <ThemedText type="small" style={{ color: on ? theme.link : theme.textSecondary, fontWeight: '700' }}>
              {`Helpful${n ? ` · ${n}` : ''}`}
            </ThemedText>
          </Pressable>
          <Pressable onPress={report} accessibilityRole="button" hitSlop={8}>
            <ThemedText type="small" themeColor="textSecondary">
              Report
            </ThemedText>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  askRow: { flexDirection: 'row', marginTop: 6 },
  reviewActions: { flexDirection: 'row', gap: Spacing.four, marginTop: 4 },
  slotOff: { opacity: 0.55 },
  ownerBanner: {
    flexDirection: 'row',
    gap: Spacing.three,
    borderRadius: Radius.card + 4,
    padding: Spacing.three,
    shadowColor: '#2A3B30',
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  ownerSeal: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: 2, borderColor: 'rgba(255,255,255,0.7)', alignItems: 'center', justifyContent: 'center' },
  ownerSealText: { color: '#fff', fontSize: 20, fontWeight: 900 },
  ownerBody: { flex: 1, gap: 4 },
  managedRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 6 },
  managedName: { backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: Radius.pill, minHeight: 32, paddingHorizontal: 12, justifyContent: 'center' },
  managedNameText: { color: '#fff', fontSize: 14, fontWeight: 800 },
  ownerTitle: { color: '#fff', fontSize: 17, fontWeight: 800, letterSpacing: -0.2 },
  ownerLine: { color: 'rgba(255,255,255,0.9)', fontSize: 13.5, lineHeight: 19 },
  ownerFree: { color: '#E8FFF9', fontSize: 13, fontWeight: 700, marginTop: 2 },
  flex: { flex: 1, minWidth: 0 },
  scroll: { paddingBottom: Spacing.six },
  hero: { height: HERO_H, overflow: 'hidden' },
  heroEmpty: { width: '100%', alignItems: 'center', justifyContent: 'center' },
  heroEmoji: { fontSize: 110, opacity: 0.35 },
  heroTopFade: { position: 'absolute', top: 0, left: 0, right: 0 },
  heroFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 120 },
  counter: { position: 'absolute', right: Spacing.three, bottom: 44, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: Radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  counterText: { color: '#fff', fontSize: 12, fontWeight: 700 },
  headRight: { flexDirection: 'row', gap: 8 },
  round: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.38)', alignItems: 'center', justifyContent: 'center' },
  roundText: { color: '#fff', fontSize: 17, fontWeight: 700 },
  sheet: { marginTop: -28, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: Spacing.three },
  inner: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', paddingHorizontal: Spacing.three, gap: Spacing.four },
  head: { gap: 6 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  badge: { borderRadius: Radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontSize: 12, fontWeight: 800 },
  title: { fontSize: 30, lineHeight: 36, fontWeight: 800, letterSpacing: -0.6 },
  ratingRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, marginTop: 4 },
  ratingPill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: Radius.pill, paddingHorizontal: 12, paddingVertical: 6 },
  star: { color: '#FFB400', fontSize: 15 },
  sportRow: { gap: Spacing.two },
  sportTile: { borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14, alignItems: 'center', minWidth: 84, gap: 2 },
  sportEmoji: { fontSize: 26 },
  sportName: { fontWeight: 700 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  fact: { borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: 12, paddingVertical: 6 },
  section: { gap: Spacing.two },
  sectionTitle: { fontSize: 20, lineHeight: 26, fontWeight: 800, letterSpacing: -0.3 },
  padH: { paddingHorizontal: Spacing.three },
  slots: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  slot: { borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: 'rgba(46,125,50,0.08)' },
  slotText: { color: '#2E7D32', fontWeight: 800, fontSize: 14 },
  priceBox: { borderRadius: 18, padding: Spacing.three, gap: 2 },
  tr: { flexDirection: 'row', alignItems: 'center', minHeight: 36 },
  trLine: { borderTopWidth: StyleSheet.hairlineWidth },
  th: { flex: 1.3 },
  td: { flex: 1, textAlign: 'right' },
  price: { fontSize: 17, fontWeight: 800 },
  gameRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, borderRadius: 16, padding: Spacing.three },
  gameEmoji: { fontSize: 24 },
  amenities: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  amenity: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, width: '48.5%' },
  amenityIcon: { fontSize: 18 },
  about: { lineHeight: 21 },
  bigLink: { borderRadius: 20, overflow: 'hidden' },
  bigLinkInner: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, padding: Spacing.three + 2 },
  bigLinkIcon: { fontSize: 28 },
  bigLinkTitle: { color: '#fff', fontSize: 17, fontWeight: 800 },
  bigLinkSub: { color: 'rgba(255,255,255,0.85)', fontSize: 13 },
  nearSkel: { flexDirection: 'row', overflow: 'hidden' },
  nearTop: { marginHorizontal: -Spacing.three, gap: Spacing.two },
  nearRow: { gap: Spacing.three, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two },
  sayBox: { flexDirection: 'row', borderRadius: 18, padding: Spacing.three, gap: Spacing.three, alignItems: 'center' },
  sayLeft: { alignItems: 'center', gap: 2, minWidth: 90 },
  bigRating: { fontSize: 44, lineHeight: 48, fontWeight: 800, letterSpacing: -1 },
  sayRight: { flex: 1, gap: 4 },
  histRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  histN: { width: 10, textAlign: 'right' },
  histTrack: { flex: 1, height: 7, borderRadius: 4, overflow: 'hidden' },
  histFill: { height: '100%', borderRadius: 4, backgroundColor: '#FFB400' },
  aspects: { gap: 8 },
  aspectRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  aspectName: { width: 80, fontWeight: 700 },
  aspectBar: { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden', flexDirection: 'row' },
  aspectN: { width: 64, textAlign: 'right' },
  emptyReviews: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 18, padding: Spacing.three, gap: 2 },
  review: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, padding: Spacing.three, gap: Spacing.two },
  reviewHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  reviewMeta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  avatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#fff', fontWeight: 800 },
  bar: { borderTopWidth: StyleSheet.hairlineWidth },
  barInner: { flexDirection: 'row', gap: Spacing.two, padding: Spacing.three, paddingBottom: Spacing.two, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  action: { flex: 1, borderRadius: Radius.pill, minHeight: 52, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.three },
  actionIcon: { flexGrow: 0, flexShrink: 0, flexBasis: 56, width: 56, paddingHorizontal: 0 },
  actionText: { fontSize: 16, fontWeight: 800 },
  viewer: { flex: 1, backgroundColor: '#000' },
  viewerClose: { position: 'absolute', top: 0, right: Spacing.three },
});
