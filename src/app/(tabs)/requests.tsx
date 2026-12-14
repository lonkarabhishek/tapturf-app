import { useFocusEffect } from 'expo-router';
import { BallSwitch } from '@/components/ball-switch';
import { useCallback, useState } from 'react';
import { Alert, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';

import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { answerBooking, bookingError, fetchBookings, setBookingRequestsOn, useMode, type BookingAnswer, type BookingRequest, type Bookings, type Venue } from '@/lib/owner';

/**
 * Manage mode's Requests: the booking requests players sent through TapTurf
 * (the website's pilot, 20261106_booking_requests.sql), for each turf this
 * account is the approved owner or manager of. Confirm marks those hours
 * booked in Free slots; Decline and Cancel tell the player. These are the
 * only enquiries TapTurf records: Call and WhatsApp taps stay counts on
 * Home, since TapTurf can't see the call or the chat. The admin's look at
 * other owners' turfs cannot answer here (the database refuses it).
 */

type Row = { v: Venue; b: Bookings | null; error: string | null };

function ask(title: string, body: string, yes: string, destructive = false): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(globalThis.confirm?.(`${title}\n\n${body}`) ?? false);
  return new Promise((done) =>
    Alert.alert(title, body, [
      { text: 'Not now', style: 'cancel', onPress: () => done(false) },
      { text: yes, style: destructive ? 'destructive' : 'default', onPress: () => done(true) },
    ]),
  );
}

export default function RequestsScreen() {
  const { owner } = useMode();
  const own = (owner?.venues ?? []).filter((v) => v.status === 'active');
  const key = own.map((v) => v.id).join(',');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const list = (owner?.venues ?? []).filter((v) => v.status === 'active');
    const got = await Promise.all(list.map(async (v) => ({ v, r: await fetchBookings(v.id) })));
    setRows(got.map(({ v, r }) => ('ok' in r ? { v, b: r, error: null } : { v, b: null, error: r.error })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useFocusEffect(
    useCallback(() => {
      const t = setTimeout(() => void load(), 0);
      return () => clearTimeout(t);
    }, [load]),
  );

  const put = (id: string, b: Bookings | { error: string }) => {
    if ('ok' in b) setRows((rs) => rs?.map((r) => (r.v.id === id ? { ...r, b, error: null } : r)) ?? rs);
    else Alert.alert('Not done', bookingError(b.error));
  };

  const waiting = rows?.reduce((n, r) => n + (r.b?.waiting.length ?? 0), 0) ?? 0;

  return (
    <Screen
      title="Requests"
      subtitle={rows ? (waiting ? `${waiting} waiting for your answer` : 'Booking requests sent through TapTurf') : undefined}
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        try {
          await load();
        } finally {
          setRefreshing(false);
        }
      }}>
      {!own.length ? (
        <Notice
          title="No turf of your own to answer for"
          body={owner?.admin ? 'Requests are answered by each turf’s approved owner. As TapTurf team you can open their turfs on Home.' : 'Once TapTurf approves your claim, requests for your turf show here.'}
        />
      ) : null}
      {own.length && !rows ? <Loading /> : null}
      {rows?.map((r) => (
        <TurfRequests key={r.v.id} row={r} many={rows.length > 1} onChange={(b) => put(r.v.id, b)} />
      ))}
      {rows?.length ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
          Calls and WhatsApp messages go straight to your phone. TapTurf can only show requests players send here.
        </ThemedText>
      ) : null}
    </Screen>
  );
}

function TurfRequests({ row, many, onChange }: { row: Row; many: boolean; onChange: (b: Bookings | { error: string }) => void }) {
  const theme = useTheme();
  const [busy, setBusy] = useState<string | null>(null);
  const { v, b, error } = row;

  const act = async (r: BookingRequest, action: BookingAnswer) => {
    // One answer at a time: a second tap while one is sending does nothing.
    if (busy) return;
    const words =
      action === 'confirm'
        ? { t: 'Confirm this booking?', body: `${r.when}${r.name ? ` for ${r.name}` : ''}. Those hours will show as booked.`, yes: 'Confirm' }
        : action === 'decline'
          ? { t: 'Decline this request?', body: 'The player is told it could not be booked.', yes: 'Decline' }
          : { t: 'Cancel this booking?', body: 'The player is told, and the hours are freed.', yes: 'Cancel booking' };
    if (!(await ask(words.t, words.body, words.yes, action !== 'confirm'))) return;
    setBusy(r.id);
    const res = await answerBooking(r.id, action);
    setBusy(null);
    if ('ok' in res) {
      if (action === 'confirm') haptic.success();
      else haptic.warning();
    } else haptic.error();
    onChange(res);
  };

  return (
    <View style={styles.block}>
      {many || error ? (
        <ThemedText style={styles.turf} numberOfLines={1}>
          {v.name}
        </ThemedText>
      ) : null}
      {error ? (
        <ThemedText type="small" themeColor="textSecondary">
          {error === 'missing' ? 'Booking requests are not switched on for TapTurf yet.' : bookingError(error)}
        </ThemedText>
      ) : null}
      {b ? (
        <>
          <View style={[styles.toggle, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
            <View style={styles.flex}>
              <ThemedText type="smallBold">Take booking requests</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {b.on ? (b.open ? 'Players can ask for your free slots.' : 'On, but players see no free slots until you update Free slots.') : 'Off: players call or WhatsApp you instead.'}
              </ThemedText>
            </View>
            <BallSwitch
              value={b.on}
              onChange={async (on) => {
                setBusy('toggle');
                onChange(await setBookingRequestsOn(v.id, on));
                setBusy(null);
              }}
              disabled={busy === 'toggle'}
              accessibilityLabel="Take booking requests"
            />
          </View>
          <ThemedText style={styles.h3}>{`Waiting${b.waiting.length ? ` · ${b.waiting.length}` : ''}`}</ThemedText>
          {!b.waiting.length ? (
            <ThemedText type="small" themeColor="textSecondary">
              Nothing waiting.
            </ThemedText>
          ) : null}
          {b.waiting.map((r) => (
            <Card key={r.id} r={r} busy={busy === r.id}>
              <Btn label={busy === r.id ? 'Sending…' : 'Confirm'} primary disabled={!!busy} onPress={() => void act(r, 'confirm')} />
              <Btn label="Decline" disabled={!!busy} onPress={() => void act(r, 'decline')} />
            </Card>
          ))}
          {b.confirmed.length ? <ThemedText style={styles.h3}>{`Confirmed · ${b.confirmed.length}`}</ThemedText> : null}
          {b.confirmed.map((r) => (
            <Card key={r.id} r={r} busy={busy === r.id} confirmed>
              <Btn label={busy === r.id ? 'Sending…' : 'Cancel booking'} danger disabled={!!busy} onPress={() => void act(r, 'cancel')} />
            </Card>
          ))}
        </>
      ) : null}
    </View>
  );
}

function Card({ r, busy, confirmed, children }: { r: BookingRequest; busy: boolean; confirmed?: boolean; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: confirmed ? theme.primary : theme.border }, busy && { opacity: 0.5 }]}>
      <ThemedText style={styles.when}>{r.when}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {[r.name, r.hours === 1 ? '1 hour' : `${r.hours} hours`].filter(Boolean).join(' · ')}
      </ThemedText>
      {r.note ? <ThemedText type="small">{`“${r.note}”`}</ThemedText> : null}
      <View style={styles.btns}>
        {children}
        {r.phone ? <Btn label="Call" onPress={() => void Linking.openURL(`tel:${r.phone}`).catch(() => {})} /> : null}
      </View>
    </View>
  );
}

function Btn({ label, onPress, primary, danger, disabled }: { label: string; onPress: () => void; primary?: boolean; danger?: boolean; disabled?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [styles.btn, primary ? { backgroundColor: theme.primary } : { borderColor: danger ? theme.danger : theme.border, borderWidth: 1 }, pressed && { opacity: 0.75 }]}>
      <ThemedText type="smallBold" style={{ color: primary ? '#fff' : danger ? theme.danger : theme.text }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  block: { gap: Spacing.two },
  turf: { fontSize: 18, fontWeight: '800', marginTop: Spacing.two },
  h3: { fontSize: 15, fontWeight: '800', marginTop: Spacing.two },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: 1, borderRadius: 16, padding: Spacing.three },
  card: { borderWidth: 1, borderRadius: 18, padding: Spacing.three, gap: 4 },
  when: { fontSize: 17, fontWeight: '800' },
  btns: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, marginTop: Spacing.two },
  btn: { borderRadius: Radius.pill, paddingHorizontal: 18, minHeight: 44, justifyContent: 'center' },
});
