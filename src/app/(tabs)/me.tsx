import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Constants from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
import { Alert as RNAlert, Platform, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { askSignIn } from '@/components/live-panel';
import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic, setHapticsOn, useHapticsOn } from '@/lib/haptics';
import { signOut, useSession } from '@/lib/auth';
import {
  ago,
  answerRequest,
  fetchAlerts,
  fetchHome,
  fetchIncoming,
  fetchMyGames,
  fetchGameNames,
  fetchMyRequests,
  fetchPlayed,
  fetchProfile,
  gameOver,
  markAllRead,
  withdrawRequest,
  type Alert,
  type GameRequest,
  type Home,
  type MyGame,
  type Played,
  type Profile,
} from '@/lib/me';
import { ownTitle } from '@/lib/games';
import { SwitchRow } from '@/components/inputs';
import { MedalCoin } from '@/components/medal';
import { MedalSheet, type MedalInfo } from '@/components/medal-sheet';
import { MEDALS, bestFirst } from '@/shared/profile/medals';
import { profileUrl } from '@/lib/profile';
import { useMyTurfs } from '@/lib/myTurfs';
import { canManage, ownerProblem, setMode, useOwner } from '@/lib/owner';
import { BUILD } from '@/build';

/**
 * Me: the website's /dashboard for the signed-in person. A profile card
 * (photo, name, username, streak, played numbers, best medals), then the
 * same tabs: Games, Requests, Matches, Alerts. Profile editing, the
 * passport and turf bookings stay on tapturf.in for now.
 */

type Tab = 'games' | 'requests' | 'matches' | 'alerts';
const TABS: { key: Tab; label: string }[] = [
  { key: 'games', label: 'Games' },
  { key: 'requests', label: 'Requests' },
  { key: 'matches', label: 'Matches' },
  { key: 'alerts', label: 'Alerts' },
];

type Data = {
  /** When this was read: "2h ago" counts from it (render stays pure). */
  readAt: number;
  profile: Profile;
  played: Played | null;
  home: Home | null;
  homeError: string | null;
  games: MyGame[];
  gamesError: string | null;
  mine: GameRequest[];
  /** The games requests were sent to, by id. */
  asked: Map<string, Pick<MyGame, 'id' | 'title' | 'sport' | 'date' | 'status'>>;
  incoming: GameRequest[];
  requestsError: string | null;
  alerts: Alert[];
  unread: number;
  alertsError: string | null;
};

type State = { kind: 'loading' } | { kind: 'login' } | { kind: 'error'; error: string } | { kind: 'ok'; data: Data };

const MEDAL_NAME = new Map(MEDALS.map((m) => [m.id, m]));

function ask(title: string, body: string, yes: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(globalThis.confirm?.(`${title}\n\n${body}`) ?? false);
  return new Promise((done) =>
    RNAlert.alert(title, body, [
      { text: 'Cancel', style: 'cancel', onPress: () => done(false) },
      { text: yes, onPress: () => done(true) },
    ]),
  );
}

function clock(t: string | null): string {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  if (!Number.isFinite(h)) return '';
  const ampm = h >= 12 ? 'pm' : 'am';
  const hh = h % 12 || 12;
  return m ? `${hh}:${String(m).padStart(2, '0')} ${ampm}` : `${hh} ${ampm}`;
}

function dayWords(day: string): string {
  const d = new Date(`${day}T12:00:00+05:30`);
  return Number.isNaN(d.getTime()) ? day : d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
}

const cap = (s: string | null) => (s ? s.replace(/_/g, ' ')[0].toUpperCase() + s.replace(/_/g, ' ').slice(1) : '');

async function loadAll(): Promise<State> {
  const profile = await fetchProfile();
  if (!profile.ok) return profile.login ? { kind: 'login' } : { kind: 'error', error: profile.error };
  const [played, home, games, mine, incoming, alerts] = await Promise.all([fetchPlayed(), fetchHome(), fetchMyGames(profile.data.id), fetchMyRequests(), fetchIncoming(), fetchAlerts()]);
  const asked = await fetchGameNames(mine.ok ? [...new Set(mine.data.map((r) => r.game_id))] : []);
  return {
    kind: 'ok',
    data: {
      readAt: Date.now(),
      profile: profile.data,
      played: played.ok ? played.data : null,
      home: home.ok ? home.data : null,
      homeError: home.ok ? null : home.error,
      games: games.data,
      gamesError: games.error,
      mine: mine.ok ? mine.data : [],
      asked,
      incoming: incoming.ok ? incoming.data : [],
      requestsError: !mine.ok ? mine.error : !incoming.ok ? incoming.error : null,
      alerts: alerts.ok ? alerts.data.alerts : [],
      unread: alerts.ok ? alerts.data.unread : 0,
      alertsError: alerts.ok ? null : alerts.error,
    },
  };
}

export default function MeScreen() {
  const session = useSession();
  const [state, setState] = useState<State>({ kind: 'loading' });
  // "Open requests" on a game page opens Me on Requests (?tab=requests): no hunting for the tab.
  const params = useLocalSearchParams<{ tab?: string }>();
  const asTab = (v?: string): Tab | null => (v === 'games' || v === 'requests' || v === 'matches' || v === 'alerts' ? v : null);
  const [tab, setTab] = useState<Tab>(asTab(params.tab) ?? 'games');
  const [askedTab, setAskedTab] = useState(params.tab);
  if (params.tab !== askedTab) {
    setAskedTab(params.tab);
    const t = asTab(params.tab);
    if (t) setTab(t);
  }
  const [refreshing, setRefreshing] = useState(false);
  const signedIn = !!session;

  const read = useCallback(async () => {
    setState(await loadAll());
  }, []);

  useEffect(() => {
    if (session === undefined) return;
    const t = setTimeout(() => {
      if (session) void read();
      else setState({ kind: 'login' });
    }, 0);
    return () => clearTimeout(t);
  }, [session, read]);

  const refresh = async () => {
    setRefreshing(true);
    await read();
    setRefreshing(false);
  };

  if (session === undefined || (signedIn && state.kind === 'loading')) {
    return (
      <Screen title="Me">
        <Loading />
      </Screen>
    );
  }

  if (!signedIn || state.kind === 'login') {
    return (
      <Screen title="Me" subtitle="Your games, requests, live matches, auctions and alerts.">
        <SignInCard signedInButRefused={signedIn} />
        <Line icon="📅" title="What's on" body="Games, tournament matches and auctions coming up on TapTurf" href="/calendar" />
        <AppSettings />
      </Screen>
    );
  }

  if (state.kind === 'error') {
    return (
      <Screen title="Me">
        <Notice title="Could not load your page" body={state.error} onRetry={() => void read()} />
      </Screen>
    );
  }
  if (state.kind !== 'ok') return null;
  const d = state.data;

  return (
    <Screen refreshing={refreshing} onRefresh={() => void refresh()}>
      <ProfileCard profile={d.profile} played={d.played} />
      <Medals ids={d.played?.medals ?? []} username={d.profile.username ?? null} />
      <Line icon="📅" title="Your calendar" body="Games, requests, matches and auctions coming up" href="/calendar" />
      <SavedTurfs />
      <OwnerAccess />
      <Tabs tab={tab} setTab={setTab} counts={counts(d)} />
      {tab === 'games' ? <GamesTab d={d} /> : null}
      {tab === 'requests' ? <RequestsTab d={d} reload={read} /> : null}
      {tab === 'matches' ? <MatchesTab d={d} /> : null}
      {tab === 'alerts' ? <AlertsTab d={d} reload={read} /> : null}
      <AppSettings />
      <AccountLinks />
      <View style={styles.footer}>
        <Pressable
          accessibilityRole="button"
          hitSlop={10}
          onPress={async () => {
            if (await ask('Sign out?', 'You can sign in again with Google any time.', 'Sign out')) await signOut();
          }}>
          <ThemedText type="smallBold" style={{ color: LIVE_RED }}>
            Sign out
          </ThemedText>
        </Pressable>
        <ThemedText type="small" themeColor="textSecondary">
          {`TapTurf app ${Constants.expoConfig?.version ?? ''} · ${BUILD}`}
        </ThemedText>
      </View>
    </Screen>
  );
}

const SITE = 'https://www.tapturf.in';
const openSite = (path: string) => void WebBrowser.openBrowserAsync(`${SITE}${path}`).catch(() => {});

/**
 * Turf owner access, said plainly: Manage your turfs for an approved owner;
 * for anyone else nothing, unless the check itself failed (then why).
 */
function OwnerAccess() {
  const owner = useOwner();
  const problem = ownerProblem();
  if (owner === undefined) return null;
  if (canManage(owner)) {
    const n = owner!.venues.length;
    return (
      <Pressable
        onPress={() => {
          setMode('manage');
          router.navigate('/');
        }}
        accessibilityRole="button">
        <Line icon="🏟️" title="Manage your turfs" body={`${n === 1 ? '1 turf' : `${n} turfs`}${owner!.admin ? ' (admin view)' : ''} · or use Play | Manage at the top of Home`} />
      </Pressable>
    );
  }
  if (owner?.pending.length) return <Line icon="⏳" title="Turf claim waiting" body={`TapTurf is checking: ${owner.pending.map((p) => p.name).join(', ')}`} />;
  if (problem?.kind === 'not_signed') return <Line icon="⚠️" title="Turf tools could not confirm this sign-in" body="TapTurf did not take this session as a Google sign-in. Sign out and sign in with Google again." />;
  if (problem?.kind === 'error') return <Line icon="⚠️" title="Could not check turf owner access" body={problem.detail.slice(0, 160)} />;
  return null;
}

/** Account and privacy: what the app does not do itself yet opens on tapturf.in. */
/** Settings kept on this phone only. */
function AppSettings() {
  const on = useHapticsOn();
  return (
    <Section title="On this phone">
      <SwitchRow label="Vibration and haptics" value={on} onChange={setHapticsOn} />
      <ThemedText type="small" themeColor="textSecondary">
        A buzz for sixes, wickets, players sold, games joined and more. {"Your phone's own haptics setting also applies."}
      </ThemedText>
    </Section>
  );
}

function AccountLinks() {
  return (
    <Section title="Account and privacy">
      <View style={styles.linkList}>
        <LinkRow icon="✏️" title="Edit your name, photo or username" body="On tapturf.in, signed in with the same Google account" onPress={() => openSite('/dashboard')} />
        <LinkRow icon="🛡️" title="Privacy policy" body="What TapTurf keeps, and how to ask for a copy or to delete your account" onPress={() => openSite('/privacy')} />
        <LinkRow icon="📄" title="Terms" onPress={() => openSite('/terms')} />
      </View>
    </Section>
  );
}

function LinkRow({ icon, title, body, onPress }: { icon: string; title: string; body?: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={title}
      style={({ pressed }) => [styles.line, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && styles.pressed]}>
      <View style={[styles.lineIcon, { backgroundColor: theme.backgroundSelected }]}>
        <ThemedText style={styles.lineIconText}>{icon}</ThemedText>
      </View>
      <View style={styles.flex}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {title}
        </ThemedText>
        {body ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
            {body}
          </ThemedText>
        ) : null}
      </View>
      <ThemedText style={[styles.chev, { color: theme.textSecondary }]}>↗</ThemedText>
    </Pressable>
  );
}

/** The turfs hearted on this phone (the same list the Turfs tab shows), a short row. */
function SavedTurfs() {
  const theme = useTheme();
  const mine = useMyTurfs();
  const favs = mine?.favs ?? [];
  if (!mine) return null;
  if (!favs.length) return <Line icon="❤️" title="Saved turfs" body="Tap the heart on a turf's page to keep it here" href="/turfs" />;
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <ThemedText style={styles.sectionTitle}>Saved turfs</ThemedText>
        <Pressable onPress={() => router.navigate('/turfs')} accessibilityRole="link" hitSlop={8}>
          <ThemedText type="smallBold" style={{ color: theme.primary }}>
            {`All ${favs.length} ›`}
          </ThemedText>
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.turfRow}>
        {favs.slice(0, 8).map((t) => (
          <Pressable
            key={t.id}
            onPress={() => router.push({ pathname: '/turf/[id]', params: { id: t.id } })}
            accessibilityRole="button"
            accessibilityLabel={`${t.name}, ${t.place}`}
            style={({ pressed }) => [styles.turfTile, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && styles.pressed]}>
            {t.photo ? (
              <Image source={{ uri: t.photo }} style={styles.turfPhoto} contentFit="cover" />
            ) : (
              <View style={[styles.turfPhoto, styles.turfNoPhoto, { backgroundColor: theme.backgroundSelected }]}>
                <ThemedText style={styles.lineIconText}>🏟️</ThemedText>
              </View>
            )}
            <View style={styles.turfText}>
              <ThemedText type="smallBold" numberOfLines={1}>
                {t.name}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                {t.place}
              </ThemedText>
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

function counts(d: Data): Record<Tab, number> {
  const upcoming = d.games.filter((g) => !gameOver(g)).length;
  const live = (d.home?.live ?? []).filter((l) => l.status === 'live').length + (d.home?.tagged ?? []).filter((l) => l.status === 'live').length;
  return { games: upcoming, requests: d.incoming.filter((r) => r.status === 'pending').length + d.mine.filter((r) => r.status === 'pending').length, matches: live, alerts: d.unread };
}

const PERKS = ['Games you host and play in', 'Requests to answer, and alerts', 'Your live matches, tournaments and auctions', 'Your own calendar'];

function SignInCard({ signedInButRefused }: { signedInButRefused: boolean }) {
  const theme = useTheme();
  const [busy, setBusy] = useState(false);
  return (
    <Card>
      <View style={[styles.welcomeIcon, { backgroundColor: theme.backgroundSelected }]}>
        <ThemedText style={styles.welcomeEmoji}>👋</ThemedText>
      </View>
      <ThemedText type="subtitle" style={styles.welcomeTitle}>
        {signedInButRefused ? 'TapTurf did not accept this sign-in' : 'Your TapTurf, in one place'}
      </ThemedText>
      {signedInButRefused ? (
        <ThemedText type="small" themeColor="textSecondary">
          Log in once on tapturf.in with the same Google account so it has a TapTurf account, then pull down here or sign in again.
        </ThemedText>
      ) : (
        <View style={styles.perks}>
          {PERKS.map((p) => (
            <View key={p} style={styles.perk}>
              <ThemedText style={{ color: theme.primary }}>✓</ThemedText>
              <ThemedText type="small" style={styles.flex}>
                {p}
              </ThemedText>
            </View>
          ))}
        </View>
      )}
      <View style={styles.buttons}>
        <Button
          label={signedInButRefused ? 'Sign in again' : 'Sign in with Google'}
          loading={busy}
          onPress={async () => {
            setBusy(true);
            try {
              if (signedInButRefused) await signOut();
              await askSignIn();
            } finally {
              setBusy(false);
            }
          }}
        />
      </View>
      <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
        Use the Google account you use on tapturf.in. Phone sign-in comes later.
      </ThemedText>
    </Card>
  );
}

const SPORT_ICON: Record<string, string> = { cricket: '🏏', 'box cricket': '🏏', box_cricket: '🏏', football: '⚽', badminton: '🏸', pickleball: '🏓', tennis: '🎾', basketball: '🏀', volleyball: '🏐' };
const sportIcon = (s: string | null) => SPORT_ICON[(s ?? '').toLowerCase()] ?? '🎯';
const LIVE_RED = '#E5484D';

function ProfileCard({ profile, played }: { profile: Profile; played: Played | null }) {
  const name = profile.name || 'You';
  const streak = played?.streak?.current ?? 0;
  return (
    <LinearGradient colors={['#14C2B2', '#00877C', '#0B4D47']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
      <View style={styles.heroGlow} />
      <View style={styles.avatarRing}>
        {profile.profile_image_url ? (
          <Image source={{ uri: profile.profile_image_url }} style={styles.avatar} contentFit="cover" accessibilityLabel="Your photo" />
        ) : (
          <View style={[styles.avatar, styles.avatarEmpty]}>
            <ThemedText style={styles.initial}>{name[0]?.toUpperCase()}</ThemedText>
          </View>
        )}
      </View>
      <View style={styles.nameRow}>
        <ThemedText style={styles.name} numberOfLines={1}>
          {name}
        </ThemedText>
        {profile.verified ? (
          <View style={styles.tick} accessibilityLabel="Verified">
            <ThemedText style={styles.tickText}>✓</ThemedText>
          </View>
        ) : null}
      </View>
      {profile.username ? (
        <Pressable
          onPress={() => router.push({ pathname: '/u/[username]', params: { username: profile.username ?? '', ...(played?.medals[0] ? { medal: played.medals[0], medals: String(played.medals.length) } : {}) } })}
          accessibilityRole="link"
          accessibilityLabel={`@${profile.username}, view your public profile`}
          hitSlop={8}>
          <ThemedText style={styles.handle}>{`@${profile.username}  ·  View profile ›`}</ThemedText>
        </Pressable>
      ) : null}
      {profile.username ? (
        <Pressable
          onPress={() => {
            const url = profileUrl(profile.username ?? '');
            void Share.share(Platform.OS === 'ios' ? { message: `${name} on TapTurf`, url } : { message: `${name} on TapTurf: ${url}` }).catch(() => {});
          }}
          accessibilityRole="button"
          accessibilityLabel="Share your profile"
          style={({ pressed }) => [styles.shareBtn, pressed && styles.pressed]}>
          <ThemedText style={styles.shareText}>↗ Share profile</ThemedText>
        </Pressable>
      ) : null}
      {streak >= 2 ? (
        <View style={styles.streak}>
          <ThemedText style={styles.streakText}>{`🔥  ${streak}-week streak`}</ThemedText>
        </View>
      ) : null}
      {played ? (
        <View style={styles.stats}>
          <Stat n={played.games} label={played.games === 1 ? 'Game' : 'Games'} />
          <View style={styles.statLine} />
          <Stat n={played.people} label="Turfers" />
          <View style={styles.statLine} />
          <Stat n={played.sports} label={played.sports === 1 ? 'Sport' : 'Sports'} />
        </View>
      ) : null}
    </LinearGradient>
  );
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <View style={styles.stat}>
      <ThemedText style={styles.statNum}>{String(n)}</ThemedText>
      <ThemedText style={styles.statLabel}>{label}</ThemedText>
    </View>
  );
}

/** Best first, as the website orders them (a playing medal before a tool one); the first few, then See all. */
const MEDALS_SHOWN = 4;

function Medals({ ids, username }: { ids: string[]; username: string | null }) {
  const theme = useTheme();
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<MedalInfo | null>(null);
  const earned = bestFirst(ids.map((id) => MEDAL_NAME.get(id)).filter((m) => !!m));
  const medals = all ? earned : earned.slice(0, MEDALS_SHOWN);
  if (!earned.length) return null;
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <ThemedText style={styles.sectionTitle}>Medals</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {`${earned.length} earned`}
        </ThemedText>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.medalRow}>
        {medals.map((m) => (
          <Pressable
            key={m.id}
            style={({ pressed }) => [styles.medal, pressed && { opacity: 0.6 }]}
            accessibilityRole="button"
            accessibilityLabel={`${m.name}: ${m.blurb}. Open to share`}
            onPress={() => {
              haptic.select();
              setOpen({ id: m.id, earned: true });
            }}>
            <MedalCoin id={m.id} size={60} />
            <ThemedText style={styles.medalName} numberOfLines={2}>
              {m.name}
            </ThemedText>
          </Pressable>
        ))}
        {earned.length > MEDALS_SHOWN ? (
          <Pressable onPress={() => setAll(!all)} accessibilityRole="button" style={[styles.medal, styles.medalMore]}>
            <View style={[styles.moreCoin, { borderColor: theme.border }]}>
              <ThemedText type="smallBold" style={{ color: theme.primary }}>
                {all ? '‹' : `+${earned.length - MEDALS_SHOWN}`}
              </ThemedText>
            </View>
            <ThemedText style={styles.medalName}>{all ? 'Show fewer' : 'See all'}</ThemedText>
          </Pressable>
        ) : null}
      </ScrollView>
      <MedalSheet medal={open} username={username} onClose={() => setOpen(null)} />
    </View>
  );
}

function Tabs({ tab, setTab, counts: n }: { tab: Tab; setTab: (t: Tab) => void; counts: Record<Tab, number> }) {
  const theme = useTheme();
  return (
    <View style={[styles.tabs, { borderColor: theme.border }]} accessibilityRole="tablist">
      {TABS.map((t) => {
        const on = t.key === tab;
        const count = n[t.key];
        return (
          <Pressable key={t.key} onPress={() => setTab(t.key)} accessibilityRole="tab" accessibilityLabel={count ? `${t.label}, ${count}` : t.label} accessibilityState={{ selected: on }} style={styles.tab}>
            <View style={styles.tabLabelRow}>
              <ThemedText numberOfLines={1} style={[styles.tabLabel, { color: on ? theme.text : theme.textSecondary, fontWeight: on ? 700 : 500 }]}>
                {t.label}
              </ThemedText>
              {count > 0 ? (
                <View style={[styles.count, { backgroundColor: on ? theme.primary : theme.accent }]}>
                  <ThemedText style={styles.countText}>{count > 99 ? '99+' : String(count)}</ThemedText>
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

function Section({ title, children, right }: { title: string; children: React.ReactNode; right?: string }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <ThemedText style={styles.sectionTitle}>{title}</ThemedText>
        {right ? (
          <ThemedText type="small" themeColor="textSecondary">
            {right}
          </ThemedText>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function Empty({ text, icon = '✨', action }: { text: string; icon?: string; action?: { label: string; onPress: () => void } }) {
  const theme = useTheme();
  return (
    <View style={[styles.empty, { borderColor: theme.border }]}>
      <ThemedText style={styles.emptyIcon}>{icon}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
        {text}
      </ThemedText>
      {action ? <Button label={action.label} variant="secondary" onPress={action.onPress} /> : null}
    </View>
  );
}

function Line({ title, body, tag, href, tagColor, icon }: { title: string; body?: string; tag?: string; href?: Href; tagColor?: string; icon?: string }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={href ? () => router.push(href) : undefined}
      disabled={!href}
      accessibilityRole={href ? 'button' : undefined}
      accessibilityLabel={title}
      style={({ pressed }) => [styles.line, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && styles.pressed]}>
      {icon ? (
        <View style={[styles.lineIcon, { backgroundColor: theme.backgroundSelected }]}>
          <ThemedText style={styles.lineIconText}>{icon}</ThemedText>
        </View>
      ) : null}
      <View style={styles.flex}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {title}
        </ThemedText>
        {body ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
            {body}
          </ThemedText>
        ) : null}
      </View>
      {tag ? (
        <View style={[styles.tag, { backgroundColor: tagColor ?? theme.backgroundSelected }]}>
          <ThemedText style={[styles.tagText, { color: tagColor ? '#fff' : theme.text }]}>{tag}</ThemedText>
        </View>
      ) : href ? (
        <ThemedText style={[styles.chev, { color: theme.textSecondary }]}>›</ThemedText>
      ) : null}
    </Pressable>
  );
}

const month = (day: string) => new Date(`${day}T12:00:00+05:30`).toLocaleDateString('en-IN', { month: 'short', timeZone: 'Asia/Kolkata' }).toUpperCase();
const weekdayShort = (day: string) => new Date(`${day}T12:00:00+05:30`).toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'Asia/Kolkata' }).toUpperCase();

function GameCard({ g }: { g: MyGame }) {
  const theme = useTheme();
  const time = [clock(g.start_time), clock(g.end_time)].filter(Boolean).join(' – ');
  const max = g.max_players ?? 0;
  const have = g.current_players ?? 0;
  const cancelled = g.status === 'cancelled';
  return (
    <Pressable
      onPress={() => router.push(`/game/${g.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`${ownTitle(g.title, g.sport) ?? cap(g.sport)} on ${dayWords(g.date)}`}
      style={({ pressed }) => [styles.game, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && styles.pressed]}>
      <LinearGradient colors={g.hosting ? ['#14C2B2', '#00877C'] : [theme.backgroundSelected, theme.backgroundSelected]} style={styles.dateTile}>
        <ThemedText style={[styles.dateWeek, { color: g.hosting ? 'rgba(255,255,255,0.85)' : theme.primary }]}>{weekdayShort(g.date)}</ThemedText>
        <ThemedText style={[styles.dateNum, { color: g.hosting ? '#fff' : theme.text }]}>{String(Number(g.date.slice(8, 10)))}</ThemedText>
        <ThemedText style={[styles.dateMonth, { color: g.hosting ? 'rgba(255,255,255,0.85)' : theme.textSecondary }]}>{month(g.date)}</ThemedText>
      </LinearGradient>
      <View style={styles.gameBody}>
        <View style={styles.gameTop}>
          <ThemedText type="smallBold" numberOfLines={1} style={styles.flex}>
            {`${sportIcon(g.sport)}  ${ownTitle(g.title, g.sport) ?? (cap(g.sport) || 'Game')}`}
          </ThemedText>
          <View style={[styles.role, g.hosting ? { backgroundColor: theme.backgroundSelected } : { borderColor: theme.border, borderWidth: 1 }]}>
            <ThemedText style={[styles.roleText, { color: g.hosting ? theme.primary : theme.textSecondary }]}>{cancelled ? 'Cancelled' : g.hosting ? 'Hosting' : 'Playing'}</ThemedText>
          </View>
        </View>
        {time ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {`🕒  ${time}`}
          </ThemedText>
        ) : null}
        {g.venue ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {`📍  ${g.venue}`}
          </ThemedText>
        ) : null}
        {max > 0 ? (
          <View style={styles.spots}>
            <View style={[styles.bar, { backgroundColor: theme.backgroundSelected }]}>
              <View style={[styles.fill, { width: `${Math.min(100, (have / max) * 100)}%`, backgroundColor: theme.primary }]} />
            </View>
            <ThemedText style={[styles.spotsText, { color: theme.textSecondary }]}>{`${have}/${max}`}</ThemedText>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

function PastRow({ g, last }: { g: MyGame; last: boolean }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => router.push(`/game/${g.id}`)}
      accessibilityRole="button"
      style={({ pressed }) => [styles.pastRow, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: theme.border }, pressed && styles.pressed]}>
      <ThemedText style={styles.pastIcon}>{sportIcon(g.sport)}</ThemedText>
      <View style={styles.flex}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {ownTitle(g.title, g.sport) ?? (cap(g.sport) || 'Game')}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {[dayWords(g.date), g.venue].filter(Boolean).join(' · ')}
        </ThemedText>
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {g.status === 'cancelled' ? 'Cancelled' : g.hosting ? 'Hosted' : 'Played'}
      </ThemedText>
    </Pressable>
  );
}

function GamesTab({ d }: { d: Data }) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const upcoming = d.games.filter((g) => !gameOver(g));
  const past = d.games.filter((g) => gameOver(g)).reverse();
  return (
    <>
      {d.gamesError ? <Notice title="Some games could not be read" body={d.gamesError} /> : null}
      <Section title="Upcoming" right={upcoming.length ? String(upcoming.length) : undefined}>
        {upcoming.length ? upcoming.map((g) => <GameCard key={g.id} g={g} />) : <Empty icon="🏟️" text="No upcoming games yet." action={{ label: 'Find a game', onPress: () => router.navigate('/games') }} />}
      </Section>
      {past.length ? (
        <View style={[styles.group, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
          <Pressable
            onPress={() => setOpen((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            style={[styles.pastHead, open && { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: theme.border }]}>
            <ThemedText style={styles.pastIcon}>🗂️</ThemedText>
            <View style={styles.flex}>
              <ThemedText type="smallBold">Past games</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {`${past.length} ${past.length === 1 ? 'game' : 'games'} you hosted or played`}
              </ThemedText>
            </View>
            <ThemedText style={[styles.chev, { color: theme.textSecondary, transform: [{ rotate: open ? '90deg' : '0deg' }] }]}>›</ThemedText>
          </Pressable>
          {open ? past.map((g, i) => <PastRow key={g.id} g={g} last={i === past.length - 1} />) : null}
        </View>
      ) : null}
    </>
  );
}

function RequestsTab({ d, reload }: { d: Data; reload: () => Promise<void> }) {
  const theme = useTheme();
  const [busy, setBusy] = useState<string | null>(null);
  const games = useMemo(() => new Map(d.games.map((g) => [g.id, g])), [d.games]);
  const waiting = d.incoming.filter((r) => r.status === 'pending' && games.get(r.game_id) && !gameOver(games.get(r.game_id)!));
  const mine = d.mine.filter((r) => r.status !== 'withdrawn');

  const act = async (id: string, f: () => Promise<string | null>) => {
    setBusy(id);
    const err = await f();
    setBusy(null);
    if (err) {
      haptic.error();
      RNAlert.alert('That did not go through', err);
    } else haptic.success();
    await reload();
  };

  const gameName = (id: string) => {
    const g = games.get(id) ?? d.asked.get(id);
    return g ? `${ownTitle(g.title, g.sport) ?? (cap(g.sport) || 'Game')}, ${dayWords(g.date)}` : 'A game';
  };

  return (
    <>
      {d.requestsError ? <Notice title="Requests could not be read" body={d.requestsError} /> : null}
      <Section title="Waiting for your answer">
        {waiting.length ? (
          waiting.map((r) => (
            <View key={r.id} style={[styles.reqCard, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
              <View style={styles.lineRow}>
                <LinearGradient colors={['#14C2B2', '#00877C']} style={styles.reqAvatar}>
                  <ThemedText style={styles.reqInitial}>{r.requester_name[0]?.toUpperCase()}</ThemedText>
                </LinearGradient>
                <View style={styles.flex}>
                  <ThemedText type="smallBold" numberOfLines={1}>{`${r.requester_name} wants to join`}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                    {gameName(r.game_id)}
                  </ThemedText>
                </View>
              </View>
              {r.note ? (
                <View style={[styles.bubble, { backgroundColor: theme.backgroundSelected }]}>
                  <ThemedText type="small">{r.note}</ThemedText>
                </View>
              ) : null}
              <View style={styles.buttons}>
                <View style={styles.flex}>
                  <Button label="Accept" loading={busy === `${r.id}:yes`} disabled={busy === `${r.id}:no`} onPress={() => void act(`${r.id}:yes`, () => answerRequest(r.id, true))} />
                </View>
                <View style={styles.flex}>
                  <Button
                    label="Decline"
                    variant="secondary"
                    loading={busy === `${r.id}:no`}
                    disabled={busy === `${r.id}:yes`}
                    onPress={async () => {
                      if (await ask(`Say no to ${r.requester_name}?`, 'They will be told their request was declined.', 'Decline')) void act(`${r.id}:no`, () => answerRequest(r.id, false));
                    }}
                  />
                </View>
              </View>
            </View>
          ))
        ) : (
          <Empty icon="🙌" text="Nobody is waiting on you." />
        )}
      </Section>
      <Section title="Requests you sent">
        {mine.length ? (
          mine.map((r) => (
            <View key={r.id} style={styles.gap}>
              <Line
                icon={r.status === 'accepted' ? '✅' : r.status === 'declined' ? '✖️' : '⏳'}
                title={gameName(r.game_id)}
                body={`Sent ${ago(Date.parse(r.created_at), d.readAt)}`}
                tag={r.status === 'pending' ? 'Waiting' : cap(r.status)}
                tagColor={r.status === 'accepted' ? theme.primary : undefined}
                href={`/game/${r.game_id}`}
              />
              {r.status === 'pending' ? (
                <Pressable
                  accessibilityRole="button"
                  style={styles.more}
                  onPress={async () => {
                    if (await ask('Take back this request?', 'The host will no longer see it.', 'Take back')) await act(r.id, () => withdrawRequest(r.id));
                  }}>
                  <ThemedText type="smallBold" style={{ color: LIVE_RED }}>
                    {busy === r.id ? 'Taking back…' : 'Take back'}
                  </ThemedText>
                </Pressable>
              ) : null}
            </View>
          ))
        ) : (
          <Empty icon="🙋" text="You have not asked to join any games." />
        )}
      </Section>
    </>
  );
}

function MatchesTab({ d }: { d: Data }) {
  const theme = useTheme();
  const h = d.home;
  const now = d.readAt;
  if (!h) return <Notice title="Your matches could not be read" body={d.homeError ?? undefined} />;
  const liveColor = LIVE_RED;
  return (
    <>
      <Section title="Matches you score">
        {h.live.length ? (
          h.live.map((l) => (
            <Line
              key={l.code}
              icon={l.status === 'live' ? '🔴' : '📊'}
              title={l.title}
              body={`${l.sport ? `${cap(l.sport)} · ` : ''}${l.updatedAt ? `updated ${ago(l.updatedAt, now)}` : ''}`}
              tag={l.status === 'live' ? 'Live' : 'Done'}
              tagColor={l.status === 'live' ? liveColor : undefined}
              href={`/live/${l.code}`}
            />
          ))
        ) : (
          <Empty icon="📡" text="None yet. Go live from the cricket scorer or a scoreboard." />
        )}
      </Section>
      {h.tagged.length ? (
        <Section title="Matches you are tagged in">
          {h.tagged.map((l) => (
            <Line key={l.code} icon="🏷️" title={l.title} tag={l.status === 'live' ? 'Live' : 'Done'} tagColor={l.status === 'live' ? liveColor : undefined} href={`/live/${l.code}`} />
          ))}
        </Section>
      ) : null}
      <Section title="Tournaments">
        {h.tournaments.length ? (
          h.tournaments.map((t) => (
            <Line
              key={t.code}
              icon="🏆"
              title={t.name}
              body={`${t.played} of ${t.fixtures} ${t.fixtures === 1 ? 'match' : 'matches'} played`}
              tag={t.liveNow ? `${t.liveNow} live` : undefined}
              tagColor={t.liveNow ? liveColor : undefined}
              href={`/tournament/${t.code}`}
            />
          ))
        ) : (
          <Empty icon="🏆" text="No tournaments you run." />
        )}
      </Section>
      <Section title="Auctions">
        {h.auctions.length ? (
          h.auctions.map((a) => {
            const role = [a.organiser ? 'Organiser' : null, a.owner ? `${a.owner.team} owner` : null, a.player ? 'Player' : null].filter(Boolean).join(', ');
            const extra = a.player
              ? a.player.status === 'sold'
                ? `You went to ${a.player.team ?? 'a team'}`
                : a.player.status === 'unsold'
                  ? 'You went unsold'
                  : 'You are in the pool'
              : a.owner
                ? `${a.owner.squad} in your squad`
                : a.organiser && a.waiting && a.status !== 'done'
                  ? `${a.waiting} ${a.waiting === 1 ? 'registration' : 'registrations'} waiting for your yes`
                  : `${a.sold} of ${a.players} sold`;
            const status = a.status === 'live' ? (a.paused ? 'Paused' : 'Live') : a.status === 'done' ? 'Finished' : 'Not started';
            return (
              <Line key={a.code} icon="🔨" title={a.name} body={[role, extra].filter(Boolean).join(' · ')} tag={status} tagColor={a.status === 'live' && !a.paused ? liveColor : undefined} href={`/auction/${a.code}`} />
            );
          })
        ) : (
          <Empty icon="🔨" text="No auctions you run, own a team in or play in." />
        )}
      </Section>
      {h.contacted.length ? (
        <Section title="Turfs you contacted">
          {h.contacted.map((t) => (
            <Line
              key={t.id}
              icon={t.lastKind === 'call' ? '📞' : '💬'}
              title={t.name}
              body={`${t.place ? `${t.place} · ` : ''}${t.lastKind === 'call' ? 'Call' : 'WhatsApp'} ${ago(t.lastAt, now)}`}
              href={`/turf/${t.id}`}
            />
          ))}
          <ThemedText type="small" style={{ color: theme.textSecondary }}>
            From your Call and WhatsApp taps on tapturf.in while signed in. Only you see this.
          </ThemedText>
        </Section>
      ) : null}
    </>
  );
}

function AlertsTab({ d, reload }: { d: Data; reload: () => Promise<void> }) {
  const theme = useTheme();
  const [busy, setBusy] = useState(false);
  if (d.alertsError) return <Notice title="Alerts could not be read" body={d.alertsError} />;
  return (
    <>
      {d.unread > 0 ? (
        <Button
          label="Mark all read"
          variant="secondary"
          loading={busy}
          onPress={async () => {
            setBusy(true);
            const err = await markAllRead();
            setBusy(false);
            if (err) RNAlert.alert('That did not go through', err);
            await reload();
          }}
        />
      ) : null}
      {d.alerts.length ? (
        <View style={[styles.group, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
          {d.alerts.map((a, i) => (
            <View key={a.id} style={[styles.alertRow, i < d.alerts.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: theme.border }]}>
              <View style={[styles.lineIcon, { backgroundColor: a.is_read ? theme.backgroundSelected : theme.primary }]}>
                <ThemedText style={styles.lineIconText}>🔔</ThemedText>
              </View>
              <View style={styles.flex}>
                <View style={styles.lineRow}>
                  <ThemedText type="smallBold" style={styles.flex} numberOfLines={2}>
                    {a.title || 'TapTurf'}
                  </ThemedText>
                  <ThemedText style={[styles.when, { color: theme.textSecondary }]}>{ago(Date.parse(a.created_at), d.readAt)}</ThemedText>
                </View>
                {a.message ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    {a.message}
                  </ThemedText>
                ) : null}
              </View>
              {!a.is_read ? <View style={[styles.dot, { backgroundColor: theme.accent }]} /> : null}
            </View>
          ))}
        </View>
      ) : (
        <Empty icon="🔔" text="No alerts yet." />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  pressed: { opacity: 0.75, transform: [{ scale: 0.99 }] },
  bleed: { marginHorizontal: -Spacing.three },

  hero: { borderRadius: 28, paddingTop: Spacing.four, paddingBottom: Spacing.three, paddingHorizontal: Spacing.three, alignItems: 'center', overflow: 'hidden' },
  heroGlow: { position: 'absolute', width: 260, height: 260, borderRadius: 130, top: -120, right: -80, backgroundColor: 'rgba(255,255,255,0.12)' },
  avatarRing: { padding: 3, borderRadius: 52, backgroundColor: 'rgba(255,255,255,0.9)' },
  avatar: { width: 96, height: 96, borderRadius: 48 },
  avatarEmpty: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#0B4D47' },
  initial: { color: '#fff', fontSize: 40, lineHeight: 48, fontWeight: 800 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: Spacing.two, maxWidth: '100%' },
  name: { color: '#fff', fontSize: 26, lineHeight: 32, fontWeight: 800, flexShrink: 1 },
  tick: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  tickText: { color: '#00877C', fontSize: 13, lineHeight: 16, fontWeight: 900 },
  handle: { color: 'rgba(255,255,255,0.85)', fontSize: 15, lineHeight: 20, marginTop: 2 },
  streak: { marginTop: Spacing.two, backgroundColor: 'rgba(0,0,0,0.22)', borderRadius: Radius.pill, paddingHorizontal: 14, paddingVertical: 6 },
  streakText: { color: '#fff', fontSize: 14, lineHeight: 18, fontWeight: 700 },
  stats: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch', marginTop: Spacing.three, backgroundColor: 'rgba(0,0,0,0.18)', borderRadius: 18, paddingVertical: Spacing.two + 4 },
  stat: { flex: 1, alignItems: 'center' },
  statLine: { width: 1, height: 32, backgroundColor: 'rgba(255,255,255,0.25)' },
  statNum: { color: '#fff', fontSize: 26, lineHeight: 32, fontWeight: 800 },
  statLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 12, lineHeight: 16, fontWeight: 600, letterSpacing: 0.4, textTransform: 'uppercase' },

  section: { gap: Spacing.two },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: Spacing.one },
  sectionTitle: { fontSize: 20, lineHeight: 26, fontWeight: 800 },
  medalRow: { gap: Spacing.three, paddingHorizontal: Spacing.three, paddingVertical: 2 },
  medal: { width: 84, alignItems: 'center', gap: 6 },
  coin: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'rgba(255,255,255,0.55)' },
  coinShield: { borderRadius: 18, borderBottomLeftRadius: 30, borderBottomRightRadius: 30 },
  coinHex: { borderRadius: 16, transform: [{ rotate: '0deg' }] },
  coinGlyph: { fontSize: 26, lineHeight: 32 },
  medalName: { fontSize: 11, lineHeight: 14, fontWeight: 600, textAlign: 'center' },

  tabs: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, marginTop: Spacing.one },
  tab: { flex: 1, alignItems: 'center', paddingTop: Spacing.two },
  tabLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingBottom: Spacing.two },
  tabLabel: { fontSize: 14, lineHeight: 20 },
  count: { minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' },
  countText: { color: '#fff', fontSize: 11, lineHeight: 14, fontWeight: 800 },
  tabBar: { height: 3, borderRadius: 2, alignSelf: 'stretch', marginHorizontal: Spacing.three },

  empty: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 20, paddingVertical: Spacing.four, paddingHorizontal: Spacing.three, alignItems: 'center', gap: Spacing.one },
  emptyIcon: { fontSize: 30, lineHeight: 38 },

  line: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: Spacing.three },
  lineIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  lineIconText: { fontSize: 20, lineHeight: 26 },
  chev: { fontSize: 24, lineHeight: 26 },
  lineRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  tag: { borderRadius: Radius.pill, paddingHorizontal: 10, paddingVertical: 3 },
  tagText: { fontSize: 12, lineHeight: 16, fontWeight: 700 },

  game: { flexDirection: 'row', gap: Spacing.three, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, padding: Spacing.three },
  dateTile: { width: 62, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingVertical: Spacing.two },
  dateWeek: { fontSize: 11, lineHeight: 14, fontWeight: 800, letterSpacing: 0.6 },
  dateNum: { fontSize: 26, lineHeight: 30, fontWeight: 800 },
  dateMonth: { fontSize: 11, lineHeight: 14, fontWeight: 700, letterSpacing: 0.6 },
  gameBody: { flex: 1, gap: 3, justifyContent: 'center' },
  gameTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  role: { borderRadius: Radius.pill, paddingHorizontal: 9, paddingVertical: 2 },
  roleText: { fontSize: 11, lineHeight: 15, fontWeight: 800, letterSpacing: 0.3 },
  spots: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginTop: 4 },
  bar: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  spotsText: { fontSize: 12, lineHeight: 16, fontWeight: 700 },
  group: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  pastRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingHorizontal: Spacing.three, paddingVertical: 12 },
  pastHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, padding: Spacing.three },
  pastIcon: { fontSize: 22, lineHeight: 28 },
  more: { alignSelf: 'center', paddingVertical: Spacing.two },

  reqCard: { borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, padding: Spacing.three, gap: Spacing.two },
  reqAvatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  reqInitial: { color: '#fff', fontSize: 18, lineHeight: 22, fontWeight: 800 },
  bubble: { borderRadius: 14, borderTopLeftRadius: 4, paddingHorizontal: 12, paddingVertical: 8, alignSelf: 'flex-start', marginLeft: 56 },
  gap: { gap: 2 },
  alertRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.three, padding: Spacing.three },
  when: { fontSize: 12, lineHeight: 16 },
  linkList: { gap: Spacing.two },
  shareBtn: { marginTop: Spacing.two, borderRadius: Radius.pill, borderWidth: 1, borderColor: 'rgba(255,255,255,0.6)', paddingVertical: 8, paddingHorizontal: 16, minHeight: 40, justifyContent: 'center' },
  shareText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  medalMore: { justifyContent: 'flex-start' },
  moreCoin: { width: 60, height: 60, borderRadius: 30, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  turfRow: { gap: Spacing.two, paddingHorizontal: Spacing.three },
  turfTile: { width: 168, borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  turfPhoto: { width: '100%', height: 92 },
  turfNoPhoto: { alignItems: 'center', justifyContent: 'center' },
  turfText: { padding: Spacing.two, gap: 2 },
  footer: { alignItems: 'center', gap: Spacing.two, marginTop: Spacing.three },
  buttons: { flexDirection: 'row', gap: Spacing.two },
  dot: { width: 8, height: 8, borderRadius: 4 },
  welcomeIcon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  welcomeEmoji: { fontSize: 28, lineHeight: 36 },
  welcomeTitle: { textAlign: 'center', fontSize: 22, lineHeight: 28 },
  perks: { gap: Spacing.two, marginVertical: Spacing.two },
  perk: { flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-start' },
});
