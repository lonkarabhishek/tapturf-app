import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/app-text';

import { Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { turfIdFor } from '@/lib/map';
import { toggleFav, useMyTurfs } from '@/lib/myTurfs';
import { cityLabel, fromPrice, km, pitchFirst, rupees, type TurfCard as Turf } from '@/lib/turfs';
import { Icon, sportIconName } from '@/components/icons';
import { ownerPhoto, ownerPhotos } from '@/lib/turfPhotos';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A card from the map's list carries the turf's slug: its id is looked up (public column) when needed. */
const idOf = async (t: Turf) => (UUID.test(t.id) ? t.id : await turfIdFor(t.slug || t.id));
const OWNER = '#2A3B30';

/** The card's price pill: the listed price, else the map's hourly price, else what players reported (with ~). */
function priceLabel(t: Turf): string | null {
  const p = fromPrice(t);
  if (p) return p.replace('From ', 'from ').replace(' an hour', '/hr').replace(' a slot', '/slot');
  if (t.hourly) return `from ${rupees(t.hourly)}/hr`;
  if (t.reported) return `~${rupees(t.reported)}/hr`;
  return null;
}

/**
 * A turf in a list: its photo big, with the name, place and rating on a dark fade at its foot, a heart to save it
 * (kept on this phone, lib/myTurfs.ts), and under it what a player picks on: price, distance, sports, floodlights.
 * `rank`: its place among the most viewed turfs of the last 7 days (a Trending chip). `width`: for a carousel.
 */
export function TurfCard({ t, rank, width }: { t: Turf; rank?: number | null; width?: number }) {
  const theme = useTheme();
  const mine = useMyTurfs();
  const photo = pitchFirst(ownerPhotos([...(t.images ?? []), t.cover_image]))[0] ?? null;
  const price = priceLabel(t);
  const owner = !!t.claimed;
  const away = km(t.distanceKm)?.replace(' away', '');
  const place = [t.area, cityLabel(t.city)].filter(Boolean).join(', ') || t.address || '';
  const fav = !!mine?.favs.some((f) => f.id === t.id || f.id === t.slug);
  const sports = width ? [] : [...new Set((t.sports ?? []).map((s) => s.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())))];
  const tall = width ? 190 : 210;

  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        void idOf(t).then((id) => id && router.push({ pathname: '/turf/[id]', params: { id } }));
      }}
      accessibilityRole="button"
      accessibilityLabel={[t.name, place, away, t.rating ? `rated ${t.rating.toFixed(1)}` : null, price, rank ? `trending number ${rank}` : null, owner ? 'owner on TapTurf' : null].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.card, { backgroundColor: theme.backgroundElement, width }, owner && styles.ownerCard, pressed && styles.pressed]}>
      <View style={{ height: tall }}>
        {photo ? (
          <Image source={photo} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} accessibilityIgnoresInvertColors />
        ) : (
          <LinearGradient colors={['#16211A', '#2A3B30', '#4E7A5E']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, styles.noPhoto]}>
            <Icon name={t.sports?.[0] ? sportIconName(t.sports[0]) : 'venue'} size={60} strokeWidth={1.3} color="rgba(255,255,255,0.35)" />
          </LinearGradient>
        )}
        <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.15)', 'rgba(0,0,0,0.78)']} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} pointerEvents="none" />
        <View style={styles.topRow} pointerEvents="box-none">
          <View style={styles.chips}>
            {owner ? (
              <LinearGradient colors={['#00C9B7', '#00897B']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.pill, styles.seal]}>
                <Text style={styles.pillText}>✓ Owner on TapTurf</Text>
              </LinearGradient>
            ) : null}
            {rank ? (
              <View style={[styles.pill, styles.trend]}>
                <Text style={styles.pillText}>Trending #{rank}</Text>
              </View>
            ) : null}
          </View>
          <Pressable
            onPress={() => {
              haptic.select();
              void idOf(t).then((id) => (id ? toggleFav({ id, name: t.name, place, photo }) : null));
            }}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={fav ? `${t.name} is saved. Tap to remove it` : `Save ${t.name}`}
            style={styles.heart}>
            <Icon name="heart" size={18} filled={fav} color={fav ? '#FF6B6B' : '#fff'} />
          </Pressable>
        </View>
        <View style={styles.foot} pointerEvents="none">
          <Text style={styles.name} numberOfLines={1}>
            {t.name}
          </Text>
          <View style={styles.subRow}>
            <Text style={styles.sub} numberOfLines={1}>
              {place}
            </Text>
            {t.rating ? (
              <Text style={styles.rating}>
                ★ {t.rating.toFixed(1)}
                {t.total_reviews ? <Text style={styles.ratingN}>{` (${t.total_reviews})`}</Text> : null}
              </Text>
            ) : null}
          </View>
        </View>
      </View>
      <View style={styles.below}>
        {price ? (
          <View style={[styles.pricePill, { backgroundColor: theme.primary }]}>
            <Text style={styles.priceText}>{price}</Text>
          </View>
        ) : (
          <Text style={[styles.meta, { color: theme.textSecondary }]}>Call for prices</Text>
        )}
        <View style={styles.flex} />
        {sports.length ? (
          <Text style={[styles.sports, { color: theme.textSecondary }]} numberOfLines={1}>
            {sports.length > 2 ? `${sports.slice(0, 2).join(', ')} +${sports.length - 2}` : sports.join(', ')}
          </Text>
        ) : null}
        {t.has_floodlights && !width ? <Icon name="bulb" size={16} color={theme.textSecondary} /> : null}
        {away ? (
          <Text style={[styles.meta, { color: theme.link }]} numberOfLines={1}>
            {away}
          </Text>
        ) : null}
      </View>
      {owner ? (
        <LinearGradient colors={['rgba(0,166,153,0.16)', 'rgba(0,166,153,0.04)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.ownerStrip}>
          <Text style={[styles.ownerText, { color: theme.text }]} numberOfLines={1}>
            <Text style={{ color: OWNER, fontWeight: 800 }}>★ Run by the owner on TapTurf</Text>
          </Text>
        </LinearGradient>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.card + 4, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 3 },
  ownerCard: { borderWidth: 2, borderColor: OWNER, shadowColor: OWNER, shadowOpacity: 0.45, shadowRadius: 16, elevation: 6 },
  chips: { flexDirection: 'row', gap: 6, flexShrink: 1 },
  seal: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.6)' },
  ownerStrip: { paddingHorizontal: Spacing.three, paddingVertical: 8 },
  ownerText: { fontSize: 12.5, fontWeight: 600 },
  pressed: { transform: [{ scale: 0.98 }], opacity: 0.95 },
  noPhoto: { alignItems: 'center', justifyContent: 'center' },
  noPhotoIcon: { fontSize: 64, opacity: 0.35 },
  topRow: { position: 'absolute', top: Spacing.two + 2, left: Spacing.two + 2, right: Spacing.two + 2, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pill: { borderRadius: Radius.pill, paddingHorizontal: 10, paddingVertical: 5 },
  trend: { backgroundColor: 'rgba(255,90,60,0.95)' },
  pillText: { color: '#fff', fontSize: 12, fontWeight: 800 },
  heart: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  heartText: { fontSize: 17 },
  foot: { position: 'absolute', left: Spacing.three, right: Spacing.three, bottom: Spacing.three - 2, gap: 2 },
  name: { color: '#fff', ...Type.section, letterSpacing: -0.3, textShadowColor: 'rgba(0,0,0,0.4)', textShadowRadius: 6 },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  sub: { flex: 1, color: 'rgba(255,255,255,0.88)', fontSize: 14, fontWeight: 500 },
  rating: { color: '#FFD666', fontSize: 14, fontWeight: 800 },
  ratingN: { color: 'rgba(255,255,255,0.75)', fontWeight: 500 },
  below: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two + 4 },
  pricePill: { borderRadius: Radius.pill, paddingHorizontal: 12, paddingVertical: 6 },
  priceText: { color: '#fff', fontSize: 13, fontWeight: 800 },
  flex: { flex: 1 },
  sports: { fontSize: 16 },
  meta: { fontSize: 13, fontWeight: 700 },
});
