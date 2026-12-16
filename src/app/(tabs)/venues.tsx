import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSession } from '@/lib/auth';
import { completeness, fetchDashboard, refreshOwner, setVenue, sum, useMode, type Dashboard, type Venue } from '@/lib/owner';
import { Icon } from '@/components/icons';
import { ownerPhoto, ownerPhotos } from '@/lib/turfPhotos';

/**
 * Manage mode's Turfs: every turf this account may manage (its approved
 * claims; for the admin, every claimed turf), and claims still waiting for
 * TapTurf. Each card: photo, place, the access it has, how complete the
 * public page is, and the last 7 days. Manage opens it on Home.
 */

const place = (v: { area: string | null; city: string | null }) => [v.area, v.city ? v.city[0].toUpperCase() + v.city.slice(1) : null].filter(Boolean).join(', ');

export default function VenuesScreen() {
  const theme = useTheme();
  const session = useSession();
  const { owner, venue } = useMode();
  const venues = owner?.venues ?? [];
  const key = venues.map((v) => v.id).join(',');
  const [dash, setDash] = useState<Record<string, Dashboard | null>>({});
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const list = owner?.venues ?? [];
    const got = await Promise.all(list.map(async (v) => [v.id, await fetchDashboard(v.id, 7).catch(() => ({ error: 'failed' }))] as const));
    setDash(Object.fromEntries(got.map(([id, d]) => [id, 'error' in d ? null : d])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useFocusEffect(
    useCallback(() => {
      const t = setTimeout(() => void load(), 0);
      return () => clearTimeout(t);
    }, [load]),
  );

  return (
    <Screen
      title="Your turfs"
      subtitle={owner?.admin ? `All claimed turfs: ${venues.length}` : undefined}
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        try {
          if (session?.user?.id) await refreshOwner(session.user.id);
          await load();
        } finally {
          setRefreshing(false);
        }
      }}>
      {venues.map((v) => (
        <VenueCard
          key={v.id}
          v={v}
          d={dash[v.id]}
          current={v.id === venue?.id}
          onManage={() => {
            setVenue(v.id);
            router.navigate('/');
          }}
        />
      ))}
      {owner?.pending.length ? (
        <>
          <ThemedText style={styles.h2}>Waiting for TapTurf</ThemedText>
          {owner.pending.map((v) => (
            <View key={v.id} style={[styles.pending, { borderColor: theme.border }]}>
              <ThemedText type="smallBold">{v.name}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {`${place(v)} · TapTurf checks every claim before it can be managed. You get an alert when it is approved.`}
              </ThemedText>
            </View>
          ))}
        </>
      ) : null}
      {!venues.length && !owner?.pending.length ? <Notice title="No turfs yet" /> : null}
      <Pressable onPress={() => void WebBrowser.openBrowserAsync('https://www.tapturf.in/my').catch(() => {})} accessibilityRole="link" hitSlop={8} style={styles.claim}>
        <ThemedText type="smallBold" style={{ color: theme.link }}>
          Claim another turf on tapturf.in ↗
        </ThemedText>
      </Pressable>
    </Screen>
  );
}

function VenueCard({ v, d, current, onManage }: { v: Venue; d: Dashboard | null | undefined; current: boolean; onManage: () => void }) {
  const theme = useTheme();
  const c = d ? completeness(d.turf) : null;
  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: current ? theme.primary : theme.border }]}>
      {ownerPhoto(v.cover) ? (
        <Image source={{ uri: ownerPhoto(v.cover)! }} style={styles.photo} contentFit="cover" />
      ) : (
        <View style={[styles.photo, styles.noPhoto, { backgroundColor: theme.backgroundSelected }]}>
          <Icon name="venue" size={26} color={theme.textSecondary} />
        </View>
      )}
      <View style={styles.body}>
        <View style={styles.row}>
          <ThemedText style={styles.name} numberOfLines={1}>
            {v.name}
          </ThemedText>
          <View style={[styles.badge, { backgroundColor: v.status === 'admin' ? theme.backgroundSelected : theme.primary }]}>
            <ThemedText style={[styles.badgeText, { color: v.status === 'admin' ? theme.text : '#fff' }]}>{v.status === 'admin' ? 'TapTurf team' : 'Owner'}</ThemedText>
          </View>
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {place(v)}
        </ThemedText>
        {c ? (
          <>
            <View style={[styles.track, { backgroundColor: theme.backgroundSelected }]}>
              <View style={[styles.fill, { width: `${(c.done / c.of) * 100}%`, backgroundColor: c.done === c.of ? theme.primary : '#E0A23B' }]} />
            </View>
            <ThemedText type="small" themeColor="textSecondary">
              {c.done === c.of ? 'Page complete' : `Page ${Math.round((c.done / c.of) * 100)}% complete · add ${c.missing.slice(0, 2).join(', ')}`}
            </ThemedText>
          </>
        ) : null}
        {d ? (
          <ThemedText type="small">{`Last 7 days: ${sum(d.series, 'views')} views · ${sum(d.series, 'calls')} call taps · ${sum(d.series, 'whatsapp')} WhatsApp taps`}</ThemedText>
        ) : d === null ? (
          <ThemedText type="small" themeColor="textSecondary">
            Numbers could not be read. Pull down to try again.
          </ThemedText>
        ) : null}
        <View style={styles.row}>
          <Pressable onPress={onManage} accessibilityRole="button" style={[styles.btn, { backgroundColor: theme.primary }]}>
            <ThemedText type="smallBold" style={styles.white}>
              Manage
            </ThemedText>
          </Pressable>
          {v.status !== 'pending' ? (
            <Pressable onPress={() => router.push({ pathname: '/edit-turf/[id]', params: { id: v.id } })} accessibilityRole="button" style={[styles.btn, { borderColor: theme.border, borderWidth: 1 }]}>
              <ThemedText type="smallBold">Edit</ThemedText>
            </Pressable>
          ) : null}
          <Pressable onPress={() => router.push({ pathname: '/turf/[id]', params: { id: v.id } })} accessibilityRole="button" style={[styles.btn, { borderColor: theme.border, borderWidth: 1 }]}>
            <ThemedText type="smallBold">See page</ThemedText>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  h2: { fontSize: 20, fontWeight: '800', marginTop: Spacing.two },
  card: { borderWidth: 1, borderRadius: 20, overflow: 'hidden' },
  photo: { width: '100%', height: 120 },
  noPhoto: { alignItems: 'center', justifyContent: 'center' },
  big: { fontSize: 32, lineHeight: 40 },
  body: { padding: Spacing.three, gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  name: { flex: 1, fontSize: 18, fontWeight: '800' },
  badge: { borderRadius: Radius.pill, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  track: { height: 6, borderRadius: 3, overflow: 'hidden', marginTop: 4 },
  fill: { height: 6, borderRadius: 3 },
  btn: { borderRadius: Radius.pill, paddingHorizontal: 18, minHeight: 40, justifyContent: 'center', marginTop: Spacing.one },
  white: { color: '#fff' },
  pending: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 16, padding: Spacing.three, gap: 4 },
  claim: { alignSelf: 'center', paddingVertical: Spacing.two },
});
