import { Image } from 'expo-image';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { cityLabel, fromPrice, km, type TurfCard as Turf } from '@/lib/turfs';

export function TurfCard({ t }: { t: Turf }) {
  const theme = useTheme();
  const photo = t.images?.[0] ?? t.cover_image ?? null;
  const price = fromPrice(t);
  const away = km(t.distanceKm);
  return (
    <Card onPress={() => router.push({ pathname: '/turf/[id]', params: { id: t.id } })} accessibilityLabel={`${t.name}${away ? `, ${away}` : ''}`} style={styles.card}>
      {photo ? (
        <Image source={photo} style={styles.photo} contentFit="cover" transition={150} accessibilityIgnoresInvertColors />
      ) : (
        <View style={[styles.photo, { backgroundColor: theme.backgroundSelected }]} />
      )}
      <View style={styles.body}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {t.name}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {[t.area, cityLabel(t.city)].filter(Boolean).join(', ') || t.address}
        </ThemedText>
        <View style={styles.row}>
          {away ? (
            <ThemedText type="small" style={{ color: theme.primary }}>
              {away}
            </ThemedText>
          ) : null}
          {t.rating ? (
            <ThemedText type="small" themeColor="textSecondary">
              ★ {t.rating.toFixed(1)}
              {t.total_reviews ? ` (${t.total_reviews})` : ''}
            </ThemedText>
          ) : null}
        </View>
        {price || t.sports?.length ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {[price, t.sports?.slice(0, 3).map((x) => x.replace(/_/g, ' ')).join(', ')].filter(Boolean).join(' · ')}
          </ThemedText>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: 0, overflow: 'hidden' },
  photo: { width: '100%', height: 150, borderTopLeftRadius: Radius.card, borderTopRightRadius: Radius.card },
  body: { padding: Spacing.three, gap: 2 },
  row: { flexDirection: 'row', gap: Spacing.three },
});
