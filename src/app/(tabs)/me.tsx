import { Image } from 'expo-image';
import { router, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert as RNAlert, Platform, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { askSignIn } from '@/components/live-panel';
import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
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
import { MEDALS } from '@/shared/profile/medals';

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

const cap = (s: string | null) => (s ? s[0].toUpperCase() + s.slice(1) : '');

async function loadAll(): Promise<State> {
  const profile = await fetchProfile();
  if (!profile.ok) return profile.login ? { kind: 'login' } : { kind: 'error', error: profile.error };
  const [played, home, games, mine, incoming, alerts] = await Promise.all([
    fetchPlayed(),
    fetchHome(),
    fetchMyGames(profile.data.id),
    fetchMyRequests(),
    fetchIncoming(),
    fetchAlerts(),
  ]);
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
  const [tab, setTab] = useState<Tab>('games');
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
    <Screen title="Me" refreshing={refreshing} onRefresh={() => void refresh()}>
      <ProfileCard profile={d.profile} played={d.played} />
      <Tabs tab={tab} setTab={setTab} counts={counts(d)} />
      {tab === 'games' ? <GamesTab d={d} /> : null}
      {tab === 'requests' ? <RequestsTab d={d} reload={read} /> : null}
      {tab === 'matches' ? <MatchesTab d={d} /> : null}
      {tab === 'alerts' ? <AlertsTab d={d} reload={read} /> : null}
      <Card>
        <ThemedText type="small" themeColor="textSecondary">
          To change your name, photo or username, or see your passport and turf bookings, use tapturf.in for now.
        </ThemedText>
        <Button
          label="Sign out"
          variant="secondary"
          onPress={async () => {
            if (await ask('Sign out?', 'You can sign in again with Google any time.', 'Sign out')) await signOut();
          }}
        />
      </Card>
    </Screen>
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

function ProfileCard({ profile, played }: { profile: Profile; played: Played | null }) {
  const theme = useTheme();
  const name = profile.name || 'You';
  const streak = played?.streak?.current ?? 0;
  const medals = (played?.medals ?? []).map((id) => MEDAL_NAME.get(id)).filter((m) => !!m);
  return (
    <Card>
      <View style={styles.profileRow}>
        {profile.profile_image_url ? (
          <Image source={{ uri: profile.profile_image_url }} style={styles.avatar} contentFit="cover" accessibilityLabel="Your photo" />
        ) : (
          <View style={[styles.avatar, styles.avatarEmpty, { backgroundColor: theme.primary }]}>
            <ThemedText style={styles.initial}>{name[0]?.toUpperCase()}</ThemedText>
          </View>
        )}
        <View style={styles.flex}>
          <ThemedText type="subtitle" numberOfLines={1}>
            {name}
            {profile.verified ? ' ✓' : ''}
          </ThemedText>
          {profile.username ? (
            <ThemedText type="small" style={{ color: theme.primary }} numberOfLines={1}>
              {`@${profile.username}`}
              {streak >= 2 ? `   🔥 ${streak}-week streak` : ''}
            </ThemedText>
          ) : streak >= 2 ? (
            <ThemedText type="small">{`🔥 ${streak}-week streak`}</ThemedText>
          ) : null}
        </View>
      </View>
      {played ? (
        <View style={styles.numbers}>
          <Num n={played.games} label={played.games === 1 ? 'game played' : 'games played'} />
          <Num n={played.people} label="Turfers" />
          <Num n={played.sports} label={played.sports === 1 ? 'sport' : 'sports'} />
        </View>
      ) : null}
      {medals.length > 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          {`🏅 ${medals
            .slice(0, 3)
            .map((m) => m.name)
            .join(', ')}${medals.length > 3 ? ` and ${medals.length - 3} more` : ''}`}
        </ThemedText>
      ) : null}
    </Card>
  );
}

function Num({ n, label }: { n: number; label: string }) {
  return (
    <View style={styles.num}>
      <ThemedText type="subtitle">{String(n)}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
    </View>
  );
}

function Tabs({ tab, setTab, counts: n }: { tab: Tab; setTab: (t: Tab) => void; counts: Record<Tab, number> }) {
  const theme = useTheme();
  return (
    <View style={[styles.segment, { backgroundColor: theme.backgroundElement }]} accessibilityRole="tablist">
      {TABS.map((t) => {
        const on = t.key === tab;
        const count = n[t.key];
        return (
          <Pressable
            key={t.key}
            onPress={() => setTab(t.key)}
            accessibilityRole="tab"
            accessibilityLabel={count ? `${t.label}, ${count}` : t.label}
            accessibilityState={{ selected: on }}
            style={[styles.segmentItem, on && { backgroundColor: theme.primary }]}>
            <ThemedText type="small" numberOfLines={1} style={{ color: on ? '#fff' : theme.text, fontWeight: on ? 700 : 500 }}>
              {t.label}
            </ThemedText>
            {count > 0 ? (
              <View style={[styles.badge, { backgroundColor: theme.accent }]}>
                <ThemedText style={[styles.badgeText, { color: '#fff' }]}>{count > 99 ? '99+' : String(count)}</ThemedText>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <ThemedText type="smallBold">{title}</ThemedText>
      {children}
    </View>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <ThemedText type="small" themeColor="textSecondary">
      {text}
    </ThemedText>
  );
}

function Line({ title, body, tag, href, tagColor }: { title: string; body?: string; tag?: string; href?: Href; tagColor?: string }) {
  const theme = useTheme();
  return (
    <Card onPress={href ? () => router.push(href) : undefined} accessibilityLabel={title}>
      <View style={styles.lineRow}>
        <ThemedText type="smallBold" style={styles.flex} numberOfLines={2}>
          {title}
        </ThemedText>
        {tag ? (
          <View style={[styles.tag, { backgroundColor: tagColor ?? theme.backgroundSelected }]}>
            <ThemedText type="small" style={{ color: tagColor ? '#fff' : theme.text }}>
              {tag}
            </ThemedText>
          </View>
        ) : null}
      </View>
      {body ? (
        <ThemedText type="small" themeColor="textSecondary">
          {body}
        </ThemedText>
      ) : null}
    </Card>
  );
}

function gameBody(g: MyGame): string {
  const time = [clock(g.start_time), clock(g.end_time)].filter(Boolean).join(' to ');
  const spots = g.max_players ? `${g.current_players ?? 0}/${g.max_players} players` : '';
  return [`${dayWords(g.date)}${time ? `, ${time}` : ''}`, g.venue, spots].filter(Boolean).join(' · ');
}

function GamesTab({ d }: { d: Data }) {
  const theme = useTheme();
  const upcoming = d.games.filter((g) => !gameOver(g));
  const past = d.games.filter((g) => gameOver(g)).reverse().slice(0, 10);
  const line = (g: MyGame) => (
    <Line
      key={g.id}
      title={ownTitle(g.title, g.sport) ?? (cap(g.sport) || 'Game')}
      body={gameBody(g)}
      tag={g.status === 'cancelled' ? 'Cancelled' : g.hosting ? 'Hosting' : 'Playing'}
      tagColor={g.status === 'cancelled' ? undefined : g.hosting ? theme.primary : undefined}
      href={`/game/${g.id}`}
    />
  );
  return (
    <>
      {d.gamesError ? <Notice title="Some games could not be read" body={d.gamesError} /> : null}
      <Section title="Upcoming">{upcoming.length ? upcoming.map(line) : <Empty text="No upcoming games. Find one in the Games tab." />}</Section>
      {past.length ? <Section title="Recent">{past.map(line)}</Section> : null}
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
    if (err) RNAlert.alert('That did not go through', err);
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
            <Card key={r.id}>
              <ThemedText type="smallBold">{`${r.requester_name} wants to join`}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {gameName(r.game_id)}
              </ThemedText>
              {r.note ? <ThemedText type="small">{`"${r.note}"`}</ThemedText> : null}
              <View style={styles.buttons}>
                <View style={styles.flex}>
                  <Button label="Accept" loading={busy === r.id} onPress={() => void act(r.id, () => answerRequest(r.id, true))} />
                </View>
                <View style={styles.flex}>
                  <Button label="Decline" variant="secondary" disabled={busy === r.id} onPress={() => void act(r.id, () => answerRequest(r.id, false))} />
                </View>
              </View>
            </Card>
          ))
        ) : (
          <Empty text="Nobody is waiting on you." />
        )}
      </Section>
      <Section title="Requests you sent">
        {mine.length ? (
          mine.map((r) => (
            <Card key={r.id} onPress={() => router.push(`/game/${r.game_id}`)} accessibilityLabel="Open the game">
              <View style={styles.lineRow}>
                <ThemedText type="smallBold" style={styles.flex}>
                  {gameName(r.game_id)}
                </ThemedText>
                <View style={[styles.tag, { backgroundColor: r.status === 'accepted' ? theme.primary : theme.backgroundSelected }]}>
                  <ThemedText type="small" style={{ color: r.status === 'accepted' ? '#fff' : theme.text }}>
                    {cap(r.status)}
                  </ThemedText>
                </View>
              </View>
              <ThemedText type="small" themeColor="textSecondary">
                {`Sent ${ago(Date.parse(r.created_at), d.readAt)}`}
              </ThemedText>
              {r.status === 'pending' ? (
                <Button
                  label="Take back"
                  variant="secondary"
                  loading={busy === r.id}
                  onPress={async () => {
                    if (await ask('Take back this request?', 'The host will no longer see it.', 'Take back')) await act(r.id, () => withdrawRequest(r.id));
                  }}
                />
              ) : null}
            </Card>
          ))
        ) : (
          <Empty text="You have not asked to join any games." />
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
  const liveColor = '#E5484D';
  return (
    <>
      <Section title="Matches you score">
        {h.live.length ? (
          h.live.map((l) => (
            <Line
              key={l.code}
              title={l.title}
              body={`${l.sport ? `${cap(l.sport)} · ` : ''}${l.updatedAt ? `updated ${ago(l.updatedAt, now)}` : ''}`}
              tag={l.status === 'live' ? 'Live' : 'Done'}
              tagColor={l.status === 'live' ? liveColor : undefined}
              href={`/live/${l.code}`}
            />
          ))
        ) : (
          <Empty text="None yet. Go live from the cricket scorer or a scoreboard." />
        )}
      </Section>
      {h.tagged.length ? (
        <Section title="Matches you are tagged in">
          {h.tagged.map((l) => (
            <Line key={l.code} title={l.title} tag={l.status === 'live' ? 'Live' : 'Done'} tagColor={l.status === 'live' ? liveColor : undefined} href={`/live/${l.code}`} />
          ))}
        </Section>
      ) : null}
      <Section title="Tournaments">
        {h.tournaments.length ? (
          h.tournaments.map((t) => (
            <Line
              key={t.code}
              title={t.name}
              body={`${t.played} of ${t.fixtures} ${t.fixtures === 1 ? 'match' : 'matches'} played`}
              tag={t.liveNow ? `${t.liveNow} live` : undefined}
              tagColor={t.liveNow ? liveColor : undefined}
              href={`/tournament/${t.code}`}
            />
          ))
        ) : (
          <Empty text="No tournaments you run." />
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
              <Line
                key={a.code}
                title={a.name}
                body={[role, extra].filter(Boolean).join(' · ')}
                tag={status}
                tagColor={a.status === 'live' && !a.paused ? liveColor : undefined}
                href={`/auction/${a.code}`}
              />
            );
          })
        ) : (
          <Empty text="No auctions you run, own a team in or play in." />
        )}
      </Section>
      {h.contacted.length ? (
        <Section title="Turfs you contacted">
          {h.contacted.map((t) => (
            <Line key={t.id} title={t.name} body={`${t.place ? `${t.place} · ` : ''}${t.lastKind === 'call' ? 'Call' : 'WhatsApp'} ${ago(t.lastAt, now)}`} href={`/turf/${t.id}`} />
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
        d.alerts.map((a) => (
          <Card key={a.id}>
            <View style={styles.lineRow}>
              {!a.is_read ? <View style={[styles.dot, { backgroundColor: theme.primary }]} /> : null}
              <ThemedText type="smallBold" style={styles.flex}>
                {a.title || 'TapTurf'}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {ago(Date.parse(a.created_at), d.readAt)}
              </ThemedText>
            </View>
            {a.message ? (
              <ThemedText type="small" themeColor="textSecondary">
                {a.message}
              </ThemedText>
            ) : null}
          </Card>
        ))
      ) : (
        <Empty text="No alerts yet." />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  avatar: { width: 64, height: 64, borderRadius: 32 },
  avatarEmpty: { alignItems: 'center', justifyContent: 'center' },
  initial: { color: '#fff', fontSize: 28, lineHeight: 34, fontWeight: 700 },
  numbers: { flexDirection: 'row', gap: Spacing.two },
  num: { flex: 1, alignItems: 'center' },
  segment: { flexDirection: 'row', borderRadius: Radius.pill, padding: 3, marginTop: Spacing.one },
  segmentItem: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.pill, paddingVertical: 9, paddingHorizontal: 2 },
  badge: { position: 'absolute', top: -4, right: 2, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontSize: 11, lineHeight: 14, fontWeight: 800 },
  welcomeIcon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  welcomeEmoji: { fontSize: 28, lineHeight: 36 },
  welcomeTitle: { textAlign: 'center', fontSize: 22, lineHeight: 28 },
  perks: { gap: Spacing.two, marginVertical: Spacing.two },
  perk: { flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-start' },
  center: { textAlign: 'center' },
  section: { gap: Spacing.two },
  lineRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  tag: { borderRadius: Radius.pill, paddingHorizontal: 10, paddingVertical: 2 },
  buttons: { flexDirection: 'row', gap: Spacing.two },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
