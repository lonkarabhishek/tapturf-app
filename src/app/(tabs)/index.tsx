import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { askSignIn } from '@/components/live-panel';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSession } from '@/lib/auth';
import { loadMyCalendar, type CalEvent, type Kind } from '@/lib/calendar';
import { addDaysIST, todayIST } from '@/lib/games';
import { loadAwards, type AwardItem } from '@/lib/home';
import { fetchLiveBrowse, LIVE_POLL_MS, type LiveBrowse, type LiveMatch } from '@/lib/live';
import { fetchHome, fetchPlayed, fetchProfile, type Played, type Profile } from '@/lib/me';

/**
 * Home: what is on for you first, as the website's signed-in home does
 * (components/home/LoggedInHome.tsx): your next 2 days (games, auctions,
 * tournament matches, live matches you are in), your streak and numbers,
 * awards from your tournaments, what is live on TapTurf, and the tools
 * folded away at the bottom. Signed out: a sign-in card, live, tools.
 */

type Tool = { title: string; body: string; icon: string; href?: Href };
const TOOLS: Tool[] = [
  { title: 'Cricket scorer', body: 'Ball by ball, live on tapturf.in', icon: '🏏', href: '/tools/cricket-scorer' },
  { title: 'Scoreboards', body: 'Football, badminton and more', icon: '⚽', href: '/tools/sport-scoreboard' },
  { title: 'Cricket toss', body: 'Heads or tails', icon: '🪙', href: '/tools/cricket-toss' },
  { title: 'Umpire counter', body: 'Balls, overs, wickets', icon: '🔢', href: '/tools/umpire-counter' },
  { title: 'Team generator', body: 'Fair teams in a tap', icon: '👥', href: '/tools/team-generator' },
  { title: 'Expense splitter', body: 'Who pays whom', icon: '💸', href: '/tools/expense-splitter' },
  { title: 'Host a tournament', body: 'League, playoffs or a series, live', icon: '🏆', href: '/tournament/new' },
  { title: 'Auctions', body: 'Follow, bid or run one', icon: '🔨', href: '/auctions' },
  { title: 'Scorecard maker', body: 'A result card to share', icon: '🖼️', href: '/tools/scorecard-maker' },
  { title: 'NRR calculator', body: 'Net run rate', icon: '📈', href: '/tools/nrr-calculator' },
];

const KIND_COLOR: Record<Kind, [string, string]> = {
  game: ['#14C2B2', '#00877C'],
  tournament: ['#7EA2F0', '#3F6AC8'],
  auction: ['#FFB27D', '#E07A4F'],
  live: ['#FF7A7F', '#E5484D'],
};
const KIND_ICON: Record<Kind, string> = { game: '🎯', tournament: '🏆', auction: '🔨', live: '🔴' };
const SPORT_ICON: Record<string, string> = { cricket: '🏏', 'box cricket': '🏏', box_cricket: '🏏', football: '⚽', badminton: '🏸', pickleball: '🏓', tennis: '🎾', basketball: '🏀', volleyball: '🏐' };
const iconOf = (e: CalEvent) => (e.kind === 'game' ? (SPORT_ICON[(e.sport ?? '').toLowerCase()] ?? KIND_ICON.game) : KIND_ICON[e.kind]);

type Mine = { profile: Profile; played: Played | null; next: CalEvent[]; awards: AwardItem[]; awardsFrom: 'yours' | 'tapturf'; potm: number; readAt: number };
type MineState = { kind: 'none' } | { kind: 'loading' } | { kind: 'refused' } | { kind: 'ok'; data: Mine };

const timeFmt = (ms: number) => new Date(ms).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }).replace(':00', '').toUpperCase();

function greeting(): string {
  const h = Number(new Date().toLocaleString('en-IN', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }));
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
  const aw = await loadAwards(from, profile.data.name || null);
  return {
    kind: 'ok',
    data: { profile: profile.data, played: played.ok ? played.data : null, next, awards: aw.items.slice(0, 10), awardsFrom: mineT.length ? 'yours' : 'tapturf', potm: aw.potm, readAt: now },
  };
}

// ── Pieces ───────────────────────────────────────────────────────────────

function SectionHead({ title, right, onRight }: { title: string; right?: string; onRight?: () => void }) {
  const theme = useTheme();
  return (
    <View style={styles.head}>
      <ThemedText style={styles.h2}>{title}</ThemedText>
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
  const day = e.liveNow ? 'NOW' : e.day === today ? 'TODAY' : e.day === addDaysIST(today, 1) ? 'TOMORROW' : new Date(`${e.day}T12:00:00+05:30`).toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'Asia/Kolkata' }).toUpperCase();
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
          {`${iconOf(e)}  ${e.title}`}
        </ThemedText>
        {e.note ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {e.note}
          </ThemedText>
        ) : null}
        {e.place ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {`📍 ${e.place}`}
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
        <ThemedText style={styles.streakFire}>🔥</ThemedText>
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

function StatTile({ n, label, icon, onPress }: { n: number | string; label: string; icon: string; onPress?: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${n} ${label}`}
      style={({ pressed }) => [styles.statTile, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && styles.pressed]}>
      <ThemedText style={styles.statIcon}>{icon}</ThemedText>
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
      <ThemedText style={styles.awardIcon}>{a.you ? '🥇' : '🏆'}</ThemedText>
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
    <Pressable onPress={() => router.push({ pathname: '/tournament/[code]', params: { code: a.code } })} accessibilityRole="button" style={({ pressed }) => pressed && styles.pressed}>
      {a.you ? (
        <LinearGradient colors={['#FFE38A', '#F5B82E']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.award}>
          {body}
        </LinearGradient>
      ) : (
        <View style={[styles.award, { backgroundColor: theme.backgroundElement, borderColor: theme.border, borderWidth: StyleSheet.hairlineWidth }]}>{body}</View>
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
        <View style={[styles.liveBadge, { backgroundColor: theme.accent }]}>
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

function Tools({ open, toggle }: { open: boolean; toggle: () => void }) {
  const theme = useTheme();
  return (
    <View style={[styles.toolsBox, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      <Pressable onPress={toggle} accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.toolsHead}>
        <View style={[styles.toolsIcon, { backgroundColor: theme.backgroundSelected }]}>
          <ThemedText style={styles.toolsIconText}>🧰</ThemedText>
        </View>
        <View style={styles.flex}>
          <ThemedText type="smallBold">Free tools</ThemedText>
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            Scorer, toss, scoreboards, teams, auctions and more
          </ThemedText>
        </View>
        <ThemedText style={[styles.chev, { color: theme.textSecondary, transform: [{ rotate: open ? '90deg' : '0deg' }] }]}>›</ThemedText>
      </Pressable>
      {open ? (
        <View style={styles.grid}>
          {TOOLS.map((t) => (
            <Pressable
              key={t.title}
              onPress={() => router.push(t.href!)}
              accessibilityRole="button"
              accessibilityLabel={t.title}
              style={({ pressed }) => [styles.tool, { backgroundColor: theme.background }, pressed && styles.pressed]}>
              <ThemedText style={styles.toolIcon}>{t.icon}</ThemedText>
              <ThemedText type="smallBold" numberOfLines={1} style={styles.toolTitle}>
                {t.title}
              </ThemedText>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

// ── Screen ───────────────────────────────────────────────────────────────

export default function HomeScreen() {
  const theme = useTheme();
  const session = useSession();
  const [live, setLive] = useState<LiveBrowse | null>(null);
  const [mine, setMine] = useState<MineState>({ kind: 'none' });
  const [toolsOpen, setToolsOpen] = useState<boolean | null>(null);
  const [refreshing, setRefreshing] = useState(false);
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

  const readMine = useCallback(async () => {
    if (!session) {
      setMine({ kind: 'none' });
      return;
    }
    setMine((m) => (m.kind === 'ok' ? m : { kind: 'loading' }));
    setMine(await loadMine(liveRef.current));
  }, [session]);

  useFocusEffect(
    useCallback(() => {
      void readLive().then(() => readMine());
      const timer = setInterval(() => {
        if (AppState.currentState === 'active') void readLive();
      }, LIVE_POLL_MS);
      return () => clearInterval(timer);
    }, [readLive, readMine]),
  );

  const today = todayIST();
  const signedIn = !!session;
  const d = mine.kind === 'ok' ? mine.data : null;
  const meta = session?.user.user_metadata as { full_name?: string; name?: string; avatar_url?: string } | undefined;
  const first = ((d?.profile.name || meta?.full_name || meta?.name || '').trim().split(/\s+/)[0] || null) as string | null;
  const photo = d?.profile.profile_image_url ?? null;
  const showTools = toolsOpen ?? !signedIn;
  const liveNow = live?.live ?? [];

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        try {
          await readLive();
          await readMine();
        } finally {
          setRefreshing(false);
        }
      }}>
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
        {signedIn ? (
          <Pressable onPress={() => router.push('/me')} accessibilityRole="button" accessibilityLabel="Open Me" style={[styles.helloAvatar, { backgroundColor: theme.primary }]}>
            {photo ? <Image source={{ uri: photo }} style={styles.helloAvatarImg} contentFit="cover" /> : <ThemedText style={styles.helloInitial}>{(first ?? 'T')[0].toUpperCase()}</ThemedText>}
          </Pressable>
        ) : null}
      </View>

      {!signedIn && session !== undefined ? (
        <LinearGradient colors={['#14C2B2', '#00877C', '#0B4D47']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.invite}>
          <ThemedText style={styles.inviteTitle}>Your games, streak and awards, here</ThemedText>
          <ThemedText style={styles.inviteSub}>Sign in with the Google account you use on tapturf.in.</ThemedText>
          <Pressable onPress={() => void askSignIn()} accessibilityRole="button" style={({ pressed }) => [styles.inviteBtn, pressed && styles.pressed]}>
            <ThemedText style={styles.inviteBtnText}>Sign in with Google</ThemedText>
          </Pressable>
        </LinearGradient>
      ) : null}

      {mine.kind === 'refused' ? (
        <View style={[styles.empty, { borderColor: theme.border }]}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
            TapTurf did not accept this sign-in. Log in once on tapturf.in with the same Google account, then pull down here.
          </ThemedText>
        </View>
      ) : null}

      {/* Next 2 days */}
      {signedIn && mine.kind !== 'refused' ? (
        <View style={styles.section}>
          <SectionHead title="Next 2 days" right="Calendar ›" onRight={() => router.push('/calendar')} />
          {mine.kind === 'loading' ? (
            <View style={[styles.skeleton, { backgroundColor: theme.backgroundElement }]} />
          ) : d && d.next.length ? (
            d.next.slice(0, 5).map((e) => <NextItem key={e.key} e={e} today={today} />)
          ) : d ? (
            <View style={[styles.empty, { borderColor: theme.border }]}>
              <ThemedText style={styles.emptyIcon}>🏟️</ThemedText>
              <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
                Nothing on in the next 2 days.
              </ThemedText>
              <View style={styles.emptyActions}>
                <Pressable onPress={() => router.push('/games')} accessibilityRole="button" hitSlop={8}>
                  <ThemedText type="smallBold" style={{ color: theme.primary }}>
                    Find a game ›
                  </ThemedText>
                </Pressable>
                <Pressable onPress={() => router.push('/game/new')} accessibilityRole="button" hitSlop={8}>
                  <ThemedText type="smallBold" style={{ color: theme.primary }}>
                    Host one ›
                  </ThemedText>
                </Pressable>
              </View>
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
            <StatTile icon="⚽" n={d.played.games} label={d.played.games === 1 ? 'Game' : 'Games'} onPress={() => router.push({ pathname: '/passport', params: { tab: 'games' } })} />
            <StatTile icon="🤝" n={d.played.people} label="Turfers" onPress={() => router.push({ pathname: '/passport', params: { tab: 'turfers' } })} />
            <StatTile icon="🏅" n={d.played.medals.length} label="Medals" onPress={() => router.push({ pathname: '/passport', params: { tab: 'medals' } })} />
          </View>
        </View>
      ) : null}

      {/* Awards */}
      {d && d.awards.length ? (
        <View style={styles.section}>
          <SectionHead title="Awards" right={d.awardsFrom === 'yours' ? (d.potm ? `You: ${d.potm}× player of the match` : 'Your tournaments') : 'Across TapTurf'} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.hRow}>
            {d.awards.map((a) => (
              <AwardCard key={a.key} a={a} />
            ))}
          </ScrollView>
        </View>
      ) : null}

      {/* Live on TapTurf */}
      <View style={styles.section}>
        <SectionHead title="Live on TapTurf" right="See all ›" onRight={() => router.push('/live')} />
        {liveNow.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.hRow}>
            {liveNow.slice(0, 8).map((m) => (
              <LiveTile key={m.code} m={m} />
            ))}
          </ScrollView>
        ) : (
          <Pressable onPress={() => router.push('/live')} accessibilityRole="button" style={({ pressed }) => [styles.quiet, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && styles.pressed]}>
            <ThemedText type="small" themeColor="textSecondary">
              {live === null ? 'Checking what is live…' : `Nothing is being scored right now.${live.results.length ? ` See this week's results ›` : ''}`}
            </ThemedText>
          </Pressable>
        )}
      </View>

      <Tools open={showTools} toggle={() => setToolsOpen(!showTools)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  emptyActions: { flexDirection: 'row', gap: Spacing.four },
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  pressed: { opacity: 0.8, transform: [{ scale: 0.985 }] },
  bleed: { marginHorizontal: -Spacing.three },
  hRow: { gap: Spacing.two, paddingHorizontal: Spacing.three },
  section: { gap: Spacing.two },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: Spacing.two },
  h2: { fontSize: 20, lineHeight: 26, fontWeight: 800 },

  hello: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  helloName: { fontSize: 32, lineHeight: 40, fontWeight: 800 },
  helloAvatar: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  helloAvatarImg: { width: 48, height: 48 },
  helloInitial: { color: '#fff', fontSize: 20, lineHeight: 24, fontWeight: 800 },

  invite: { borderRadius: 24, padding: Spacing.four, gap: Spacing.two },
  inviteTitle: { color: '#fff', fontSize: 22, lineHeight: 28, fontWeight: 800 },
  inviteSub: { color: 'rgba(255,255,255,0.85)', fontSize: 14, lineHeight: 20 },
  inviteBtn: { backgroundColor: '#fff', borderRadius: Radius.pill, paddingVertical: 12, alignItems: 'center', marginTop: Spacing.two },
  inviteBtnText: { color: '#00877C', fontSize: 16, lineHeight: 20, fontWeight: 800 },

  next: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: 12 },
  nextTile: { width: 86, height: 64, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  nextDay: { color: 'rgba(255,255,255,0.9)', fontSize: 10, lineHeight: 13, fontWeight: 800, letterSpacing: 0.6 },
  nextTime: { color: '#fff', fontSize: 15, lineHeight: 20, fontWeight: 800 },

  streak: { borderRadius: 24, padding: Spacing.three, gap: Spacing.two },
  streakTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  streakFire: { fontSize: 40, lineHeight: 48 },
  streakTitle: { color: '#fff', fontSize: 22, lineHeight: 28, fontWeight: 800 },
  streakSub: { color: 'rgba(255,255,255,0.9)', fontSize: 13, lineHeight: 18 },
  best: { alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.18)', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6 },
  bestNum: { color: '#fff', fontSize: 20, lineHeight: 24, fontWeight: 800 },
  bestLabel: { color: 'rgba(255,255,255,0.85)', fontSize: 10, lineHeight: 12, fontWeight: 800, letterSpacing: 0.6 },
  weeks: { flexDirection: 'row', gap: 4, marginTop: 4 },
  week: { flex: 1, height: 10, borderRadius: 5 },
  weekOn: { backgroundColor: '#fff' },
  weekOff: { backgroundColor: 'rgba(255,255,255,0.25)' },
  weekNow: { borderWidth: 1.5, borderColor: '#fff' },
  weeksLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 11, lineHeight: 14, fontWeight: 600 },

  statsRow: { flexDirection: 'row', gap: Spacing.two },
  statTile: { flex: 1, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, paddingVertical: Spacing.three, alignItems: 'center', gap: 2 },
  statIcon: { fontSize: 20, lineHeight: 26 },
  statNum: { fontSize: 24, lineHeight: 30, fontWeight: 800 },

  award: { width: 170, minHeight: 150, borderRadius: 20, padding: Spacing.three, gap: 3 },
  awardIcon: { fontSize: 28, lineHeight: 36 },
  awardName: { fontSize: 10, lineHeight: 13, fontWeight: 800, letterSpacing: 0.6 },
  awardWinner: { fontSize: 18, lineHeight: 23, fontWeight: 800 },
  awardFrom: { fontSize: 12, lineHeight: 16 },

  liveTile: { width: 250, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: Spacing.three, gap: Spacing.one },
  liveBadge: { borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1 },
  liveBadgeText: { color: '#fff', fontSize: 11, lineHeight: 15, fontWeight: 800, letterSpacing: 0.5 },
  quiet: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: Spacing.three },

  empty: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 20, paddingVertical: Spacing.three, paddingHorizontal: Spacing.three, alignItems: 'center', gap: Spacing.one },
  emptyIcon: { fontSize: 28, lineHeight: 36 },
  skeleton: { height: 88, borderRadius: 20, opacity: 0.6 },

  toolsBox: { borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, padding: 12, gap: 12, marginTop: Spacing.two },
  toolsHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  toolsIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  toolsIconText: { fontSize: 22, lineHeight: 28 },
  chev: { fontSize: 26, lineHeight: 28 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  tool: { flexBasis: '30%', flexGrow: 1, borderRadius: 16, paddingVertical: 14, paddingHorizontal: 6, alignItems: 'center', gap: 4 },
  toolIcon: { fontSize: 26, lineHeight: 32 },
  toolTitle: { fontSize: 12, lineHeight: 16, textAlign: 'center' },
});
