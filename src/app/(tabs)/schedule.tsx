import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';

import { useColorScheme } from '@/hooks/use-color-scheme';

import { Button } from '@/components/button';
import { FilterBar, FilterChip, Sheet } from '@/components/filter-bar';
import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { api } from '@/lib/api';
import { pushWanted, turnPushOn } from '@/lib/push';
import { answerBooking, bookingError, confirmSlots, fetchBookings, fetchDashboard, fetchSlots, setSlots, useMode, type BookingRequest, type Bookings } from '@/lib/owner';
import { fail, queueOf, settle, shown, takeBatch, tap, tapMany, unsaved, type Queue } from '@/shared/availability/queue';
import {
  UNDO_MS,
  clientNow,
  hasUsableHours,
  keyTime,
  ownerDefault,
  ownerStatus,
  slotDays,
  slotKey,
  wholeDay,
  type OwnerSlots,
  type Slot,
  type SlotChange,
  type SlotKey,
  type SlotStatus,
} from '@/shared/availability/slots';

/**
 * Manage mode's Calendar: the hours of one turf, 7 days ahead, from its opening hours (the website's Free slots,
 * shared/availability copied from it). Each hour is one of:
 *   booked through TapTurf: a booking request the owner confirmed (the player's name and number, shown by the database
 *     to the turf's people only, until the hours end);
 *   booked: marked by the owner (a phone or walk-in booking; the database keeps no name for these);
 *   asked: a request waiting for an answer (still free until confirmed, on Requests);
 *   free.
 * A tap marks an hour Booked or Free and saves at once (owner_set_slots, one batch at a time, as on the website; a
 * failed save puts the taps back). Players see the free hours on the turf page for 24 hours after the last tap or
 * All correct. Nothing here is a payment or a booking TapTurf takes: the player pays at the turf.
 */

type SaveError = 'network' | 'forbidden' | 'not_claimed' | 'other';
type Data = { slots: OwnerSlots; bookings: Bookings | null; hasNumber: boolean };
type Load = { error: string } | Data;

const HOUR = 3_600_000;
/** Every hour a request covers, by slot key. */
function hoursOf(list: BookingRequest[]): Map<SlotKey, BookingRequest> {
  const m = new Map<SlotKey, BookingRequest>();
  for (const r of list) {
    const t = keyTime(r.at);
    if (!Number.isFinite(t)) continue;
    for (let i = 0; i < Math.max(1, r.hours); i++) m.set(slotKey(t + i * HOUR), r);
  }
  return m;
}

const errorText = (e: string) =>
  e === 'forbidden'
    ? 'Only someone with their own approved claim on this turf can keep its calendar.'
    : e === 'not_claimed'
      ? 'This turf is not live on TapTurf yet.'
      : e === 'missing'
        ? 'The calendar is not switched on for TapTurf yet.'
        : 'Could not reach TapTurf. Check your connection and pull down to try again.';

const saveText = (e: SaveError) =>
  e === 'network'
    ? 'Not saved. Check your connection and tap again.'
    : e === 'forbidden'
      ? 'Couldn’t save. Sign in again.'
      : e === 'not_claimed'
        ? 'Couldn’t save: this turf isn’t claimed any more.'
        : 'Couldn’t save. Try again.';

export default function CalendarScreen() {
  const { owner, venue } = useMode();
  const own = useMemo(() => (owner?.venues ?? []).filter((v) => v.status === 'active'), [owner]);
  const [picked, setPicked] = useState<string | null>(null);
  const turf = own.find((v) => v.id === picked) ?? own.find((v) => v.id === venue?.id) ?? own[0] ?? null;
  const [data, setData] = useState<{ id: string; got: Load } | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (id: string) => {
    const [slots, bookings, dash] = await Promise.all([fetchSlots(id), fetchBookings(id), fetchDashboard(id, 7).catch(() => null)]);
    const t = dash && !('error' in dash) ? dash.turf : null;
    const hasNumber = t ? !!(t.whatsapp_phone || t.owner_phone || t.contact_phone || t.landline_phone) : true;
    setData({ id, got: 'error' in slots ? { error: slots.error } : { slots, bookings: 'ok' in bookings ? bookings : null, hasNumber } });
  }, []);

  const turfId = turf?.id ?? null;
  useFocusEffect(
    useCallback(() => {
      if (!turfId) return;
      const t = setTimeout(() => void load(turfId), 0);
      return () => clearTimeout(t);
    }, [load, turfId]),
  );

  const got = data && data.id === turfId ? data.got : null;
  return (
    <Screen
      title="Calendar"
      subtitle={turf ? turf.name : undefined}
      refreshing={refreshing}
      onRefresh={
        turfId
          ? async () => {
              setRefreshing(true);
              try {
                await load(turfId);
              } finally {
                setRefreshing(false);
              }
            }
          : undefined
      }>
      {!turf ? (
        <Notice title="No turf of your own yet" body={owner?.admin ? 'Each turf’s calendar is kept by its approved owner or manager.' : 'Once TapTurf approves your claim, your turf’s calendar shows here.'} />
      ) : (
        <>
          {own.length > 1 ? (
            <FilterBar>
              {own.map((v) => (
                <FilterChip key={v.id} label={v.name} on={v.id === turf.id} onPress={() => setPicked(v.id)} />
              ))}
            </FilterBar>
          ) : null}
          <MorningNudge />
          {!got ? (
            <Loading />
          ) : 'error' in got ? (
            <Notice title="Can't show the calendar" body={errorText(got.error)} onRetry={() => void load(turf.id)} />
          ) : (
            <Days key={`${turf.id}`} turfId={turf.id} data={got} onReload={() => load(turf.id)} />
          )}
        </>
      )}
    </Screen>
  );
}

/**
 * The morning reminder to mark free hours reaches a phone only with notifications on (20270201_slot_push.sql): on a
 * phone where they are off, one card says so, once the website has the reminder and this owner's switch is on.
 */
function MorningNudge() {
  const [show, setShow] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let live = true;
    void (async () => {
      if (await pushWanted()) return;
      const r = await api<{ ready?: unknown; owner?: unknown; on?: unknown }>('/api/account/slot-push', { auth: true });
      if (live && r.ok && r.body.ready === true && r.body.owner === true && r.body.on === true) setShow(true);
    })();
    return () => {
      live = false;
    };
  }, []);
  if (!show) return null;
  return (
    <Notice
      title="A reminder each morning"
      body={note ?? "Turn on notifications and TapTurf reminds you at 9 AM on days your free hours aren't marked yet."}
      actionLabel="Turn on notifications"
      onRetry={() =>
        void turnPushOn().then((r) => {
          if (r === 'on') setShow(false);
          else setNote(r === 'denied' ? 'Notifications are off for TapTurf in your phone’s settings. Turn them on there.' : 'Could not turn them on just now. Try again in Settings.');
        })
      }
    />
  );
}

function Days({ turfId, data, onReload }: { turfId: string; data: Data; onReload: () => Promise<void> }) {
  const theme = useTheme();
  // Booked hours stay clearly darker than free ones in dark mode too.
  const dark = useColorScheme() === 'dark';
  const [view, setView] = useState<OwnerSlots>(data.slots);
  const [q, setQ] = useState<Queue>(() => queueOf(data.slots.booked));
  const qRef = useRef(q);
  const sending = useRef(false);
  const [now, setNow] = useState(() => clientNow(data.slots.now, Date.now()));
  const [dayIndex, setDayIndex] = useState<number | null>(null);
  const [saveErr, setSaveErr] = useState<SaveError | null>(null);
  const [flash, setFlash] = useState(false);
  const [confirm, setConfirm] = useState<'idle' | 'busy' | 'done'>('idle');
  const [undo, setUndo] = useState<{ date: string; status: SlotStatus; changes: SlotChange[] } | null>(null);
  const [open, setOpen] = useState<BookingRequest | null>(null);
  const [busy, setBusy] = useState(false);

  // A new read from the screen (focus, pull): take it unless taps are waiting.
  useEffect(() => {
    const t = setTimeout(() => {
      if (sending.current || qRef.current.pending.size) return;
      setView(data.slots);
      const next = queueOf(data.slots.booked);
      qRef.current = next;
      setQ(next);
      setNow(clientNow(data.slots.now, Date.now()));
    }, 0);
    return () => clearTimeout(t);
  }, [data]);

  // Hours drop off as they start.
  useEffect(() => {
    const t = setInterval(() => setNow((n) => Math.max(n + 30_000, Date.now())), 30_000);
    return () => clearInterval(t);
  }, []);

  // Undo goes away after a while.
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(t);
  }, [undo]);

  const commit = (next: Queue) => {
    qRef.current = next;
    setQ(next);
  };

  const flush = async () => {
    if (sending.current) return;
    sending.current = true;
    try {
      for (;;) {
        const taken = takeBatch(qRef.current);
        if (!taken) break;
        commit(taken.q);
        let r: OwnerSlots | { error: string };
        try {
          r = await setSlots(turfId, taken.batch);
        } catch {
          r = { error: 'network' };
        }
        if ('error' in r) {
          commit(fail(qRef.current));
          setUndo(null);
          setFlash(false);
          setSaveErr(r.error === 'network' || r.error === 'forbidden' || r.error === 'not_claimed' ? r.error : 'other');
          haptic.error();
          break;
        }
        commit(settle(qRef.current, r.booked));
        setView(r);
        setFlash(true);
        setTimeout(() => setFlash(false), 2000);
      }
    } finally {
      sending.current = false;
    }
  };

  const booked = shown(q);
  const days = slotDays(view.hours, now);
  const day = days[Math.min(dayIndex ?? ownerDefault(days), days.length - 1)] ?? null;
  const confirmed = hoursOf(data.bookings?.confirmed ?? []);
  const waiting = hoursOf(data.bookings?.waiting ?? []);
  const status = ownerStatus(view.updated_at, now, data.hasNumber);
  const pendingAny = q.pending.size > 0 || !!q.inflight;

  const onTap = (s: Slot) => {
    const req = confirmed.get(s.key);
    if (req && booked.has(s.key)) {
      haptic.select();
      setOpen(req);
      return;
    }
    setSaveErr(null);
    setConfirm('idle');
    haptic.tap();
    commit(tap(qRef.current, s.key));
    void flush();
  };

  const whole = day ? wholeDay(day, booked) : null;
  const onWhole = () => {
    if (!whole || !day) return;
    setSaveErr(null);
    haptic.bump();
    commit(tapMany(qRef.current, whole.changes));
    setUndo({ date: day.date, status: whole.status, changes: whole.undo });
    void flush();
  };

  const onConfirm = async () => {
    if (pendingAny) return;
    setConfirm('busy');
    setSaveErr(null);
    const r = await confirmSlots(turfId);
    if ('error' in r) {
      setConfirm('idle');
      setSaveErr(r.error === 'network' || r.error === 'forbidden' || r.error === 'not_claimed' ? r.error : 'other');
      haptic.error();
      return;
    }
    if (!qRef.current.pending.size && !qRef.current.inflight) commit(settle(qRef.current, r.booked));
    setView(r);
    setConfirm('done');
    haptic.success();
    setTimeout(() => setConfirm('idle'), 2000);
  };

  const cancelBooking = async (r: BookingRequest) => {
    const go = async () => {
      setBusy(true);
      const res = await answerBooking(r.id, 'cancel');
      setBusy(false);
      if ('ok' in res) {
        haptic.warning();
        setOpen(null);
        await onReload();
      } else {
        haptic.error();
        Alert.alert('Not done', bookingError(res.error));
      }
    };
    if (Platform.OS === 'web') {
      if (globalThis.confirm?.('Cancel this booking? The player is told, and the hours are freed.')) void go();
    } else
      Alert.alert('Cancel this booking?', 'The player is told, and the hours are freed.', [
        { text: 'Keep it', style: 'cancel' },
        { text: 'Cancel booking', style: 'destructive', onPress: () => void go() },
      ]);
  };

  if (!hasUsableHours(view.hours))
    return (
      <View style={styles.gap}>
        <Notice title="Add your opening hours first" body="The calendar shows one row for each hour your turf is open. Set your hours on Edit your page." />
        <Button label="Edit your page" onPress={() => router.push({ pathname: '/edit-turf/[id]', params: { id: turfId } })} />
      </View>
    );

  const counts = (d: typeof day) => {
    if (!d) return { b: 0, f: 0, a: 0 };
    let b = 0;
    let a = 0;
    for (const s of d.slots) {
      if (booked.has(s.key)) b++;
      else if (waiting.has(s.key)) a++;
    }
    return { b, f: d.slots.length - b, a };
  };
  const c = counts(day);

  return (
    <View style={styles.gap}>
      <View style={[styles.status, { backgroundColor: theme.backgroundElement }]}>
        <View style={styles.flex}>
          <ThemedText type="small" style={status.kind === 'live' ? { color: theme.link, fontWeight: 700 } : status.kind === 'ending' || status.kind === 'hidden' ? styles.warn : undefined}>
            {status.line}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {flash ? '✓ Saved' : pendingAny ? 'Saving…' : 'Tap an hour when it gets booked. Tap again to free it.'}
          </ThemedText>
        </View>
        <Pressable
          onPress={() => void onConfirm()}
          disabled={pendingAny || confirm === 'busy'}
          accessibilityRole="button"
          style={({ pressed }) => [styles.allOk, { borderColor: theme.primary }, (pressed || pendingAny) && { opacity: 0.6 }]}>
          {confirm === 'busy' ? <ActivityIndicator /> : <ThemedText style={[styles.allOkText, { color: theme.link }]}>{confirm === 'done' ? '✓ Done' : status.button}</ThemedText>}
        </Pressable>
      </View>
      {saveErr ? (
        <ThemedText type="small" themeColor="danger" accessibilityLiveRegion="polite">
          {saveText(saveErr)}
        </ThemedText>
      ) : null}

      <FilterBar>
        {days.map((d, i) => {
          const n = d.slots.filter((s) => booked.has(s.key)).length;
          return <FilterChip key={d.date + (d.night ? 'n' : '')} label={n ? `${d.chip} · ${n}` : d.chip} on={d === day} onPress={() => setDayIndex(i)} accessibilityLabel={`${d.heading}, ${n} booked`} />;
        })}
      </FilterBar>

      {day ? (
        <>
          <View style={styles.dayHead}>
            <View style={styles.flex}>
              <ThemedText style={styles.dayTitle}>{day.heading}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {day.state === 'closed' ? 'Closed' : day.state === 'unknown' ? 'No hours for this day' : `${day.open} · ${c.b} booked · ${c.f} free${c.a ? ` · ${c.a} asked` : ''}`}
              </ThemedText>
            </View>
          </View>
          {undo && undo.date === day.date ? (
            <View style={styles.row}>
              <ThemedText type="small" style={[styles.flex, { color: theme.link }]}>
                Whole day marked {undo.status}.
              </ThemedText>
              <Pressable
                onPress={() => {
                  commit(tapMany(qRef.current, undo.changes));
                  setUndo(null);
                  void flush();
                }}
                accessibilityRole="button"
                hitSlop={8}>
                <ThemedText type="smallBold" style={{ color: theme.link }}>
                  Undo
                </ThemedText>
              </Pressable>
            </View>
          ) : whole ? (
            <Button label={whole.status === 'booked' ? 'Mark whole day booked' : 'Mark whole day free'} variant="secondary" onPress={onWhole} />
          ) : null}

          {day.slots.length === 0 ? (
            <ThemedText type="small" themeColor="textSecondary">
              {day.state === 'open' ? 'No hours left today.' : day.state === 'closed' ? 'Your turf is closed this day.' : 'Set this day’s hours on Edit your page.'}
            </ThemedText>
          ) : (
            <View style={styles.list}>
              {day.slots.map((s) => {
                const isBooked = booked.has(s.key);
                const req = isBooked ? confirmed.get(s.key) : undefined;
                const ask = !isBooked ? waiting.get(s.key) : undefined;
                const saving = unsaved(q, s.key);
                const label = req ? `Booked on TapTurf${req.name ? ` · ${req.name}` : ''}` : isBooked ? 'Booked' : ask ? `Free · ${ask.name ?? 'A player'} asked` : 'Free';
                const bg = req ? theme.primary : isBooked ? (dark ? '#4A4F57' : '#2B2D31') : ask ? '#FFF4D6' : theme.backgroundElement;
                const fg = isBooked ? '#fff' : ask ? '#7A5200' : theme.text;
                return (
                  <Pressable
                    key={s.key}
                    onPress={() => onTap(s)}
                    accessibilityRole="button"
                    accessibilityLabel={`${s.range}, ${label}. ${req ? 'Opens the booking' : isBooked ? 'Tap to mark free' : 'Tap to mark booked'}`}
                    style={({ pressed }) => [styles.slot, { backgroundColor: bg, borderColor: theme.border }, pressed && { opacity: 0.8 }]}>
                    <ThemedText style={[styles.time, { color: fg }]}>{s.label}</ThemedText>
                    <ThemedText type="small" style={[styles.flex, { color: fg }]} numberOfLines={1}>
                      {label}
                    </ThemedText>
                    {saving ? <ActivityIndicator color={fg} /> : <ThemedText style={{ color: fg }}>{req ? '›' : isBooked ? '●' : '○'}</ThemedText>}
                  </Pressable>
                );
              })}
            </View>
          )}
        </>
      ) : null}

      {data.bookings?.waiting.length ? (
        <Button label={`${data.bookings.waiting.length} ${data.bookings.waiting.length === 1 ? 'request' : 'requests'} waiting for your answer`} variant="secondary" onPress={() => router.navigate('/requests')} />
      ) : null}
      <ThemedText type="small" themeColor="textSecondary">
        Booked here means you marked it, or you confirmed a player’s request on TapTurf. TapTurf can’t see calls or WhatsApp chats, so it never marks an hour booked by itself. Players see your free hours on your page for
        24 hours after your last tap or {status.button === 'All correct' ? 'All correct' : 'update'}.
      </ThemedText>

      <Sheet title="Booked on TapTurf" open={!!open} onClose={() => setOpen(null)}>
        {open ? (
          <View style={styles.sheet}>
            <ThemedText style={styles.dayTitle}>{open.when}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {open.name ?? 'A player'} asked on TapTurf and you confirmed. They pay at the turf.
            </ThemedText>
            {open.note ? <ThemedText type="small">“{open.note}”</ThemedText> : null}
            {open.phone ? <Button label={`Call ${open.name ?? 'the player'}`} onPress={() => void Linking.openURL(`tel:${open.phone}`).catch(() => {})} /> : null}
            <Button label="Cancel this booking" variant="danger" onPress={() => void cancelBooking(open)} loading={busy} disabled={busy} />
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: Spacing.three },
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  status: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderRadius: 16, padding: Spacing.three },
  allOk: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 14, minHeight: 40, justifyContent: 'center' },
  allOkText: { fontSize: 14, lineHeight: 18, fontWeight: 700 },
  warn: { color: '#B25E00', fontWeight: 700 },
  dayHead: { flexDirection: 'row', alignItems: 'center' },
  dayTitle: { fontSize: 18, lineHeight: 24, fontWeight: 700 },
  list: { gap: 6 },
  slot: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, borderRadius: 12, paddingHorizontal: Spacing.three, minHeight: 52, borderWidth: StyleSheet.hairlineWidth },
  time: { width: 70, fontWeight: 700, fontVariant: ['tabular-nums'] },
  sheet: { gap: Spacing.three },
});
