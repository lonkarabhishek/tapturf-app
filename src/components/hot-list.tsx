import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/app-text';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { turfIdFor } from '@/lib/map';
import type { Hot } from '@/lib/turfList';
import { cityLabel } from '@/lib/turfs';
import { Icon } from '@/components/icons';
import { ownerPhoto, ownerPhotos } from '@/lib/turfPhotos';

const MEDAL = ['#E0A800', '#9AA5B1', '#C07A3E'];

/** A numbered list of trending turfs (lib/turfList.ts says how they are picked). Used on the Turfs tab and the Trending page. */
export function HotList({ hot, title, hint, onSeeAll }: { hot: Hot[]; title?: string; hint?: string; onSeeAll?: () => void }) {
  const theme = useTheme();
  const open = (k: string) => {
    haptic.tap();
    void turfIdFor(k).then((id) => id && router.push({ pathname: '/turf/[id]', params: { id } }));
  };
  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      {title ? (
        <View style={styles.head}>
          <View style={styles.titleRow}>
            <ThemedText style={[styles.title, styles.flex]}>{title}</ThemedText>
            {onSeeAll ? (
              <Pressable
                onPress={() => {
                  haptic.select();
                  onSeeAll();
                }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="See all trending turfs">
                <ThemedText type="smallBold" style={{ color: theme.link }}>
                  See all ›
                </ThemedText>
              </Pressable>
            ) : null}
          </View>
          {hint ? (
            <ThemedText type="small" themeColor="textSecondary">
              {hint}
            </ThemedText>
          ) : null}
        </View>
      ) : null}
      {hot.map(({ t, rank, level }, i) => {
        const tag = rank ? `#${rank} in India this week` : level === 5 ? 'Very popular this month' : 'Popular this month';
        const place = [t.place, cityLabel(t.city)].filter(Boolean).join(', ');
        const away = !Number.isFinite(t.km) ? null : t.km < 1 ? `${Math.round(t.km * 1000)} m` : `${t.km.toFixed(t.km < 10 ? 1 : 0)} km`;
        return (
          <Pressable
            key={t.k}
            onPress={() => open(t.k)}
            accessibilityRole="button"
            accessibilityLabel={`Number ${i + 1}, ${t.name}, ${place}${away ? `, ${away} away` : ''}, ${tag}${t.claimed ? ', owner on TapTurf' : ''}`}
            style={({ pressed }) => [styles.row, (i > 0 || !!title) && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border }, pressed && { opacity: 0.7 }]}>
            <Text style={[styles.num, { color: MEDAL[i] ?? theme.textSecondary }]}>{i + 1}</Text>
            {ownerPhoto(t.photo) ? (
              <Image source={ownerPhoto(t.photo)} style={styles.photo} contentFit="cover" transition={150} />
            ) : (
              <View style={[styles.photo, styles.noPhoto, { backgroundColor: theme.backgroundSelected }]}>
                <Icon name="venue" size={18} color={theme.textSecondary} />
              </View>
            )}
            <View style={styles.text}>
              <ThemedText type="smallBold" numberOfLines={1}>
                {t.name}
                {t.claimed ? <Text style={styles.tick}> ✓</Text> : null}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                {[away, place].filter(Boolean).join(' · ')}
              </ThemedText>
              <View style={[styles.tag, { backgroundColor: rank ? '#FFECE6' : '#FFF4D6' }]}>
                <Text style={[styles.tagText, { color: rank ? '#D84315' : '#9A6B00' }]}>{tag}</Text>
              </View>
            </View>
            <ThemedText themeColor="textSecondary">›</ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.card + 4, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  head: { paddingHorizontal: Spacing.three, paddingTop: Spacing.three, paddingBottom: Spacing.two, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
  title: { fontSize: 20, lineHeight: 26, fontWeight: 800, letterSpacing: -0.3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingHorizontal: Spacing.three, paddingVertical: 10 },
  num: { width: 30, fontSize: 26, fontWeight: 900, textAlign: 'center', fontVariant: ['tabular-nums'] },
  photo: { width: 64, height: 64, borderRadius: 14 },
  noPhoto: { alignItems: 'center', justifyContent: 'center' },
  stadium: { fontSize: 24 },
  text: { flex: 1, gap: 2 },
  tick: { color: '#2A3B30' },
  tag: { alignSelf: 'flex-start', borderRadius: Radius.pill, paddingHorizontal: 8, paddingVertical: 2, marginTop: 2 },
  tagText: { fontSize: 11.5, fontWeight: 800 },
});
