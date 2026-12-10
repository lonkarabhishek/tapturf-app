import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { askSignIn } from '@/components/live-panel';
import { useSession } from '@/lib/auth';
import { addToGoogle, addToPhone, loadCalendar, loadMyCalendar, type CalEvent, type Kind } from '@/lib/calendar';
import { todayIST } from '@/lib/games';

/**
 * Calendar: signed in, your own games, requests, auctions, tournament
 * matches and live matches (Mine), or everything on TapTurf (Everything);
 * signed out, everything, with a way to sign in. Laid out laid out like a phone
 * calendar's schedule view: a day on the left (today circled), its items on
 * the right in time order, a line for "now" on today, and a month heading
 * when the month turns. Tapping an item offers Open, Google Calendar and the
 * phone's own calendar.
 */

type Filter = 'all' | Kind;
type Scope = 'mine' | 'all';
const SCOPES: { value: Scope; label: string }[] = [
  { value: 'mine', label: 'Mine' },
  { value: 'all', label: 'Everything' },
];
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'game', label: 'Games' },
  { value: 'tournament', label: 'Tournaments' },
  { value: 'auction', label: 'Auctions' },
  { value: 'live', label: 'Live' },
];
const KIND_COLOR: Record<Kind, string> = { game: '#00A699', tournament: '#4F7CD6', auction: '#E07A4F', live: '#E5484D' };
const KIND_WORD: Record<Kind, string> = { game: 'Game', tournament: 'Tournament match', auction: 'Auction', live: 'Live match' };
const clock = () => Date.now();

const timeFmt = (ms: number) => new Date(ms).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }).replace(':00', '').toUpperCase();
/** "5–7 PM", "11 AM–1 PM", as a phone calendar writes a range. */
function range(e: CalEvent) {
  if (e.liveNow) return 'Live now';
  if (e.past && e.kind === 'live' && e.start != null) return `Finished ${timeFmt(e.start)}`;
  if (e.start == null) return 'All day';
  const a = timeFmt(e.start);
  if (e.end == null) return a;
  const b = timeFmt(e.end);
  const [, aMer] = a.split(' ');
  const [, bMer] = b.split(' ');
  return aMer === bMer ? `${a.replace(` ${aMer}`, '')}–${b}` : `${a}–${b}`;
}
const weekday = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' }).toUpperCase();
const dayNum = (day: string) => String(Number(day.slice(8, 10)));
const monthOf = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });

function EventBlock({ e, onPress }: { e: CalEvent; onPress: () => void }) {
  const theme = useTheme();
  const color = KIND_COLOR[e.kind];
  // Filled while it is happening, outlined when it is still to come (as a phone calendar marks the current event).
  const filled = !!e.liveNow;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${KIND_WORD[e.kind]}: ${e.title}, ${range(e)}`}
      style={({ pressed }) => [styles.block, e.past && styles.past, filled ? { backgroundColor: color } : { borderColor: color, borderWidth: 1.5, backgroundColor: theme.background }, pressed && { opacity: 0.7 }]}>
      <ThemedText style={[styles.blockTitle, { color: filled ? '#fff' : color }]} numberOfLines={1}>
        {e.title}
      </ThemedText>
      <ThemedText style={[styles.blockSub, { color: filled ? 'rgba(255,255,255,0.9)' : color }]} numberOfLines={1}>
        {range(e)}
        {e.place ? ` at ${e.place}` : e.note ? ` · ${e.note}` : ''}
      </ThemedText>
    </Pressable>
  );
}

function NowLine() {
  const theme = useTheme();
  return (
    <View style={styles.nowRow} accessibilityLabel="Now">
      <View style={[styles.nowDot, { backgroundColor: theme.text }]} />
      <View style={[styles.nowLine, { backgroundColor: theme.text }]} />
    </View>
  );
}

function Sheet({ e, onClose }: { e: CalEvent | null; onClose: () => void }) {
  const theme = useTheme();
  const [msg, setMsg] = useState<string | null>(null);
  if (!e) return null;
  const close = () => {
    setMsg(null);
    onClose();
  };
  return (
    <Modal transparent animationType="slide" visible onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close} accessibilityLabel="Close" />
      <View style={[styles.sheet, { backgroundColor: theme.background }]}>
        <View style={styles.sheetHead}>
          <View style={[styles.kindDot, { backgroundColor: KIND_COLOR[e.kind] }]} />
          <ThemedText type="small" themeColor="textSecondary">
            {KIND_WORD[e.kind]}
          </ThemedText>
        </View>
        <ThemedText type="subtitle" style={styles.sheetTitle}>
          {e.title}
        </ThemedText>
        <ThemedText type="small">
          {new Date(`${e.day}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })} · {range(e)}
        </ThemedText>
        {e.place ? (
          <ThemedText type="small" themeColor="textSecondary">
            📍 {e.place}
          </ThemedText>
        ) : null}
        {e.note ? (
          <ThemedText type="small" themeColor="textSecondary">
            {e.note}
          </ThemedText>
        ) : null}
        <View style={styles.sheetButtons}>
          <View style={styles.row}>
            <Button
              label="Open"
              onPress={() => {
                close();
                router.push(e.href as unknown as Href);
              }}
            />
          </View>
          <View style={styles.row}>
            <Button label="Add to Google Calendar" variant="secondary" onPress={() => void addToGoogle(e)} />
          </View>
          <View style={styles.row}>
            <Button
              label="Add to phone calendar"
              variant="secondary"
              onPress={async () => {
                const r = await addToPhone(e);
                setMsg(r === 'saved' ? 'Added to your calendar.' : r === 'unavailable' ? "This phone's calendar could not be opened here. Use Google Calendar instead." : null);
              }}
            />
          </View>
        </View>
        {msg ? (
          <ThemedText type="small" style={{ color: msg.startsWith('Added') ? theme.primary : theme.accent }}>
            {msg}
          </ThemedText>
        ) : null}
      </View>
    </Modal>
  );
}

export default function CalendarScreen() {
  const theme = useTheme();
  const [events, setEvents] = useState<CalEvent[] | null>(null);
  const [failed, setFailed] = useState<string[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState<CalEvent | null>(null);
  const [now, setNow] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const session = useSession();
  // Signed in: yours unless they ask for everything. Signed out: everything.
  const [choice, setChoice] = useState<Scope | null>(null);
  const scope: Scope = session ? (choice ?? 'mine') : 'all';
  const [refused, setRefused] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const load = useCallback(async () => {
    if (scope === 'mine') {
      const r = await loadMyCalendar();
      setNow(clock());
      setRefused(r.login);
      setEvents(r.login ? [] : r.events);
      setFailed(r.login ? [] : r.failed);
      return;
    }
    const r = await loadCalendar();
    setNow(clock());
    setRefused(false);
    setEvents(r.events);
    setFailed(r.failed);
  }, [scope]);

  useFocusEffect(
    useCallback(() => {
      if (session === undefined) return;
      setEvents(null);
      void load();
    }, [load, session]),
  );

  const today = todayIST();
  const [earlier, setEarlier] = useState(false);
  const all = useMemo(() => {
    const m = new Map<string, CalEvent[]>();
    for (const e of events ?? []) if (filter === 'all' || e.kind === filter) m.set(e.day, [...(m.get(e.day) ?? []), e]);
    return [...m.entries()];
  }, [events, filter]);
  // The past year waits behind Show earlier, so the list still opens on today.
  const pastCount = all.reduce((n, [day, list]) => (day < today ? n + list.length : n), 0);
  const days = earlier ? all : all.filter(([day]) => day >= today);

  return (
    <Screen
      title="Calendar"
      subtitle={scope === 'mine' ? 'Your games, requests, auctions and matches.' : 'Games, tournament matches and auctions coming up on TapTurf.'}
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}>
      {session ? (
        <View style={[styles.segment, { backgroundColor: theme.backgroundSelected }]} accessibilityRole="tablist">
          {SCOPES.map((o) => {
            const on = o.value === scope;
            return (
              <Pressable
                key={o.value}
                onPress={() => setChoice(o.value)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                style={[styles.segmentItem, on && { backgroundColor: theme.primary }]}>
                <ThemedText type="smallBold" style={{ color: on ? '#fff' : theme.text }}>
                  {o.label}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>
      ) : session === null ? (
        <View style={[styles.signIn, { backgroundColor: theme.backgroundSelected }]}>
          <ThemedText type="small" style={styles.flex}>
            Sign in to see your own games, requests and auctions here.
          </ThemedText>
          <Button
            label="Sign in"
            loading={signingIn}
            onPress={async () => {
              setSigningIn(true);
              try {
                await askSignIn();
              } finally {
                setSigningIn(false);
              }
            }}
          />
        </View>
      ) : null}
      {refused ? (
        <Notice title="TapTurf did not accept this sign-in" body="Log in once on tapturf.in with the same Google account so it has a TapTurf account, then pull down here." />
      ) : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {FILTERS.map((f) => {
          const on = f.value === filter;
          return (
            <Pressable
              key={f.value}
              onPress={() => setFilter(f.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              style={[styles.chip, { backgroundColor: on ? theme.primary : theme.backgroundSelected }]}>
              {f.value !== 'all' ? <View style={[styles.kindDot, { backgroundColor: on ? '#fff' : KIND_COLOR[f.value] }]} /> : null}
              <ThemedText type="small" style={{ color: on ? '#fff' : theme.text }}>
                {f.label}
              </ThemedText>
            </Pressable>
          );
        })}
      </ScrollView>

      {!events ? <Loading /> : null}
      {events && pastCount > 0 ? (
        <Pressable
          onPress={() => setEarlier((v) => !v)}
          accessibilityRole="button"
          style={({ pressed }) => [styles.earlier, { borderColor: theme.backgroundSelected }, pressed && { opacity: 0.7 }]}>
          <ThemedText type="smallBold" style={{ color: theme.primary }}>
            {earlier ? 'Hide earlier' : `Show earlier (${pastCount} in the last 12 months)`}
          </ThemedText>
        </Pressable>
      ) : null}
      {events && !days.length && !refused ? (
        scope === 'mine' ? (
          <Notice title="Nothing of yours coming up" body="Join a game from the Games tab, or tap Everything to see what is on across TapTurf." />
        ) : (
          <Notice title="Nothing coming up here" body="Pull down to check again." />
        )
      ) : null}
      {failed.length && events ? (
        <ThemedText type="small" themeColor="textSecondary">
          Could not load: {failed.join(', ')}. Pull down to try again.
        </ThemedText>
      ) : null}

      {days.map(([day, list], i) => {
        const isToday = day === today;
        const newMonth = i === 0 || days[i - 1][0].slice(0, 7) !== day.slice(0, 7);
        const nowAt = isToday ? list.findIndex((e) => !e.liveNow && e.start != null && e.start > now) : -1;
        return (
          <View key={day}>
            {newMonth ? (
              <ThemedText type="subtitle" style={styles.month}>
                {monthOf(day)}
              </ThemedText>
            ) : null}
            <View style={styles.dayRow}>
              <View style={styles.dayCol}>
                <ThemedText type="small" style={{ color: isToday ? theme.primary : theme.textSecondary, fontWeight: 600 }}>
                  {weekday(day)}
                </ThemedText>
                <View style={[styles.dayCircle, isToday && { backgroundColor: theme.primary }]}>
                  <ThemedText style={[styles.dayNum, { color: isToday ? '#fff' : theme.text }]}>{dayNum(day)}</ThemedText>
                </View>
              </View>
              <View style={styles.events}>
                {list.map((e, j) => (
                  <View key={e.key} style={styles.eventWrap}>
                    {j === nowAt ? <NowLine /> : null}
                    <EventBlock e={e} onPress={() => setOpen(e)} />
                  </View>
                ))}
                {isToday && nowAt === -1 ? <NowLine /> : null}
              </View>
            </View>
          </View>
        );
      })}
      <Sheet e={open} onClose={() => setOpen(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { gap: Spacing.two, paddingVertical: 2 },
  segment: { flexDirection: 'row', borderRadius: Radius.pill, padding: 3 },
  segmentItem: { flex: 1, alignItems: 'center', borderRadius: Radius.pill, paddingVertical: 8 },
  signIn: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderRadius: Radius.card, padding: Spacing.three },
  flex: { flex: 1 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: Radius.pill, paddingHorizontal: 14, paddingVertical: 8 },
  kindDot: { width: 10, height: 10, borderRadius: 5 },
  month: { fontSize: 20, lineHeight: 26, marginTop: Spacing.three, marginBottom: Spacing.two },
  dayRow: { flexDirection: 'row', gap: Spacing.three, marginBottom: Spacing.three },
  dayCol: { width: 48, alignItems: 'center', gap: 2 },
  dayCircle: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  dayNum: { fontSize: 22, lineHeight: 28, fontWeight: 600 },
  events: { flex: 1, gap: Spacing.two },
  eventWrap: { gap: Spacing.two },
  past: { opacity: 0.6 },
  earlier: { borderWidth: 1, borderRadius: Radius.pill, paddingVertical: 10, alignItems: 'center' },
  block: { borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, minHeight: 52, justifyContent: 'center' },
  blockTitle: { fontSize: 16, lineHeight: 21, fontWeight: 600 },
  blockSub: { fontSize: 14, lineHeight: 19 },
  nowRow: { flexDirection: 'row', alignItems: 'center', marginLeft: -6 },
  nowDot: { width: 12, height: 12, borderRadius: 6 },
  nowLine: { flex: 1, height: 2 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { padding: Spacing.four, paddingBottom: Spacing.five, borderTopLeftRadius: 20, borderTopRightRadius: 20, gap: Spacing.two },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  sheetTitle: { fontSize: 22, lineHeight: 28 },
  sheetButtons: { gap: Spacing.two, marginTop: Spacing.two },
  row: { flexDirection: 'row' },
});
