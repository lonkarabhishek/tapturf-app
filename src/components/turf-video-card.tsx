import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/app-text';
import { Icon, sportIconName } from '@/components/icons';
import { SportScene } from '@/components/sport-scene';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { turfIdFor } from '@/lib/map';
import { toggleFav, useMyTurfs } from '@/lib/myTurfs';
import { cardLabels } from '@/lib/turfLabels';
import type { Placed } from '@/lib/turfList';
import { ownerPhoto } from '@/lib/turfPhotos';
import { cityLabel, rupees } from '@/lib/turfs';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A turf as a video is shown in a feed (the site owner, 28 Dec 2026: "should like youtube video on the app"): a wide
 * picture with the distance on its bottom right where a video shows its length, Trending #N or the owner on its top
 * left, the heart on its top right; under it the sport's mark, the name on up to two lines, the place, price and
 * rating, and what this phone knows of it (saved, looked at). Pictures as TurfTile has them: an owner's confirmed
 * photo, else the sport drawn. Labels: src/lib/turfLabels.ts.
 */
export function TurfVideoCard({ t, trend, now }: { t: Placed; trend: number | null; now: number }) {
  const theme = useTheme();
  const mine = useMyTurfs();
  const place = [t.place, cityLabel(t.city)].filter(Boolean).join(', ');
  const same = (f: { id: string; name: string; place: string }) => f.id === t.k || (f.name === t.name && f.place === place);
  const saved = !!mine?.favs.some(same);
  const viewedAt = mine?.recent.find(same)?.at ?? null;
  const l = cardLabels(t, { trend, saved, viewedAt, now });
  const price = t.hourly ? `from ${rupees(t.hourly)}/hr` : t.reported ? `~${rupees(t.reported)}/hr` : t.claimed ? 'Call for prices' : null;
  const meta = [place, price, t.rating ? `★ ${t.rating.toFixed(1)}` : null].filter(Boolean).join(' · ');
  const idOf = async () => (UUID.test(t.k) ? t.k : await turfIdFor(t.k));
  const photo = ownerPhoto(t.photo);
  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        void idOf().then((id) => id && router.push({ pathname: '/turf/[id]', params: { id } }));
      }}
      accessibilityRole="button"
      accessibilityLabel={[t.name, l.away ? `${l.away} away` : null, meta, l.chip, ...l.lines].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.wrap, pressed && styles.pressed]}>
      <View style={styles.picture}>
        {photo ? (
          <Image source={photo} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} accessibilityIgnoresInvertColors />
        ) : (
          <View style={StyleSheet.absoluteFill}>
            <SportScene sport={t.sports[0] ?? null} />
          </View>
        )}
        <View style={styles.top} pointerEvents="box-none">
          {l.chip ? (
            <View style={[styles.chip, l.chip.startsWith('Trending') && styles.hot]}>
              {l.chip.startsWith('Trending') ? <Icon name="flame" size={14} color="#fff" /> : null}
              <Text style={[styles.chipText, l.chip.startsWith('Trending') && { color: '#fff' }]} numberOfLines={1}>
                {l.chip}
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
            accessibilityLabel={saved ? `${t.name} is saved. Tap to remove it` : `Save ${t.name}`}
            style={styles.heart}>
            <Icon name="heart" size={20} filled={saved} color={saved ? '#E5484D' : '#fff'} />
          </Pressable>
        </View>
        {l.away ? (
          <View style={styles.away}>
            <Text style={styles.awayText}>{l.away}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.under}>
        <View style={[styles.mark, { backgroundColor: theme.backgroundElement }]}>
          <Icon name={sportIconName(t.sports[0])} size={20} color={theme.text} />
        </View>
        <View style={styles.flex}>
          <ThemedText type="smallBold" numberOfLines={2} style={styles.name}>
            {t.name}
          </ThemedText>
          {meta ? (
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
              {meta}
            </ThemedText>
          ) : null}
          {l.lines.length ? (
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
              {l.lines.join(' · ')}
            </ThemedText>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
  pressed: { opacity: 0.9 },
  picture: { aspectRatio: 16 / 9, borderRadius: 16, overflow: 'hidden', backgroundColor: '#E6EEEC' },
  top: { position: 'absolute', top: 10, left: 10, right: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1, backgroundColor: 'rgba(255,255,255,0.96)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  hot: { backgroundColor: '#E5484D' },
  chipText: { color: '#111', fontSize: 13, fontWeight: 800 },
  heart: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.28)', alignItems: 'center', justifyContent: 'center' },
  away: { position: 'absolute', right: 10, bottom: 10, backgroundColor: 'rgba(0,0,0,0.78)', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3 },
  awayText: { color: '#fff', fontSize: 13, fontWeight: 800 },
  under: { flexDirection: 'row', gap: Spacing.two + 2, paddingHorizontal: 2 },
  mark: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  flex: { flex: 1, minWidth: 0, gap: 1 },
  name: { fontSize: 16, lineHeight: 21 },
});
