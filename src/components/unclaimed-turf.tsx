import { router, Stack } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Sheet } from '@/components/filter-bar';
import { Icon } from '@/components/icons';
import { SportScene } from '@/components/sport-scene';
import { ThemedText } from '@/components/themed-text';
import { TurfWebLink } from '@/components/turf-web-link';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { cityLabel, directions, type TurfDetail } from '@/lib/turfs';

/**
 * A turf whose owner has not claimed its page (the site owner, 19 Dec 2026: "Do the safe version" of listing every
 * turf). Only public listing facts: its name, where it is, its sports and its place on the map, drawn with its sport
 * (src/components/sport-scene.tsx), never a photo: copies of Google photos are not ours to show (App Store Content
 * Rights), and an owner's photos only exist once a turf is claimed. Then the two ways out of an unclaimed listing:
 * claiming it, on the website as always (myTapturf's claim flow), and reporting it or asking for it to be taken off,
 * by email to the team, who check every one.
 */

const SITE = 'https://www.tapturf.in';
const TEAM = 'info@tapturf.in';

export const UNCLAIMED_COPY = {
  /**
   * The notice, the website's own words (tapturf-next/lib/turfPage/unclaimed.ts; the site owner, 20 Dec 2026: "across
   * turf pages which are not claimed, mention that the data here is used which was available on public. If the turf is
   * not claimed, we aren't responsible for things. If you want to report, report the turf").
   */
  noticeTitle: 'About this listing',
  noticeBody: "These details come from public sources, like Google Maps. The owner hasn't claimed this page yet, so TapTurf can't check them and isn't responsible for them. Confirm with the turf before you go.",
  claim: 'Claim this turf',
  claimNote: 'Own or run it? Claim it on tapturf.in to add photos, prices, hours and your number.',
  report: 'Report this turf',
  reportTitle: 'Report this turf',
  wrong: 'Something here is wrong',
  wrongBody: 'The name, the place or the sports are not right, or it has closed.',
  remove: 'I own it: take it off TapTurf',
  removeBody: 'Tell us it is yours and we take the listing off.',
  mailNote: 'Each opens an email to the TapTurf team with this turf filled in. We read every one.',
} as const;

export function claimUrl(id: string): string {
  return `${SITE}/my?claim=${encodeURIComponent(id)}&owner=1`;
}

export function reportMail(kind: 'wrong' | 'remove', t: { id: string; name: string; area?: string | null; city?: string | null }): string {
  const where = [t.area, cityLabel(t.city)].filter(Boolean).join(', ');
  const subject = kind === 'wrong' ? `Listing problem: ${t.name}` : `Remove listing: ${t.name}`;
  const body =
    kind === 'wrong'
      ? `Turf: ${t.name}${where ? ` (${where})` : ''}\nTapTurf id: ${t.id}\n\nWhat is wrong:\n`
      : `Turf: ${t.name}${where ? ` (${where})` : ''}\nTapTurf id: ${t.id}\n\nI own or run this turf and want its listing taken off TapTurf.\nMy name and role:\n`;
  return `mailto:${TEAM}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function UnclaimedTurf({ turf, id, name }: { turf: TurfDetail; id: string; name: string }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [reporting, setReporting] = useState(false);
  const sports = turf.sports ?? [];
  const where = [turf.area, cityLabel(turf.city)].filter(Boolean).join(', ');
  const hasPin = typeof turf.lat === 'number' && typeof turf.lng === 'number';

  const mail = (kind: 'wrong' | 'remove') => {
    setReporting(false);
    void Linking.openURL(reportMail(kind, { id, name, area: turf.area, city: turf.city })).catch(() => {});
  };

  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <Stack.Screen options={{ title: name, headerTransparent: false, headerStyle: { backgroundColor: theme.background }, headerTintColor: theme.link, headerShadowVisible: false }} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + Spacing.five }}>
        <View style={styles.hero} accessibilityLabel={`${sports[0] ?? 'Sports'} turf, drawn`}>
          <SportScene sport={sports[0] ?? null} />
        </View>
        <View style={styles.body}>
          <ThemedText type="subtitle">{name}</ThemedText>
          {where ? <ThemedText themeColor="textSecondary">{where}</ThemedText> : null}
          {turf.address ? (
            <ThemedText type="small" themeColor="textSecondary">
              {turf.address}
            </ThemedText>
          ) : null}

          {sports.length ? (
            <View style={styles.chips}>
              {sports.slice(0, 8).map((s) => (
                <View key={s} style={[styles.chip, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
                  <ThemedText type="small">{s}</ThemedText>
                </View>
              ))}
            </View>
          ) : null}

          {hasPin ? (
            <View style={styles.row}>
              <View style={styles.flex}>
                <Button
                  label="See on the map"
                  variant="secondary"
                  onPress={() => {
                    haptic.select();
                    router.push({ pathname: '/map', params: { lat: String(turf.lat), lng: String(turf.lng), k: turf.slug || id } });
                  }}
                />
              </View>
              <View style={styles.flex}>
                <Button label="Directions" variant="secondary" onPress={() => directions(turf)} />
              </View>
            </View>
          ) : null}

          <View style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]} accessibilityRole="summary">
            <View style={styles.noticeHead}>
              <Icon name="warning" size={18} color={theme.warning} />
              <ThemedText type="smallBold">{UNCLAIMED_COPY.noticeTitle}</ThemedText>
            </View>
            <ThemedText style={styles.noticeBody}>{UNCLAIMED_COPY.noticeBody}</ThemedText>
            <Button
              label={UNCLAIMED_COPY.report}
              variant="secondary"
              onPress={() => {
                haptic.select();
                setReporting(true);
              }}
            />
          </View>

          <View style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
            <ThemedText type="smallBold">{UNCLAIMED_COPY.claimNote}</ThemedText>
            <Button
              label={UNCLAIMED_COPY.claim}
              onPress={() => {
                haptic.tap();
                void WebBrowser.openBrowserAsync(claimUrl(id)).catch(() => {});
              }}
            />
          </View>

          <TurfWebLink url={`${SITE}/turf/${encodeURIComponent(turf.slug || id)}`} />
        </View>
      </ScrollView>

      <Sheet title={UNCLAIMED_COPY.reportTitle} open={reporting} onClose={() => setReporting(false)}>
        <View style={styles.sheetBody}>
          <ThemedText type="small" themeColor="textSecondary">
            {UNCLAIMED_COPY.mailNote}
          </ThemedText>
          <ThemedText type="smallBold">{UNCLAIMED_COPY.wrong}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {UNCLAIMED_COPY.wrongBody}
          </ThemedText>
          <Button label={UNCLAIMED_COPY.wrong} variant="secondary" onPress={() => mail('wrong')} />
          <ThemedText type="smallBold">{UNCLAIMED_COPY.remove}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {UNCLAIMED_COPY.removeBody}
          </ThemedText>
          <Button label={UNCLAIMED_COPY.remove} variant="secondary" onPress={() => mail('remove')} />
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { height: 220 },
  body: { padding: Spacing.three, gap: Spacing.three },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.pill, paddingHorizontal: 12, paddingVertical: 6 },
  row: { flexDirection: 'row', gap: Spacing.two },
  card: { borderWidth: 1, borderRadius: Radius.card, padding: Spacing.three, gap: Spacing.two },
  sheetBody: { gap: Spacing.two, paddingBottom: Spacing.three },
  noticeHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  noticeBody: { fontSize: 15, lineHeight: 21 },
});
