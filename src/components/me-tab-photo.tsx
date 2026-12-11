import { Image } from 'expo-image';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { useSession } from '@/lib/auth';
import { fetchProfile } from '@/lib/me';

/**
 * The Me tab shows the signed-in person's photo (their TapTurf profile
 * photo, else their Google one). A tab bar icon has to be an image file,
 * so the photo is drawn here, off screen, as a small circle (and again
 * with a ring for the selected tab), saved as PNGs and handed to the tab.
 * Signed out, or with no photo, the tab keeps its person icon.
 */

/** The icon's size in points, as a tab bar icon; drawn at 3x. */
export const TAB_PHOTO_PT = 28;
const PX = TAB_PHOTO_PT * 3;

export type TabPhoto = { default: string; selected: string };

export function useMePhotoUrl(): string | null {
  const session = useSession();
  const [url, setUrl] = useState<string | null>(null);
  const uid = session?.user.id ?? null;
  const google = (session?.user.user_metadata as { avatar_url?: string; picture?: string } | undefined)?.avatar_url ?? null;
  useEffect(() => {
    let on = true;
    if (!uid) {
      const t = setTimeout(() => on && setUrl(null), 0);
      return () => {
        on = false;
        clearTimeout(t);
      };
    }
    void fetchProfile().then((r) => {
      if (!on) return;
      const mine = r.ok ? r.data.profile_image_url : null;
      setUrl(mine ?? (google && google.startsWith('https://') ? google : null));
    });
    return () => {
      on = false;
    };
  }, [uid, google]);
  return url;
}

/** Draws the photo off screen and reports the two icon files once they are made. */
export function TabPhotoMaker({ url, ring, onReady }: { url: string | null; ring: string; onReady: (p: TabPhoto | null) => void }) {
  const plain = useRef<ComponentRef<typeof View>>(null);
  const ringed = useRef<ComponentRef<typeof View>>(null);
  const [loaded, setLoaded] = useState<string | null>(null);

  useEffect(() => {
    if (!url) onReady(null);
  }, [url, onReady]);

  useEffect(() => {
    if (!url || loaded !== url || Platform.OS === 'web') return;
    let on = true;
    // A moment for the loaded photo to be drawn before it is captured.
    const t = setTimeout(async () => {
      try {
        const opts = { format: 'png' as const, width: PX, height: PX, result: 'tmpfile' as const };
        const a = await captureRef(plain, opts);
        const b = await captureRef(ringed, opts);
        if (on) onReady({ default: a, selected: b });
      } catch {
        if (on) onReady(null);
      }
    }, 150);
    return () => {
      on = false;
      clearTimeout(t);
    };
  }, [url, loaded, onReady]);

  if (!url || Platform.OS === 'web') return null;
  return (
    <View pointerEvents="none" style={styles.offscreen}>
      <View ref={plain} collapsable={false} style={styles.box}>
        <Image source={{ uri: url }} style={styles.photo} contentFit="cover" onLoad={() => setLoaded(url)} cachePolicy="memory-disk" />
      </View>
      <View ref={ringed} collapsable={false} style={styles.box}>
        <View style={[styles.ring, { borderColor: ring }]}>
          <Image source={{ uri: url }} style={styles.inner} contentFit="cover" cachePolicy="memory-disk" />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  offscreen: { position: 'absolute', left: -1000, top: 0, flexDirection: 'row' },
  box: { width: TAB_PHOTO_PT, height: TAB_PHOTO_PT, backgroundColor: 'transparent' },
  photo: { width: TAB_PHOTO_PT, height: TAB_PHOTO_PT, borderRadius: TAB_PHOTO_PT / 2 },
  ring: { width: TAB_PHOTO_PT, height: TAB_PHOTO_PT, borderRadius: TAB_PHOTO_PT / 2, borderWidth: 2, padding: 1.5 },
  inner: { flex: 1, borderRadius: TAB_PHOTO_PT / 2 },
});
