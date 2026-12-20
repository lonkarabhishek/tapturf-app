import { useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Sheet } from '@/components/filter-bar';
import { Icon } from '@/components/icons';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ASK_COPY as C } from '@/shared/slotAsk/copy';
import { slotAskMessage } from '@/shared/slotAsk/message';
import { clockLabel, shortDate } from '@/shared/slotAsk/slots';
import type { NormalizedIndianPhone } from '@/shared/utils/phone';
import { countContactTap } from '@/lib/turfCounts';
import { countSlotAsk } from '@/lib/siteCounts';
import { signedInOrAsk } from '@/lib/signedIn';
import { haptic } from '@/lib/haptics';

/**
 * "Ask for a slot", as on the website's turf page
 * (components/turf/SlotAskSheet.tsx): pick a day, a start time, how long,
 * the sport and the group size, and WhatsApp opens with the website's own
 * message (lib/slotAsk/message.ts), ready to edit. The turf answers there.
 * Nothing is booked or paid on TapTurf.
 *
 * Not yet as the website: the times are the usual ones (5 AM to 1 AM), not
 * the turf's own opening hours, and the owner's Free marks are not shown.
 * The website also counts each ask (POST /api/slot-ask), but that route
 * only takes asks from its own pages, so the app does not send one.
 */

const IST_MS = 330 * 60_000;
const DAY_MS = 86_400_000;
const MINUTES = [60, 90, 120, 180] as const;
// The website's USUAL_STARTS: 5 AM to 11 PM, then midnight and 1 AM (as the night of the day picked).
const STARTS = [...Array.from({ length: 19 }, (_, i) => (i + 5) * 60), 1440, 1500];
const TEAM = /football|futsal|cricket|hockey|basketball|volleyball|throwball|handball|frisbee|kabaddi|rugby/i;
const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

/** `pick`: a free hour tapped on the turf page (its date and start in minutes), chosen when the sheet opens. */
type Props = { open: boolean; onClose: () => void; turfId: string; turfName: string; slug: string | null; sports: string[]; whatsapp: NormalizedIndianPhone; pick?: { date: string; start: number } | null };

export function SlotAskSheet({ open, onClose, turfId, turfName, slug, sports, whatsapp, pick }: Props) {
  const theme = useTheme();
  // Read once when the sheet is made: today's times still to come.
  const [now] = useState(() => Date.now());
  const today = new Date(now + IST_MS).toISOString().slice(0, 10);
  const nowMin = Math.floor(((now + IST_MS) % DAY_MS) / 60_000);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(today, i)), [today]);
  const [day, setDay] = useState(0);
  const [start, setStart] = useState<number | null>(null);
  const [minutes, setMinutes] = useState<(typeof MINUTES)[number]>(60);
  // First, every time the sheet opens: what this is and is not (ASK_COPY.notice*), then the form.
  const [notice, setNotice] = useState(true);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setNotice(true);
  }
  // A free hour tapped on the turf page arrives already chosen (no finding it again).
  const [seenPick, setSeenPick] = useState(pick);
  if (pick !== seenPick) {
    setSeenPick(pick);
    if (pick) {
      const d = days.indexOf(pick.date);
      if (d >= 0) setDay(d);
      if (STARTS.includes(pick.start)) setStart(pick.start);
    }
  }
  const choices = useMemo(
    () =>
      [
        ...new Set(
          sports
            .map((s) =>
              s
                .replace(/_/g, ' ')
                .replace(/\s+/g, ' ')
                .trim()
                .replace(/^\w/, (m) => m.toUpperCase()),
            )
            .filter(Boolean),
        ),
      ].slice(0, 12),
    [sports],
  );
  const [sport, setSport] = useState<string | null>(choices.length === 1 ? choices[0] : null);
  const [players, setPlayers] = useState<number | null>(null);

  const times = STARTS.filter((m) => day > 0 || m > nowMin);
  const chip = (i: number) => (i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : shortDate(days[i]).slice(0, 3));
  const step = (by: 1 | -1) => {
    if (players == null) return setPlayers(by > 0 ? (sport && !TEAM.test(sport) ? 4 : 10) : null);
    const n = players + by;
    setPlayers(n < 2 ? null : Math.min(30, n));
  };

  const send = async () => {
    if (start == null) return;
    if (!(await signedInOrAsk())) return;
    const after = start >= 1440;
    const date = after ? addDays(days[day], 1) : days[day];
    const m = start % 1440;
    const text = slotAskMessage({
      turfName,
      pageUrl: slug ? `https://www.tapturf.in/turf/${slug}` : 'https://www.tapturf.in',
      date,
      hour: Math.floor(m / 60),
      minute: m % 60,
      minutes,
      afterMidnight: after,
      sport: sport?.toLowerCase() ?? null,
      players,
      today,
    });
    onClose();
    haptic.success();
    countContactTap(turfId, 'whatsapp', 'slot_ask');
    countSlotAsk({ turf: turfId, date, hour: Math.floor(m / 60), minute: m % 60, minutes, sport: sport?.toLowerCase() ?? null, players });
    void Linking.openURL(`https://wa.me/${whatsapp.digits}?text=${encodeURIComponent(text)}`).catch(() => {});
  };

  if (notice)
    return (
      <Sheet title={C.noticeTitle} open={open} onClose={onClose}>
        <View style={styles.body}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.center} numberOfLines={1}>
            {turfName}
          </ThemedText>
          <View style={[styles.askBox, { borderColor: theme.warning, backgroundColor: `${theme.warning}1A` }]}>
            <ThemedText type="smallBold" style={[styles.noticeLead, { color: theme.warning }]}>
              {C.noticeLead}
            </ThemedText>
          </View>
          {(
            [
              ['chat', C.noticeWhat, theme.text],
              ['warning', C.noticeNot, theme.warning],
              ['check', C.noticeYes, theme.text],
            ] as const
          ).map(([icon, line, tone]) => (
            <View key={line} style={styles.noticeLine}>
              <Icon name={icon} size={20} color={tone} />
              <ThemedText style={styles.noticeText}>{line}</ThemedText>
            </View>
          ))}
          <Button label={C.noticeOk} onPress={() => setNotice(false)} />
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={C.noticeCancel} hitSlop={6} style={styles.just}>
            <ThemedText type="smallBold" themeColor="textSecondary">
              {C.noticeCancel}
            </ThemedText>
          </Pressable>
        </View>
      </Sheet>
    );

  return (
    <Sheet title={C.title} open={open} onClose={onClose}>
      <View style={styles.body}>
        <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
          {C.lead}
        </ThemedText>
        <View style={[styles.askBox, { borderColor: theme.warning, backgroundColor: `${theme.warning}1A` }]} accessibilityRole="text">
          <Icon name="warning" size={18} color={theme.warning} />
          <ThemedText type="smallBold" style={[styles.flexText, { color: theme.warning }]}>
            {C.askOnly}
          </ThemedText>
        </View>

        <ThemedText type="smallBold">{C.day}</ThemedText>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          {days.map((d, i) => (
            <Pill
              key={d}
              label={chip(i)}
              sub={shortDate(d).slice(4)}
              on={i === day}
              a11y={shortDate(d)}
              onPress={() => {
                setDay(i);
                if (i === 0 && start != null && start <= nowMin) setStart(null);
              }}
            />
          ))}
        </ScrollView>

        <ThemedText type="smallBold">{C.time}</ThemedText>
        <View style={styles.wrap}>
          {times.map((m) => (
            <Pill key={m} label={clockLabel(m)} on={m === start} a11y={m >= 1440 ? `${clockLabel(m)}, after midnight` : clockLabel(m)} onPress={() => setStart(m)} />
          ))}
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {"These are the usual hours, not this turf's own. The turf will tell you if it is closed."}
        </ThemedText>

        <ThemedText type="smallBold">{C.howLong}</ThemedText>
        <View style={styles.wrap}>
          {MINUTES.map((m) => (
            <Pill key={m} label={C.hours(m)} on={m === minutes} onPress={() => setMinutes(m)} />
          ))}
        </View>

        {choices.length ? (
          <>
            <ThemedText type="smallBold">{C.sport}</ThemedText>
            <View style={styles.wrap}>
              {choices.map((s) => (
                <Pill key={s} label={s} on={s === sport} onPress={() => setSport(s === sport ? null : s)} />
              ))}
            </View>
          </>
        ) : null}

        <View style={styles.between}>
          <View>
            <ThemedText type="smallBold">{C.players}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {C.playersHint}
            </ThemedText>
          </View>
          <View style={styles.stepper}>
            <Pressable onPress={() => step(-1)} accessibilityRole="button" accessibilityLabel={C.fewer} style={[styles.stepBtn, { borderColor: theme.border }]}>
              <ThemedText style={styles.stepText}>−</ThemedText>
            </Pressable>
            <ThemedText style={styles.count}>{players == null ? C.noPlayers : String(players)}</ThemedText>
            <Pressable onPress={() => step(1)} accessibilityRole="button" accessibilityLabel={C.more} style={[styles.stepBtn, { borderColor: theme.border }]}>
              <ThemedText style={styles.stepText}>+</ThemedText>
            </Pressable>
          </View>
        </View>

        <Button label={start == null ? C.pickTime : C.send} onPress={() => void send()} disabled={start == null} />
        <Pressable
          onPress={async () => {
            if (!(await signedInOrAsk())) return;
            onClose();
            countContactTap(turfId, 'whatsapp', 'turf_bar');
            void Linking.openURL(`https://wa.me/${whatsapp.digits}?text=${encodeURIComponent(`Hi, I found ${turfName} on TapTurf and would like to ask about playing there.`)}`).catch(() => {});
          }}
          accessibilityRole="button"
          hitSlop={8}
          style={styles.just}>
          <ThemedText type="smallBold" style={{ color: theme.link }}>
            {C.justMessage}
          </ThemedText>
        </Pressable>
      </View>
    </Sheet>
  );
}

function Pill({ label, sub, on, onPress, a11y }: { label: string; sub?: string; on: boolean; onPress: () => void; a11y?: string }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={a11y ?? label}
      accessibilityState={{ selected: on }}
      style={[styles.pill, on ? { backgroundColor: theme.primary, borderColor: theme.primary } : { borderColor: theme.border }]}>
      <ThemedText type="small" style={{ color: on ? '#fff' : theme.text, fontWeight: on ? 700 : 600 }}>
        {label}
      </ThemedText>
      {sub ? (
        <ThemedText type="small" style={{ color: on ? 'rgba(255,255,255,0.85)' : theme.textSecondary, fontSize: 12 }}>
          {sub}
        </ThemedText>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  body: { gap: Spacing.two, paddingBottom: Spacing.two },
  center: { textAlign: 'center' },
  row: { gap: Spacing.two },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  pill: { borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: 14, paddingVertical: 7, alignItems: 'center', minWidth: 56 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: Spacing.one },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  stepBtn: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 20, fontWeight: '700' },
  count: { minWidth: 64, textAlign: 'center', fontWeight: '700' },
  just: { alignSelf: 'center', paddingVertical: Spacing.one },
  noticeLine: { flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-start', paddingVertical: 2 },
  noticeText: { flex: 1, fontSize: 16, lineHeight: 22 },
  askBox: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.two, borderWidth: 1.5, borderRadius: 12, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two },
  noticeLead: { fontSize: 18, lineHeight: 24, textAlign: 'center' },
  flexText: { flex: 1 },
});
