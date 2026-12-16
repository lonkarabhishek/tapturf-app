import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/app-text';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { turfIdFor } from '@/lib/map';
import { toggleFav, useMyTurfs } from '@/lib/myTurfs';
import type { Placed } from '@/lib/turfList';
import { cityLabel, rupees } from '@/lib/turfs';
import { Icon, sportIconName } from '@/components/icons';
import { ownerPhoto, ownerPhotos } from '@/lib/turfPhotos';

const OWNER = '#2A3B30';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const awayText = (d: number) => (!Number.isFinite(d) ? null : d < 1 ? `${Math.round(d * 1000)} m` : `${d < 10 ? d.toFixed(1) : Math.round(d)} km`);

/**
 * A turf as a photo-first tile: a rounded photo with a white badge chip and a heart on it, and the name, place,
 * distance, price and rating as plain text under it. `width` for a row; full width without. An owner-managed turf
 * gets a teal ring and its own chip.
 */
export function TurfTile({ t, badge, width }: { t: Placed; badge?: string | null; width?: number }) {
  const theme = useTheme();
  const mine = useMyTurfs();
  const place = [t.place, cityLabel(t.city)].filter(Boolean).join(', ');
  const away = awayText(t.km);
  const fav = !!mine?.favs.some((f) => f.id === t.k || (f.name === t.name && f.place === place));
  const price = t.hourly ? `from ${rupees(t.hourly)}/hr` : t.reported ? `~${rupees(t.reported)}/hr` : null;
  const chip = badge ?? (t.claimed ? '✓ Owner on TapTurf' : null);
  const idOf = async () => (UUID.test(t.k) ? t.k : await turfIdFor(t.k));
  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        void idOf().then((id) => id && router.push({ pathname: '/turf/[id]', params: { id } }));
      }}
      accessibilityRole="button"
      accessibilityLabel={[t.name, place, away ? `${away} away` : null, price, t.rating ? `rated ${t.rating.toFixed(1)}` : null, chip].filter(Boolean).join(', ')}
      style={({ pressed }) => [{ width }, styles.wrap, pressed && styles.pressed]}>
      <View style={[styles.photoBox, width ? { height: width } : styles.fullPhoto, t.claimed && styles.ownerRing]}>
        {ownerPhoto(t.photo) ? (
          <Image source={ownerPhoto(t.photo)} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} accessibilityIgnoresInvertColors />
        ) : (
          <LinearGradient colors={['#16211A', '#2A3B30', '#4E7A5E']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, styles.noPhoto]}>
            <Icon name={t.sports[0] ? sportIconName(t.sports[0]) : 'venue'} size={52} strokeWidth={1.3} color="rgba(255,255,255,0.4)" />
          </LinearGradient>
        )}
        <View style={styles.top} pointerEvents="box-none">
          {chip ? (
            <View style={styles.chip}>
              <Text style={[styles.chipText, chip.startsWith('✓') && { color: OWNER }]} numberOfLines={1}>
                {chip}
              </Text>
            </View>
          ) : (
            <View />
          )}
          <Pressable
            onPress={() => {
              haptic.select();
              void idOf().then((id) => (id ? toggleFav({ id, name: t.name, place, photo: t.photo }) : null));
            }}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={fav ? `${t.name} is saved. Tap to remove it` : `Save ${t.name}`}
            style={styles.heart}>
            <Icon name="heart" size={20} filled={fav} color={fav ? '#E5484D' : '#fff'} />
          </Pressable>
        </View>
      </View>
      <View style={styles.text}>
        <View style={styles.nameRow}>
          <ThemedText type="smallBold" numberOfLines={1} style={styles.name}>
            {t.name}
          </ThemedText>
          {t.rating ? (
            <ThemedText type="small" style={styles.rating}>
              ★ {t.rating.toFixed(1)}
            </ThemedText>
          ) : null}
        </View>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {[away, place].filter(Boolean).join(' · ')}
        </ThemedText>
        <ThemedText type="small" numberOfLines={1}>
          {price ? <Text style={{ fontWeight: 800, color: theme.text }}>{price}</Text> : <Text style={{ color: theme.textSecondary }}>Call for prices</Text>}
          {t.claimed && !badge ? null : t.claimed ? <Text style={{ color: OWNER, fontWeight: 700 }}> · ✓ Owner on TapTurf</Text> : null}
        </ThemedText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
  pressed: { opacity: 0.9, transform: [{ scale: 0.985 }] },
  photoBox: { borderRadius: 22, overflow: 'hidden', backgroundColor: '#E6EEEC' },
  fullPhoto: { aspectRatio: 1.05 },
  ownerRing: { borderWidth: 2.5, borderColor: OWNER },
  noPhoto: { alignItems: 'center', justifyContent: 'center' },
  noPhotoIcon: { fontSize: 56, opacity: 0.4 },
  top: { position: 'absolute', top: 12, left: 12, right: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  chip: { flexShrink: 1, backgroundColor: 'rgba(255,255,255,0.96)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, boxShadow: '0 2px 8px rgba(0,0,0,0.15)' },
  chipText: { color: '#111', fontSize: 13, fontWeight: 800 },
  heart: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  heartText: { fontSize: 22, textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 4 },
  text: { paddingHorizontal: 2, gap: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  name: { flex: 1, fontSize: 16 },
  rating: { fontWeight: 700 },
});
