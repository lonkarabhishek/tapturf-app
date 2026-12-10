import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { clearRecent, useMyTurfs, type SavedTurf } from '@/lib/myTurfs';

/** "Your favourites" and "Recently viewed" strips for the Turfs tab. Kept on this phone only. Hidden while both are empty. */
export function MyTurfs() {
  const lists = useMyTurfs();
  if (!lists || (!lists.favs.length && !lists.recent.length)) return null;
  return (
    <View style={styles.wrap}>
      {lists.favs.length ? <Strip title="❤️  Your favourites" list={lists.favs} /> : null}
      {lists.recent.length ? <Strip title="Recently viewed" list={lists.recent} onClear={() => void clearRecent()} /> : null}
    </View>
  );
}

function Strip({ title, list, onClear }: { title: string; list: SavedTurf[]; onClear?: () => void }) {
  const theme = useTheme();
  return (
    <View style={styles.strip}>
      <View style={styles.head}>
        <ThemedText type="smallBold">{title}</ThemedText>
        {onClear ? (
          <Pressable onPress={onClear} hitSlop={8} accessibilityRole="button">
            <ThemedText type="small" themeColor="textSecondary">
              Clear
            </ThemedText>
          </Pressable>
        ) : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {list.map((t) => (
          <Pressable
            key={t.id}
            onPress={() => router.push({ pathname: '/turf/[id]', params: { id: t.id } })}
            accessibilityRole="button"
            accessibilityLabel={`${t.name}${t.place ? `, ${t.place}` : ''}`}
            style={({ pressed }) => [styles.tile, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && { opacity: 0.8 }]}>
            {t.photo ? (
              <Image source={t.photo} style={styles.photo} contentFit="cover" transition={150} />
            ) : (
              <View style={[styles.photo, styles.noPhoto, { backgroundColor: theme.backgroundSelected }]}>
                <ThemedText style={styles.emoji}>🏟️</ThemedText>
              </View>
            )}
            <View style={styles.text}>
              <ThemedText type="smallBold" numberOfLines={1}>
                {t.name}
              </ThemedText>
              {t.place ? (
                <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                  {t.place}
                </ThemedText>
              ) : null}
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.three },
  strip: { gap: Spacing.two },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  row: { gap: Spacing.two },
  tile: { width: 150, borderRadius: Radius.card, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  photo: { width: 150, height: 84 },
  noPhoto: { alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 28, lineHeight: 34 },
  text: { padding: 8, gap: 1 },
});
