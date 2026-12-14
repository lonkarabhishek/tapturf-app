import { router, Stack, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Segmented, Stepper, SwitchRow, TextField } from '@/components/inputs';
import { askSignIn } from '@/components/live-panel';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useBelowHeader } from '@/hooks/use-below-header';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { useSession } from '@/lib/auth';
import { addDaysIST, todayIST } from '@/lib/games';
import { maxGames, monthlyChoices, nextDays, repeatLabel, repeatProblem, repeatSummary, weekdayOf, WEEK_ORDER, type Repeat, type RepeatRule } from '@/shared/games/repeat';
import { addMinutes, HOST_SPORTS, hostGame, MAX_PLAYERS, MAX_PRICE, NOTES_MAX, searchTurfs, type Skill, type TurfPick } from '@/lib/host';
import { distanceKm, whereAmI } from '@/lib/location';
import { fetchNearTurfs, km } from '@/lib/turfs';
import { CITIES } from '@/shared/cities';
import { Icon, sportIconName, type IconName } from '@/components/icons';

/**
 * Host a game (the website's /game/create), one question at a time: the
 * sport (big tiles), where (turfs near you first, search, or any ground),
 * when (day, then start times by part of the day, and how long), players
 * and cost (defaults set, quick prices, a note only if wanted), then a
 * review card where any line can be changed. The same fields are sent as
 * before. Needs sign-in to post; the host is the first player. Params:
 * turfId, turfName (from a turf's page: the Where step is skipped); and from "Host again" on a past game:
 * sport, players, price, skill, start (HH:MM) and mins, which fill those fields (the day is left to pick).
 */

/** What "Host again" passed in, each kept only when it is one the form offers. */
function hostAgain(p: { sport?: string; players?: string; price?: string; skill?: string; start?: string; mins?: string }) {
  const n = (x?: string) => (x && /^\d{1,5}$/.test(x) ? Number(x) : null);
  const sport = HOST_SPORTS.find((s) => s.name === p.sport)?.name ?? null;
  const players = n(p.players);
  const mins = n(p.mins);
  return {
    sport,
    players: players && players >= 2 && players <= MAX_PLAYERS ? players : null,
    price: n(p.price),
    skill: (['all', 'beginner', 'intermediate', 'advanced'] as const).find((s) => s === p.skill) ?? null,
    start: p.start && /^\d{2}:\d{2}$/.test(p.start) ? p.start : null,
    mins: mins && DURATIONS.includes(mins) ? mins : null,
  };
}

const SKILLS: { value: Skill; label: string; long: string }[] = [
  { value: 'all', label: 'Any', long: 'all levels' },
  { value: 'beginner', label: 'Beginner', long: 'beginners' },
  { value: 'intermediate', label: 'Mid', long: 'intermediate' },
  { value: 'advanced', label: 'Pro', long: 'advanced' },
];
const STEPS = ['Sport', 'Where', 'When', 'Players', 'Post'];
const PRICES = [0, 50, 100, 150, 200, 300];
const DURATIONS = [60, 90, 120, 180];
const TOP_CITIES = CITIES.slice(0, 8);

/** Every half hour from 5 am to 11:30 pm. */
const TIMES = Array.from({ length: 38 }, (_, i) => {
  const m = 5 * 60 + i * 30;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
});

function clock(t: string) {
  const [h, m] = t.split(':').map(Number);
  const ampm = h >= 12 ? 'pm' : 'am';
  const h12 = h % 12 || 12;
  return m ? `${h12}:${String(m).padStart(2, '0')} ${ampm}` : `${h12} ${ampm}`;
}

function dayLabel(d: string, today: string) {
  if (d === today) return 'Today';
  if (d === addDaysIST(today, 1)) return 'Tomorrow';
  return new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
}

/** India's time now, "HH:MM". */
const nowIST = () => new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' });

export default function HostGameScreen() {
  const theme = useTheme();
  const below = useBelowHeader();
  const session = useSession();
  const params = useLocalSearchParams<{ turfId?: string; turfName?: string; sport?: string; players?: string; price?: string; skill?: string; start?: string; mins?: string }>();
  const again = hostAgain(params);
  const today = todayIST();
  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => addDaysIST(today, i)), [today]);

  const [sport, setSport] = useState<string>(again.sport ?? 'Football');
  const [maxPlayers, setMaxPlayers] = useState(again.players ?? 14);
  const [skill, setSkill] = useState<Skill>(again.skill ?? 'all');
  const [where, setWhere] = useState<'turf' | 'venue'>('turf');
  const [turf, setTurf] = useState<TurfPick | null>(params.turfId && params.turfName ? { id: String(params.turfId), name: String(params.turfName), area: null, city: null } : null);
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<TurfPick[]>([]);
  const [near, setNear] = useState<(TurfPick & { away: number | null })[]>([]);
  const [venue, setVenue] = useState({ name: '', address: '', area: '', city: '' });
  const [date, setDate] = useState(today);
  const [start, setStart] = useState<string | null>(again.start ?? null);
  const [duration, setDuration] = useState(again.mins ?? 60);
  // Repeat (the website's repeats): off, weekly or monthly; weekly days and every N weeks; monthly pick; ends.
  const [freq, setFreq] = useState<'off' | 'weekly' | 'monthly'>('off');
  const [weekDays, setWeekDays] = useState<number[] | null>(null);
  const [every, setEvery] = useState(1);
  const [monthPick, setMonthPick] = useState(0);
  const [endsAfter, setEndsAfter] = useState<number | null>(null);
  const [price, setPrice] = useState(again.price ? String(again.price) : '');
  const [notes, setNotes] = useState('');
  const [booked, setBooked] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showNotes, setShowNotes] = useState(false);

  // Turfs by name, as the host types.
  useEffect(() => {
    if (where !== 'turf' || turf) return;
    const q = query;
    const t = setTimeout(async () => setFound(q.trim().length >= 2 ? await searchTurfs(q) : []), 300);
    return () => clearTimeout(t);
  }, [query, where, turf]);

  // Nearby turfs, when the phone already allows location (no prompt here).
  useEffect(() => {
    let live = true;
    (async () => {
      const here = await whereAmI(false);
      if (!here || here === 'denied') return;
      const r = await fetchNearTurfs(here.lat, here.lng, 8);
      if (!live || !r.ok) return;
      setNear(
        r.body.turfs.map((t) => ({
          id: t.id,
          name: t.name,
          area: t.area ?? null,
          city: t.city ?? null,
          away: t.distanceKm ?? (t.lat != null && t.lng != null ? distanceKm(here, { lat: Number(t.lat), lng: Number(t.lng) }) : null),
        })),
      );
    })();
    return () => {
      live = false;
    };
  }, []);

  // Start times still ahead (today: from half an hour from now).
  const times = useMemo(() => {
    if (date !== today) return TIMES;
    const soon = addMinutes(nowIST(), 30);
    return TIMES.filter((t) => t >= soon);
  }, [date, today]);
  const startShown = start && times.includes(start) ? start : null;
  const end = startShown ? addMinutes(startShown, duration) : null;
  const repeatDays = weekDays ?? [weekdayOf(date)];
  const monthRules = monthlyChoices(date);
  const rule: RepeatRule | null = freq === 'weekly' ? { freq: 'weekly', interval: every, days: repeatDays } : freq === 'monthly' ? (monthRules[monthPick] ?? monthRules[0]) : null;
  const repeat: Repeat | null = rule ? { rule, ends: endsAfter ? { type: 'after', count: endsAfter } : { type: 'never' } } : null;
  const repeatWhy = repeat ? repeatProblem(repeat, date) : null;
  const upcoming = repeat && startShown && !repeatWhy ? nextDays(repeat, date, startShown, 3) : [];

  const priceNum = price.trim() === '' ? 0 : Number(price);
  const priceOk = Number.isFinite(priceNum) && priceNum >= 0 && priceNum <= MAX_PRICE && Math.round(priceNum * 100) === priceNum * 100;
  const venueOk = venue.name.trim().length >= 2 && venue.address.trim().length >= 5 && venue.city.trim().length >= 2;
  const placeOk = where === 'turf' ? !!turf : venueOk;
  const missing = !placeOk
    ? where === 'turf'
      ? 'Pick a turf.'
      : 'Add the venue name, address and city.'
    : !startShown
      ? 'Pick a start time.'
      : !priceOk
        ? `Price must be ₹0 to ₹${MAX_PRICE.toLocaleString('en-IN')}.`
        : null;

  const pickSport = (name: string) => {
    setSport(name);
    setMaxPlayers(HOST_SPORTS.find((s) => s.name === name)?.max ?? 10);
  };

  const submit = async () => {
    if (missing || !startShown || !end) {
      setError(missing);
      return;
    }
    if (!session && !(await askSignIn())) return;
    setSending(true);
    setError(null);
    const r = await hostGame(
      {
        sport,
        skill,
        maxPlayers,
        date,
        start: startShown,
        end,
        price: priceNum,
        notes: notes.slice(0, NOTES_MAX),
        booked,
        place: where === 'turf' && turf ? { turf } : { venue },
      },
      repeat,
    );
    setSending(false);
    if (r.ok) {
      haptic.celebrate();
      setPosted(true);
      // After the leave guard has turned off with the render this causes.
      await new Promise((done) => setTimeout(done, 0));
      // The game page opens the share sheet once it has loaded.
      router.replace({ pathname: '/game/[id]', params: { id: r.id, posted: '1' } });
    } else {
      haptic.error();
      setError(r.error);
    }
  };

  const pickTurf = (t: TurfPick) => {
    setTurf(t);
    setTimeout(() => go(2), 180);
  };

  // The steps: 0 sport, 1 where, 2 when, 3 players and cost, 4 check and post.
  const [step, setStep] = useState(0);
  // Leaving a game half made asks first (it is not saved anywhere until it is posted).
  const [posted, setPosted] = useState(false);
  // The guard must be off before the blocked back is repeated, or it blocks it again.
  const [leaving, setLeaving] = useState(false);
  usePreventRemove(step > 0 && !posted && !sending && !leaving, ({ repeat }) => {
    const leave = () => {
      setLeaving(true);
      repeat();
    };
    // Alert has no buttons on web, so the web build asks with the browser's own box.
    if (Platform.OS === 'web') {
      if (globalThis.confirm?.('Leave without posting? What you picked will be lost.')) leave();
      return;
    }
    Alert.alert('Leave without posting?', 'Your game is not posted yet, and what you picked will be lost.', [
      { text: 'Stay', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: leave },
    ]);
  });
  const go = (n: number) => {
    haptic.select();
    setError(null);
    setStep(n);
  };
  const stepOk = [true, placeOk, !!startShown && !repeatWhy, priceOk, !missing][step];
  const sportIcon = sportIconName(sport);
  const placeName = where === 'turf' ? (turf?.name ?? '') : venue.name.trim();
  const groups = [
    { label: 'Morning', from: '05:00', to: '12:00' },
    { label: 'Afternoon', from: '12:00', to: '17:00' },
    { label: 'Evening', from: '17:00', to: '21:00' },
    { label: 'Night', from: '21:00', to: '24:00' },
  ].map((g) => ({ ...g, list: times.filter((t) => t >= g.from && t < g.to) }));

  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <Stack.Screen options={{ title: 'Host a game' }} />
      <View {...below.props} style={[styles.progressWrap, { borderColor: theme.border, marginTop: below.top }]}>
        <View style={styles.progress}>
          {STEPS.map((label, i) => (
            <Pressable key={label} onPress={() => (i < step ? go(i) : undefined)} disabled={i >= step} accessibilityRole="button" accessibilityLabel={`Step ${i + 1}: ${label}`} style={styles.progressStep}>
              <View style={[styles.bar, { backgroundColor: i <= step ? theme.primary : theme.border }]} />
              <ThemedText type="small" style={{ color: i === step ? theme.text : theme.textSecondary, fontWeight: i === step ? 700 : 500, fontSize: 12 }}>
                {label}
              </ThemedText>
            </Pressable>
          ))}
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic">
        {step === 0 ? (
          <>
            <Title big="What are you playing?" small="Pick a sport. You can change anything before you post." />
            <View style={styles.tiles}>
              {HOST_SPORTS.map((x) => {
                const on = x.name === sport;
                return (
                  <Pressable
                    key={x.name}
                    onPress={() => {
                      pickSport(x.name);
                      setTimeout(() => go(params.turfId ? 2 : 1), 180);
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    style={({ pressed }) => [styles.tile, { backgroundColor: on ? theme.primary : theme.backgroundElement, borderColor: on ? theme.primary : theme.border }, pressed && styles.pressed]}>
                    <Icon name={sportIconName(x.name)} size={26} color={on ? '#fff' : theme.text} />
                    <ThemedText style={[styles.tileName, { color: on ? '#fff' : theme.text }]}>{x.name}</ThemedText>
                    <ThemedText type="small" style={{ color: on ? 'rgba(255,255,255,0.85)' : theme.textSecondary }}>
                      {`Up to ${x.max} players`}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}

        {step === 1 ? (
          <>
            <Title big="Where will you play?" small="Pick a TapTurf turf, or add any ground." />
            {where === 'turf' ? (
              <>
                {turf ? <TurfRow t={turf} on onPress={() => go(2)} /> : null}
                <TextField label="Search turfs" placeholder="Turf name or area" value={query} onChangeText={setQuery} autoCorrect={false} />
                {found.map((t) => (
                  <TurfRow key={t.id} t={t} on={t.id === turf?.id} onPress={() => pickTurf(t)} />
                ))}
                {query.trim().length >= 2 && !found.length ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    No turf by that name. Try another, or add your ground below.
                  </ThemedText>
                ) : null}
                {!query.trim() && near.length ? (
                  <>
                    <ThemedText style={styles.label}>Near you</ThemedText>
                    {near
                      .filter((t) => t.id !== turf?.id)
                      .map((t) => (
                        <TurfRow key={t.id} t={t} away={t.away} on={false} onPress={() => pickTurf(t)} />
                      ))}
                  </>
                ) : null}
                <Pressable onPress={() => setWhere('venue')} accessibilityRole="button" style={[styles.other, { borderColor: theme.border }]}>
                  <Icon name="pin" size={26} color={theme.text} />
                  <View style={styles.flex}>
                    <ThemedText type="smallBold">Somewhere else</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      A school ground, a society court, any place
                    </ThemedText>
                  </View>
                  <ThemedText style={{ color: theme.primary, fontWeight: 700 }}>›</ThemedText>
                </Pressable>
              </>
            ) : (
              <>
                <Pressable onPress={() => setWhere('turf')} accessibilityRole="button" hitSlop={8}>
                  <ThemedText type="smallBold" style={{ color: theme.primary }}>
                    ‹ Pick a TapTurf turf instead
                  </ThemedText>
                </Pressable>
                <TextField label="Ground name" placeholder="e.g. Sunrise School ground" value={venue.name} onChangeText={(v) => setVenue({ ...venue, name: v })} maxLength={80} />
                <TextField label="Address" placeholder="Street, landmark" value={venue.address} onChangeText={(v) => setVenue({ ...venue, address: v })} maxLength={200} />
                <TextField label="Area (optional)" placeholder="e.g. Baner" value={venue.area} onChangeText={(v) => setVenue({ ...venue, area: v })} maxLength={60} />
                <ThemedText style={styles.label}>City</ThemedText>
                <View style={styles.chips}>
                  {TOP_CITIES.map((c) => (
                    <Chip key={c.id} on={venue.city.trim().toLowerCase() === c.label.toLowerCase()} label={c.label} onPress={() => setVenue({ ...venue, city: c.label })} />
                  ))}
                </View>
                <TextField label="Or type the city" placeholder="e.g. Nashik" value={venue.city} onChangeText={(v) => setVenue({ ...venue, city: v })} maxLength={60} />
                <ThemedText type="small" themeColor="textSecondary">
                  No phone numbers, emails or links here: players reach you through TapTurf.
                </ThemedText>
              </>
            )}
          </>
        ) : null}

        {step === 2 ? (
          <>
            <Title big="When?" small={startShown && end ? `${dayLabel(date, today)}, ${clock(startShown)} to ${clock(end)}` : 'Pick a day and a start time.'} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip} style={styles.bleed}>
              {days.map((d) => {
                const on = d === date;
                const label = dayLabel(d, today);
                const [top, ...rest] = label.split(' ');
                return (
                  <Pressable
                    key={d}
                    onPress={() => setDate(d)}
                    accessibilityRole="radio"
                    accessibilityLabel={label}
                    accessibilityState={{ selected: on }}
                    style={[styles.day, { backgroundColor: on ? theme.primary : theme.backgroundElement, borderColor: on ? theme.primary : theme.border }]}>
                    <ThemedText type="smallBold" style={{ color: on ? '#fff' : theme.text }}>
                      {top.replace(',', '')}
                    </ThemedText>
                    <ThemedText type="small" style={{ color: on ? 'rgba(255,255,255,0.85)' : theme.textSecondary, fontSize: 12 }}>
                      {rest.join(' ') || ' '}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </ScrollView>
            {!times.length ? (
              <ThemedText type="small" themeColor="textSecondary">
                Too late for a game today. Pick another day.
              </ThemedText>
            ) : null}
            {groups
              .filter((g) => g.list.length)
              .map((g) => (
                <View key={g.label} style={styles.group}>
                  <ThemedText style={styles.label}>{g.label}</ThemedText>
                  <View style={styles.chips}>
                    {g.list.map((t) => (
                      <Chip key={t} on={t === startShown} label={clock(t)} onPress={() => setStart(t)} />
                    ))}
                  </View>
                </View>
              ))}
            <ThemedText style={styles.label}>How long</ThemedText>
            <View style={styles.chips}>
              {DURATIONS.map((m) => (
                <Chip key={m} on={m === duration} label={m % 60 ? `${Math.floor(m / 60)}½ hours` : m === 60 ? '1 hour' : `${m / 60} hours`} onPress={() => setDuration(m)} />
              ))}
            </View>
            <ThemedText style={styles.label}>Repeat</ThemedText>
            <View style={styles.chips}>
              <Chip on={freq === 'off'} label="Just this once" onPress={() => setFreq('off')} />
              <Chip on={freq === 'weekly'} label="Every week" onPress={() => setFreq('weekly')} />
              <Chip on={freq === 'monthly'} label="Every month" onPress={() => setFreq('monthly')} />
            </View>
            {freq === 'weekly' ? (
              <>
                <View style={styles.chips}>
                  {WEEK_ORDER.map((d) => (
                    <Chip
                      key={d}
                      on={repeatDays.includes(d)}
                      label={['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]}
                      onPress={() => setWeekDays(repeatDays.includes(d) ? repeatDays.filter((x) => x !== d) : [...repeatDays, d])}
                    />
                  ))}
                </View>
                <View style={styles.chips}>
                  {[1, 2, 3, 4].map((n) => (
                    <Chip key={n} on={every === n} label={n === 1 ? 'Each week' : `Every ${n} weeks`} onPress={() => setEvery(n)} />
                  ))}
                </View>
              </>
            ) : null}
            {freq === 'monthly' ? (
              <View style={styles.chips}>
                {monthRules.map((r, i) => (
                  <Chip key={i} on={monthPick === i} label={repeatLabel(r)} onPress={() => setMonthPick(i)} />
                ))}
              </View>
            ) : null}
            {repeat ? (
              <>
                <View style={styles.chips}>
                  <Chip on={!endsAfter} label="Keeps going" onPress={() => setEndsAfter(null)} />
                  {[4, 8, 12]
                    .filter((n) => rule && n <= maxGames(rule, date))
                    .map((n) => (
                      <Chip key={n} on={endsAfter === n} label={`${n} games`} onPress={() => setEndsAfter(n)} />
                    ))}
                </View>
                <ThemedText type="small" themeColor={repeatWhy ? undefined : 'textSecondary'} style={repeatWhy ? { color: theme.danger } : undefined}>
                  {repeatWhy
                    ? 'Pick at least one day, and a repeat that makes 2 or more games.'
                    : `${repeatSummary(repeat, date, startShown, end)}.${upcoming.length ? ` Next: ${upcoming.map((d) => dayLabel(d, today)).join(' · ')}.` : ''} Games go up 4 weeks ahead; players join each one on its own.`}
                </ThemedText>
              </>
            ) : null}
          </>
        ) : null}

        {step === 3 ? (
          <>
            <Title big="Players and cost" small="Sensible defaults are set. Change what you need." />
            <Stepper label="Players in all (you count as one)" value={maxPlayers} min={2} max={MAX_PLAYERS} onChange={(v) => setMaxPlayers(v ?? 2)} />
            <ThemedText style={styles.label}>Level</ThemedText>
            <Segmented options={SKILLS} value={skill} onChange={setSkill} />
            <ThemedText style={styles.label}>Each player pays</ThemedText>
            <View style={styles.chips}>
              {PRICES.map((v) => (
                <Chip key={v} on={price === String(v) || (v === 0 && price === '')} label={v ? `₹${v}` : 'Free'} onPress={() => setPrice(v ? String(v) : '')} />
              ))}
            </View>
            <TextField
              label="Or type an amount (₹)"
              placeholder="e.g. 120"
              keyboardType="numeric"
              value={price}
              onChangeText={(v) => setPrice(v.replace(/[^0-9.]/g, ''))}
              error={price && !priceOk ? `₹0 to ₹${MAX_PRICE.toLocaleString('en-IN')}` : null}
            />
            <SwitchRow label="The turf is already booked" value={booked} onChange={setBooked} />
            {showNotes || notes ? (
              <TextField label="Notes (optional)" placeholder="Bring white and dark tees, bibs provided…" value={notes} onChangeText={setNotes} multiline maxLength={NOTES_MAX} hint={`${notes.length}/${NOTES_MAX}`} />
            ) : (
              <Pressable onPress={() => setShowNotes(true)} accessibilityRole="button" hitSlop={8}>
                <ThemedText type="smallBold" style={{ color: theme.primary }}>
                  ＋ Add a note for players
                </ThemedText>
              </Pressable>
            )}
          </>
        ) : null}

        {step === 4 ? (
          <>
            <Title big="Ready to post?" small="Tap any line to change it." />
            <View style={[styles.review, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
              <Icon name={sportIcon} size={36} color={theme.text} />
              <ThemedText style={styles.reviewTitle}>{sport}</ThemedText>
              <ReviewLine icon="pin" text={placeName || 'Pick a place'} onPress={() => go(1)} />
              <ReviewLine icon="calendar" text={startShown && end ? `${dayLabel(date, today)}, ${clock(startShown)} to ${clock(end)}` : 'Pick a time'} onPress={() => go(2)} />
              {repeat && !repeatWhy ? <ReviewLine icon="calendar" text={repeatSummary(repeat, date, startShown, end)} onPress={() => go(2)} /> : null}
              <ReviewLine icon="people" text={`${maxPlayers} players · ${SKILLS.find((x) => x.value === skill)?.long}`} onPress={() => go(3)} />
              <ReviewLine icon="rupee" text={`${priceNum ? `₹${priceNum.toLocaleString('en-IN')} each` : 'Free to join'}${booked ? ' · turf booked' : ''}`} onPress={() => go(3)} />
              {notes.trim() ? <ReviewLine icon="note" text={notes.trim()} onPress={() => go(3)} /> : null}
            </View>
            <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
              You are the first player. Players ask to join, and you say yes or no.
            </ThemedText>
          </>
        ) : null}

        {error ? <ThemedText style={{ color: theme.danger, fontWeight: 600 }}>{error}</ThemedText> : null}
      </ScrollView>

      <View style={[styles.footer, { borderColor: theme.border, backgroundColor: theme.background }]}>
        {step > 0 ? (
          <Pressable onPress={() => go(step === 2 && params.turfId ? 0 : step - 1)} accessibilityRole="button" style={[styles.back, { borderColor: theme.border }]}>
            <ThemedText type="smallBold">Back</ThemedText>
          </Pressable>
        ) : null}
        <View style={styles.flex}>
          {step < 4 ? (
            <Button
              label={stepOk ? 'Next' : step === 1 ? (where === 'turf' ? 'Pick a turf' : 'Add name, address, city') : step === 2 ? 'Pick a start time' : 'Fix the price'}
              onPress={() => go(step + 1)}
              disabled={!stepOk}
            />
          ) : (
            <Button label={session ? 'Post the game' : 'Sign in and post'} onPress={submit} loading={sending} disabled={!!missing} />
          )}
        </View>
      </View>
    </View>
  );
}

function Title({ big, small }: { big: string; small: string }) {
  return (
    <View style={styles.title}>
      <ThemedText style={styles.titleBig}>{big}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {small}
      </ThemedText>
    </View>
  );
}

function Chip({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      hitSlop={6}
      style={[styles.chip, { backgroundColor: on ? theme.primary : theme.backgroundElement, borderColor: on ? theme.primary : theme.border }]}>
      <ThemedText type="small" style={{ color: on ? '#fff' : theme.text, fontWeight: on ? 700 : 600 }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

function TurfRow({ t, away, on, onPress }: { t: TurfPick; away?: number | null; on: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      accessibilityLabel={`Pick ${t.name}`}
      style={({ pressed }) => [styles.turfRow, { backgroundColor: on ? theme.backgroundSelected : theme.backgroundElement, borderColor: on ? theme.primary : theme.border }, pressed && styles.pressed]}>
      <Icon name="venue" size={26} color={theme.text} />
      <View style={styles.flex}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {t.name}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {[t.area, t.city ? t.city.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()) : null, away != null ? km(away) : null].filter(Boolean).join(' · ') || 'TapTurf turf'}
        </ThemedText>
      </View>
      <ThemedText style={{ color: theme.primary, fontWeight: 800 }}>{on ? '✓' : '›'}</ThemedText>
    </Pressable>
  );
}

function ReviewLine({ icon, text, onPress }: { icon: IconName; text: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${text}. Change`} style={[styles.reviewLine, { borderColor: theme.border }]}>
      <Icon name={icon} size={18} color={theme.textSecondary} />
      <ThemedText style={styles.flex} numberOfLines={3}>
        {text}
      </ThemedText>
      <ThemedText type="small" style={{ color: theme.primary, fontWeight: 700 }}>
        Change
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pressed: { opacity: 0.85 },
  progressWrap: { borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two },
  progress: { flexDirection: 'row', gap: 6 },
  progressStep: { flex: 1, gap: 4 },
  bar: { height: 4, borderRadius: 2 },
  page: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six },
  title: { gap: 4 },
  titleBig: { fontSize: 26, lineHeight: 32, fontWeight: '800' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  tile: { flexBasis: '47%', flexGrow: 1, borderWidth: 1, borderRadius: 20, padding: Spacing.three, gap: 2, minHeight: 112, justifyContent: 'flex-end' },
  tileIcon: { fontSize: 34, lineHeight: 42 },
  tileName: { fontSize: 17, fontWeight: '800' },
  label: { fontSize: 15, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { borderRadius: Radius.pill, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 9 },
  strip: { gap: Spacing.two, paddingHorizontal: Spacing.three },
  bleed: { marginHorizontal: -Spacing.three },
  day: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 8, alignItems: 'center', minWidth: 72 },
  group: { gap: Spacing.two },
  turfRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, borderWidth: 1, borderRadius: 16, padding: Spacing.three },
  other: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, borderWidth: 1, borderStyle: 'dashed', borderRadius: 16, padding: Spacing.three },
  big: { fontSize: 24, lineHeight: 30 },
  review: { borderWidth: 1, borderRadius: 24, padding: Spacing.three, gap: 2 },
  reviewIcon: { fontSize: 40, lineHeight: 48 },
  reviewTitle: { fontSize: 22, fontWeight: '800', marginBottom: Spacing.one },
  reviewLine: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 12 },
  center: { textAlign: 'center' },
  footer: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingHorizontal: Spacing.three, paddingTop: Spacing.two, paddingBottom: Spacing.four, borderTopWidth: StyleSheet.hairlineWidth },
  back: { borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: 20, minHeight: 48, justifyContent: 'center' },
});
