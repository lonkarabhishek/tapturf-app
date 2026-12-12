import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { MedalCoin } from '@/components/medal';
import { MedalSheet } from '@/components/medal-sheet';
import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSession } from '@/lib/auth';
import { fetchProfile } from '@/lib/me';
import { fetchPassport, shortDay, type Passport, type PassportMedal, type Person, type PlaceStamp, type TurfStamp } from '@/lib/passport';

/**
 * What the Home number tiles open: Games (turfs and sports played), Turfers
 * (the people played with) and Medals (earned and still to earn). One read
 * of /api/me/passport feeds all three.
 */

type Tab = 'games' | 'turfers' | 'medals';
const TABS: { key: Tab; label: string }[] = [
  { key: 'games', label: 'Games' },
  { key: 'turfers', label: 'Turfers' },
  { key: 'medals', label: 'Medals' },
];
const TITLE: Record<Tab, string> = { games: 'Your games', turfers: 'Your Turfers', medals: 'Your medals' };
const SPORT_ICON: Record<string, string> = { cricket: '🏏', 'box cricket': '🏏', box_cricket: '🏏', football: '⚽', badminton: '🏸', pickleball: '🏓', tennis: '🎾', basketball: '🏀', volleyball: '🏐' };
const sportIcon = (s: string) => SPORT_ICON[s.toLowerCase()] ?? '🎯';
const times = (n: number) => (n === 1 ? '1 game' : `${n} games`);

type State = { kind: 'loading' } | { kind: 'ok'; data: Passport } | { kind: 'error'; login: boolean; error: string };

export default function PassportScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const first: Tab = params.tab === 'turfers' || params.tab === 'medals' ? params.tab : 'games';
  const [tab, setTab] = useState<Tab>(first);
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const r = await fetchPassport();
    setState(r.ok ? { kind: 'ok', data: r.data } : { kind: 'error', login: r.login, error: r.error });
  }, []);

  // Wait until the saved sign-in is read, so a cold open does not ask before the token is there.
  const session = useSession();
  useEffect(() => {
    if (session === undefined) return;
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load, session]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: TITLE[tab] }} />
      <Tabs tab={tab} setTab={setTab} data={state.kind === 'ok' ? state.data : null} />
      {state.kind === 'loading' ? <Loading /> : null}
      {state.kind === 'error' ? (
        state.login ? (
          <Notice title="Sign in to see this" body="Your games, Turfers and medals come from your TapTurf account. Sign in on the Me tab." actionLabel="Go to sign in" onRetry={() => router.push('/me')} />
        ) : (
          <Notice title="Could not load" body={state.error} onRetry={() => void load()} />
        )
      ) : null}
      {state.kind === 'ok' && tab === 'games' ? <GamesTab p={state.data} /> : null}
      {state.kind === 'ok' && tab === 'turfers' ? <TurfersTab people={state.data.people} /> : null}
      {state.kind === 'ok' && tab === 'medals' ? <MedalsTab medals={state.data.medals} /> : null}
    </Screen>
  );
}

function Tabs({ tab, setTab, data }: { tab: Tab; setTab: (t: Tab) => void; data: Passport | null }) {
  const theme = useTheme();
  const count: Record<Tab, number | null> = {
    games: data ? data.numbers.games : null,
    turfers: data ? Math.max(data.turfers, data.people.length) : null,
    medals: data ? data.medals.filter((m) => m.earned).length : null,
  };
  return (
    <View style={[styles.tabs, { borderColor: theme.border }]} accessibilityRole="tablist">
      {TABS.map((t) => {
        const on = t.key === tab;
        const n = count[t.key];
        return (
          <Pressable key={t.key} onPress={() => setTab(t.key)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={styles.tab}>
            <View style={styles.tabLabelRow}>
              <ThemedText numberOfLines={1} style={[styles.tabLabel, { color: on ? theme.text : theme.textSecondary, fontWeight: on ? 700 : 500 }]}>
                {t.label}
              </ThemedText>
              {n ? (
                <View style={[styles.count, { backgroundColor: on ? theme.primary : theme.accent }]}>
                  <ThemedText style={[styles.countText, !on && { color: theme.onAccent }]}>{n > 99 ? '99+' : String(n)}</ThemedText>
                </View>
              ) : null}
            </View>
            <View style={[styles.tabBar, { backgroundColor: on ? theme.primary : 'transparent' }]} />
          </Pressable>
        );
      })}
    </View>
  );
}

// ── Games ──────────────────────────────────────────────────────────────

function GamesTab({ p }: { p: Passport }) {
  const n = p.numbers;
  if (!n.games) return <Notice title="No games yet" body="Games you play through TapTurf show here: the turfs, the sports and the cities." />;
  return (
    <View style={styles.stack}>
      <View style={styles.grid}>
        <Big n={n.games} label={n.games === 1 ? 'Game played' : 'Games played'} />
        <Big n={n.hosted} label="Hosted" />
        <Big n={n.turfs} label={n.turfs === 1 ? 'Turf' : 'Turfs'} />
        <Big n={n.cities} label={n.cities === 1 ? 'City' : 'Cities'} />
      </View>
      {p.sports.length ? (
        <Section title="Sports">
          <View style={styles.chips}>
            {p.sports.map((s) => (
              <SportChip key={s.key} s={s} />
            ))}
          </View>
        </Section>
      ) : null}
      {p.turfs.length ? (
        <Section title="Turfs you played at">
          <View style={styles.list}>
            {p.turfs.map((t) => (
              <TurfRow key={t.turfId} t={t} />
            ))}
          </View>
        </Section>
      ) : null}
      {p.cities.length > 1 ? (
        <Section title="Cities">
          <View style={styles.chips}>
            {p.cities.map((c) => (
              <Chip key={c.key} text={`📍 ${c.label} · ${times(c.games)}`} />
            ))}
          </View>
        </Section>
      ) : null}
    </View>
  );
}

function Big({ n, label }: { n: number; label: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.big, { backgroundColor: theme.backgroundElement }]}>
      <ThemedText style={styles.bigN}>{n}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
    </View>
  );
}

function SportChip({ s }: { s: PlaceStamp }) {
  return <Chip text={`${sportIcon(s.label)} ${s.label} · ${times(s.games)}`} />;
}

function Chip({ text }: { text: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.chip, { backgroundColor: theme.backgroundElement }]}>
      <ThemedText style={styles.chipText}>{text}</ThemedText>
    </View>
  );
}

function TurfRow({ t }: { t: TurfStamp }) {
  const theme = useTheme();
  const where = [t.cityLabel, times(t.games), t.last ? `last ${shortDay(t.last)}` : ''].filter(Boolean).join(' · ');
  return (
    <Card onPress={() => router.push({ pathname: '/turf/[id]', params: { id: t.turfId } })} accessibilityLabel={`${t.name}, ${where}`} style={styles.row}>
      <View style={[styles.rowIcon, { backgroundColor: theme.backgroundSelected }]}>
        <ThemedText style={styles.rowEmoji}>{t.sport ? sportIcon(t.sport) : '🏟️'}</ThemedText>
      </View>
      <View style={styles.rowText}>
        <ThemedText style={styles.rowTitle} numberOfLines={1}>
          {t.name}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {where}
        </ThemedText>
      </View>
      <ThemedText themeColor="textSecondary">›</ThemedText>
    </Card>
  );
}

// ── Turfers ────────────────────────────────────────────────────────────

function TurfersTab({ people }: { people: Person[] }) {
  if (!people.length) return <Notice title="No Turfers yet" body="People you play games with on TapTurf show here." />;
  return (
    <View style={styles.stack}>
      <ThemedText type="small" themeColor="textSecondary">
        The people you played with, most games together first.
      </ThemedText>
      <View style={styles.list}>
        {people.map((p) => (
          <PersonRow key={p.key} p={p} />
        ))}
      </View>
    </View>
  );
}

function PersonRow({ p }: { p: Person }) {
  const line = [`${times(p.together)} together`, p.last ? `last ${shortDay(p.last)}` : ''].filter(Boolean).join(' · ');
  const open = p.username
    ? () =>
        router.push({
          pathname: '/u/[username]',
          params: { username: p.username ?? '', together: String(p.together), ...(p.last ? { last: p.last } : {}), ...(p.medal ? { medal: p.medal } : {}) },
        })
    : undefined;
  return (
    <Card onPress={open} accessibilityLabel={`${p.name}, ${line}${open ? ', open profile' : ''}`} style={styles.row}>
      <View>
        {p.photo ? (
          <Image source={{ uri: p.photo }} style={styles.avatar} contentFit="cover" />
        ) : (
          <LinearGradient colors={['#4E7A5E', '#2A3B30']} style={styles.avatar}>
            <ThemedText style={styles.initial}>{p.name.slice(0, 1).toUpperCase()}</ThemedText>
          </LinearGradient>
        )}
        {p.medal ? (
          <View style={styles.badge}>
            <MedalCoin id={p.medal} size={20} />
          </View>
        ) : null}
      </View>
      <View style={styles.rowText}>
        <ThemedText style={styles.rowTitle} numberOfLines={1}>
          {p.name}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {line}
        </ThemedText>
      </View>
      {open ? <ThemedText themeColor="textSecondary">›</ThemedText> : null}
    </Card>
  );
}

// ── Medals ─────────────────────────────────────────────────────────────

function MedalsTab({ medals }: { medals: PassportMedal[] }) {
  const [open, setOpen] = useState<PassportMedal | null>(null);
  const [username, setUsername] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void fetchProfile().then((r) => live && r.ok && setUsername(r.data?.username ?? null));
    return () => {
      live = false;
    };
  }, []);
  if (!medals.length) return <Notice title="No medals to show" body="TapTurf did not send any medals. Pull down to try again." />;
  const earned = medals.filter((m) => m.earned).sort((a, b) => (b.earnedOn ?? '').localeCompare(a.earnedOn ?? ''));
  const locked = medals.filter((m) => !m.earned).sort((a, b) => b.progress - a.progress);
  return (
    <View style={styles.stack}>
      {earned.length ? (
        <Section title={`Earned · ${earned.length}`}>
          <View style={styles.list}>
            {earned.map((m) => (
              <MedalRow key={m.id} m={m} onPress={() => setOpen(m)} />
            ))}
          </View>
        </Section>
      ) : null}
      {locked.length ? (
        <Section title={`To earn · ${locked.length}`}>
          <View style={styles.list}>
            {locked.map((m) => (
              <MedalRow key={m.id} m={m} onPress={() => setOpen(m)} />
            ))}
          </View>
        </Section>
      ) : null}
      <MedalSheet medal={open} username={username} onClose={() => setOpen(null)} />
    </View>
  );
}

function MedalRow({ m, onPress }: { m: PassportMedal; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Card style={styles.row} onPress={onPress} accessibilityLabel={`${m.name}, ${m.earned ? `earned ${shortDay(m.earnedOn ?? '')}` : m.need}`}>
      <View style={m.earned ? null : styles.dim}>
        <MedalCoin id={m.id} size={46} />
      </View>
      <View style={styles.rowText}>
        <ThemedText style={styles.rowTitle} numberOfLines={1}>
          {m.name}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
          {m.earned ? [m.blurb, m.earnedOn ? `Earned ${shortDay(m.earnedOn)}` : ''].filter(Boolean).join(' · ') : m.need || m.blurb}
        </ThemedText>
        {m.earned ? null : (
          <View style={[styles.track, { backgroundColor: theme.backgroundSelected }]}>
            <View style={[styles.fill, { width: `${Math.round(m.progress * 100)}%`, backgroundColor: theme.primary }]} />
          </View>
        )}
      </View>
    </Card>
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
  tabs: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth },
  tab: { flex: 1, alignItems: 'center', paddingTop: Spacing.two },
  tabLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingBottom: Spacing.two },
  tabLabel: { fontSize: 15, lineHeight: 20 },
  count: { minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' },
  countText: { color: '#fff', fontSize: 11, lineHeight: 14, fontWeight: 800 },
  tabBar: { height: 3, borderRadius: 2, alignSelf: 'stretch', marginHorizontal: Spacing.three },
  stack: { gap: Spacing.four, paddingTop: Spacing.two },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  big: { flexBasis: '47%', flexGrow: 1, borderRadius: Radius.card, padding: Spacing.three, gap: 2 },
  bigN: { fontSize: 30, lineHeight: 36, fontWeight: 800 },
  section: { gap: Spacing.two },
  sectionTitle: { fontSize: 17, fontWeight: 700 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { borderRadius: Radius.pill, paddingVertical: 8, paddingHorizontal: 14 },
  chipText: { fontSize: 14, fontWeight: 600 },
  list: { gap: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  rowIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rowEmoji: { fontSize: 22, lineHeight: 28 },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 16, fontWeight: 700 },
  avatar: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  initial: { color: '#fff', fontSize: 19, fontWeight: 800 },
  badge: { position: 'absolute', right: -4, bottom: -4 },
  dim: { opacity: 0.35 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden', marginTop: 6 },
  fill: { height: 6, borderRadius: 3 },
});
