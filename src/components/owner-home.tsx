import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Platform, Pressable, Share, StyleSheet, View } from 'react-native';

import { Sheet } from '@/components/filter-bar';
import { ModeSwitch } from '@/components/mode-switch';
import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSession } from '@/lib/auth';
import { feedOwner } from '@/lib/widgets';
import { fetchBookings, fetchDashboard, fetchSlotAsks, refreshOwner, setVenue, sum, useMode, type Bookings, type Dashboard, type SlotAsks, type Venue } from '@/lib/owner';
import { Icon, type IconName } from '@/components/icons';

/**
 * Manage mode's Home: one turf at a time (or All venues), and only real,
 * tracked numbers from the website's owner dashboard (owner_dashboard,
 * owner_slot_asks, owner_booking_requests). It leads with what needs the
 * owner now (requests waiting, a listing with gaps), then how players found
 * the turf, then quick actions and what changed lately. A tap on Call or
 * WhatsApp is counted as a tap, never as a booking: TapTurf cannot see the
 * call or the chat.
 */

const PERIODS = [7, 30] as const;
const SITE = 'https://www.tapturf.in';
const place = (v: { area: string | null; city: string | null }) => [v.area, v.city ? v.city[0].toUpperCase() + v.city.slice(1) : null].filter(Boolean).join(', ');

type One = { dash: Dashboard | null; error: string | null; asks: SlotAsks | null; bookings: Bookings | null };

export function OwnerHome() {
  const theme = useTheme();
  const session = useSession();
  const { venue, owner } = useMode();
  const [days, setDays] = useState<(typeof PERIODS)[number]>(7);
  const [one, setOne] = useState<One | null>(null);
  const [picking, setPicking] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const venues = owner?.venues ?? [];
  const id = venue?.id ?? null;

  const load = useCallback(async () => {
    if (!id) return;
    const own = venue?.status === 'active';
    const [d, asks, b] = await Promise.all([fetchDashboard(id, days).catch(() => ({ error: 'failed' })), fetchSlotAsks(id, days), own ? fetchBookings(id) : Promise.resolve(null)]);
    // The My turf widget (src/lib/widgets.ts): only for this account's own approved claim, never the admin's look.
    if (own && !('error' in d)) feedOwner({ turf: venue?.name ?? 'Your turf', days, views: sum(d.series, 'views'), calls: sum(d.series, 'calls'), whatsapp: sum(d.series, 'whatsapp') });
    setOne({
      dash: 'error' in d ? null : d,
      error: 'error' in d ? d.error : null,
      asks,
      bookings: b && 'ok' in b ? b : null,
    });
  }, [id, days, venue?.status, venue?.name]);

  useFocusEffect(
    useCallback(() => {
      const t = setTimeout(() => void load(), 0);
      return () => clearTimeout(t);
    }, [load]),
  );

  const refresh = async () => {
    setRefreshing(true);
    try {
      if (session?.user?.id) await refreshOwner(session.user.id);
      await load();
    } finally {
      setRefreshing(false);
    }
  };

  const d = one?.dash;
  const shownFor = one && d && d.turf.id === id;

  return (
    <Screen refreshing={refreshing} onRefresh={() => void refresh()}>
      <ModeSwitch />
      <View style={styles.top}>
        <ThemedText style={styles.hello}>Your turf today</ThemedText>
        {venue ? <VenueChip v={venue} many={venues.length > 1} onPress={() => setPicking(true)} /> : null}
      </View>

      {owner?.pending.length ? (
        <View style={[styles.note, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
          <ThemedText type="smallBold">{`Waiting for TapTurf: ${owner.pending.map((p) => p.name).join(', ')}`}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            TapTurf checks every claim before it can be managed. You will get an alert when it is approved.
          </ThemedText>
        </View>
      ) : null}

      {!id ? <Notice title="No turf to manage yet" /> : null}
      {id && !shownFor && !one?.error ? <Loading kind="page" /> : null}
      {one?.error ? (
        <Notice title="Could not load this turf" body={one.error === 'forbidden' ? 'TapTurf does not show this account as a manager of this turf.' : 'Pull down to try again.'} onRetry={() => void load()} />
      ) : null}

      {venue && shownFor && d ? (
        <>
          <Attention v={venue} d={d} bookings={one.bookings} />
          <View style={styles.head}>
            <ThemedText style={styles.h2}>How players found you</ThemedText>
            <View style={styles.periods}>
              {PERIODS.map((p) => (
                <Pressable key={p} onPress={() => setDays(p)} accessibilityRole="radio" accessibilityState={{ selected: p === days }} style={[styles.period, p === days && { backgroundColor: theme.primary }]}>
                  <ThemedText type="small" style={{ color: p === days ? '#fff' : theme.textSecondary, fontWeight: '700' }}>
                    {`${p} days`}
                  </ThemedText>
                </Pressable>
              ))}
            </View>
          </View>
          <View style={styles.grid}>
            <Stat label="Page views" now={sum(d.series, 'views')} prev={d.prev.views} />
            <Stat label="Call taps" now={sum(d.series, 'calls')} prev={d.prev.calls} />
            <Stat label="WhatsApp taps" now={sum(d.series, 'whatsapp')} prev={d.prev.whatsapp} />
            {one.asks ? <Stat label="Slot asks" now={one.asks.asks} prev={one.asks.prev} /> : <Stat label="Games hosted here" now={d.games.hosted} />}
          </View>
          <Bars series={d.series} />
          <ThemedText type="small" themeColor="textSecondary">
            {`Compared with the ${days} days before. A tap on Call or WhatsApp opens the player's phone; TapTurf can't see the call or the chat, so taps are not bookings.`}
          </ThemedText>

          <ThemedText style={styles.h2}>Quick actions</ThemedText>
          <View style={styles.actions}>
            <Action icon="search" label="See your page" onPress={() => router.push({ pathname: '/turf/[id]', params: { id: venue.id } })} />
            <Action
              icon="external"
              label="Share your page"
              onPress={() => {
                const url = `${SITE}/turf/${venue.id}`;
                void Share.share(Platform.OS === 'ios' ? { message: `${venue.name} on TapTurf`, url } : { message: `${venue.name} on TapTurf: ${url}` }).catch(() => {});
              }}
            />
            <Action icon="edit" label="Edit your page" onPress={() => router.push({ pathname: '/edit-turf/[id]', params: { id: venue.id } })} />
            <Action icon="image" label="Photos" onPress={() => router.push({ pathname: '/turf-photos/[id]', params: { id: venue.id } })} />
            <Action icon="calendar" label="Calendar" onPress={() => router.navigate('/schedule')} />
          </View>

          <Recent d={d} />
        </>
      ) : null}

      <Sheet title="Your turfs" open={picking} onClose={() => setPicking(false)}>
        {venues.map((v) => (
          <Pressable
            key={v.id}
            onPress={() => {
              setVenue(v.id);
              setOne(null);
              setPicking(false);
            }}
            accessibilityRole="radio"
            accessibilityState={{ selected: v.id === id }}
            style={[styles.pick, v.id === id && { backgroundColor: theme.backgroundSelected }]}>
            <Thumb uri={v.cover} />
            <View style={styles.flex}>
              <ThemedText type="smallBold" numberOfLines={1}>
                {v.name}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                {[place(v), v.status === 'admin' ? 'TapTurf team' : 'Owner'].filter(Boolean).join(' · ')}
              </ThemedText>
            </View>
            {v.id === id ? <ThemedText style={{ color: theme.primary, fontWeight: '800' }}>✓</ThemedText> : null}
          </Pressable>
        ))}
      </Sheet>
    </Screen>
  );
}

function Thumb({ uri }: { uri: string | null }) {
  const theme = useTheme();
  return uri ? (
    <Image source={{ uri }} style={styles.thumb} contentFit="cover" />
  ) : (
    <View style={[styles.thumb, styles.thumbEmpty, { backgroundColor: theme.backgroundSelected }]}>
      <Icon name="venue" size={18} color={theme.textSecondary} />
    </View>
  );
}

function VenueChip({ v, many, onPress }: { v: Venue; many: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={many ? onPress : undefined}
      disabled={!many}
      accessibilityRole={many ? 'button' : undefined}
      accessibilityLabel={many ? `${v.name}. Change turf` : v.name}
      style={({ pressed }) => [styles.venue, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && { opacity: 0.8 }]}>
      <Thumb uri={v.cover} />
      <View style={styles.flex}>
        <ThemedText style={styles.venueName} numberOfLines={1}>
          {v.name}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {[place(v), v.status === 'admin' ? 'TapTurf team' : null].filter(Boolean).join(' · ')}
        </ThemedText>
      </View>
      {many ? <ThemedText style={{ color: theme.textSecondary, fontWeight: '700' }}>Change ▾</ThemedText> : null}
    </Pressable>
  );
}

/** What needs the owner now, most urgent first. Nothing when all is well. */
function Attention({ v, d, bookings }: { v: Venue; d: Dashboard; bookings: Bookings | null }) {
  const theme = useTheme();
  const items: { key: string; icon: IconName; title: string; body: string; action: string; onPress: () => void; hot?: boolean }[] = [];
  const waiting = bookings?.waiting.length ?? 0;
  if (waiting)
    items.push({
      key: 'req',
      icon: 'inbox',
      title: waiting === 1 ? '1 booking request waiting' : `${waiting} booking requests waiting`,
      body: 'Players are waiting for your answer.',
      action: 'Answer',
      onPress: () => router.navigate('/requests'),
      hot: true,
    });
  const t = d.turf;
  const gaps = [
    t.photos < 3 ? 'photos' : null,
    [t.morning_price, t.afternoon_price, t.evening_price, t.weekend_morning_price, t.weekend_afternoon_price, t.weekend_evening_price].some((p) => p) ? null : 'prices',
    t.is_24x7 || (t.start_time && t.end_time) ? null : 'opening hours',
    t.description?.trim() ? null : 'a description',
  ].filter((x): x is string => !!x);
  if (gaps.length)
    items.push({
      key: 'gaps',
      icon: 'grid',
      title: 'Finish your page',
      body: `Add ${gaps.join(', ').replace(/, ([^,]*)$/, ' and $1')}. Players pick turfs with a full page.`,
      action: gaps.length === 1 && gaps[0] === 'photos' ? 'Add photos' : 'Edit',
      onPress: () => (gaps.length === 1 && gaps[0] === 'photos' ? router.push({ pathname: '/turf-photos/[id]', params: { id: v.id } }) : router.push({ pathname: '/edit-turf/[id]', params: { id: v.id } })),
    });
  if (bookings && bookings.confirmed.length)
    items.push({
      key: 'next',
      icon: 'check',
      title: `Next confirmed: ${bookings.confirmed[0].when}`,
      body: bookings.confirmed[0].name ? `For ${bookings.confirmed[0].name}` : 'Confirmed on TapTurf',
      action: 'See all',
      onPress: () => router.navigate('/requests'),
    });
  if (!items.length) return null;
  return (
    <View style={styles.attention}>
      {items.map((i) => (
        <Pressable
          key={i.key}
          onPress={i.onPress}
          accessibilityRole="button"
          style={({ pressed }) => [styles.task, { backgroundColor: i.hot ? theme.primary : theme.backgroundElement, borderColor: i.hot ? theme.primary : theme.border }, pressed && { opacity: 0.85 }]}>
          <Icon name={i.icon} size={20} color={i.hot ? Brand.onPrimary : theme.text} />
          <View style={styles.flex}>
            <ThemedText type="smallBold" style={i.hot ? styles.white : undefined}>
              {i.title}
            </ThemedText>
            <ThemedText type="small" style={i.hot ? styles.whiteSoft : { color: theme.textSecondary }}>
              {i.body}
            </ThemedText>
          </View>
          <ThemedText type="smallBold" style={i.hot ? styles.white : { color: theme.primary }}>
            {`${i.action} ›`}
          </ThemedText>
        </Pressable>
      ))}
    </View>
  );
}

function Stat({ label, now, prev }: { label: string; now: number; prev?: number }) {
  const theme = useTheme();
  const change = prev == null ? null : prev === 0 ? (now > 0 ? 'New' : null) : `${now >= prev ? '↑' : '↓'} ${Math.abs(Math.round(((now - prev) / prev) * 100))}%`;
  const up = prev != null && now >= prev;
  return (
    <View style={[styles.stat, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]} accessibilityLabel={`${label}: ${now}${change ? `, ${change}` : ''}`}>
      <ThemedText style={styles.statNum}>{now.toLocaleString('en-IN')}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      {change ? (
        <ThemedText type="small" style={{ color: up ? theme.primary : '#E5484D', fontWeight: '700' }}>
          {change}
        </ThemedText>
      ) : null}
    </View>
  );
}

/** Page views a day, as small bars. */
function Bars({ series }: { series: Dashboard['series'] }) {
  const theme = useTheme();
  const max = Math.max(1, ...series.map((s) => s.views));
  if (!series.length) return null;
  return (
    <View style={styles.bars} accessibilityLabel="Page views each day">
      {series.map((s) => (
        <View key={s.day} style={styles.barCol}>
          <View style={[styles.bar, { height: 4 + (s.views / max) * 56, backgroundColor: s.views ? theme.primary : theme.border }]} />
        </View>
      ))}
    </View>
  );
}

function Action({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.action, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && { opacity: 0.8 }]}>
      <Icon name={icon} size={20} color={theme.text} />
      <ThemedText type="smallBold" numberOfLines={2}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const FIELD: Record<string, string> = {
  morning_price: 'prices',
  afternoon_price: 'prices',
  evening_price: 'prices',
  weekend_morning_price: 'prices',
  weekend_afternoon_price: 'prices',
  weekend_evening_price: 'prices',
  start_time: 'hours',
  end_time: 'hours',
  is_24x7: 'hours',
  closed_days: 'hours',
  description: 'description',
  whatsapp_phone: 'WhatsApp number',
  owner_phone: 'call number',
  number_of_grounds: 'grounds',
};
const ago = (iso: string) => {
  const d = Math.floor((Date.parse(new Date().toISOString()) - Date.parse(iso)) / 86_400_000);
  return d <= 0 ? 'Today' : d === 1 ? 'Yesterday' : `${d} days ago`;
};

function Recent({ d }: { d: Dashboard }) {
  const theme = useTheme();
  const rows = [
    ...d.reviews.recent.slice(0, 3).map((r) => ({
      at: r.created_at,
      icon: 'star' as IconName,
      title: `${r.rating}★ from ${r.author}${r.source === 'google' ? ' on Google' : ''}`,
      body: r.comment ?? '',
    })),
    ...d.edits.slice(0, 3).map((e) => ({
      at: e.created_at,
      icon: 'edit' as IconName,
      title: `Page updated: ${[...new Set(e.fields.map((f) => FIELD[f] ?? f.replace(/_/g, ' ')))].join(', ')}`,
      body: '',
    })),
  ]
    .sort((a, b) => (a.at < b.at ? 1 : -1))
    .slice(0, 5);
  if (!rows.length && !d.games.upcoming) return null;
  return (
    <>
      <ThemedText style={styles.h2}>Lately</ThemedText>
      {d.games.upcoming ? (
        <ThemedText type="small" themeColor="textSecondary">
          {d.games.upcoming === 1 ? '1 game on TapTurf is coming up at your turf.' : `${d.games.upcoming} games on TapTurf are coming up at your turf.`}
        </ThemedText>
      ) : null}
      {rows.map((r, i) => (
        <View key={`${r.at}-${i}`} style={[styles.recent, { borderColor: theme.border }]}>
          <Icon name={r.icon} size={18} color={theme.textSecondary} />
          <View style={styles.flex}>
            <ThemedText type="smallBold" numberOfLines={1}>
              {r.title}
            </ThemedText>
            {r.body ? (
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
                {r.body}
              </ThemedText>
            ) : null}
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            {ago(r.at)}
          </ThemedText>
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: { gap: Spacing.two },
  hello: { fontSize: 28, lineHeight: 34, fontWeight: '800' },
  venue: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: 1, borderRadius: 18, padding: Spacing.two },
  venueName: { fontSize: 17, fontWeight: '800' },
  thumb: { width: 48, height: 48, borderRadius: 12 },
  thumbEmpty: { alignItems: 'center', justifyContent: 'center' },
  note: { borderWidth: 1, borderRadius: 16, padding: Spacing.three, gap: 4 },
  attention: { gap: Spacing.two },
  task: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: 1, borderRadius: 18, padding: Spacing.three },
  taskIcon: { fontSize: 22 },
  white: { color: '#fff' },
  whiteSoft: { color: 'rgba(255,255,255,0.88)' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: Spacing.two },
  h2: { fontSize: 20, lineHeight: 26, fontWeight: '800', marginTop: Spacing.two },
  periods: { flexDirection: 'row', gap: 4 },
  period: { borderRadius: Radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  stat: { flexBasis: '47%', flexGrow: 1, borderWidth: 1, borderRadius: 16, padding: Spacing.three, gap: 2 },
  statNum: { fontSize: 26, lineHeight: 32, fontWeight: '800' },
  bars: { flexDirection: 'row', alignItems: 'flex-end', height: 64, gap: 2 },
  barCol: { flex: 1, justifyContent: 'flex-end' },
  bar: { borderRadius: 3 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  action: { flexBasis: '47%', flexGrow: 1, borderWidth: 1, borderRadius: 16, padding: Spacing.three, gap: 6, minHeight: 84 },
  actionIcon: { fontSize: 22 },
  pick: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderRadius: 14, padding: Spacing.two },
  recent: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: Spacing.two },
});
