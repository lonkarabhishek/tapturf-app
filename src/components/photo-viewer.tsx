import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Brand, Radius } from '@/constants/theme';
import { haptic } from '@/lib/haptics';
import { largePhoto } from '@/lib/photoSize';

/**
 * A profile photo, tapped, opens large over black, the way WhatsApp opens a display photo (the site owner, 28 Dec 2026:
 * "clicking on the profile photo should open it in like whatsapp dp", "For completeness of app"). It shows only the
 * photo the page already shows, nothing more. Closed by a tap anywhere, the ✕, Android's back, or on iPhone a pull
 * down; pinch to zoom on iPhone (its scroll view zooms natively; Android shows it fitted). With no photo (initials)
 * there is nothing larger to show, so nothing opens. onEdit: your own photo, with a way to change it.
 */
export function PhotoTap({ uri, name, onEdit, children }: { uri: string | null | undefined; name: string; onEdit?: () => void; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  if (!uri) return <>{children}</>;
  return (
    <>
      <Pressable
        onPress={() => {
          haptic.tap();
          setOpen(true);
        }}
        accessibilityRole="imagebutton"
        accessibilityLabel={`${name}'s photo. Opens it large`}
        style={({ pressed }) => pressed && styles.pressed}>
        {children}
      </Pressable>
      {open ? <PhotoViewer uri={uri} name={name} onEdit={onEdit} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function PhotoViewer({ uri, name, onEdit, onClose }: { uri: string; name: string; onEdit?: () => void; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const side = Math.min(width, height - insets.top - insets.bottom - 120);
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <ScrollView
          style={StyleSheet.absoluteFill}
          contentContainerStyle={styles.center}
          maximumZoomScale={3}
          minimumZoomScale={1}
          centerContent
          bouncesZoom
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
          // iPhone: a pull down past the top closes it.
          onScrollEndDrag={(e) => {
            if (Platform.OS === 'ios' && e.nativeEvent.contentOffset.y < -90 && (e.nativeEvent.zoomScale ?? 1) <= 1) onClose();
          }}>
          <Pressable onPress={onClose} accessibilityLabel="Close the photo" style={[styles.center, { width, minHeight: height }]}>
            <Image source={{ uri: largePhoto(uri) }} placeholder={{ uri }} style={{ width: side, height: side }} contentFit="contain" accessibilityLabel={`${name}'s photo`} />
          </Pressable>
        </ScrollView>
        <View style={[styles.top, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
          <ThemedText style={styles.name} numberOfLines={1}>
            {name}
          </ThemedText>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} style={styles.close}>
            <ThemedText style={styles.closeText}>✕</ThemedText>
          </Pressable>
        </View>
        {onEdit ? (
          <View style={[styles.bottom, { paddingBottom: insets.bottom + 16 }]} pointerEvents="box-none">
            <Pressable
              onPress={() => {
                onClose();
                onEdit();
              }}
              accessibilityRole="button"
              style={styles.edit}>
              <ThemedText style={styles.editText}>Change photo</ThemedText>
            </Pressable>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.85 },
  backdrop: { flex: 1, backgroundColor: '#000' },
  center: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  top: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 },
  name: { flex: 1, color: '#fff', fontSize: 17, fontWeight: 700 },
  close: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  closeText: { color: '#fff', fontSize: 18, fontWeight: 700 },
  bottom: { position: 'absolute', bottom: 0, left: 0, right: 0, alignItems: 'center' },
  edit: { backgroundColor: Brand.lilac, borderRadius: Radius.pill, minHeight: 48, paddingHorizontal: 24, alignItems: 'center', justifyContent: 'center' },
  editText: { color: Brand.onAccent, fontSize: 16, fontWeight: 800 },
});
