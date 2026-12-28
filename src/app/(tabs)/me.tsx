import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';

import { SearchButton } from '@/components/search-button';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { askGoogle, askSignIn } from '@/components/live-panel';
import { Loading, Notice } from '@/components/notice';
import { PhotoTap } from '@/components/photo-viewer';
import { Screen } from '@/components/screen';
import { StatsBody } from '@/components/stats-body';
import { cap, dayWords, Empty, Fold, Line, LIVE_RED, Section, TabBar } from '@/components/me-parts';
import { inboxCounts, loadInbox, type InboxData } from '@/components/me-inbox';
import { ThemedText } from '@/components/themed-text';
import { Colors, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { appleAvailable, signInWithApple, signOut, useSession } from '@/lib/auth';
import { TOURNAMENT_GROUPS, TournamentRow, tournamentGroup } from '@/components/yours-box';
import { ago, fetchHome, fetchPlayed, fetchProfile, gameOver, type Home, type MyGame, type Played, type Profile } from '@/lib/me';
import { ownTitle } from '@/lib/games';
import { fetchPassport, type PlaceStamp } from '@/lib/passport';
import { deletionKeep } from '@/lib/deletion';
import { MyBookings } from '@/components/my-bookings';
import { turnPushOff } from '@/lib/push';
import { CLOSE_COPY, errorLine, gateLine } from '@/shared/account/close';
import { MedalCoin } from '@/components/medal';
import { MedalSheet, type MedalInfo } from '@/components/medal-sheet';
import { Sheet } from '@/components/filter-bar';
import { FavsSheet } from '@/components/my-turfs';
import { MEDALS, bestFirst } from '@/shared/profile/medals';
import { useMyTurfs } from '@/lib/myTurfs';
import { canManage, ownerProblem, setMode, useOwner } from '@/lib/owner';
import * as AppleAuthentication from 'expo-apple-authentication';
import { openPhoneSheet } from '@/components/phone-sign-in';
import { Icon, sportIconName } from '@/components/icons';
import { ownerPhoto } from '@/lib/turfPhotos';
import { fetchMyStats } from '@/lib/stats';
import { KindSelect, useMyStatsKind } from '@/components/kind-chips';
import { Drop } from '@/components/drop';
import { useDeleteItem } from '@/components/delete-sheet';
import type { Career } from '@/shared/stats/career';
import { cardPhoto, profileLink, StatsCardSheet, type StatsShare } from '@/components/stats-card';
import { api } from '@/lib/api';
import { readTrophies } from '@/shared/profile/trophies';

/**
 * Me: the website's /dashboard for the signed-in person. A profile card
 * (photo, name, username, streak, played numbers, best medals), then
 * Games, Stats (cricket and every sport, components/stats-body.tsx) and Activity. Requests and alerts are behind the bell (/inbox). Profile editing, the
 * passport and turf bookings stay on tapturf.in for now.
 */

type Tab = 'games' | 'stats' | 'matches';
const TABS: { key: Tab; label: string }[] = [
  { key: 'games', label: 'Games' },
  { key: 'stats', label: 'Stats' },
  { key: 'matches', label: 'Activity' },
];

type Data = InboxData & {
  profile: Profile;
  played: Played | null;
  /** The cricket career (GET /api/me/stats): matches, runs and wickets on the profile box; null when it could not be read. */
  career: Career | null;
  /** Games per sport, for the green card's sport row; null when it could not be read. */
  sports: PlaceStamp[] | null;
  home: Home | null;
  homeError: string | null;
};

type State = { kind: 'loading' } | { kind: 'login' } | { kind: 'error'; error: string } | { kind: 'ok'; data: Data };

const MEDAL_NAME = new Map(MEDALS.map((m) => [m.id, m]));

function clock(t: string | null): string {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  if (!Number.isFinite(h)) return '';
  const ampm = h >= 12 ? 'pm' : 'am';
  const hh = h % 12 || 12;
  return m ? `${hh}:${String(m).padStart(2, '0')} ${ampm}` : `${hh} ${ampm}`;
}

async function loadAll(): Promise<State> {
  const profile = await fetchProfile();
  if (!profile.ok) return profile.login ? { kind: 'login' } : { kind: 'error', error: profile.error };
  const [played, home, inbox, passport, stats] = await Promise.all([fetchPlayed(), fetchHome(), loadInbox(profile.data.id), fetchPassport(), fetchMyStats()]);
  const sports = passport.ok ? passport.data.sports.filter((x) => x.games > 0).sort((a, b) => b.games - a.games) : null;
  return {
    kind: 'ok',
    data: { ...inbox, profile: profile.data, played: played.ok ? played.data : null, career: stats.ok ? stats.data.career : null, sports, home: home.ok ? home.data : null, homeError: home.ok ? null : home.error },
  };
}

export default function MeScreen() {
  const session = useSession();
  const [state, setState] = useState<State>({ kind: 'loading' });
  // ?tab=matches opens Me on that tab. Requests and alerts live in the Inbox behind the bell (/inbox).
  const params = useLocalSearchParams<{ tab?: string }>();
  const asTab = (v?: string): Tab | null => (v === 'games' || v === 'stats' || v === 'matches' ? v : v === 'activity' ? 'matches' : null);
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

  // Back from the Inbox (a request answered, alerts read): read again quietly so the bell's number is right.
  const [seen, setSeen] = useState(false);
  useFocusEffect(
    useCallback(() => {
      if (!seen) {
        const t = setTimeout(() => setSeen(true), 0);
        return () => clearTimeout(t);
      }
      if (session) void read();
    }, [seen, session, read]),
  );

  const [reloads, setReloads] = useState(0);
  const refresh = async () => {
    setRefreshing(true);
    setReloads((n) => n + 1);
    await read();
    setRefreshing(false);
  };

  if (session === undefined || (signedIn && state.kind === 'loading')) {
    return (
      <Screen title="Me">
        <Loading kind="page" />
      </Screen>
    );
  }

  if (!signedIn || state.kind === 'login') {
    return (
      <Screen title="Me" subtitle="Your games, requests, live matches, auctions and alerts.">
        <SignInCard signedInButRefused={signedIn} />
        <Line icon="calendar" title="What's on" body="Games, tournament matches and auctions coming up on TapTurf" href="/calendar" />
        <Line icon="settings" title="Settings" body="Haptics, privacy and terms" href="/settings" />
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
  if (d.profile.closing) return <ClosingGate due={d.profile.closing} onKept={() => void read()} />;

  return (
    <Screen
      title="Me"
      titleRight={
        <View style={styles.topBtns}>
          <SearchButton />
          <Bell count={inboxCounts(d).requests + inboxCounts(d).alerts} />
        </View>
      }
      refreshing={refreshing}
      onRefresh={() => void refresh()}>
      <ProfileCard profile={d.profile} played={d.played} career={d.career} sports={d.sports} onSports={() => setTab('stats')} />
      <TabBar tabs={TABS} tab={tab} setTab={setTab} counts={counts(d)} />
      {tab === 'games' ? <GamesTab d={d} /> : null}
      {tab === 'games' ? <MyBookings reload={reloads} /> : null}
      {tab === 'stats' ? <StatsBody reload={reloads} /> : null}
      {tab === 'matches' ? <MatchesTab d={d} /> : null}
      <OwnerAccess />
      <SavedTurfs />
      <Section title="More">
        <Line icon="settings" title="Settings and profile" body="Your public profile, haptics, privacy, sign out" href="/settings" />
      </Section>
    </Screen>
  );
}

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
        <Line icon="venue" title="Manage your turfs" body={`${n === 1 ? '1 turf' : `${n} turfs`}${owner!.admin ? ' (all claimed turfs)' : ''} · or use Play | Manage at the top of Home`} />
      </Pressable>
    );
  }
  if (owner?.pending.length) return <Line icon="hourglass" title="Turf claim waiting" body={`TapTurf is checking: ${owner.pending.map((p) => p.name).join(', ')}`} />;
  // The database could not match this sign-in to an account for turf tools (21 Dec 2026, read in production: an Apple ID
  // that shares no email with TapTurf is one way this happens). An owner is told what to use.
  if (problem?.kind === 'not_signed') return <Line icon="warning" title="Turf owner tools are not open with this sign-in" body="Run a turf? Log in with the phone number or Google account you claimed it with." />;
  if (problem?.kind === 'error') return <Line icon="warning" title="Could not check turf owner access" body={problem.detail.slice(0, 160)} />;
  return null;
}

/** The turfs hearted on this phone (the same list the Turfs tab shows): the first 3 as rows, then See all. */
function SavedTurfs() {
  const theme = useTheme();
  const mine = useMyTurfs();
  const [all, setAll] = useState(false);
  const favs = mine?.favs ?? [];
  if (!mine) return null;
  if (!favs.length) return <Line icon="heart" title="Saved turfs" body="Tap the heart on a turf's page to keep it here" href="/turfs" />;
  return (
    <Section title="Saved turfs" right={`${favs.length}`}>
      <View style={[styles.group, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
        {favs.slice(0, 3).map((t, i) => (
          <Pressable
            key={t.id}
            onPress={() => router.push({ pathname: '/turf/[id]', params: { id: t.id } })}
            accessibilityRole="button"
            accessibilityLabel={`${t.name}, ${t.place}`}
            style={({ pressed }) => [styles.turfRow, i < Math.min(3, favs.length) - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: theme.border }, pressed && styles.pressed]}>
            {ownerPhoto(t.photo) ? (
              <Image source={{ uri: ownerPhoto(t.photo)! }} style={styles.turfPhoto} contentFit="cover" />
            ) : (
              <View style={[styles.turfPhoto, styles.turfNoPhoto, { backgroundColor: theme.backgroundSelected }]}>
                <Icon name="venue" size={18} color={theme.textSecondary} />
              </View>
            )}
            <View style={styles.flex}>
              <ThemedText type="smallBold" numberOfLines={1}>
                {t.name}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                {t.place}
              </ThemedText>
            </View>
            <ThemedText style={[styles.chev, { color: theme.textSecondary }]}>›</ThemedText>
          </Pressable>
        ))}
        {favs.length > 3 ? (
          <Pressable onPress={() => setAll(true)} accessibilityRole="button" style={({ pressed }) => [styles.seeAll, { borderColor: theme.border }, pressed && styles.pressed]}>
            <ThemedText type="smallBold" style={{ color: theme.link }}>{`See all ${favs.length}`}</ThemedText>
          </Pressable>
        ) : null}
      </View>
      <FavsSheet open={all} onClose={() => setAll(false)} />
    </Section>
  );
}

function counts(d: Data): Record<Tab, number> {
  const upcoming = d.games.filter((g) => !gameOver(g)).length;
  const live = (d.home?.live ?? []).filter((l) => l.status === 'live').length + (d.home?.tagged ?? []).filter((l) => l.status === 'live').length;
  return { games: upcoming, stats: 0, matches: live };
}

/** The bell at the top right of Me: requests and alerts, one red number for both. */
function Bell({ count }: { count: number }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => router.push('/inbox')}
      accessibilityRole="button"
      accessibilityLabel={count ? `Requests and alerts, ${count} new` : 'Requests and alerts'}
      hitSlop={6}
      style={({ pressed }) => [styles.bell, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && styles.pressed]}>
      <Icon name="bell" size={21} color={theme.text} />
      {count > 0 ? (
        <View style={[styles.bellCount, { backgroundColor: LIVE_RED, borderColor: theme.background }]}>
          <ThemedText style={styles.countText}>{count > 99 ? '99+' : String(count)}</ThemedText>
        </View>
      ) : null}
    </Pressable>
  );
}

const PERKS = ['Games you host and play in', 'Requests to answer, and alerts', 'Your live matches, tournaments and auctions', 'Your own calendar'];

function SignInCard({ signedInButRefused }: { signedInButRefused: boolean }) {
  const theme = useTheme();
  const [busy, setBusy] = useState(false);
  const [apple, setApple] = useState(false);
  useEffect(() => {
    let live = true;
    void appleAvailable().then((ok) => live && setApple(Platform.OS === 'ios' && ok));
    return () => {
      live = false;
    };
  }, []);
  return (
    <Card>
      <View style={[styles.welcomeIcon, { backgroundColor: theme.backgroundSelected }]}>
        <Icon name="user" size={28} color={theme.text} />
      </View>
      <ThemedText type="subtitle" style={styles.welcomeTitle}>
        {signedInButRefused ? 'TapTurf did not accept this sign-in' : 'Your TapTurf, in one place'}
      </ThemedText>
      {signedInButRefused ? (
        <ThemedText type="small" themeColor="textSecondary">
          Sign in again, or pull down here. If it keeps happening, tell us from Settings, Help and feedback.
        </ThemedText>
      ) : (
        <View style={styles.perks}>
          {PERKS.map((p) => (
            <View key={p} style={styles.perk}>
              <ThemedText style={{ color: theme.link }}>✓</ThemedText>
              <ThemedText type="small" style={styles.flex}>
                {p}
              </ThemedText>
            </View>
          ))}
        </View>
      )}
      <View style={styles.buttons}>
        {signedInButRefused ? (
          <Button
            label="Sign in again"
            loading={busy}
            onPress={async () => {
              setBusy(true);
              try {
                await signOut();
                await askSignIn();
              } finally {
                setBusy(false);
              }
            }}
          />
        ) : (
          <>
            {apple ? (
              <AppleAuthentication.AppleAuthenticationButton
                buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                buttonStyle={theme.background === Colors.dark.background ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
                cornerRadius={999}
                style={styles.appleBtn}
                onPress={() =>
                  void signInWithApple().then((r) => {
                    if ('error' in r) Alert.alert('Could not sign in', r.error);
                  })
                }
              />
            ) : null}
            <Button
              label="Continue with Google"
              loading={busy}
              onPress={async () => {
                setBusy(true);
                try {
                  await askGoogle();
                } finally {
                  setBusy(false);
                }
              }}
            />
            <Button label="Continue with phone number" variant="secondary" onPress={() => void openPhoneSheet('signin')} />
          </>
        )}
      </View>
      {!signedInButRefused ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
          Signed up on tapturf.in with your number? Use phone to get the same account.
        </ThemedText>
      ) : null}
    </Card>
  );
}

/** Signed in to an account that waits to be deleted (the website's ClosingGate): Keep my account, or Log out. This phone gets no notifications meanwhile. */
function ClosingGate({ due, onKept }: { due: string; onKept: () => void }) {
  const theme = useTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    void turnPushOff().catch(() => {});
  }, []);
  return (
    <Screen title="Me">
      <Card>
        <ThemedText type="subtitle">{CLOSE_COPY.gateTitle}</ThemedText>
        <ThemedText>{gateLine(due)}</ThemedText>
        <Button
          label={busy ? CLOSE_COPY.keeping : CLOSE_COPY.back}
          loading={busy}
          onPress={async () => {
            setBusy(true);
            const r = await deletionKeep();
            setBusy(false);
            if ('state' in r && r.state === 'none') onKept();
            else setError(errorLine('error' in r ? r.error : null));
          }}
        />
        <Button label={CLOSE_COPY.gateOut} variant="secondary" onPress={() => void signOut()} />
        {error ? (
          <ThemedText type="small" style={{ color: theme.danger }}>
            {error}
          </ThemedText>
        ) : null}
      </Card>
    </Screen>
  );
}

function ProfileCard({ profile, played, career, sports, onSports }: { profile: Profile; played: Played | null; career: Career | null; sports: PlaceStamp[] | null; onSports: () => void }) {
  const [boxKind, setBoxKind] = useMyStatsKind();
  const kinds = (career?.byKind ?? []).filter((k) => k.kind);
  const line = boxKind ? kinds.find((k) => k.kind === boxKind) : null;
  // null career: the stats could not be read (not none played), so a dash, not a 0.
  const shown: { matches: number | string; runs: number | string; wickets: number | string } = line
    ? { matches: line.matches, runs: line.runs, wickets: line.wickets }
    : career
      ? { matches: career.matches, runs: career.bat.runs, wickets: career.bowl.wickets }
      : { matches: '–', runs: '–', wickets: '–' };
  const name = profile.name || 'You';
  const streak = played?.streak?.current ?? 0;
  const earned = bestFirst((played?.medals ?? []).map((id) => MEDAL_NAME.get(id)).filter((m) => !!m));
  const best = earned[0] ?? null;
  const [medalsOpen, setMedalsOpen] = useState(false);
  const [open, setOpen] = useState<MedalInfo | null>(null);
  // Share profile and Share stats (the site owner, 22 Dec 2026: "Bro a user should be able to share his stats easily /
  // Give an option in the me tab to share profile as well as stats").
  const isPublic = !!profile.username && profile.taggable !== false;
  const [statsOpen, setStatsOpen] = useState<StatsShare | null>(null);
  // Their tournament awards for the stats card, as their public profile shows them (the site owner, 23 Dec 2026:
  // "Also include any tournament awards while sharing the stats"); read once the card is opened, none for a private profile.
  const awardsFrom = isPublic ? (profile.username ?? null) : null;
  const [awardsGot, setAwardsGot] = useState<{ u: string; list: NonNullable<StatsShare['awards']> } | null>(null);
  const statsShown = !!statsOpen;
  useEffect(() => {
    if (!statsShown || !awardsFrom) return;
    let live = true;
    void api<unknown>(`/api/profile/${encodeURIComponent(awardsFrom.toLowerCase())}/trophies`, { timeoutMs: 4000 }).then((r) => {
      if (live) setAwardsGot({ u: awardsFrom, list: r.ok ? readTrophies(r.body).map((t) => ({ title: t.title, tournament: t.tournament, champion: t.champion })) : [] });
    });
    return () => {
      live = false;
    };
  }, [statsShown, awardsFrom]);
  // None for a private profile; undefined (Share waits) while being read.
  const awards = !awardsFrom ? [] : awardsGot?.u === awardsFrom ? awardsGot.list : undefined;
  const shareProfile = () => {
    haptic.select();
    if (!profile.username) {
      Alert.alert('Pick a username first', 'Your profile link is made from your username. Pick one in Edit profile, then share it.', [
        { text: 'Not now', style: 'cancel' },
        { text: 'Edit profile', onPress: () => router.push('/edit-profile') },
      ]);
      return;
    }
    if (!isPublic) {
      Alert.alert('Your profile is private', 'Its link opens for nobody while "Let others find and tag me" is off. Turn it on in Edit profile to share it.', [
        { text: 'Not now', style: 'cancel' },
        { text: 'Edit profile', onPress: () => router.push('/edit-profile') },
      ]);
      return;
    }
    const url = profileLink(profile.username);
    void Share.share(Platform.OS === 'ios' ? { message: `My TapTurf profile: @${profile.username}`, url } : { message: `My TapTurf profile: ${url}` }).catch(() => {});
  };
  const shareStats = () => {
    haptic.select();
    // The numbers the box shows: one kind of cricket when one is picked (its best figures are not split by kind, so
    // they are left out then), else all of it.
    setStatsOpen({
      name,
      photo: cardPhoto(profile.profile_image_url),
      username: profile.username ?? null,
      public: isPublic,
      kind: line ? line.label : null,
      matches: line ? line.matches : (career?.matches ?? 0),
      runs: line ? line.runs : (career?.bat.runs ?? 0),
      wickets: line ? line.wickets : (career?.bowl.wickets ?? 0),
      batBest: !line && career?.bat.best ? `${career.bat.best}` : null,
      bowlBest: !line && career?.bowl.best ? career.bowl.best : null,
      sr: !line && career ? career.bat.sr : null,
      econ: !line && career ? career.bowl.econ : null,
      fours: !line && career ? career.bat.fours : 0,
      sixes: !line && career ? career.bat.sixes : 0,
      catches: !line && career ? career.field.catches : 0,
      games: played?.games ?? 0,
      turfers: played?.people ?? 0,
      medals: earned.length,
    });
  };
  return (
    <LinearGradient colors={['#4E7A5E', '#2A3B30', '#16211A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
      <View style={styles.heroGlow} />
      <View style={styles.avatarRing}>
        {profile.profile_image_url ? (
          <PhotoTap uri={profile.profile_image_url} name={name} onEdit={() => router.push('/edit-profile')}>
            <Image source={{ uri: profile.profile_image_url }} style={styles.avatar} contentFit="cover" accessibilityLabel="Your photo" />
          </PhotoTap>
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
      {profile.username ? <ThemedText style={styles.handle}>{`@${profile.username}`}</ThemedText> : null}
      <View style={styles.chips}>
        {streak >= 2 ? (
          <View style={styles.streak}>
            <ThemedText style={styles.streakText}>{`${streak}-week streak`}</ThemedText>
          </View>
        ) : null}
        {best ? (
          <Pressable
            onPress={() => {
              haptic.select();
              setMedalsOpen(true);
            }}
            accessibilityRole="button"
            accessibilityLabel={`${best.name}, ${earned.length} ${earned.length === 1 ? 'medal' : 'medals'}. Open all medals`}
            hitSlop={6}
            style={({ pressed }) => [styles.streak, styles.medalChip, pressed && styles.pressed]}>
            <MedalCoin id={best.id} size={22} />
            <ThemedText style={styles.streakText}>{`${best.name} · ${earned.length}`}</ThemedText>
          </Pressable>
        ) : null}
        <Pressable
          onPress={() => {
            haptic.select();
            router.push('/calendar');
          }}
          accessibilityRole="button"
          accessibilityLabel="Your calendar: games, requests, matches and auctions coming up"
          hitSlop={6}
          style={({ pressed }) => [styles.streak, styles.calChip, pressed && styles.pressed]}>
          <Icon name="calendar" size={17} color="#fff" />
        </Pressable>
      </View>
      {played && career && career.matches > 0 ? (
        // Which cricket the numbers under it are for, inside the box (the same pick as the Stats tab).
        <View style={styles.boxFilter}>
          <KindSelect kinds={kinds.map((k) => ({ kind: k.kind!, matches: k.matches }))} total={career.matches} value={boxKind} onChange={setBoxKind} dark />
        </View>
      ) : null}
      {played ? (
        <View style={styles.stats}>
          {/* The site owner, 16 Dec 2026: cricket stats in place of games played, 0 when there are none. */}
          <Stat n={shown.matches} label={shown.matches === 1 ? 'Match' : 'Matches'} hint="Open your cricket stats" onPress={onSports} />
          <View style={styles.statLine} />
          <Stat n={shown.runs} label={shown.runs === 1 ? 'Run' : 'Runs'} hint="Open your cricket stats" onPress={onSports} />
          <View style={styles.statLine} />
          <Stat n={shown.wickets} label={shown.wickets === 1 ? 'Wicket' : 'Wickets'} hint="Open your cricket stats" onPress={onSports} />
          <View style={styles.statLine} />
          <Stat n={played.people} label="Turfers" hint="Open the people you played with" onPress={() => router.push({ pathname: '/passport', params: { tab: 'turfers' } })} />
        </View>
      ) : null}
      {sports && sports.length ? (
        // Every sport played, most games first: a tap opens Stats, where each sport has its own line.
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sportRow} style={styles.sportScroll}>
          {sports.map((x) => (
            <Pressable
              key={x.key}
              onPress={() => {
                haptic.select();
                onSports();
              }}
              accessibilityRole="button"
              accessibilityLabel={`${x.label}: ${x.games} ${x.games === 1 ? 'game' : 'games'}. Open your stats`}
              style={({ pressed }) => [styles.sportChip, pressed && styles.pressed]}>
              <Icon name={sportIconName(x.label)} size={16} color="#fff" />
              <ThemedText style={styles.sportChipText}>{`${x.label} ${x.games}`}</ThemedText>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      <View style={styles.shareRow}>
        <Pressable onPress={shareProfile} accessibilityRole="button" accessibilityLabel="Share your profile link" style={({ pressed }) => [styles.shareBtn, styles.shareHalf, pressed && styles.pressed]}>
          <Icon name="share" size={16} color="#fff" />
          <ThemedText style={styles.shareText}>Share profile</ThemedText>
        </Pressable>
        <Pressable onPress={shareStats} accessibilityRole="button" accessibilityLabel="Share your stats as a picture" style={({ pressed }) => [styles.shareBtn, styles.shareHalf, pressed && styles.pressed]}>
          <Icon name="chart" size={16} color="#fff" />
          <ThemedText style={styles.shareText}>Share stats</ThemedText>
        </Pressable>
      </View>
      {statsOpen ? <StatsCardSheet stats={{ ...statsOpen, awards }} onClose={() => setStatsOpen(null)} /> : null}
      <Sheet title={`Your medals · ${earned.length}`} open={medalsOpen} onClose={() => setMedalsOpen(false)}>
        <View style={styles.medalGrid}>
          {earned.map((m) => (
            <Pressable
              key={m.id}
              style={({ pressed }) => [styles.medal, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel={`${m.name}: ${m.blurb}. Open to share`}
              onPress={() => {
                haptic.select();
                setMedalsOpen(false);
                setOpen({ id: m.id, earned: true });
              }}>
              <MedalCoin id={m.id} size={60} />
              <ThemedText style={styles.medalName} numberOfLines={2}>
                {m.name}
              </ThemedText>
            </Pressable>
          ))}
        </View>
      </Sheet>
      <MedalSheet medal={open} username={profile.username ?? null} onClose={() => setOpen(null)} />
    </LinearGradient>
  );
}

function Stat({ n, label, hint, onPress }: { n: number | string; label: string; hint: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={() => {
        haptic.select();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${n} ${label}. ${hint}`}
      style={({ pressed }) => [styles.stat, pressed && styles.pressed]}>
      <ThemedText style={styles.statNum}>{String(n)}</ThemedText>
      <ThemedText style={styles.statLabel}>{label} ›</ThemedText>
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
      <LinearGradient colors={g.hosting ? ['#4E7A5E', '#2A3B30'] : [theme.backgroundSelected, theme.backgroundSelected]} style={styles.dateTile}>
        <ThemedText style={[styles.dateWeek, { color: g.hosting ? 'rgba(255,255,255,0.85)' : theme.primary }]}>{weekdayShort(g.date)}</ThemedText>
        <ThemedText style={[styles.dateNum, { color: g.hosting ? '#fff' : theme.text }]}>{String(Number(g.date.slice(8, 10)))}</ThemedText>
        <ThemedText style={[styles.dateMonth, { color: g.hosting ? 'rgba(255,255,255,0.85)' : theme.textSecondary }]}>{month(g.date)}</ThemedText>
      </LinearGradient>
      <View style={styles.gameBody}>
        <View style={styles.gameTop}>
          <ThemedText type="smallBold" numberOfLines={1} style={styles.flex}>
            {ownTitle(g.title, g.sport) ?? (cap(g.sport) || 'Game')}
          </ThemedText>
          <View style={[styles.role, g.hosting ? { backgroundColor: theme.backgroundSelected } : { borderColor: theme.border, borderWidth: 1 }]}>
            <ThemedText style={[styles.roleText, { color: g.hosting ? theme.link : theme.textSecondary }]}>{cancelled ? 'Cancelled' : g.hosting ? 'Hosting' : 'Playing'}</ThemedText>
          </View>
        </View>
        {time ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {time}
          </ThemedText>
        ) : null}
        {g.venue ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {g.venue}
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
      <Icon name={sportIconName(g.sport)} size={20} color={theme.textSecondary} />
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
  const [allUpcoming, setAllUpcoming] = useState(false);
  const upcoming = d.games.filter((g) => !gameOver(g));
  const past = d.games.filter((g) => gameOver(g)).reverse();
  return (
    <>
      {d.gamesError ? <Notice title="Some games could not be read" body={d.gamesError} /> : null}
      <Section title="Upcoming" right={upcoming.length ? String(upcoming.length) : undefined}>
        {upcoming.length ? (
          <>
            {(allUpcoming ? upcoming : upcoming.slice(0, 3)).map((g) => (
              <GameCard key={g.id} g={g} />
            ))}
            {upcoming.length > 3 ? <Button label={allUpcoming ? 'Show the next 3' : `Show all ${upcoming.length} upcoming games`} variant="secondary" onPress={() => setAllUpcoming((v) => !v)} /> : null}
          </>
        ) : (
          <Empty icon="venue" text="No upcoming games yet." action={{ label: 'Find a game', onPress: () => router.navigate('/games') }} />
        )}
      </Section>
      {past.length ? (
        <View style={[styles.group, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
          <Pressable
            onPress={() => setOpen((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            style={[styles.pastHead, open && { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: theme.border }]}>
            <Icon name="archive" size={20} color={theme.textSecondary} />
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

/** The Me tab's tournaments and auctions grouped by state (the site owner, 15 Dec 2026): the ones that can still change open, finished ones folded. */
type AuctionGroup = 'live' | 'paused' | 'soon' | 'done';
const AUCTION_GROUPS: { key: AuctionGroup; label: string; open: boolean }[] = [
  { key: 'live', label: 'Live now', open: true },
  { key: 'paused', label: 'Paused', open: true },
  { key: 'soon', label: 'Not started', open: true },
  { key: 'done', label: 'Finished', open: false },
];
function auctionGroup(a: { status: string; paused: boolean }): AuctionGroup {
  if (a.status === 'live') return a.paused ? 'paused' : 'live';
  return a.status === 'done' ? 'done' : 'soon';
}

function MatchesTab({ d }: { d: Data }) {
  const theme = useTheme();
  const h = d.home;
  const now = d.readAt;
  // Delete a match you scored, from here too (the typed confirm; the server checks it is yours).
  const del = useDeleteItem();
  if (!h) return <Notice title="Your matches could not be read" body={d.homeError ?? undefined} />;
  const liveColor = LIVE_RED;
  const mine = h.live.filter((l) => !del.gone.includes(l.code));
  const liveMine = mine.filter((l) => l.status === 'live');
  const doneMine = mine.filter((l) => l.status !== 'live');
  const matchLine = (l: (typeof mine)[number]) => (
    <Line
      key={l.code}
      icon={l.status === 'live' ? 'live' : 'chart'}
      title={l.title}
      body={`${l.sport ? `${cap(l.sport)} · ` : ''}${l.updatedAt ? `updated ${ago(l.updatedAt, now)}` : ''}`}
      tag={l.status === 'live' ? 'Live' : 'Done'}
      tagColor={l.status === 'live' ? liveColor : undefined}
      href={`/live/${l.code}`}
      onDelete={() => del.start('match', l.code)}
    />
  );
  return (
    <>
      {/* Dropdowns (the site owner, 16 Dec 2026: "Your matches in the me tab can be a drop down as well"): live ones open, the rest folded. */}
      <Section title="Matches you score" right={mine.length ? String(mine.length) : undefined}>
        {mine.length ? (
          <>
            {liveMine.length ? (
              <Drop title={`Live now · ${liveMine.length}`} summary={liveMine.map((l) => l.title).join(', ')} open>
                {liveMine.map(matchLine)}
              </Drop>
            ) : null}
            {doneMine.length ? (
              <Drop title={`Finished · ${doneMine.length}`} summary={`Latest: ${doneMine[0].title}${doneMine[0].updatedAt ? `, ${ago(doneMine[0].updatedAt, now)}` : ''}`} open={!liveMine.length && doneMine.length <= 2}>
                {doneMine.map(matchLine)}
              </Drop>
            ) : null}
          </>
        ) : (
          <Empty icon="live" text="None yet. Go live from the cricket scorer or a scoreboard." />
        )}
      </Section>
      {h.tagged.length ? (
        <Drop title={`Matches you are tagged in · ${h.tagged.length}`} summary={`Latest: ${h.tagged[0].title}`}>
          {h.tagged.map((l) => (
            <Line key={l.code} icon="tag" title={l.title} tag={l.status === 'live' ? 'Live' : 'Done'} tagColor={l.status === 'live' ? liveColor : undefined} href={`/live/${l.code}`} />
          ))}
        </Drop>
      ) : null}
      {del.sheet}
      <Section title="Tournaments" right={h.tournaments.length ? String(h.tournaments.length) : undefined}>
        {h.tournaments.length ? (
          TOURNAMENT_GROUPS.map((g) => {
            const rows = h.tournaments.filter((t) => tournamentGroup(t) === g.key);
            return (
              <Fold key={g.key} label={g.label} count={rows.length} open={g.open}>
                {rows.map((t) => (
                  <TournamentRow key={t.code} t={t} />
                ))}
              </Fold>
            );
          })
        ) : (
          <Empty icon="trophy" text="No tournaments you run." />
        )}
      </Section>
      <Section title="Auctions" right={h.auctions.length ? String(h.auctions.length) : undefined}>
        {h.auctions.length ? (
          AUCTION_GROUPS.map((g) => (
            <Fold key={g.key} label={g.label} count={h.auctions.filter((a) => auctionGroup(a) === g.key).length} open={g.open}>
              {h.auctions
                .filter((a) => auctionGroup(a) === g.key)
                .map((a) => {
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
                    <Line
                      key={a.code}
                      icon="gavel"
                      title={a.name}
                      body={[role, extra].filter(Boolean).join(' · ')}
                      tag={status}
                      tagColor={a.status === 'live' && !a.paused ? liveColor : undefined}
                      href={`/auction/${a.code}`}
                    />
                  );
                })}
            </Fold>
          ))
        ) : (
          <Empty icon="gavel" text="No auctions you run, own a team in or play in." />
        )}
      </Section>
      {h.contacted.length ? (
        <Section title="Turfs you contacted">
          <Fold label="Turfs" count={h.contacted.length} open={false}>
            {h.contacted.map((t) => (
              <Line
                key={t.id}
                icon={t.lastKind === 'call' ? 'phone' : 'chat'}
                title={t.name}
                body={`${t.place ? `${t.place} · ` : ''}${t.lastKind === 'call' ? 'Call' : 'WhatsApp'} ${ago(t.lastAt, now)}`}
                href={`/turf/${t.id}`}
              />
            ))}
          </Fold>
          <ThemedText type="small" style={{ color: theme.textSecondary }}>
            From your Call and WhatsApp taps on tapturf.in while signed in. Only you see this.
          </ThemedText>
        </Section>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  topBtns: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  appleBtn: { height: 50, width: '100%' },
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  pressed: { opacity: 0.75, transform: [{ scale: 0.99 }] },
  bleed: { marginHorizontal: -Spacing.three },

  hero: { borderRadius: 28, paddingTop: Spacing.four, paddingBottom: Spacing.three, paddingHorizontal: Spacing.three, alignItems: 'center', overflow: 'hidden' },
  heroGlow: { position: 'absolute', width: 260, height: 260, borderRadius: 130, top: -120, right: -80, backgroundColor: 'rgba(255,255,255,0.12)' },
  avatarRing: { padding: 3, borderRadius: 52, backgroundColor: 'rgba(255,255,255,0.9)' },
  avatar: { width: 96, height: 96, borderRadius: 48 },
  avatarEmpty: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#16211A' },
  initial: { color: '#fff', fontSize: 40, lineHeight: 48, fontWeight: 800 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: Spacing.two, maxWidth: '100%' },
  name: { color: '#fff', fontSize: 26, lineHeight: 32, fontWeight: 800, flexShrink: 1 },
  tick: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  tickText: { color: '#2A3B30', fontSize: 13, lineHeight: 16, fontWeight: 900 },
  handle: { color: 'rgba(255,255,255,0.85)', fontSize: 15, lineHeight: 20, marginTop: 2 },
  streak: { marginTop: Spacing.two, backgroundColor: 'rgba(0,0,0,0.22)', borderRadius: Radius.pill, paddingHorizontal: 11, paddingVertical: 6 },
  streakText: { color: '#fff', fontSize: 14, lineHeight: 18, fontWeight: 700 },
  stats: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch', marginTop: Spacing.three, backgroundColor: 'rgba(0,0,0,0.18)', borderRadius: 18, paddingVertical: Spacing.two + 4 },
  stat: { flex: 1, alignItems: 'center', minHeight: 48, justifyContent: 'center' },
  boxFilter: { alignSelf: 'stretch', marginTop: Spacing.two },
  sportScroll: { alignSelf: 'stretch', marginTop: Spacing.two },
  sportRow: { gap: Spacing.two, paddingHorizontal: 2 },
  sportChip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(0,0,0,0.22)', borderRadius: 999, paddingHorizontal: 12, minHeight: 36 },
  sportChipText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  kindOn: { backgroundColor: '#F6F1E7' },
  kindOnText: { color: '#16211A' },
  statLine: { width: 1, height: 32, backgroundColor: 'rgba(255,255,255,0.25)' },
  statNum: { color: '#fff', ...Type.stat },
  statLabel: { color: 'rgba(255,255,255,0.8)', ...Type.label, textTransform: 'uppercase' },

  section: { gap: Spacing.two },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: Spacing.one },
  sectionTitle: { ...Type.section },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 6 },
  calChip: { width: 34, height: 30, paddingHorizontal: 0, paddingVertical: 0, alignItems: 'center', justifyContent: 'center' },
  medalChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 6 },
  medalGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: Spacing.three },
  seeAll: { alignItems: 'center', paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth },
  medalRow: { gap: Spacing.three, paddingHorizontal: Spacing.three, paddingVertical: 2 },
  medal: { width: 84, alignItems: 'center', gap: 6 },
  coin: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'rgba(255,255,255,0.55)' },
  coinShield: { borderRadius: 18, borderBottomLeftRadius: 30, borderBottomRightRadius: 30 },
  coinHex: { borderRadius: 16, transform: [{ rotate: '0deg' }] },
  coinGlyph: { fontSize: 26, lineHeight: 32 },
  medalName: { fontSize: 11, lineHeight: 14, fontWeight: 600, textAlign: 'center' },

  bell: { width: 44, height: 44, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  bellCount: { position: 'absolute', top: -4, right: -6, minWidth: 20, height: 20, borderRadius: 10, borderWidth: 2, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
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
  chev: { fontSize: 24, lineHeight: 26 },
  lineRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  tag: { borderRadius: Radius.pill, paddingHorizontal: 10, paddingVertical: 3 },
  tagText: { ...Type.caption, fontWeight: 700 },

  game: { flexDirection: 'row', gap: Spacing.three, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, padding: Spacing.three },
  dateTile: { width: 62, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingVertical: Spacing.two },
  dateWeek: { ...Type.label },
  dateNum: { fontSize: 26, lineHeight: 30, fontWeight: 800 },
  dateMonth: { ...Type.label },
  gameBody: { flex: 1, gap: 3, justifyContent: 'center' },
  gameTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  role: { borderRadius: Radius.pill, paddingHorizontal: 9, paddingVertical: 2 },
  roleText: { ...Type.label, letterSpacing: 0.3 },
  spots: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginTop: 4 },
  bar: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  spotsText: { ...Type.caption, fontWeight: 700 },
  group: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  pastRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingHorizontal: Spacing.three, paddingVertical: 12 },
  pastHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, padding: Spacing.three },
  more: { alignSelf: 'center', paddingVertical: Spacing.two },

  reqCard: { borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, padding: Spacing.three, gap: Spacing.two },
  reqAvatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  reqInitial: { color: '#fff', fontSize: 18, lineHeight: 22, fontWeight: 800 },
  bubble: { borderRadius: 14, borderTopLeftRadius: 4, paddingHorizontal: 12, paddingVertical: 8, alignSelf: 'flex-start', marginLeft: 56 },
  gap: { gap: 2 },
  alertRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.three, padding: Spacing.three },
  when: { ...Type.caption },
  linkList: { gap: Spacing.two },
  shareBtn: { marginTop: Spacing.two, borderRadius: Radius.pill, borderWidth: 1, borderColor: 'rgba(255,255,255,0.6)', paddingVertical: 8, paddingHorizontal: 16, minHeight: 44, justifyContent: 'center' },
  shareRow: { flexDirection: 'row', gap: Spacing.two, alignSelf: 'stretch', marginTop: Spacing.one },
  shareHalf: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  shareText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  medalMore: { justifyContent: 'flex-start' },
  moreCoin: { width: 60, height: 60, borderRadius: 30, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  turfRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingHorizontal: Spacing.three, paddingVertical: 10, minHeight: 64 },
  turfTile: { width: 168, borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  turfPhoto: { width: 52, height: 52, borderRadius: 12 },
  turfNoPhoto: { alignItems: 'center', justifyContent: 'center' },
  turfText: { padding: Spacing.two, gap: 2 },
  footer: { alignItems: 'center', gap: Spacing.two, marginTop: Spacing.three },
  buttons: { flexDirection: 'column', alignSelf: 'stretch', gap: Spacing.two },
  dot: { width: 8, height: 8, borderRadius: 4 },
  welcomeIcon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  welcomeTitle: { textAlign: 'center', ...Type.feature },
  perks: { gap: Spacing.two, marginVertical: Spacing.two },
  perk: { flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-start' },
});
