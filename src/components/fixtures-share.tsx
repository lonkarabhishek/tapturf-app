import * as Sharing from 'expo-sharing';
import { LinearGradient } from 'expo-linear-gradient';
import { useRef, useState, type ComponentRef } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import { Brand, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { FIXTURES_COPY, fixturesImage, type FixturesInput, type FixturesPage } from '@/shared/tournament/fixturesImage';
import type { Resolved } from '@/shared/tournament/standings';

/**
 * Share fixtures (the site owner, 16 Dec 2026: "fixtures should be able to share on WhatsApp just like the webapp"):
 * the tournament's matches as a picture, exactly what the website's picture says (src/shared/tournament/fixturesImage.ts,
 * copied from it), drawn here as a view and handed to the phone's share sheet (WhatsApp, Instagram, save). Made on the
 * phone; nothing is uploaded. Several pictures when there are more than 12 matches, each shared on its own.
 */

const W = 360;
const H = 450;
const CREAM = '#F6F1E7';

/** The picture's height for what it lists: never shorter than 4:5, longer when the matches need it (nothing is cut). */
export function pictureHeight(page: FixturesPage): number {
  const rows = page.items.reduce((n, it) => n + (it.kind === 'heading' ? 18 : it.result ? 44 : 32), 0);
  return Math.max(H, Math.ceil(36 + 80 + rows + 34));
}

function Picture({ page }: { page: FixturesPage }) {
  return (
    <LinearGradient colors={['#2A3B30', Brand.pine, '#16211A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.pic, { height: pictureHeight(page) }]}>
      <View style={styles.picHead}>
        <View style={styles.flex}>
          <Text style={styles.eyebrow}>{page.eyebrow}</Text>
          <Text style={styles.title} numberOfLines={2}>
            {page.title}
          </Text>
          {page.detail ? (
            <Text style={styles.detail} numberOfLines={2}>
              {page.detail}
            </Text>
          ) : null}
        </View>
        {page.marker ? <Text style={styles.marker}>{page.marker}</Text> : null}
      </View>
      <View style={styles.items}>
        {page.items.map((it, i) =>
          it.kind === 'heading' ? (
            <Text key={`h${i}`} style={styles.heading}>
              {it.text.toUpperCase()}
            </Text>
          ) : (
            <View key={`m${i}`} style={styles.match}>
              <View style={styles.matchTop}>
                <Text style={styles.matchName}>{it.name}</Text>
                {it.when ? <Text style={styles.when}>{it.when}</Text> : null}
              </View>
              <Text style={styles.sides} numberOfLines={1}>
                {`${it.home} ${page.versus} ${it.away}`}
              </Text>
              {it.result ? (
                <Text style={styles.result} numberOfLines={1}>
                  {it.result}
                </Text>
              ) : null}
            </View>
          ),
        )}
      </View>
      <View style={styles.foot}>
        <Text style={styles.footText}>{page.footer}</Text>
        <Text style={styles.link}>{page.link}</Text>
      </View>
    </LinearGradient>
  );
}

export function FixturesShare({ t, fixtures, open, onClose }: { t: FixturesInput; fixtures: Resolved[]; open: boolean; onClose: () => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [at, setAt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const img = open ? fixturesImage(t, fixtures) : null;
  if (!open) return null;
  const pages = img?.pages ?? [];
  const page = pages[Math.min(at, pages.length - 1)];
  const share = async () => {
    if (busy || !page) return;
    setBusy(true);
    setNote('');
    try {
      const uri = await captureRef(ref, { format: 'png', quality: 1, width: 1080, height: Math.round((pictureHeight(page) * 1080) / W) });
      haptic.tap();
      await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: page.title });
    } catch {
      setNote(FIXTURES_COPY.failed);
    }
    setBusy(false);
  };
  return (
    <Modal transparent animationType="slide" visible onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { backgroundColor: theme.background, paddingBottom: insets.bottom + Spacing.three }]}>
        <ThemedText type="smallBold" style={styles.sheetTitle}>
          {FIXTURES_COPY.title}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
          {FIXTURES_COPY.subtitle}
        </ThemedText>
        {page ? (
          <>
            <ScrollView style={styles.boxScroll} contentContainerStyle={styles.box}>
              <View ref={ref} collapsable={false} accessible accessibilityLabel={page.alt}>
                <Picture page={page} />
              </View>
            </ScrollView>
            {pages.length > 1 ? (
              <View style={styles.pager}>
                <Button label={FIXTURES_COPY.previous} variant="secondary" disabled={at === 0} onPress={() => setAt((n) => Math.max(0, n - 1))} />
                <Button label={FIXTURES_COPY.next} variant="secondary" disabled={at >= pages.length - 1} onPress={() => setAt((n) => Math.min(pages.length - 1, n + 1))} />
              </View>
            ) : null}
            <Button label={busy ? 'Making the picture...' : `${FIXTURES_COPY.share}${page.marker ? ` picture ${page.marker}` : ''}`} onPress={() => void share()} loading={busy} />
          </>
        ) : (
          <ThemedText type="small">{FIXTURES_COPY.failed}</ThemedText>
        )}
        {note ? <ThemedText style={{ color: theme.danger }}>{note}</ThemedText> : null}
        <Button label="Close" variant="secondary" onPress={onClose} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: Spacing.three, gap: Spacing.two },
  sheetTitle: { fontSize: 17, textAlign: 'center' },
  center: { textAlign: 'center' },
  box: { alignItems: 'center' },
  boxScroll: { maxHeight: 470, flexGrow: 0 },
  pager: { flexDirection: 'row', gap: Spacing.two },
  flex: { flex: 1 },
  pic: { width: W, padding: 18, borderRadius: 16, overflow: 'hidden', justifyContent: 'space-between' },
  picHead: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  eyebrow: { color: Brand.lilac, fontSize: 9, fontWeight: '900', letterSpacing: 1.4 },
  title: { color: CREAM, fontSize: 20, lineHeight: 24, fontWeight: '900', marginTop: 2 },
  detail: { color: 'rgba(246,241,231,0.72)', fontSize: 9.5, lineHeight: 13, marginTop: 2 },
  marker: { color: 'rgba(246,241,231,0.72)', fontSize: 9, fontWeight: '700' },
  items: { flex: 1, marginTop: 10, gap: 4 },
  heading: { color: Brand.lilac, fontSize: 8.5, fontWeight: '900', letterSpacing: 1.2, marginTop: 4 },
  match: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(246,241,231,0.18)', paddingTop: 4 },
  matchTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
  matchName: { color: 'rgba(246,241,231,0.7)', fontSize: 8.5, fontWeight: '700' },
  when: { color: 'rgba(246,241,231,0.7)', fontSize: 8.5 },
  sides: { color: CREAM, fontSize: 11.5, fontWeight: '800' },
  result: { color: Brand.lilac, fontSize: 9, fontWeight: '700' },
  foot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  footText: { color: 'rgba(246,241,231,0.72)', fontSize: 9, fontWeight: '700' },
  link: { color: CREAM, fontSize: 9, fontWeight: '800' },
});
