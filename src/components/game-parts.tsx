import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { GameMap } from '@/components/game-map';
import { Icon, sportIconName, type IconName } from '@/components/icons';
import { SportScene } from '@/components/sport-scene';
import { ThemedText } from '@/components/themed-text';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { todayIST, type GameTurf } from '@/lib/games';
import { countContactTap } from '@/lib/turfCounts';
import { signedInOrAsk } from '@/lib/signedIn';
import { call, cityLabel, directions } from '@/lib/turfs';

/** The live score's stage colours, so the game page reads as the same app. */
const STAGE = ['#33493B', '#2A3B30', '#16211A'] as const;
const ON = Brand.onPrimary;
const MIN = 60_000;
const HOUR = 60 * MIN;

const cap = (s: string | null | undefined) => (s ? s.replace(/_/g, ' ')[0].toUpperCase() + s.replace(/_/g, ' ').slice(1) : '');
export const firstName = (n: string | null | undefined) => (n ? n.trim().split(/\s+/)[0] : '');
const initials = (n: string | null | undefined) => {
  const parts = (n ?? '').trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts[parts.length - 1][0] ?? '') : '')).toUpperCase() || '?';
};

/** The clock, ticking every 30 seconds (0 until the first tick, so nothing reads the time while rendering). */
export function useNow() {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const first = setTimeout(() => setNow(Date.now()), 0);
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, []);
  return now;
}

const ist = (day: string, time: string) => Date.parse(`${day}T${time.slice(0, 5)}:00+05:30`);

/**
 * "Starts in 3 h", "Tomorrow", "In 5 days", "Playing now" or "Finished",
 * from the game's date and times in India's time. Null without a start time
 * or before the clock's first tick.
 */
export function gameClock(date: string, start: string | null, end: string | null, now: number): { text: string; live: boolean; over: boolean } | null {
  if (!now || !start) return null;
  const s = ist(date, start);
  if (!Number.isFinite(s)) return null;
  let e = end ? ist(date, end) : s + 2 * HOUR;
  if (!Number.isFinite(e)) e = s + 2 * HOUR;
  if (e <= s) e += 24 * HOUR;
  if (now >= e) return { text: 'Finished', live: false, over: true };
  if (now >= s) return { text: 'Playing now', live: true, over: false };
  const left = s - now;
  if (left < HOUR) return { text: `Starts in ${Math.max(1, Math.round(left / MIN))} min`, live: false, over: false };
  if (left < 6 * HOUR) {
    const h = Math.floor(left / HOUR);
    const m = Math.round((left - h * HOUR) / MIN);
    return { text: m ? `Starts in ${h} h ${m} min` : `Starts in ${h} h`, live: false, over: false };
  }
  const days = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${todayIST()}T00:00:00Z`)) / (24 * HOUR));
  if (days <= 0) return { text: `Starts in ${Math.round(left / HOUR)} h`, live: false, over: false };
  if (days === 1) return { text: 'Tomorrow', live: false, over: false };
  return { text: `In ${days} days`, live: false, over: false };
}

// ── Hero ────────────────────────────────────────────────────────────────

type HeroProps = {
  sport: string | null;
  title: string;
  host: string | null;
  level: string;
  photo: string | null;
  clock: { text: string; live: boolean; over: boolean } | null;
  status: 'open' | 'cancelled' | 'closed';
};

/** The top of the game page: the turf's photo under a pine fade, or a drawn pitch or court for the sport. */
export function GameHero({ sport, title, host, level, photo, clock, status }: HeroProps) {
  const [broken, setBroken] = useState(false);
  const showPhoto = !!photo && !broken;
  const sportName = cap(sport) || 'Game';
  return (
    <View style={styles.hero} accessible accessibilityLabel={[sportName, title, host ? `Hosted by ${firstName(host)}` : null, clock?.text].filter(Boolean).join('. ')}>
      {showPhoto ? (
        <>
          <Image source={{ uri: photo }} style={styles.fill} contentFit="cover" transition={200} onError={() => setBroken(true)} />
          <LinearGradient colors={['rgba(22,33,26,0.15)', 'rgba(22,33,26,0.35)', 'rgba(22,33,26,0.94)']} locations={[0, 0.4, 1]} style={styles.fill} />
        </>
      ) : (
        <>
          {/* No photo: a drawn scene of the sport (the site owner, 16 Dec 2026: "lovely art ... which shows this is box cricket"). */}
          <View style={styles.fill}>
            <SportScene sport={sport} />
          </View>
          <LinearGradient colors={['rgba(22,33,26,0)', 'rgba(22,33,26,0.35)', 'rgba(22,33,26,0.92)']} locations={[0, 0.45, 1]} style={styles.fill} />
        </>
      )}

      <View style={styles.heroTop}>
        <View style={styles.sportPill}>
          <Icon name={sportIconName(sport)} size={16} color={Brand.onAccent} />
          <ThemedText style={styles.sportPillText}>{sportName}</ThemedText>
        </View>
        {status === 'cancelled' ? (
          <View style={[styles.clockPill, { backgroundColor: '#B33535' }]}>
            <ThemedText style={styles.clockText}>Called off</ThemedText>
          </View>
        ) : clock ? (
          <View style={[styles.clockPill, clock.live && styles.livePill]}>
            {clock.live ? <View style={styles.liveDot} /> : <Icon name={clock.over ? 'check' : 'clock'} size={13} color={ON} />}
            <ThemedText style={styles.clockText}>{clock.text}</ThemedText>
          </View>
        ) : null}
      </View>

      <View style={styles.heroBottom}>
        <ThemedText style={styles.heroTitle} numberOfLines={3}>
          {title}
        </ThemedText>
        <View style={styles.heroMeta}>
          {host ? (
            <View style={styles.hostChip}>
              <View style={styles.hostDot}>
                <ThemedText style={styles.hostDotText}>{initials(host)}</ThemedText>
              </View>
              <ThemedText style={styles.heroMetaText}>Hosted by {firstName(host)}</ThemedText>
            </View>
          ) : null}
          {level ? <ThemedText style={styles.heroMetaText}>{`· ${level}`}</ThemedText> : null}
        </View>
      </View>
    </View>
  );
}

// ── Fact tiles ──────────────────────────────────────────────────────────

export function FactTiles({ items }: { items: { icon: IconName; label: string; value: string; sub?: string }[] }) {
  const theme = useTheme();
  return (
    <View style={styles.tiles}>
      {items.map((f) => (
        <View key={f.label} style={[styles.tile, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]} accessible accessibilityLabel={`${f.label}: ${f.value}${f.sub ? `, ${f.sub}` : ''}`}>
          <View style={[styles.tileIcon, { backgroundColor: theme.backgroundSelected }]}>
            <Icon name={f.icon} size={17} color={theme.text} />
          </View>
          <ThemedText type="small" themeColor="textSecondary" style={styles.tileLabel}>
            {f.label}
          </ThemedText>
          <ThemedText style={styles.tileValue} numberOfLines={2}>
            {f.value}
          </ThemedText>
          {f.sub ? (
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={2} style={styles.tileSub}>
              {f.sub}
            </ThemedText>
          ) : null}
        </View>
      ))}
    </View>
  );
}

// ── Spots ───────────────────────────────────────────────────────────────

type Spot = { key: string; kind: 'host' | 'player' | 'named' | 'extra' | 'open'; name: string };

const MAX_SPOTS = 24;

/**
 * One circle a spot: the host and players with their initials, the names
 * the host added, "+" for players the host brings without names, and
 * dashed circles for the spots still open.
 */
export function SpotsGrid({
  players,
  hostId,
  named,
  extra,
  count,
  max,
  closed,
}: {
  players: { user_id: string; name: string | null }[];
  hostId: string;
  named: string[];
  extra: number;
  count: number;
  max: number | null;
  closed: boolean;
}) {
  const theme = useTheme();
  const list: Spot[] = [];
  const hostFirst = [...players].sort((a, b) => (a.user_id === hostId ? -1 : b.user_id === hostId ? 1 : 0));
  for (const p of hostFirst) list.push({ key: p.user_id, kind: p.user_id === hostId ? 'host' : 'player', name: firstName(p.name) || 'Player' });
  named.forEach((n, i) => list.push({ key: `n${i}`, kind: 'named', name: firstName(n) || 'Player' }));
  for (let i = 0; i < extra; i++) list.push({ key: `x${i}`, kind: 'extra', name: 'With host' });
  // The game's own count can be ahead of the names we can read: those spots are taken too.
  const taken = Math.max(count, list.length);
  for (let i = list.length; i < taken; i++) list.push({ key: `t${i}`, kind: 'extra', name: 'Player' });
  const total = max != null ? Math.max(max, taken) : taken;
  if (!closed) for (let i = taken; i < total; i++) list.push({ key: `o${i}`, kind: 'open', name: 'Open' });
  const shown = list.length > MAX_SPOTS ? list.slice(0, MAX_SPOTS - 1) : list;
  const more = list.length - shown.length;
  const left = max != null ? Math.max(0, max - taken) : null;

  return (
    <View style={[styles.spotsCard, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      <View style={styles.spotsHead}>
        <View style={styles.flex}>
          <ThemedText type="smallBold">Who is playing</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {max != null ? `${taken} of ${max} in` : `${taken} in`}
          </ThemedText>
        </View>
        {left != null && !closed ? (
          <View style={styles.leftBox}>
            <ThemedText style={[styles.leftNum, { color: left === 0 ? theme.danger : theme.text }]}>{left === 0 ? 'Full' : left}</ThemedText>
            {left ? (
              <ThemedText type="small" themeColor="textSecondary">
                {left === 1 ? 'spot left' : 'spots left'}
              </ThemedText>
            ) : null}
          </View>
        ) : null}
      </View>
      <View style={styles.spots}>
        {shown.map((s) => {
          const filled = s.kind !== 'open';
          const bg = s.kind === 'host' ? theme.primary : s.kind === 'player' ? theme.accent : s.kind === 'open' ? 'transparent' : theme.backgroundSelected;
          const fg = s.kind === 'host' ? Brand.onPrimary : s.kind === 'player' ? Brand.onAccent : theme.text;
          return (
            <View key={s.key} style={styles.spot} accessible accessibilityLabel={s.kind === 'open' ? 'Open spot' : `${s.name}${s.kind === 'host' ? ', host' : ''}`}>
              <View style={[styles.circle, { backgroundColor: bg, borderColor: filled ? bg : theme.textSecondary }, !filled && styles.dashed]}>
                {s.kind === 'open' ? (
                  <Icon name="plus" size={16} color={theme.textSecondary} />
                ) : s.kind === 'extra' ? (
                  <Icon name="user" size={18} color={fg} />
                ) : (
                  <ThemedText style={[styles.circleText, { color: fg }]}>{initials(s.name)}</ThemedText>
                )}
                {s.kind === 'host' ? (
                  <View style={[styles.hostBadge, { backgroundColor: theme.accent, borderColor: theme.backgroundElement }]}>
                    <Icon name="star" size={9} color={Brand.onAccent} filled />
                  </View>
                ) : null}
              </View>
              <ThemedText type="small" numberOfLines={1} style={[styles.spotName, { color: s.kind === 'open' ? theme.textSecondary : theme.text }]}>
                {s.kind === 'host' ? 'Host' : s.name}
              </ThemedText>
            </View>
          );
        })}
        {more > 0 ? (
          <View style={styles.spot}>
            <View style={[styles.circle, { backgroundColor: theme.backgroundSelected, borderColor: theme.backgroundSelected }]}>
              <ThemedText style={[styles.circleText, { color: theme.text }]}>{`+${more}`}</ThemedText>
            </View>
            <ThemedText type="small" themeColor="textSecondary" style={styles.spotName}>
              more
            </ThemedText>
          </View>
        ) : null}
      </View>
    </View>
  );
}

// ── Turf ────────────────────────────────────────────────────────────────

const roofWords = (r: string | null) => (r === 'covered' ? 'Covered' : r === 'partly' ? 'Partly covered' : null);

/**
 * Where the game is: the turf's card (photo, rating, floodlights, surface;
 * tap for its page), a small map, Directions and Call turf. A game at a
 * place that is not a TapTurf turf shows its name and address, with
 * Directions when the host gave a maps link.
 */
export function PlacePanel({ turf, venue, venueLine, mapsLink, booked }: { turf: GameTurf | null; venue: string; venueLine: string; mapsLink: string | null; booked: boolean }) {
  const theme = useTheme();
  const line = turf ? turf.address || [turf.area, cityLabel(turf.city)].filter(Boolean).join(', ') : venueLine;
  const thumb = turf?.photos[1] ?? turf?.photos[0] ?? null;
  const chips: { icon: IconName; text: string }[] = [];
  if (turf?.rating) chips.push({ icon: 'star', text: `${turf.rating.toFixed(1)}${turf.total_reviews ? ` (${turf.total_reviews})` : ''}` });
  if (turf?.has_floodlights) chips.push({ icon: 'bulb', text: 'Floodlights' });
  if (turf?.surface_type) chips.push({ icon: 'grid', text: cap(turf.surface_type) });
  const roof = roofWords(turf?.roof ?? null);
  if (roof) chips.push({ icon: 'roof', text: roof });
  const hasPoint = turf?.lat != null && turf?.lng != null;
  const go = () => {
    haptic.tap();
    (turf ? directions(turf) : mapsLink ? Linking.openURL(mapsLink) : Promise.resolve()).catch(() => {});
  };

  const head = (
    <View style={styles.placeHead}>
      {thumb ? (
        <Image source={{ uri: thumb }} style={[styles.thumb, { backgroundColor: theme.backgroundSelected }]} contentFit="cover" />
      ) : (
        <View style={[styles.thumb, styles.thumbIcon, { backgroundColor: theme.backgroundSelected }]}>
          <Icon name={turf ? 'venue' : 'pin'} size={26} color={theme.text} />
        </View>
      )}
      <View style={styles.flex}>
        <ThemedText type="small" themeColor="textSecondary" style={styles.kicker}>
          {turf ? 'TURF' : 'VENUE'}
        </ThemedText>
        <ThemedText style={styles.placeName} numberOfLines={2}>
          {venue}
        </ThemedText>
        {line ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
            {line}
          </ThemedText>
        ) : null}
      </View>
      {turf ? <Icon name="external" size={18} color={theme.textSecondary} /> : null}
    </View>
  );

  return (
    <View style={[styles.placeCard, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      {turf ? (
        <Pressable
          onPress={() => router.push({ pathname: '/turf/[id]', params: { id: turf.id } })}
          accessibilityRole="button"
          accessibilityLabel={`${venue}. Open the turf's page`}
          style={({ pressed }) => pressed && styles.pressed}>
          {head}
        </Pressable>
      ) : (
        head
      )}
      {chips.length || booked ? (
        <View style={styles.chips}>
          {booked ? (
            <View style={[styles.chip, { backgroundColor: theme.primary }]}>
              <Icon name="check" size={13} color={Brand.onPrimary} />
              <ThemedText style={[styles.chipText, { color: Brand.onPrimary }]}>Turf booked</ThemedText>
            </View>
          ) : null}
          {chips.map((c) => (
            <View key={c.text} style={[styles.chip, { backgroundColor: theme.backgroundSelected }]}>
              <Icon name={c.icon} size={13} color={theme.text} filled={c.icon === 'star'} />
              <ThemedText style={[styles.chipText, { color: theme.text }]}>{c.text}</ThemedText>
            </View>
          ))}
        </View>
      ) : null}
      {hasPoint ? <GameMap lat={Number(turf!.lat)} lng={Number(turf!.lng)} onPress={go} /> : null}
      {turf || mapsLink ? (
        <View style={styles.placeButtons}>
          {turf || mapsLink ? <Button label="Directions" variant="secondary" onPress={go} /> : null}
          {turf?.call ? (
            <Button
              label="Call turf"
              variant="secondary"
              onPress={() => {
                haptic.tap();
                void signedInOrAsk().then((ok) => {
                  if (!ok) return;
                  countContactTap(turf.id, 'call', 'game_turf');
                  call(turf.call!).catch(() => {});
                });
              }}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  pressed: { opacity: 0.7 },

  hero: { minHeight: 280, borderRadius: 24, overflow: 'hidden', justifyContent: 'space-between', backgroundColor: STAGE[2] },
  art: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: Spacing.three, gap: Spacing.two },
  sportPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: Brand.lilac, borderRadius: Radius.pill, paddingHorizontal: 12, paddingVertical: 6 },
  sportPillText: { color: Brand.onAccent, fontSize: 13, lineHeight: 18, fontWeight: 800 },
  clockPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(0,0,0,0.38)', borderRadius: Radius.pill, paddingHorizontal: 11, paddingVertical: 6, flexShrink: 1 },
  livePill: { backgroundColor: 'rgba(22,101,52,0.9)' },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#4ADE80' },
  clockText: { color: ON, fontSize: 13, lineHeight: 18, fontWeight: 700 },
  heroBottom: { padding: Spacing.three, paddingTop: Spacing.five, gap: Spacing.two },
  heroTitle: { color: ON, fontSize: 30, lineHeight: 36, fontWeight: 800 },
  heroMeta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 6, rowGap: 4 },
  hostChip: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  hostDot: { width: 26, height: 26, borderRadius: 13, backgroundColor: Brand.lilac, alignItems: 'center', justifyContent: 'center' },
  hostDotText: { color: Brand.onAccent, fontSize: 11, lineHeight: 14, fontWeight: 800 },
  heroMetaText: { color: 'rgba(246,241,231,0.85)', fontSize: 14, lineHeight: 20, fontWeight: 600 },

  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  tile: { flexBasis: '47%', flexGrow: 1, borderRadius: Radius.card, borderWidth: StyleSheet.hairlineWidth, padding: Spacing.three, gap: 2 },
  tileIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  tileLabel: { fontSize: 12, lineHeight: 16 },
  tileValue: { fontSize: 17, lineHeight: 22, fontWeight: 800 },
  tileSub: { fontSize: 12, lineHeight: 16 },

  spotsCard: { borderRadius: Radius.card, borderWidth: StyleSheet.hairlineWidth, padding: Spacing.three, gap: Spacing.three },
  spotsHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  leftBox: { alignItems: 'flex-end' },
  leftNum: { fontSize: 30, lineHeight: 34, fontWeight: 800 },
  spots: { flexDirection: 'row', flexWrap: 'wrap', rowGap: Spacing.three, columnGap: 6 },
  spot: { width: 56, alignItems: 'center', gap: 4 },
  circle: { width: 46, height: 46, borderRadius: 23, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  dashed: { borderStyle: 'dashed' },
  circleText: { fontSize: 15, lineHeight: 20, fontWeight: 800 },
  hostBadge: { position: 'absolute', right: -3, bottom: -3, width: 19, height: 19, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  spotName: { fontSize: 12, lineHeight: 16, maxWidth: 56 },

  placeCard: { borderRadius: Radius.card, borderWidth: StyleSheet.hairlineWidth, padding: Spacing.three, gap: Spacing.three },
  placeHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  thumb: { width: 72, height: 72, borderRadius: 14 },
  thumbIcon: { alignItems: 'center', justifyContent: 'center' },
  kicker: { fontSize: 11, lineHeight: 14, fontWeight: 800, letterSpacing: 0.8 },
  placeName: { fontSize: 18, lineHeight: 23, fontWeight: 800 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: Radius.pill, paddingHorizontal: 10, paddingVertical: 5 },
  chipText: { fontSize: 13, lineHeight: 18, fontWeight: 700 },
  placeButtons: { flexDirection: 'row', gap: Spacing.two },
});
