import * as WebBrowser from 'expo-web-browser';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Sheet } from '@/components/filter-bar';
import { Loading, Notice } from '@/components/notice';
import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { addOwnerPhotos, confirmPhotoRights, loadOwnerPhotos, loadPhotoRights, makeCover, removeOwnerPhoto, type AddStep, type Picked } from '@/lib/photos';
import { askAiConsent } from '@/lib/aiConsent';
import { PHOTO, ownerPhotoCount, ownerPhotoMessage, ownerPhotoNudge, photoCountLine } from '@/shared/my/photoMath';
import type { AddResult, OwnerPhoto, OwnerPhotoList } from '@/shared/my/photoTypes';

/**
 * Photos of a turf, for its owner: the website's Photos section (myTapturf) in the app. Add from the gallery or the
 * camera, make one the cover, remove the ones you added. The database checks every step (lib/photos.ts).
 */

const TITLE = 'Photos';
const shown = (u: string) => (u.startsWith('https://') ? u : null);

type Upload = { name: string; state: AddStep['state']; preview?: string; reason?: string };

/** What happened, in two parts: what went up (green) and what did not (red). */
function resultLine(r: AddResult): { good: string; bad: string } {
  if (r.error) return { good: '', bad: ownerPhotoMessage(r.error, undefined, r.left) };
  const good = r.added > 0 ? `${r.added} ${r.added === 1 ? 'photo' : 'photos'} added. TapTurf checks each one; it shows on your page within a few minutes if it passes.` : '';
  const bad: string[] = [];
  if (r.duplicates > 0) bad.push(r.duplicates === 1 ? 'One was already added.' : `${r.duplicates} were already added.`);
  for (const f of r.failed.slice(0, 3)) bad.push(ownerPhotoMessage(f.reason, f.name));
  if (r.failed.length > 3) bad.push(`${r.failed.length - 3} more could not be added.`);
  return { good, bad: bad.join(' ') || (good ? '' : 'Nothing was added.') };
}

function stateText(u: Upload): string {
  switch (u.state) {
    case 'preparing':
      return 'Getting it ready…';
    case 'uploading':
      return 'Uploading…';
    case 'done':
      return 'Added. Being checked.';
    case 'duplicate':
      return 'Already added';
    default:
      return u.reason ? ownerPhotoMessage(u.reason, u.name) : 'Could not add';
  }
}

export default function TurfPhotosScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const [list, setList] = useState<OwnerPhotoList | null>(null);
  // Photos added before the photo terms that wait for this owner's confirmation (the site owner, 16 Dec 2026: "ask to confirm").
  const [rightsWaiting, setRightsWaiting] = useState<number | null>(null);
  const [rightsBusy, setRightsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ good: string; bad: string } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [acting, setActing] = useState(false);
  const [sheetMsg, setSheetMsg] = useState<string | null>(null);
  const busyRef = useRef(false);

  const load = useCallback(async () => {
    const r = await loadOwnerPhotos(id);
    if ('error' in r)
      setError(r.error === 'forbidden' ? 'Only this turf’s approved owner can change its photos.' : r.error === 'network' ? 'No connection. Check your internet and try again.' : 'Could not load the photos.');
    else {
      setList(r);
      setError(null);
      void loadPhotoRights(id).then(setRightsWaiting);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      const t = setTimeout(() => void load(), 0);
      return () => clearTimeout(t);
    }, [load]),
  );

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const mineCount = list ? ownerPhotoCount(list) : 0;
  const room = list ? Math.max(0, Math.min(list.maxBatch || PHOTO.maxBatch, (list.maxMine || PHOTO.maxLive) - mineCount)) : 0;

  const add = async (from: 'gallery' | 'camera') => {
    if (busyRef.current || room <= 0) return;
    setResult(null);
    // The check runs on Anthropic's AI: asked once before the first photo (lib/aiConsent.ts).
    if (!(await askAiConsent('turf-photos'))) return;
    let picked: ImagePicker.ImagePickerResult;
    try {
      if (from === 'camera') {
        const p = await ImagePicker.requestCameraPermissionsAsync();
        if (!p.granted) {
          setResult({ good: '', bad: 'TapTurf needs the camera to take a photo. Allow it in your phone’s Settings, or add one from your gallery.' });
          return;
        }
        picked = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
      } else {
        picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: room, quality: 1, orderedSelection: true });
      }
    } catch {
      setResult({ good: '', bad: 'Could not open the photos. Try again.' });
      return;
    }
    if (picked.canceled || !picked.assets?.length) return;
    const files: Picked[] = picked.assets.slice(0, room).map((a, i) => ({ uri: a.uri, name: a.fileName || `Photo ${i + 1}`, width: a.width, height: a.height, size: a.fileSize }));
    busyRef.current = true;
    setBusy(true);
    setUploads(files.map((f) => ({ name: f.name, state: 'preparing' })));
    haptic.tap();
    const r = await addOwnerPhotos(id, files, (s) => setUploads((u) => u.map((x, i) => (i === s.index ? { ...x, state: s.state, preview: s.preview ?? x.preview, reason: s.reason } : x))));
    const line = resultLine(r);
    setResult(line);
    if (r.added > 0) haptic.success();
    else haptic.error();
    busyRef.current = false;
    setBusy(false);
    await load();
  };

  const openPhoto = list && open ? open : null;
  const mineByUrl = new Map((list?.mine ?? []).map((m) => [m.url, m] as const));
  const selectedMine: OwnerPhoto | undefined = openPhoto ? mineByUrl.get(openPhoto) : undefined;
  const isCover = !!openPhoto && (list?.cover ? list.cover === openPhoto : list?.images[0] === openPhoto);
  const onPage = !!openPhoto && !!list?.images.includes(openPhoto);

  const cover = async () => {
    if (!openPhoto || acting) return;
    setActing(true);
    setSheetMsg(null);
    const r = await makeCover(id, openPhoto);
    setActing(false);
    if ('error' in r) {
      haptic.error();
      setSheetMsg(ownerPhotoMessage(r.error));
      return;
    }
    haptic.success();
    setOpen(null);
    await load();
  };

  const remove = (m: OwnerPhoto) => {
    const go = async () => {
      setActing(true);
      setSheetMsg(null);
      const r = await removeOwnerPhoto(id, m.id);
      setActing(false);
      if ('error' in r) {
        haptic.error();
        setSheetMsg(ownerPhotoMessage(r.error));
        return;
      }
      haptic.warning();
      setOpen(null);
      await load();
    };
    if (Platform.OS === 'web') void go();
    else
      Alert.alert('Remove this photo?', 'It comes off your page. You can add it again later.', [
        { text: 'Keep it', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: () => void go() },
      ]);
  };

  if (error && !list)
    return (
      <View style={styles.pad}>
        <Stack.Screen options={{ title: TITLE }} />
        <Notice title="Can't show the photos" body={error} onRetry={() => void load()} />
      </View>
    );
  if (!list)
    return (
      <View style={styles.pad}>
        <Stack.Screen options={{ title: TITLE }} />
        <Loading />
      </View>
    );

  const nudge = ownerPhotoNudge(mineCount);
  const checking = list.mine.filter((m) => m.status === 'checking');
  const held = list.mine.filter((m) => m.status === 'held');
  const coverUrl = list.cover ?? list.images[0] ?? null;

  return (
    <ScrollView contentContainerStyle={styles.scroll} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}>
      <Stack.Screen options={{ title: TITLE }} />
      <View style={styles.inner}>
        <ThemedText type="small" themeColor="textSecondary">
          {photoCountLine(list.images.length, mineCount)}
        </ThemedText>

        {rightsWaiting ? (
          <View style={[styles.box, { backgroundColor: theme.backgroundElement }]}>
            <ThemedText type="smallBold">Confirm your photos</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {`You added ${rightsWaiting === 1 ? 'a photo' : `${rightsWaiting} photos`} before our terms said how they are shown. Please confirm you took ${rightsWaiting === 1 ? 'it' : 'them'} or have the right to share ${rightsWaiting === 1 ? 'it' : 'them'}, and that anyone recognisable agreed to be shown. They stay on your page meanwhile; you can remove any below.`}
            </ThemedText>
            <Button
              label="Confirm these photos"
              loading={rightsBusy}
              onPress={() => {
                setRightsBusy(true);
                void confirmPhotoRights(id).then((ok) => {
                  setRightsBusy(false);
                  if (ok) {
                    haptic.success();
                    setRightsWaiting(0);
                  } else Alert.alert('Could not confirm', 'Check your connection and try again.');
                });
              }}
            />
          </View>
        ) : null}

        {nudge ? (
          <View style={[styles.box, { backgroundColor: theme.backgroundElement }]}>
            <ThemedText type="smallBold">{nudge.title}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {nudge.body}
              {nudge.progress ? ` ${nudge.progress}` : ''}
            </ThemedText>
          </View>
        ) : null}

        <View style={styles.row}>
          <View style={styles.flex}>
            <Button label="Add from gallery" onPress={() => void add('gallery')} disabled={busy || room <= 0} loading={busy} />
          </View>
          {Platform.OS !== 'web' ? (
            <View style={styles.flex}>
              <Button label="Take a photo" variant="secondary" onPress={() => void add('camera')} disabled={busy || room <= 0} />
            </View>
          ) : null}
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {room <= 0 && !busy
            ? ownerPhotoMessage('too_many', undefined, 0)
            : `Up to ${list.maxBatch} at a time, ${list.maxMine} in all. Real photos of the ground, the nets and the lights work best. We remove the location details from each photo.`}
        </ThemedText>
        {/* The site owner, 16 Dec 2026 ("Publish"): the owner's confirmation, as the Terms say under For venue owners. */}
        <ThemedText type="small" themeColor="textSecondary">
          By adding photos you confirm you have the right to share them and let TapTurf show them (
          <ThemedText type="small" style={styles.termsLink} onPress={() => void WebBrowser.openBrowserAsync('https://www.tapturf.in/terms#owner-photos').catch(() => {})} accessibilityRole="link">
            Terms
          </ThemedText>
          ).
        </ThemedText>

        {uploads.length > 0 ? (
          <View style={[styles.box, { backgroundColor: theme.backgroundElement }]}>
            {uploads.map((u, i) => (
              <View key={`${u.name}-${i}`} style={styles.upRow}>
                {u.preview ? <Image source={u.preview} style={styles.upThumb} contentFit="cover" /> : <View style={[styles.upThumb, { backgroundColor: theme.border }]} />}
                <View style={styles.flex}>
                  <ThemedText type="small" numberOfLines={1}>
                    {u.name}
                  </ThemedText>
                  <ThemedText type="small" themeColor={u.state === 'failed' ? 'danger' : 'textSecondary'}>
                    {stateText(u)}
                  </ThemedText>
                </View>
                {u.state === 'preparing' || u.state === 'uploading' ? <ActivityIndicator /> : <ThemedText>{u.state === 'done' ? '✓' : u.state === 'failed' ? '✕' : '·'}</ThemedText>}
              </View>
            ))}
          </View>
        ) : null}
        {result?.good ? (
          <ThemedText type="small" style={{ color: theme.link, fontWeight: 700 }} accessibilityLiveRegion="polite">
            {result.good}
          </ThemedText>
        ) : null}
        {result?.bad ? (
          <ThemedText type="small" themeColor="danger" accessibilityLiveRegion="polite">
            {result.bad}
          </ThemedText>
        ) : null}

        <ThemedText style={styles.heading}>On your page</ThemedText>
        {list.images.length === 0 ? (
          <ThemedText type="small" themeColor="textSecondary">
            No photos yet. Add a few so players can see the ground before they call.
          </ThemedText>
        ) : (
          <View style={styles.grid}>
            {list.images.map((u) => {
              const src = shown(u);
              const mine = mineByUrl.has(u);
              return (
                <Pressable
                  key={u}
                  style={styles.tile}
                  accessibilityRole="button"
                  accessibilityLabel={`${u === coverUrl ? 'Cover photo' : 'Photo'}${mine ? ', added by you' : ''}`}
                  onPress={() => {
                    haptic.select();
                    setSheetMsg(null);
                    setOpen(u);
                  }}>
                  {src ? <Image source={src} style={styles.tileImg} contentFit="cover" transition={150} /> : <View style={[styles.tileImg, { backgroundColor: theme.border }]} />}
                  {u === coverUrl ? (
                    <View style={[styles.badge, { backgroundColor: theme.primary }]}>
                      <ThemedText style={styles.badgeText}>Cover</ThemedText>
                    </View>
                  ) : null}
                  {mine ? (
                    <View style={[styles.badge, styles.badgeRight]}>
                      <ThemedText style={styles.badgeText}>Yours</ThemedText>
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        )}

        {checking.length > 0 ? (
          <>
            <ThemedText style={styles.heading}>Being checked</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              TapTurf checks every photo before it goes on your page, usually within a few minutes. Pull down to see the latest.
            </ThemedText>
            <View style={styles.grid}>
              {checking.map((m) => (
                <Pressable key={m.id} style={styles.tile} onPress={() => remove(m)} accessibilityRole="button" accessibilityLabel="Photo being checked. Remove it">
                  {shown(m.url) ? <Image source={m.url} style={[styles.tileImg, styles.dim]} contentFit="cover" /> : <View style={[styles.tileImg, { backgroundColor: theme.border }]} />}
                  <View style={[styles.badge, { backgroundColor: '#8B8D98' }]}>
                    <ThemedText style={styles.badgeText}>Checking</ThemedText>
                  </View>
                </Pressable>
              ))}
            </View>
          </>
        ) : null}

        {held.length > 0 ? (
          <>
            <ThemedText style={styles.heading}>Kept off your page</ThemedText>
            {held.map((m) => (
              <View key={m.id} style={styles.heldRow}>
                {shown(m.url) ? <Image source={m.url} style={styles.upThumb} contentFit="cover" /> : <View style={[styles.upThumb, { backgroundColor: theme.border }]} />}
                <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
                  {m.note || 'This photo did not pass TapTurf’s check, so players don’t see it.'}
                </ThemedText>
                <Pressable onPress={() => remove(m)} accessibilityRole="button" hitSlop={8}>
                  <ThemedText type="small" themeColor="danger">
                    Remove
                  </ThemedText>
                </Pressable>
              </View>
            ))}
          </>
        ) : null}

        {list.flagged.length > 0 ? (
          <>
            <ThemedText style={styles.heading}>Hidden by TapTurf</ThemedText>
            {list.flagged.map((f) => (
              <View key={f.url} style={styles.heldRow}>
                {shown(f.url) ? <Image source={f.url} style={styles.upThumb} contentFit="cover" /> : <View style={[styles.upThumb, { backgroundColor: theme.border }]} />}
                <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
                  {f.note || 'Hidden from your page.'}
                </ThemedText>
              </View>
            ))}
          </>
        ) : null}
      </View>

      <Sheet title={isCover ? 'Your cover photo' : 'Photo'} open={!!openPhoto} onClose={() => setOpen(null)}>
        {openPhoto ? (
          <View style={styles.sheet}>
            {shown(openPhoto) ? <Image source={openPhoto} style={styles.big} contentFit="contain" /> : null}
            <ThemedText type="small" themeColor="textSecondary">
              {isCover ? 'Players see this one first, on cards and at the top of your page.' : selectedMine ? 'You added this photo.' : 'TapTurf added this photo from public listings.'}
            </ThemedText>
            {onPage && !isCover ? <Button label="Make it the cover" onPress={() => void cover()} loading={acting} disabled={acting} /> : null}
            {selectedMine ? <Button label="Remove from my page" variant="secondary" onPress={() => remove(selectedMine)} disabled={acting} /> : null}
            {!selectedMine ? (
              <ThemedText type="small" themeColor="textSecondary">
                {`To take down a photo you did not add, email info@tapturf.in.`}
              </ThemedText>
            ) : null}
            {sheetMsg ? (
              <ThemedText type="small" themeColor="danger" accessibilityLiveRegion="polite">
                {sheetMsg}
              </ThemedText>
            ) : null}
          </View>
        ) : null}
      </Sheet>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  termsLink: { textDecorationLine: 'underline' },
  pad: { flex: 1, padding: Spacing.four },
  scroll: { paddingBottom: Spacing.five },
  inner: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', padding: Spacing.four, gap: Spacing.three },
  box: { borderRadius: Radius.card, padding: Spacing.three, gap: Spacing.two },
  row: { flexDirection: 'row', gap: Spacing.two },
  flex: { flex: 1, minWidth: 0 },
  heading: { marginTop: Spacing.two, fontSize: 18, lineHeight: 24, fontWeight: 700 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  tile: { width: '31.5%', aspectRatio: 1, borderRadius: 12, overflow: 'hidden' },
  tileImg: { width: '100%', height: '100%' },
  dim: { opacity: 0.6 },
  badge: { position: 'absolute', left: 6, top: 6, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  badgeRight: { left: undefined, right: 6, backgroundColor: 'rgba(0,0,0,0.6)' },
  badgeText: { color: '#fff', fontSize: 11, lineHeight: 15, fontWeight: 700 },
  upRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  upThumb: { width: 48, height: 48, borderRadius: 8 },
  heldRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  sheet: { gap: Spacing.three },
  big: { width: '100%', aspectRatio: 4 / 3, borderRadius: 12 },
});
