import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { SearchButton } from '@/components/search-button';
import { askSignIn } from '@/components/live-panel';
import { ModeSwitch } from '@/components/mode-switch';
import { MyStatsCard } from '@/components/my-stats';
import { OwnerHome } from '@/components/owner-home';
import { Skeleton } from '@/components/skeleton';
import { haptic } from '@/lib/haptics';
import { useMode } from '@/lib/owner';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Brand, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSession } from '@/lib/auth';
import { dayTitle, GameCard } from '@/components/game-card';
import { ToolTiles } from '@/components/tool-tiles';
import { hideFromHome, pickFocus, scoringFocus, type Focus } from '@/lib/focus';
import { loadNearbyGames, type Nearby } from '@/lib/nearby';
import { feedNearby, feedPlayer, refreshWidgets } from '@/lib/widgets';
import { useLiveCard } from '@/lib/liveCard';
import { POPULAR, useToolLists } from '@/lib/tools';
import { loadMyCalendar, type CalEvent, type Kind } from '@/lib/calendar';
import { addDaysIST, ownTitle, todayIST } from '@/lib/games';
import { loadAwards, type AwardItem } from '@/lib/home';
import { fetchLiveBrowse, LIVE_POLL_MS, type LiveBrowse, type LiveMatch } from '@/lib/live';
import { fetchHome, fetchPlayed, fetchProfile, type Played, type Profile } from '@/lib/me';
import { GetStarted, stepsFor } from '@/components/get-started';
import { StoryCardSheet, type Story } from '@/components/story-card';
import { markTourSeen, Tour, tourSeen } from '@/components/tour';
import { Welcome, type Back } from '@/components/welcome';
import { markWelcomeSeen, welcomeSeen } from '@/lib/welcome';
import { useGetStarted } from '@/lib/started';
import { useRecentLive, type RecentLive } from '@/lib/recentLive';
import { CompleteProfile } from '@/components/complete-profile';
import { Icon, type IconName } from '@/components/icons';

/**
 * Home: what is on for you first, as the website's signed-in home does
 * (components/home/LoggedInHome.tsx): your next 2 days (games, auctions,
 * tournament matches, live matches you are in), your streak and numbers,
 * awards from your tournaments, what is live on TapTurf, and the tools
 * folded away at the bottom. Signed out: a sign-in card, live, tools.
 */

const KIND_COLOR: Record<Kind, [string, string]> = {
  game: ['#4E7A5E', '#2A3B30'],
  tournament: ['#7EA2F0', '#3F6AC8'],
  auction: ['#FFB27D', '#E07A4F'],
  live: ['#FF7A7F', '#E5484D'],
};

type Mine = {
  profile: Profile;
  played: Played | null;
  next: CalEvent[];
  awards: AwardItem[];
  awardsFrom: 'yours' | 'tapturf';
  potm: number;
  readAt: number;
  focus: Focus | null;
};
type MineState = { kind: 'none' } | { kind: 'loading' } | { kind: 'refused' } | { kind: 'ok'; data: Mine };

const timeFmt = (ms: number) =>
  new Date(ms)
    .toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Asia/Kolkata',
    })
    .replace(':00', '')
    .toUpperCase();

function greeting(): string {
  const h = Number(
    new Date().toLocaleString('en-IN', {
      hour: 'numeric',
      hour12: false,
      timeZone: 'Asia/Kolkata',
    }),
  );
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

async function loadMine(live: LiveBrowse | null): Promise<MineState> {
  const profile = await fetchProfile();
  if (!profile.ok) return profile.login ? { kind: 'refused' } : { kind: 'none' };
  const today = todayIST();
  const until = addDaysIST(today, 2);
  const [played, cal, home] = await Promise.all([fetchPlayed(), loadMyCalendar(), fetchHome()]);
  const now = Date.now();
  const next = cal.login ? [] : cal.events.filter((e) => e.liveNow || (e.day >= today && e.day <= until && (e.end == null || e.end > now)));
  const mineT = home.ok ? home.data.tournaments : [];
  const from = mineT.length ? mineT : (live?.tournaments ?? []).slice(0, 6);
  const [aw, focus] = await Promise.all([
    loadAwards(from, profile.data.name || null),
    pickFocus({
      userId: profile.data.id,
      home: home.ok ? home.data : null,
      played: played.ok ? played.data : null,
    }).catch(() => null),
  ]);
  return {
    kind: 'ok',
    data: {
      profile: profile.data,
      played: played.ok ? played.data : null,
      next,
      awards: aw.items.slice(0, 10),
      awardsFrom: mineT.length ? 'yours' : 'tapturf',
      potm: aw.potm,
      readAt: now,
      focus,
    },
  };
}

// ── Pieces ───────────────────────────────────────────────────────────────

function SectionHead({ title, right, onRight }: { title: string; right?: string; onRight?: () => void }) {
  const theme = useTheme();
  return (
    <View style={styles.head}>
      <ThemedText accessibilityRole="header" style={[styles.h2, { color: theme.heading }]}>
        {title}
      </ThemedText>
      {right ? (
        <Pressable onPress={onRight} disabled={!onRight} hitSlop={12} accessibilityRole={onRight ? 'button' : undefined}>
          <ThemedText type="smallBold" style={{ color: onRight ? theme.primary : theme.textSecondary }}>
            {right}
          </ThemedText>
        </Pressable>
      ) : null}
    </View>
  );
}

function NextItem({ e, today }: { e: CalEvent; today: string }) {
  const theme = useTheme();
  const when = e.liveNow ? 'LIVE' : e.start != null ? timeFmt(e.start) : 'ALL DAY';
  const day = e.liveNow
    ? 'NOW'
    : e.day === today
      ? 'TODAY'
      : e.day === addDaysIST(today, 1)
        ? 'TOMORROW'
        : new Date(`${e.day}T12:00:00+05:30`)
            .toLocaleDateString('en-IN', {
              weekday: 'short',
              timeZone: 'Asia/Kolkata',
            })
            .toUpperCase();
  return (
    <Pressable
      onPress={() => router.push(e.href as unknown as Href)}
      accessibilityRole="button"
      accessibilityLabel={`${e.title}, ${day.toLowerCase()} ${when.toLowerCase()}`}
      style={({ pressed }) => [styles.next, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && styles.pressed]}>
      <LinearGradient colors={KIND_COLOR[e.kind]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.nextTile}>
        <ThemedText style={styles.nextDay}>{day}</ThemedText>
        <ThemedText style={styles.nextTime} numberOfLines={1} adjustsFontSizeToFit>
          {when}
        </ThemedText>
      </LinearGradient>
      <View style={styles.flex}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {e.title}
        </ThemedText>
        {e.note ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {e.note}
          </ThemedText>
        ) : null}
        {e.place ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {e.place}
          </ThemedText>
        ) : null}
      </View>
    </Pressable>
  );
}

function StreakCard({ played }: { played: Played }) {
  const s = played.streak;
  const cur = s?.current ?? 0;
  const weeks = s?.weeks?.length ? s.weeks : [];
  const title = cur >= 2 ? `${cur}-week streak` : cur === 1 ? (s?.thisWeek ? 'You played this week' : 'You played last week') : 'Start a streak';
  const sub =
    cur >= 2 && s?.thisWeek
      ? 'You played this week. Play next week to keep it going.'
      : cur >= 1
        ? 'Play this week to keep it going.'
        : s?.best && s.best >= 2
          ? `Your best was ${s.best} weeks. Play this week to start again.`
          : 'Play a game every week to build one.';
  return (
    <LinearGradient colors={['#FF9A5A', '#F2545B', '#B8336A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.streak}>
      <View style={styles.streakTop}>
        <Icon name="flame" size={30} color="#fff" />
        <View style={styles.flex}>
          <ThemedText style={styles.streakTitle}>{title}</ThemedText>
          <ThemedText style={styles.streakSub}>{sub}</ThemedText>
        </View>
        {s?.best ? (
          <View style={styles.best}>
            <ThemedText style={styles.bestNum}>{String(s.best)}</ThemedText>
            <ThemedText style={styles.bestLabel}>BEST</ThemedText>
          </View>
        ) : null}
      </View>
      {weeks.length ? (
        <View style={styles.weeks} accessibilityLabel={`Played in ${weeks.filter(Boolean).length} of the last ${weeks.length} weeks`}>
          {weeks.map((w, i) => (
            <View key={i} style={[styles.week, w ? styles.weekOn : styles.weekOff, i === weeks.length - 1 && styles.weekNow]} />
          ))}
        </View>
      ) : null}
      {weeks.length ? <ThemedText style={styles.weeksLabel}>Last 12 weeks</ThemedText> : null}
    </LinearGradient>
  );
}

function StatTile({ n, label, icon, onPress }: { n: number | string; label: string; icon: IconName; onPress?: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${n} ${label}`}
      style={({ pressed }) => [styles.statTile, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && styles.pressed]}>
      <Icon name={icon} size={20} color={theme.textSecondary} />
      <ThemedText style={styles.statNum}>{String(n)}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
        {onPress ? `${label} ›` : label}
      </ThemedText>
    </Pressable>
  );
}

function AwardCard({ a }: { a: AwardItem }) {
  const theme = useTheme();
  const body = (
    <>
      <Icon name="trophy" size={22} color={a.you ? '#5A3B00' : theme.textSecondary} />
      <ThemedText style={[styles.awardName, { color: a.you ? '#5A3B00' : theme.textSecondary }]} numberOfLines={1}>
        {a.award.toUpperCase()}
      </ThemedText>
      <ThemedText style={[styles.awardWinner, { color: a.you ? '#3A2600' : theme.text }]} numberOfLines={1}>
        {a.you ? 'You!' : a.winner}
      </ThemedText>
      <ThemedText style={[styles.awardFrom, { color: a.you ? '#5A3B00' : theme.textSecondary }]} numberOfLines={2}>
        {a.team ? `${a.team} · ${a.tournament}` : a.tournament}
      </ThemedText>
    </>
  );
  return (
    <Pressable
      onPress={() =>
        router.push({
          pathname: '/tournament/[code]',
          params: { code: a.code },
        })
      }
      accessibilityRole="button"
      style={({ pressed }) => pressed && styles.pressed}>
      {a.you ? (
        <LinearGradient colors={['#FFE38A', '#F5B82E']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.award}>
          {body}
        </LinearGradient>
      ) : (
        <View
          style={[
            styles.award,
            {
              backgroundColor: theme.backgroundElement,
              borderColor: theme.border,
              borderWidth: StyleSheet.hairlineWidth,
            },
          ]}>
          {body}
        </View>
      )}
    </Pressable>
  );
}

function LiveTile({ m }: { m: LiveMatch }) {
  const theme = useTheme();
  const what = m.tournament?.name ?? (m.tool === 'board' && m.sport ? m.sport[0].toUpperCase() + m.sport.slice(1) : 'Cricket');
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/live/[code]', params: { code: m.code } })}
      accessibilityRole="button"
      accessibilityLabel={`Live: ${m.teamA} vs ${m.teamB}`}
      style={({ pressed }) => [styles.liveTile, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && styles.pressed]}>
      <View style={styles.row}>
        <View style={[styles.liveBadge, { backgroundColor: Brand.danger }]}>
          <ThemedText style={styles.liveBadgeText}>LIVE</ThemedText>
        </View>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={styles.flex}>
          {what}
        </ThemedText>
      </View>
      <ThemedText type="smallBold" numberOfLines={2}>
        {`${m.teamA} vs ${m.teamB}`}
      </ThemedText>
      {m.line ? (
        <ThemedText type="small" numberOfLines={2}>
          {m.line}
        </ThemedText>
      ) : null}
    </Pressable>
  );
}

// ── Adaptive Home ────────────────────────────────────────────────────────

const FOCUS_COLORS: Record<Focus['kind'], [string, string, string]> = {
  scoring: ['#1FD1A5', '#0E8F7A', '#0A3F3A'],
  auction: ['#F5C451', '#C98A1B', '#3A2A08'],
  owner: ['#F5C451', '#C98A1B', '#3A2A08'],
  hosting: ['#4E7A5E', '#2A3B30', '#16211A'],
  joined: ['#4E7A5E', '#2A3B30', '#16211A'],
  tournament: ['#7EA2F0', '#3F6AC8', '#1B2D5C'],
  start: ['#4E7A5E', '#2A3B30', '#16211A'],
};
const FOCUS_ICON: Record<Focus['kind'], IconName> = {
  scoring: 'bat',
  auction: 'gavel',
  owner: 'shield',
  hosting: 'megaphone',
  joined: 'ticket',
  tournament: 'trophy',
  start: 'sparkle',
};

/** The one card Home leads with (lib/focus.ts): what you are in the middle of, and the way back into it. */
function FocusCard({ f, onHide }: { f: Focus; /** Resume scoring only: take this match off Home. */ onHide?: () => void }) {
  const go = (href: string) => {
    haptic.tap();
    router.push(href as Href);
  };
  const dark = f.kind === 'auction' || f.kind === 'owner';
  return (
    <LinearGradient colors={FOCUS_COLORS[f.kind]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.focus}>
      <View style={styles.row}>
        {f.live ? <View style={styles.liveDot} /> : null}
        <ThemedText style={[styles.focusLabel, dark && { color: '#2A1D04' }]} numberOfLines={1}>
          {f.label}
        </ThemedText>
      </View>
      <View style={styles.focusTop}>
        <Icon name={FOCUS_ICON[f.kind]} size={30} color={dark ? '#1A1206' : '#fff'} />
        <View style={styles.flex}>
          <ThemedText style={[styles.focusTitle, dark && { color: '#1A1206' }]} numberOfLines={2}>
            {f.title}
          </ThemedText>
          {f.lines.map((l) => (
            <ThemedText key={l} style={[styles.focusLine, dark && { color: '#2A1D04' }]} numberOfLines={2}>
              {l}
            </ThemedText>
          ))}
        </View>
      </View>
      <View style={styles.focusBtns}>
        <Pressable onPress={() => go(f.action.href)} accessibilityRole="button" style={({ pressed }) => [styles.focusBtn, pressed && styles.pressed]}>
          <ThemedText style={[styles.focusBtnText, { color: dark ? '#7A5208' : '#00776D' }]}>{f.action.label}</ThemedText>
        </Pressable>
        {f.second ? (
          <Pressable onPress={() => go(f.second!.href)} accessibilityRole="button" style={({ pressed }) => [styles.focusBtn2, dark && { borderColor: 'rgba(26,18,6,0.4)' }, pressed && styles.pressed]}>
            <ThemedText style={[styles.focusBtn2Text, dark && { color: '#1A1206' }]}>{f.second.label}</ThemedText>
          </Pressable>
        ) : null}
      </View>
      {f.kind === 'scoring' && onHide ? (
        <Pressable
          onPress={() => void hideFromHome(f.key.slice('scoring-'.length)).then(onHide)}
          accessibilityRole="button"
          accessibilityHint="The match stays in the scorer; Home stops showing it"
          hitSlop={8}
          style={styles.focusHide}>
          <ThemedText type="small" style={{ color: dark ? '#1A1206' : 'rgba(255,255,255,0.85)', textDecorationLine: 'underline' }}>
            Remove from Home
          </ThemedText>
        </Pressable>
      ) : null}
    </LinearGradient>
  );
}

const QUICK: { label: string; icon: IconName; href: Href }[] = [
  { label: 'Find a game', icon: 'search', href: '/games' },
  { label: 'Host a game', icon: 'megaphone', href: '/game/new' },
  { label: 'Find a turf', icon: 'venue', href: '/turfs' },
  { label: 'Calendar', icon: 'calendar', href: '/calendar' },
];

function QuickActions() {
  const theme = useTheme();
  return (
    <View style={styles.quickRow}>
      {QUICK.map((q) => (
        <Pressable
          key={q.label}
          onPress={() => {
            haptic.select();
            router.push(q.href);
          }}
          accessibilityRole="button"
          accessibilityLabel={q.label}
          style={({ pressed }) => [styles.quick, pressed && styles.pressed]}>
          <View
            style={[
              styles.quickIcon,
              {
                backgroundColor: theme.backgroundElement,
                borderColor: theme.tileBorder,
                borderTopColor: theme.tileHighlight,
              },
            ]}>
            <Icon name={q.icon} size={22} color={theme.text} />
          </View>
          <ThemedText type="small" numberOfLines={1} style={styles.quickText}>
            {q.label}
          </ThemedText>
        </Pressable>
      ))}
    </View>
  );
}

/** The one live thing looked at last (src/lib/recentLive.ts): one tap back to it. */
function RecentLiveCard({ r }: { r: RecentLive }) {
  const theme = useTheme();
  const href = r.kind === 'live' ? `/live/${r.code}` : r.kind === 'tournament' ? `/tournament/${r.code}` : `/auction/${r.code}`;
  const kind = r.kind === 'live' ? 'Live score' : r.kind === 'tournament' ? 'Tournament' : 'Auction';
  return (
    <Pressable
      onPress={() => {
        haptic.select();
        router.push(href as never);
      }}
      accessibilityRole="button"
      accessibilityLabel={`Back to ${r.title}, ${kind}`}
      style={({ pressed }) => [styles.recent, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && styles.pressed]}>
      <View style={[styles.recentIcon, { backgroundColor: theme.backgroundSelected }]}>
        <Icon name={r.kind === 'auction' ? 'gavel' : r.kind === 'tournament' ? 'trophy' : 'live'} size={20} color={theme.text} />
      </View>
      <View style={styles.flex}>
        <ThemedText type="small" themeColor="textSecondary">
          Pick up where you left off · {kind}
        </ThemedText>
        <ThemedText type="smallBold" numberOfLines={1}>
          {r.title}
        </ThemedText>
        {r.sub && r.sub !== kind ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {r.sub}
          </ThemedText>
        ) : null}
      </View>
      <ThemedText themeColor="textSecondary">›</ThemedText>
    </Pressable>
  );
}

function NearbyGames({ n }: { n: Nearby }) {
  if (!n.games.length) return null;
  return (
    <View style={styles.section}>
      <SectionHead title="Games you can join" right="See all ›" onRight={() => router.navigate('/games')} />
      <ThemedText type="small" themeColor="textSecondary" style={styles.subHead}>
        Open spots {n.where}
      </ThemedText>
      {n.games.map((x) => (
        <GameCard key={x.g.id} g={x.g} day={dayTitle(x.g.date, todayIST())} away={Number.isFinite(x.away) ? x.away : undefined} />
      ))}
    </View>
  );
}

/** Your tools on Home: the starred ones, else the ones used lately, else the most used; all of them on the Tools tab. */
function YourTools() {
  const { favs, recent, ready } = useToolLists();
  if (!ready) return null;
  const ids = (favs.length ? favs : recent.length ? recent : POPULAR).slice(0, 4);
  return (
    <View style={styles.toolsSection}>
      <SectionHead title={favs.length ? 'Your tools' : recent.length ? 'Tools you used' : 'Free tools'} right="All tools ›" onRight={() => router.navigate('/tools')} />
      <ToolTiles ids={ids} />
    </View>
  );
}

// ── Screen ───────────────────────────────────────────────────────────────

/** Home: the player's, or for an account that manages a turf and picked Manage, the owner's (components/owner-home.tsx). */
export default function HomeScreen() {
  const { mode } = useMode();
  return mode === 'manage' ? <OwnerHome /> : <PlayHome />;
}

function PlayHome() {
  const theme = useTheme();
  const session = useSession();
  const [live, setLive] = useState<LiveBrowse | null>(null);
  const [mine, setMine] = useState<MineState>({ kind: 'none' });
  const [refreshing, setRefreshing] = useState(false);
  const [nearby, setNearby] = useState<Nearby | null>(null);
  const started = useGetStarted();
  const recent = useRecentLive();
  // The lock-screen countdown to the account's next game, within 3 hours of its start (src/lib/liveCard.ts).
  const soon = useMemo(() => {
    if (mine.kind !== 'ok') return null;
    const t = mine.data.readAt;
    const e = mine.data.next.find((x) => x.kind === 'game' && x.start != null && x.start > t && x.start - t < 3 * 3_600_000);
    if (!e || e.start == null) return null;
    const id = e.href.params.id;
    const at = new Date(e.start + 5.5 * 3_600_000).toISOString().slice(11, 16);
    const [h, mm] = at.split(':').map(Number);
    const clock = `${h % 12 || 12}${mm ? `:${String(mm).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`;
    return { key: `next:${e.key}`, href: id ? `/game/${id}` : '/games', state: { title: e.title, subtitle: [`Starts ${clock}`, e.place].filter(Boolean).join(' · '), endsAt: e.start } };
  }, [mine]);
  useLiveCard(soon?.key ?? null, soon?.state ?? null, !!soon, soon?.href ?? '/games');
  const [localFocus, setLocalFocus] = useState<Focus | null>(null);
  const busy = useRef(false);
  const liveRef = useRef<LiveBrowse | null>(null);

  const readLive = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    const r = await fetchLiveBrowse();
    busy.current = false;
    if (r.ok) {
      liveRef.current = r.body;
      setLive(r.body);
    }
  }, []);

  const readMine = useCallback(async (): Promise<string | null> => {
    if (!session) {
      setMine({ kind: 'none' });
      return null;
    }
    setMine((m) => (m.kind === 'ok' ? m : { kind: 'loading' }));
    const m = await loadMine(liveRef.current);
    setMine(m);
    const id = m.kind === 'ok' ? m.data.profile.id : null;
    // The iPhone widgets (src/lib/widgets.ts): next game and this week, the player card and streak.
    void refreshWidgets(id);
    if (m.kind === 'ok' && m.data.played) {
      const pl = m.data.played;
      feedPlayer({ name: m.data.profile.name, username: m.data.profile.username, games: pl.games, people: pl.people, medals: pl.medals.length, streak: pl.streak });
    }
    return id;
  }, [session]);
  // "Games you can join" leaves out games this account hosts or is already in, so it waits for the account's id.
  const readNearby = useCallback(async (myId: string | null) => {
    try {
      const n = await loadNearbyGames(3, myId);
      setNearby(n);
      feedNearby(
        n.where,
        n.games.map(({ g }) => ({
          id: g.id,
          title: ownTitle(g.title, g.sport) || g.sport || 'Game',
          startsAt: Date.parse(`${g.date}T${(g.start_time ?? '00:00').slice(0, 5)}:00+05:30`),
          venue: g.turf?.name ?? g.venue_name ?? '',
          left: Math.max(0, (g.max_players ?? 0) - (g.current_players ?? 0)),
        })),
      );
    } catch {
      /* keep what is shown */
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void readLive()
        .then(() => readMine())
        .then((id) => readNearby(id));
      void scoringFocus()
        .then(setLocalFocus)
        .catch(() => {});
      const timer = setInterval(() => {
        if (AppState.currentState === 'active') void readLive();
      }, LIVE_POLL_MS);
      return () => clearInterval(timer);
    }, [readLive, readMine, readNearby]),
  );

  const today = todayIST();
  const signedIn = !!session;
  const d = mine.kind === 'ok' ? mine.data : null;
  // The first time an account is in the app (once each, on this phone): the welcome (welcome back, with its real
  // numbers, for an account from tapturf.in), the story card if they share it, then a short tour. One at a time.
  const [intro, setIntro] = useState<{ id: string; step: 'welcome' | 'story' | 'tour'; name: string | null; back: Back | null; story: Story } | null>(null);
  const accountId = d?.profile.id ?? null;
  const accountName = d?.profile.name ?? null;
  const createdAt = d?.profile.created_at ?? null;
  const playedGames = d?.played?.games ?? 0;
  const playedPeople = d?.played?.people ?? 0;
  const medalCount = d?.played?.medals.length ?? 0;
  const username = d?.profile.username ?? null;
  useEffect(() => {
    if (!accountId) return;
    let live = true;
    void (async () => {
      const [w, t] = await Promise.all([welcomeSeen(accountId), tourSeen(accountId)]);
      if (!live || (w && t)) return;
      // From tapturf.in: made more than a day before this first time in the app.
      const old = createdAt ? Date.now() - Date.parse(createdAt) > 86_400_000 : false;
      const back = old && createdAt ? { since: createdAt, games: playedGames, people: playedPeople } : null;
      const story = { name: accountName || 'TapTurf player', username, since: createdAt ?? '', games: playedGames, people: playedPeople, medals: medalCount };
      setIntro({ id: accountId, step: w ? 'tour' : 'welcome', name: accountName, back, story });
    })();
    return () => {
      live = false;
    };
  }, [accountId, accountName, createdAt, playedGames, playedPeople, medalCount, username]);
  const introDone = () => {
    if (!intro) return;
    void markTourSeen(intro.id).then(() => markWelcomeSeen(intro.id));
    setIntro(null);
  };
  const meta = session?.user.user_metadata as { full_name?: string; name?: string; avatar_url?: string } | undefined;
  const first = ((d?.profile.name || meta?.full_name || meta?.name || '').trim().split(/\s+/)[0] || null) as string | null;
  const photo = d?.profile.profile_image_url ?? null;
  const liveNow = live?.live ?? [];
  // Signed in, the account's rules pick the card; signed out (or before they are read), a match on this phone's scorer still does.
  const focus = d ? d.focus : localFocus;
  const focusId = focus ? focus.key.slice(focus.key.indexOf('-') + 1) : null;
  const nextShown = d ? d.next.filter((e) => !focusId || !Object.values(e.href.params).includes(focusId)) : [];
  // Get started: for every account on its first time in the app (his word, 15 Dec 2026), until its steps are done or the
  // card is closed. Signed in, it waits for the account's numbers (no flash) and ticks what the account already did.
  const st = started.state;
  const gameDone = !!st?.game || (d?.played?.games ?? 0) > 0 || !!d?.next.some((e) => e.kind === 'game');
  // Already done on tapturf.in counts too: a photo on the account, a game played, joined or hosted.
  const steps = { photo: !!st?.photo || !!d?.profile.profile_image_url, turf: !!st?.turf, game: gameDone, tool: !!st?.tool };
  const allDone = stepsFor(signedIn).every((x) => steps[x.step]);
  const showStarted = !!st && !st.closed && !allDone && (!signedIn || !!d);

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        try {
          await readLive();
          await Promise.all([
            readMine().then((id) => readNearby(id)),
            scoringFocus()
              .then(setLocalFocus)
              .catch(() => {}),
          ]);
        } finally {
          setRefreshing(false);
        }
      }}>
      <ModeSwitch />
      {/* Greeting */}
      <View style={styles.hello}>
        <View style={styles.flex}>
          <ThemedText type="small" themeColor="textSecondary">
            {greeting()}
          </ThemedText>
          <ThemedText style={styles.helloName} numberOfLines={1}>
            {signedIn && first ? first : 'TapTurf'}
          </ThemedText>
        </View>
        <SearchButton />
        {signedIn ? (
          <Pressable onPress={() => router.push('/me')} accessibilityRole="button" accessibilityLabel="Open Me" style={[styles.helloAvatar, { backgroundColor: theme.primary }]}>
            {photo ? <Image source={{ uri: photo }} style={styles.helloAvatarImg} contentFit="cover" /> : <ThemedText style={styles.helloInitial}>{(first ?? 'T')[0].toUpperCase()}</ThemedText>}
          </Pressable>
        ) : null}
      </View>

      {!signedIn && session !== undefined ? (
        <LinearGradient colors={['#4E7A5E', '#2A3B30', '#16211A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.invite}>
          <ThemedText style={styles.inviteTitle}>Your games, streak and awards, here</ThemedText>
          <ThemedText style={styles.inviteSub}>Sign in, or make a free account in one tap. Use the same account as on tapturf.in.</ThemedText>
          <Pressable onPress={() => void askSignIn()} accessibilityRole="button" style={({ pressed }) => [styles.inviteBtn, pressed && styles.pressed]}>
            <ThemedText style={styles.inviteBtnText}>Sign in</ThemedText>
          </Pressable>
        </LinearGradient>
      ) : null}

      {mine.kind === 'refused' ? (
        <View style={[styles.empty, { borderColor: theme.border }]}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
            TapTurf did not accept this sign-in. Pull down here, or sign out and sign in again.
          </ThemedText>
        </View>
      ) : null}

      {intro?.step === 'welcome' ? <Welcome name={intro.name} back={intro.back} onShare={() => setIntro({ ...intro, step: 'story' })} onDone={() => setIntro({ ...intro, step: 'tour' })} /> : null}
      {intro?.step === 'story' ? <StoryCardSheet story={intro.story} onClose={() => setIntro({ ...intro, step: 'tour' })} /> : null}
      {intro?.step === 'tour' ? <Tour onDone={introDone} /> : null}
      {showStarted ? <GetStarted done={steps} onClose={started.close} signedIn={signedIn} /> : null}
      {signedIn ? <CompleteProfile /> : null}
      {focus ? (
        <FocusCard
          f={focus}
          onHide={() => {
            setLocalFocus(null);
            void readMine();
          }}
        />
      ) : null}
      <QuickActions />

      {recent ? <RecentLiveCard r={recent} /> : null}

      {/* Next 2 days */}
      {signedIn && mine.kind !== 'refused' && !(focus && d && !nextShown.length) ? (
        <View style={styles.section}>
          <SectionHead title="Next 2 days" right="Calendar ›" onRight={() => router.push('/calendar')} />
          {mine.kind === 'loading' ? (
            <Skeleton count={2} />
          ) : d && nextShown.length ? (
            nextShown.slice(0, 4).map((e) => <NextItem key={e.key} e={e} today={today} />)
          ) : d ? (
            <View style={[styles.empty, { borderColor: theme.border }]}>
              <Icon name="venue" size={26} color={theme.textSecondary} />
              <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
                Nothing on in the next 2 days. Find a game or host one above.
              </ThemedText>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Streak and numbers */}
      {d?.played ? (
        <View style={styles.section}>
          <SectionHead title="Your form" right="Me ›" onRight={() => router.push('/me')} />
          <StreakCard played={d.played} />
          <View style={styles.statsRow}>
            <StatTile icon="ball" n={d.played.games} label={d.played.games === 1 ? 'Game' : 'Games'} onPress={() => router.push({ pathname: '/passport', params: { tab: 'games' } })} />
            <StatTile
              icon="people"
              n={d.played.people}
              label="Turfers"
              onPress={() =>
                router.push({
                  pathname: '/passport',
                  params: { tab: 'turfers' },
                })
              }
            />
            <StatTile
              icon="trophy"
              n={d.played.medals.length}
              label="Medals"
              onPress={() =>
                router.push({
                  pathname: '/passport',
                  params: { tab: 'medals' },
                })
              }
            />
          </View>
        </View>
      ) : null}

      {/* Your stats: cricket from scored matches, then every sport played. */}
      {session ? <MyStatsCard head={<SectionHead title="Your stats" right="Me ›" onRight={() => router.push({ pathname: '/me', params: { tab: 'stats' } })} />} style={styles.section} /> : null}

      {nearby ? (
        <NearbyGames n={nearby} />
      ) : (
        <View style={styles.section}>
          <SectionHead title="Games you can join" />
          <Skeleton kind="games" count={1} />
        </View>
      )}

      <YourTools />

      {/* Awards: from your own tournaments only (Home stays about you). */}
      {d && d.awards.length && d.awardsFrom === 'yours' ? (
        <View style={styles.section}>
          <SectionHead title="Awards" right={d.awardsFrom === 'yours' ? (d.potm ? `You: ${d.potm}× player of the match` : 'Your tournaments') : 'Across TapTurf'} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.hRow}>
            {d.awards.map((a) => (
              <AwardCard key={a.key} a={a} />
            ))}
          </ScrollView>
        </View>
      ) : null}

      {/* Live on TapTurf: always for a visitor; for someone signed in, only while something is being scored. */}
      {liveNow.length || !signedIn ? (
        <View style={styles.section}>
          <SectionHead title="Live on TapTurf" right="See all ›" onRight={() => router.push('/live')} />
          {liveNow.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.hRow}>
              {liveNow.slice(0, 8).map((m) => (
                <LiveTile key={m.code} m={m} />
              ))}
            </ScrollView>
          ) : (
            <Pressable
              onPress={() => router.push('/live')}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.quiet,
                {
                  backgroundColor: theme.backgroundElement,
                  borderColor: theme.border,
                },
                pressed && styles.pressed,
              ]}>
              <ThemedText type="small" themeColor="textSecondary">
                {live === null ? 'Checking what is live…' : `Nothing is being scored right now.${live.results.length ? ` See this week's results ›` : ''}`}
              </ThemedText>
            </Pressable>
          )}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  focusHide: { alignSelf: 'center', marginTop: Spacing.two, minHeight: 32, justifyContent: 'center' },
  recent: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, borderWidth: 1, borderRadius: Radius.card, padding: Spacing.three, minHeight: 64 },
  recentIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  focus: { borderRadius: 24, padding: Spacing.three, gap: Spacing.two },
  focusLabel: {
    color: 'rgba(255,255,255,0.92)',
    fontSize: 11,
    lineHeight: 14,
    fontWeight: 800,
    letterSpacing: 1,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FF3B47',
    borderWidth: 1.5,
    borderColor: '#fff',
  },
  focusTop: {
    flexDirection: 'row',
    gap: Spacing.three,
    alignItems: 'flex-start',
  },
  focusIcon: { fontSize: 34, lineHeight: 42 },
  focusTitle: { color: '#fff', ...Type.feature },
  focusLine: { color: 'rgba(255,255,255,0.9)', fontSize: 14, lineHeight: 20 },
  focusBtns: { flexDirection: 'row', gap: Spacing.two, marginTop: Spacing.one },
  focusBtn: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: Radius.pill,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  focusBtnText: { fontSize: 16, lineHeight: 20, fontWeight: 800 },
  focusBtn2: {
    borderRadius: Radius.pill,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.6)',
  },
  focusBtn2Text: {
    color: '#fff',
    fontSize: 15,
    lineHeight: 20,
    fontWeight: 700,
  },
  quickRow: { flexDirection: 'row', justifyContent: 'space-between' },
  quick: { width: '24%', alignItems: 'center', gap: 6 },
  quickIcon: {
    width: 60,
    height: 60,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickEmoji: { fontSize: 26, lineHeight: 32 },
  quickText: { fontWeight: 600, textAlign: 'center' },
  subHead: { marginTop: -6 },
  toolsSection: { gap: Spacing.two },
  emptyActions: { flexDirection: 'row', gap: Spacing.four },
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  pressed: { opacity: 0.8, transform: [{ scale: 0.985 }] },
  bleed: { marginHorizontal: -Spacing.three },
  hRow: { gap: Spacing.two, paddingHorizontal: Spacing.three },
  section: { gap: Spacing.two },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.two,
  },
  h2: { ...Type.section },

  hello: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  helloName: { ...Type.pageTitle },
  helloAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  helloAvatarImg: { width: 48, height: 48 },
  helloInitial: {
    color: '#fff',
    fontSize: 20,
    lineHeight: 24,
    fontWeight: 800,
  },

  invite: { borderRadius: 24, padding: Spacing.four, gap: Spacing.two },
  inviteTitle: { color: '#fff', ...Type.feature },
  inviteSub: { color: 'rgba(255,255,255,0.85)', fontSize: 14, lineHeight: 20 },
  inviteBtn: {
    backgroundColor: '#fff',
    borderRadius: Radius.pill,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: Spacing.two,
  },
  inviteBtnText: {
    color: '#2A3B30',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: 800,
  },

  next: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
  },
  nextTile: {
    width: 86,
    height: 64,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  nextDay: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 11,
    lineHeight: 14,
    fontWeight: 800,
    letterSpacing: 0.6,
  },
  nextTime: { color: '#fff', fontSize: 15, lineHeight: 20, fontWeight: 800 },

  streak: { borderRadius: 24, padding: Spacing.three, gap: Spacing.two },
  streakTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  streakFire: { fontSize: 40, lineHeight: 48 },
  streakTitle: { color: '#fff', ...Type.feature },
  streakSub: { color: 'rgba(255,255,255,0.9)', fontSize: 13, lineHeight: 18 },
  best: {
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.18)',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  bestNum: { color: '#fff', fontSize: 20, lineHeight: 24, fontWeight: 800 },
  bestLabel: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 11,
    lineHeight: 14,
    fontWeight: 800,
    letterSpacing: 0.6,
  },
  weeks: { flexDirection: 'row', gap: 4, marginTop: 4 },
  week: { flex: 1, height: 10, borderRadius: 5 },
  weekOn: { backgroundColor: '#fff' },
  weekOff: { backgroundColor: 'rgba(255,255,255,0.25)' },
  weekNow: { borderWidth: 1.5, borderColor: '#fff' },
  weeksLabel: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 11,
    lineHeight: 14,
    fontWeight: 600,
  },

  statsRow: { flexDirection: 'row', gap: Spacing.two },
  statTile: {
    flex: 1,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: Spacing.three,
    alignItems: 'center',
    gap: 2,
  },
  statIcon: { fontSize: 20, lineHeight: 26 },
  statNum: { ...Type.stat },

  award: {
    width: 170,
    minHeight: 150,
    borderRadius: 20,
    padding: Spacing.three,
    gap: 3,
  },
  awardIcon: { fontSize: 28, lineHeight: 36 },
  awardName: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: 800,
    letterSpacing: 0.6,
  },
  awardWinner: { fontSize: 18, lineHeight: 23, fontWeight: 800 },
  awardFrom: { fontSize: 12, lineHeight: 16 },

  liveTile: {
    width: 250,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  liveBadge: { borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1 },
  liveBadgeText: {
    color: '#fff',
    fontSize: 11,
    lineHeight: 15,
    fontWeight: 800,
    letterSpacing: 0.5,
  },
  quiet: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.three,
  },

  empty: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 20,
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.three,
    alignItems: 'center',
    gap: Spacing.one,
  },
  emptyIcon: { fontSize: 28, lineHeight: 36 },

  toolsBox: {
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    gap: 12,
    marginTop: Spacing.two,
  },
  toolsHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  toolsIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolsIconText: { fontSize: 22, lineHeight: 28 },
  chev: { fontSize: 26, lineHeight: 28 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  tool: {
    flexBasis: '30%',
    flexGrow: 1,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 4,
  },
  toolIcon: { fontSize: 26, lineHeight: 32 },
  toolTitle: { fontSize: 12, lineHeight: 16, textAlign: 'center' },
});
