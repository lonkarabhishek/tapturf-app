import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Segmented, Stepper, SwitchRow, TextField } from '@/components/inputs';
import { askSignIn } from '@/components/live-panel';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSession } from '@/lib/auth';
import { addDaysIST, todayIST } from '@/lib/games';
import { addMinutes, HOST_SPORTS, hostGame, MAX_PLAYERS, MAX_PRICE, NOTES_MAX, searchTurfs, type Skill, type TurfPick } from '@/lib/host';
import { distanceKm, whereAmI } from '@/lib/location';
import { fetchNearTurfs, km } from '@/lib/turfs';
import { CITIES } from '@/shared/cities';

/**
 * Host a game (the website's /game/create): sport, where (a TapTurf turf,
 * searched or nearby, or a venue typed in), when, how many players, the
 * level, the price each and notes. Needs sign-in; the host is the first
 * player. Params: turfId, turfName (from a turf's page).
 */

const SKILLS: { value: Skill; label: string }[] = [
  { value: 'all', label: 'Any' },
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Mid' },
  { value: 'advanced', label: 'Pro' },
];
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
  const session = useSession();
  const params = useLocalSearchParams<{ turfId?: string; turfName?: string }>();
  const today = todayIST();
  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => addDaysIST(today, i)), [today]);

  const [sport, setSport] = useState<string>('Football');
  const [maxPlayers, setMaxPlayers] = useState(14);
  const [skill, setSkill] = useState<Skill>('all');
  const [where, setWhere] = useState<'turf' | 'venue'>('turf');
  const [turf, setTurf] = useState<TurfPick | null>(
    params.turfId && params.turfName ? { id: String(params.turfId), name: String(params.turfName), area: null, city: null } : null,
  );
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<TurfPick[]>([]);
  const [near, setNear] = useState<(TurfPick & { away: number | null })[]>([]);
  const [venue, setVenue] = useState({ name: '', address: '', area: '', city: '' });
  const [date, setDate] = useState(today);
  const [start, setStart] = useState<string | null>(null);
  const [duration, setDuration] = useState(60);
  const [price, setPrice] = useState('');
  const [notes, setNotes] = useState('');
  const [booked, setBooked] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  const priceNum = price.trim() === '' ? 0 : Number(price);
  const priceOk = Number.isFinite(priceNum) && priceNum >= 0 && priceNum <= MAX_PRICE && Math.round(priceNum * 100) === priceNum * 100;
  const venueOk = venue.name.trim().length >= 2 && venue.address.trim().length >= 5 && venue.city.trim().length >= 2;
  const placeOk = where === 'turf' ? !!turf : venueOk;
  const missing = !placeOk ? (where === 'turf' ? 'Pick a turf.' : 'Add the venue name, address and city.') : !startShown ? 'Pick a start time.' : !priceOk ? `Price must be ₹0 to ₹${MAX_PRICE.toLocaleString('en-IN')}.` : null;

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
    const r = await hostGame({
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
    });
    setSending(false);
    if (r.ok) {
      router.replace({ pathname: '/game/[id]', params: { id: r.id } });
      setTimeout(() => Alert.alert('Your game is up', 'Share it so players can ask to join. Requests show on the game and on the Me tab.'), 400);
    } else setError(r.error);
  };

  const Chip = ({ on, label, onPress, wide }: { on: boolean; label: string; onPress: () => void; wide?: boolean }) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      style={[styles.chip, wide && styles.wide, { backgroundColor: on ? theme.primary : theme.backgroundSelected }]}>
      <ThemedText type="small" style={{ color: on ? '#fff' : theme.text, fontWeight: on ? 700 : 500 }}>
        {label}
      </ThemedText>
    </Pressable>
  );

  const TurfRow = ({ t, away }: { t: TurfPick; away?: number | null }) => (
    <Card onPress={() => setTurf(t)} style={styles.turfRow} accessibilityLabel={`Pick ${t.name}`}>
      <View style={styles.flex}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {t.name}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {[t.area, t.city ? t.city.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()) : null, away != null ? km(away) : null].filter(Boolean).join(' · ')}
        </ThemedText>
      </View>
      <ThemedText style={{ color: theme.primary, fontWeight: 700 }}>Pick</ThemedText>
    </Card>
  );

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Host a game' }} />

      <Section title="Sport">
        <View style={styles.chips}>
          {HOST_SPORTS.map((s) => (
            <Chip key={s.name} on={s.name === sport} label={`${s.icon} ${s.name}`} onPress={() => pickSport(s.name)} />
          ))}
        </View>
      </Section>

      <Section title="Where">
        <Segmented
          options={[
            { value: 'turf', label: 'A TapTurf turf' },
            { value: 'venue', label: 'Somewhere else' },
          ]}
          value={where}
          onChange={(v) => setWhere(v)}
        />
        {where === 'turf' ? (
          turf ? (
            <Card style={styles.turfRow}>
              <ThemedText style={styles.big}>🏟️</ThemedText>
              <View style={styles.flex}>
                <ThemedText type="smallBold">{turf.name}</ThemedText>
                {turf.area || turf.city ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    {[turf.area, turf.city ? turf.city.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()) : null].filter(Boolean).join(', ')}
                  </ThemedText>
                ) : null}
              </View>
              <Pressable onPress={() => setTurf(null)} hitSlop={8} accessibilityRole="button">
                <ThemedText style={{ color: theme.primary, fontWeight: 700 }}>Change</ThemedText>
              </Pressable>
            </Card>
          ) : (
            <>
              <TextField label="Search turfs" placeholder="Turf name or area" value={query} onChangeText={setQuery} autoCorrect={false} />
              {found.map((t) => (
                <TurfRow key={t.id} t={t} />
              ))}
              {query.trim().length >= 2 && !found.length ? (
                <ThemedText type="small" themeColor="textSecondary">
                  No turf found. Try another name, or pick Somewhere else.
                </ThemedText>
              ) : null}
              {!query.trim() && near.length ? (
                <>
                  <ThemedText type="small" themeColor="textSecondary">
                    Near you
                  </ThemedText>
                  {near.map((t) => (
                    <TurfRow key={t.id} t={t} away={t.away} />
                  ))}
                </>
              ) : null}
            </>
          )
        ) : (
          <>
            <TextField label="Venue name" placeholder="e.g. Sunrise School ground" value={venue.name} onChangeText={(v) => setVenue({ ...venue, name: v })} maxLength={80} />
            <TextField label="Address" placeholder="Street, landmark" value={venue.address} onChangeText={(v) => setVenue({ ...venue, address: v })} maxLength={200} />
            <TextField label="Area (optional)" placeholder="e.g. Baner" value={venue.area} onChangeText={(v) => setVenue({ ...venue, area: v })} maxLength={60} />
            <TextField label="City" placeholder="e.g. Pune" value={venue.city} onChangeText={(v) => setVenue({ ...venue, city: v })} maxLength={60} />
            <View style={styles.chips}>
              {TOP_CITIES.map((c) => (
                <Chip key={c.id} on={venue.city.trim().toLowerCase() === c.label.toLowerCase()} label={c.label} onPress={() => setVenue({ ...venue, city: c.label })} />
              ))}
            </View>
            <ThemedText type="small" themeColor="textSecondary">
              No phone numbers, emails or links in these: players reach you through TapTurf.
            </ThemedText>
          </>
        )}
      </Section>

      <Section title="When">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
          {days.map((d) => (
            <Chip key={d} on={d === date} label={dayLabel(d, today)} onPress={() => setDate(d)} />
          ))}
        </ScrollView>
        <ThemedText type="small" themeColor="textSecondary">
          Starts at
        </ThemedText>
        {times.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
            {times.map((t) => (
              <Chip key={t} on={t === startShown} label={clock(t)} onPress={() => setStart(t)} />
            ))}
          </ScrollView>
        ) : (
          <ThemedText type="small" themeColor="textSecondary">
            Too late for a game today. Pick another day.
          </ThemedText>
        )}
        <ThemedText type="small" themeColor="textSecondary">
          How long
        </ThemedText>
        <View style={styles.chips}>
          {DURATIONS.map((m) => (
            <Chip key={m} on={m === duration} label={m % 60 ? `${Math.floor(m / 60)}½ hr` : `${m / 60} hr`} onPress={() => setDuration(m)} />
          ))}
        </View>
        {startShown && end ? (
          <ThemedText type="smallBold" style={{ color: theme.primary }}>
            {dayLabel(date, today)}, {clock(startShown)} to {clock(end)}
          </ThemedText>
        ) : null}
      </Section>

      <Section title="Players">
        <Stepper label="Players in all (you count as one)" value={maxPlayers} min={2} max={MAX_PLAYERS} onChange={(v) => setMaxPlayers(v ?? 2)} />
        <ThemedText type="small" themeColor="textSecondary">
          Level
        </ThemedText>
        <Segmented options={SKILLS} value={skill} onChange={setSkill} />
      </Section>

      <Section title="Cost and notes">
        <TextField
          label="Price per player (₹)"
          placeholder="0 for free"
          keyboardType="numeric"
          value={price}
          onChangeText={(v) => setPrice(v.replace(/[^0-9.]/g, ''))}
          error={price && !priceOk ? `₹0 to ₹${MAX_PRICE.toLocaleString('en-IN')}` : null}
        />
        <SwitchRow label="The turf is already booked" value={booked} onChange={setBooked} />
        <TextField
          label="Notes (optional)"
          placeholder="Bring white and dark tees, bibs provided…"
          value={notes}
          onChangeText={setNotes}
          multiline
          maxLength={NOTES_MAX}
          hint={`${notes.length}/${NOTES_MAX}`}
        />
      </Section>

      {error ? <ThemedText style={{ color: theme.accent, fontWeight: 600 }}>{error}</ThemedText> : null}
      <View style={styles.row}>
        <Button label={session ? 'Put the game up' : 'Sign in and put it up'} onPress={submit} loading={sending} disabled={!!missing} />
      </View>
      {missing ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
          {missing}
        </ThemedText>
      ) : null}
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <ThemedText style={styles.sectionTitle}>{title}</ThemedText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: Spacing.two },
  sectionTitle: { fontSize: 18, fontWeight: 800 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  strip: { gap: Spacing.two, paddingVertical: 2 },
  chip: { borderRadius: Radius.pill, paddingHorizontal: 14, paddingVertical: 9 },
  wide: { minWidth: 90, alignItems: 'center' },
  turfRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  flex: { flex: 1, gap: 2 },
  big: { fontSize: 26, lineHeight: 32 },
  row: { flexDirection: 'row' },
  center: { textAlign: 'center' },
});
