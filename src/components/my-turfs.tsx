import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/app-text';

import { Sheet } from '@/components/filter-bar';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { clearRecent, toggleFav, useMyTurfs, type SavedTurf } from '@/lib/myTurfs';
import { Icon, type IconName } from '@/components/icons';
import { ownerPhoto, ownerPhotos } from '@/lib/turfPhotos';

/**
 * The Turfs tab's two round buttons beside its title: 🕘 Recently viewed and ❤️ Your favourites, each opening a
 * list in a sheet. Both lists are kept on this phone only (lib/myTurfs.ts).
 */
export function MyTurfsButtons() {
  const lists = useMyTurfs();
  const [open, setOpen] = useState<'recent' | 'favs' | null>(null);
  const close = () => setOpen(null);
  const go = (t: SavedTurf) => {
    close();
    haptic.tap();
    router.push({ pathname: '/turf/[id]', params: { id: t.id } });
  };
  return (
    <View style={styles.buttons}>
      <Round icon="clock" count={lists?.recent.length ?? 0} label="Recently viewed" onPress={() => setOpen('recent')} />
      <Round icon="heart" count={lists?.favs.length ?? 0} label="Your favourites" onPress={() => setOpen('favs')} />
      <Sheet title="Recently viewed" open={open === 'recent'} onClose={close}>
        {lists?.recent.length ? (
          <>
            {lists.recent.map((t) => (
              <Row key={t.id} t={t} onPress={() => go(t)} />
            ))}
            <Pressable
              onPress={() => {
                haptic.select();
                void clearRecent();
                close();
              }}
              accessibilityRole="button"
              style={styles.clear}>
              <ThemedText type="smallBold" themeColor="textSecondary">
                Clear recently viewed
              </ThemedText>
            </Pressable>
          </>
        ) : (
          <Empty text="Turfs you open show here, newest first. Kept on this phone only." />
        )}
      </Sheet>
      <Sheet title="Your favourites" open={open === 'favs'} onClose={close}>
        {lists?.favs.length ? (
          lists.favs.map((t) => <Row key={t.id} t={t} onPress={() => go(t)} onRemove={() => void toggleFav(t)} />)
        ) : (
          <Empty text="Tap the heart on any turf to keep it here. Kept on this phone only." />
        )}
      </Sheet>
    </View>
  );
}

/** The ❤️ favourites list on its own, for Me's "See all". */
export function FavsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const lists = useMyTurfs();
  return (
    <Sheet title="Your favourites" open={open} onClose={onClose}>
      {lists?.favs.length ? (
        lists.favs.map((t) => (
          <Row
            key={t.id}
            t={t}
            onPress={() => {
              onClose();
              haptic.tap();
              router.push({ pathname: '/turf/[id]', params: { id: t.id } });
            }}
            onRemove={() => void toggleFav(t)}
          />
        ))
      ) : (
        <Empty text="Tap the heart on any turf to keep it here. Kept on this phone only." />
      )}
    </Sheet>
  );
}

function Round({ icon, count, label, onPress }: { icon: IconName; count: number; label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => {
        haptic.select();
        onPress();
      }}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={`${label}${count ? `, ${count}` : ''}`}
      style={({ pressed }) => [styles.round, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && styles.pressed]}>
      <Icon name={icon} size={20} color={theme.text} />
      {count ? (
        <View style={[styles.badge, { backgroundColor: theme.primary, borderColor: theme.background }]}>
          <Text style={styles.badgeText}>{count > 9 ? '9+' : count}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

function Row({ t, onPress, onRemove }: { t: SavedTurf; onPress: () => void; onRemove?: () => void }) {
  const theme = useTheme();
  return (
    <View style={styles.rowWrap}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${t.name}${t.place ? `, ${t.place}` : ''}`} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
        {ownerPhoto(t.photo) ? (
          <Image source={ownerPhoto(t.photo)} style={styles.photo} contentFit="cover" transition={150} />
        ) : (
          <View style={[styles.photo, styles.noPhoto, { backgroundColor: theme.backgroundSelected }]}>
            <Icon name="venue" size={20} color={theme.textSecondary} />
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
        {onRemove ? null : <ThemedText themeColor="textSecondary">›</ThemedText>}
      </Pressable>
      {onRemove ? (
        <Pressable
          onPress={() => {
            haptic.select();
            onRemove();
          }}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`Remove ${t.name} from favourites`}
          style={styles.remove}>
          <Icon name="heart" size={20} filled color="#E5484D" />
        </Pressable>
      ) : null}
    </View>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <ThemedText type="small" themeColor="textSecondary" style={styles.empty}>
      {text}
    </ThemedText>
  );
}

const styles = StyleSheet.create({
  buttons: { flexDirection: 'row', gap: Spacing.two },
  round: { width: 42, height: 42, borderRadius: 21, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.75 },
  icon: { fontSize: 18 },
  badge: { position: 'absolute', top: -4, right: -4, minWidth: 18, height: 18, borderRadius: 9, borderWidth: 2, paddingHorizontal: 3, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: 800 },
  rowWrap: { flexDirection: 'row', alignItems: 'center' },
  row: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.two },
  photo: { width: 64, height: 48, borderRadius: Radius.card / 1.5 },
  noPhoto: { alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 1 },
  remove: { padding: Spacing.two },
  clear: { alignSelf: 'center', paddingVertical: Spacing.three },
  empty: { textAlign: 'center', paddingVertical: Spacing.four },
});
