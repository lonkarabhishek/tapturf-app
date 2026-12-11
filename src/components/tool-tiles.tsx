import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { openTool, toggleFavourite, TOOLS, type ToolId } from '@/lib/tools';

/** A row of tool tiles (favourites, recent, popular): two across, icon and name. */
export function ToolTiles({ ids }: { ids: ToolId[] }) {
  const theme = useTheme();
  return (
    <View style={styles.grid}>
      {ids.map((id) => {
        const t = TOOLS[id];
        return (
          <Pressable
            key={id}
            onPress={() => openTool(id)}
            accessibilityRole="button"
            accessibilityLabel={t.title}
            style={({ pressed }) => [styles.tile, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && styles.pressed]}>
            <View style={[styles.icon, { backgroundColor: theme.backgroundSelected }]}>
              <ThemedText style={styles.iconText}>{t.icon}</ThemedText>
            </View>
            <ThemedText type="smallBold" numberOfLines={2} style={styles.flex}>
              {t.title}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

/** One tool as a full row: icon, name, what it does, and a star to keep it on Home. */
export function ToolRow({ id, fav, last }: { id: ToolId; fav: boolean; last?: boolean }) {
  const theme = useTheme();
  const t = TOOLS[id];
  return (
    <View style={[styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border }]}>
      <Pressable onPress={() => openTool(id)} accessibilityRole="button" accessibilityLabel={`${t.title}: ${t.body}`} style={({ pressed }) => [styles.rowMain, pressed && styles.pressed]}>
        <View style={[styles.icon, { backgroundColor: theme.backgroundSelected }]}>
          <ThemedText style={styles.iconText}>{t.icon}</ThemedText>
        </View>
        <View style={styles.flex}>
          <ThemedText type="smallBold">{t.title}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
            {t.body}
            {t.offline ? ' · works offline' : ''}
          </ThemedText>
        </View>
      </Pressable>
      <Pressable
        onPress={() => {
          void Haptics.selectionAsync().catch(() => {});
          void toggleFavourite(id);
        }}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityState={{ selected: fav }}
        accessibilityLabel={fav ? `Remove ${t.title} from favourites` : `Add ${t.title} to favourites`}
        style={styles.star}>
        <ThemedText style={[styles.starText, { color: fav ? '#F5C451' : theme.textSecondary }]}>{fav ? '★' : '☆'}</ThemedText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  tile: { width: '48%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 18, borderWidth: 1, padding: 12, minHeight: 64 },
  pressed: { opacity: 0.7 },
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  iconText: { fontSize: 20, lineHeight: 24 },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, minHeight: 64 },
  star: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  starText: { fontSize: 24, lineHeight: 28 },
});
