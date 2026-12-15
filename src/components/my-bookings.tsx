import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { Section } from '@/components/me-parts';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { cancelBooking, myBookings } from '@/lib/bookings';
import { ME_COPY, meLine, sortMine } from '@/shared/booking/requests';
import type { BookingStatus, MyBookingRequest } from '@/shared/booking/types';

/** The groups, in this order (the site owner, 15 Dec 2026: "Turf requests in me tab can be clubbed too, into expired, sent, etc"). */
const GROUPS: BookingStatus[] = ['waiting', 'confirmed', 'expired', 'declined', 'cancelled'];
/** Open at first: the ones that can still change. Finished ones start folded. */
const OPEN_FIRST: BookingStatus[] = ['waiting', 'confirmed'];

/** The Me tab's Turf requests (the website's MyBookingRequests), grouped by state: each request, its state, Cancel while it may be. Hidden when there are none. */
export function MyBookings({ reload }: { reload: number }) {
  const theme = useTheme();
  const [list, setList] = useState<MyBookingRequest[] | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [open, setOpen] = useState<Partial<Record<BookingStatus, boolean>>>({});

  const load = useCallback(async () => {
    const l = await myBookings();
    setList(l ? sortMine(l) : null);
  }, []);
  useEffect(() => {
    let live = true;
    void myBookings().then((l) => live && setList(l ? sortMine(l) : null));
    return () => {
      live = false;
    };
  }, [reload]);

  if (!list || !list.length) return null;

  const cancel = (r: MyBookingRequest) =>
    Alert.alert(ME_COPY.cancelRequest, ME_COPY.askCancel, [
      { text: ME_COPY.keep, style: 'cancel' },
      {
        text: ME_COPY.yesCancel,
        style: 'destructive',
        onPress: async () => {
          const o = await cancelBooking(r.id, r.status);
          setNote(o.done ? null : (o.error ?? o.note));
          if (o.done || o.reload) void load();
        },
      },
    ]);

  const renderCard = (r: MyBookingRequest) => {
    const tone = r.status === 'confirmed' ? theme.link : r.status === 'waiting' ? theme.warning : theme.textSecondary;
    return (
      <View key={r.id} style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
        <Pressable onPress={() => router.push({ pathname: '/turf/[id]', params: { id: r.turf_slug ?? r.turf_id } })} accessibilityRole="link" style={styles.top}>
          <View style={styles.flex}>
            <ThemedText type="smallBold" numberOfLines={1}>
              {r.turf_name ?? 'Turf'}
            </ThemedText>
            <ThemedText type="small">{r.when}</ThemedText>
          </View>
          <View style={[styles.pill, { borderColor: tone }]}>
            <ThemedText type="small" style={{ color: tone, fontWeight: '700' }}>
              {ME_COPY.pill[r.status]}
            </ThemedText>
          </View>
        </Pressable>
        <ThemedText type="small" themeColor="textSecondary">
          {meLine(r)}
        </ThemedText>
        {r.reason ? (
          <ThemedText type="small" themeColor="textSecondary">
            {ME_COPY.said(r.reason)}
          </ThemedText>
        ) : null}
        {r.can_cancel ? (
          <Pressable onPress={() => cancel(r)} accessibilityRole="button" hitSlop={6}>
            <ThemedText type="smallBold" style={{ color: theme.danger }}>
              {ME_COPY.cancelRequest}
            </ThemedText>
          </Pressable>
        ) : null}
      </View>
    );
  };

  return (
    <Section title={ME_COPY.heading} right={String(list.length)}>
      {note ? (
        <ThemedText type="small" style={{ color: theme.danger }}>
          {note}
        </ThemedText>
      ) : null}
      {GROUPS.map((g) => {
        const rows = list.filter((r) => r.status === g);
        if (!rows.length) return null;
        const isOpen = open[g] ?? OPEN_FIRST.includes(g);
        return (
          <View key={g} style={styles.group}>
            <Pressable
              onPress={() => setOpen((o) => ({ ...o, [g]: !isOpen }))}
              accessibilityRole="button"
              accessibilityState={{ expanded: isOpen }}
              accessibilityLabel={`${ME_COPY.pill[g]}, ${rows.length}`}
              style={styles.groupHead}>
              <ThemedText type="smallBold">{`${ME_COPY.pill[g]} · ${rows.length}`}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {isOpen ? 'Hide' : 'Show'}
              </ThemedText>
            </Pressable>
            {isOpen ? rows.map(renderCard) : null}
          </View>
        );
      })}
    </Section>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { borderWidth: 1, borderRadius: Radius.card, padding: Spacing.three, gap: Spacing.one },
  top: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  group: { gap: Spacing.two },
  groupHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 },
  pill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2 },
});
