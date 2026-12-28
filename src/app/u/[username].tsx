import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Linking, Pressable, Share, StyleSheet, View } from 'react-native';

import { BlockSheet } from '@/components/block-sheet';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Icon } from '@/components/icons';
import { MEDAL_BY_ID, MedalCoin, TONE } from '@/components/medal';
import { Loading, Notice } from '@/components/notice';
import { PhotoTap } from '@/components/photo-viewer';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSession } from '@/lib/auth';
import { fetchProfile } from '@/lib/me';
import { shortDay } from '@/lib/passport';
import { fetchProfileExtras, fetchPublicProfile, joined, profileUrl, type ProfileExtras, type PublicProfile } from '@/lib/profile';
import { careerTiles, heroOf, STATS_COPY, type StatTile } from '@/shared/stats/career';
import { KindSelect } from '@/components/kind-chips';
import { kindLabel, type MatchKind } from '@/shared/cricket/kind';
import { Sheet } from '@/components/filter-bar';
import { api } from '@/lib/api';
import { readTrophies, type Trophy } from '@/shared/profile/trophies';
import { ACTIVITY_COPY, NO_ACTIVITY, activityEmpty, toActivity, type ProfileActivity } from '@/shared/profile/activity';
import { cardPhoto, StatsCardSheet, type StatsShare } from '@/components/stats-card';
import { IMPORT_COPY, importedTiles, SOURCE_COPY } from '@/shared/stats/imported';

/** A number in the profile's top card that opens its breakdown. */
type StatKey = 'matches' | 'runs' | 'wickets';

/**
 * A player's public profile, drawn by the app (no website page inside it):
 * photo, name, verified tick, @username and when they joined (profile_get,
 * readable with the public key), dressed in their top medal's colours.
 * Their numbers, medals, cricket stats and reviewed turfs come from
 * GET /api/profile/<username> once the website has that read-only route
 * (docs/proposals/profile-api.md); until then those parts are left out
 * and a link opens the full profile on tapturf.in. Never a phone, email
 * or who they played with.
 *
 * Params: username; medal (a medal id), medals (how many), together, last (India date): all optional,
 * from the page that opened it (the Turfers list, an auction player card).
 */

type State = { kind: 'loading' } | { kind: 'ok'; profile: PublicProfile; extras: ProfileExtras | null } | { kind: 'error'; missing: boolean; error: string };

const num = (v: string | undefined) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : 0;
};

const MEDALS_SHOWN = 6;

export default function ProfileScreen() {
  const params = useLocalSearchParams<{ username: string; medal?: string; medals?: string; together?: string; last?: string }>();
  const username = String(params.username ?? '');
  const together = num(params.together);
  const theme = useTheme();
  const last = typeof params.last === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(params.last) ? params.last : '';
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const [allMedals, setAllMedals] = useState(false);
  /** The stats filter: one type of cricket, or all (null). */
  const [kind, setKind] = useState<MatchKind | null>(null);
  const [stat, setStat] = useState<StatKey | null>(null);
  // Tournament awards (the site owner, 17 Dec 2026: "on user profiles ... tournaments awards ... Those are importance").
  const [trophies, setTrophies] = useState<Trophy[]>([]);
  useEffect(() => {
    if (!username) return;
    let live = true;
    void api<unknown>(`/api/profile/${encodeURIComponent(String(username).toLowerCase())}/trophies`).then((r) => live && r.ok && setTrophies(readTrophies(r.body)));
    return () => {
      live = false;
    };
  }, [username]);
  // What they run (the site owner, 22 Dec 2026: "show if they have organised a tournament, auction or match is being
  // scored by them", "Keep scoring now"): the website's /api/profile/<u>/activity; nothing until the website has it.
  const [activity, setActivity] = useState<ProfileActivity>(NO_ACTIVITY);
  useEffect(() => {
    if (!username) return;
    let live = true;
    void api<unknown>(`/api/profile/${encodeURIComponent(String(username).toLowerCase())}/activity`).then((r) => live && r.ok && setActivity(toActivity(r.body)));
    return () => {
      live = false;
    };
  }, [username]);
  // Block or report: for someone signed in looking at another player's profile.
  const session = useSession();
  const [mine, setMine] = useState<string | null | undefined>(undefined);
  const [blockOpen, setBlockOpen] = useState(false);
  const [shareStats, setShareStats] = useState<StatsShare | null>(null);
  useEffect(() => {
    if (!session) return;
    let on = true;
    void fetchProfile().then((r) => on && setMine(r.ok ? r.data.username : null));
    return () => {
      on = false;
    };
  }, [session]);

  const load = useCallback(async () => {
    const r = await fetchPublicProfile(username);
    if (r.ok && 'movedTo' in r) {
      router.setParams({ username: r.movedTo });
      return;
    }
    if (!r.ok) {
      setState({ kind: 'error', missing: r.missing, error: r.error });
      return;
    }
    const extras = await fetchProfileExtras(r.profile.u).catch(() => null);
    setState({ kind: 'ok', profile: r.profile, extras });
  }, [username]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const openFull = () => void WebBrowser.openBrowserAsync(profileUrl(state.kind === 'ok' ? state.profile.u : username));

  if (state.kind !== 'ok') {
    return (
      <Screen refreshing={refreshing} onRefresh={refresh}>
        <Stack.Screen options={{ title: 'Profile' }} />
        {state.kind === 'loading' ? <Loading kind="page" /> : null}
        {state.kind === 'error' ? (
          state.missing ? (
            <Notice title="No profile to show" body="This player has no public profile, or turned it off." />
          ) : (
            <Notice title="Could not load" body={state.error} onRetry={() => void load()} />
          )
        ) : null}
      </Screen>
    );
  }

  const { profile: p, extras: x } = state;
  const first = p.name.split(' ')[0] || p.u;
  // The top medal: the profile's own when the stats could be read, else the one the opening page knew.
  const topId = x?.medals.find((m) => MEDAL_BY_ID.has(m.id))?.id ?? (params.medal && MEDAL_BY_ID.has(params.medal) ? params.medal : null);
  const top = topId ? MEDAL_BY_ID.get(topId)! : null;
  const medalCount = x ? x.medals.length : num(params.medals);
  const n = x?.numbers ?? null;
  const more: StatTile[] = n
    ? [
        { label: 'Hosted', value: n.hosted },
        { label: n.turfs === 1 ? 'Turf' : 'Turfs', value: n.turfs },
        { label: n.cities === 1 ? 'City' : 'Cities', value: n.cities },
        { label: n.sports === 1 ? 'Sport' : 'Sports', value: n.sports },
        { label: n.reviews === 1 ? 'Review' : 'Reviews', value: n.reviews },
        { label: 'Best streak', value: n.bestStreak },
      ]
        .filter((t) => t.value > 0)
        .map((t) => ({ label: t.label, value: t.label === 'Best streak' ? `${t.value} wk` : t.value.toLocaleString('en-IN') }))
    : [];
  const medals = (x?.medals ?? []).filter((m) => MEDAL_BY_ID.has(m.id));
  const picked = kind ? x?.careerByKind.find((k) => k.kind === kind) : undefined;
  const career = picked?.career ?? x?.career ?? null;
  const hero = career ? heroOf(career) : null;
  const tiles = career ? careerTiles(career) : null;
  // The top card (the site owner, 16 Dec 2026: "No user profile has the stats at the top card"): matches, runs and
  // wickets for the type picked below it (all cricket at first), 0 when there are none, then Turfers.
  const big: { label: string; value: number; key?: StatKey }[] = [
    { label: (career?.matches ?? 0) === 1 ? 'Match' : 'Matches', value: career?.matches ?? 0, key: 'matches' },
    { label: (career?.bat.runs ?? 0) === 1 ? 'Run' : 'Runs', value: career?.bat.runs ?? 0, key: 'runs' },
    { label: (career?.bowl.wickets ?? 0) === 1 ? 'Wicket' : 'Wickets', value: career?.bowl.wickets ?? 0, key: 'wickets' },
    ...(n?.turfers ? [{ label: n.turfers === 1 ? 'Turfer' : 'Turfers', value: n.turfers }] : []),
  ];
  const imp = x?.imported ? importedTiles(x.imported.n) : null;
  // The stats filter's choices: each type played, with its matches (the top card's pill and the stats section's).
  const kindOptions = (x?.careerByKind ?? []).map((k) => ({ kind: k.kind, matches: k.career.matches }));

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: p.name }} />
      <Hero
        p={p}
        tone={top ? (TONE[top.art.tone] ?? null) : null}
        medalId={top?.id ?? null}
        streak={n?.streak ?? 0}
        founding={!!x?.founding}
        big={big}
        filter={x?.career ? <KindSelect kinds={kindOptions} total={x.career.matches} value={kind} onChange={setKind} dark /> : null}
        onStat={career ? setStat : undefined}
      />
      {/* A tapped number's breakdown (the site owner, 16 Dec 2026: big things clickable, "a stat opens its breakdown"). */}
      {career && tiles ? (
        <Sheet title={stat === 'runs' ? `${first}'s batting` : stat === 'wickets' ? `${first}'s bowling` : `${first}'s matches`} open={stat !== null} onClose={() => setStat(null)}>
          <View style={styles.sheetBody}>
            {kind ? <ThemedText type="small" themeColor="textSecondary">{`Only ${kindLabel(kind)}.`}</ThemedText> : null}
            {stat === 'runs' ? <Tiles tiles={tiles.batting} /> : null}
            {stat === 'wickets' ? <Tiles tiles={tiles.bowling} /> : null}
            {stat === 'matches' ? (
              <>
                <ThemedText type="smallBold">{STATS_COPY.record(career) || `${career.matches} ${career.matches === 1 ? 'match' : 'matches'}`}</ThemedText>
                {career.potm ? <ThemedText type="small">{STATS_COPY.potm(career.potm)}</ThemedText> : null}
                {!kind && kindOptions.length ? (
                  <View style={styles.sheetList}>
                    {kindOptions.map((k) => (
                      <View key={k.kind} style={[styles.sheetRow, { borderColor: theme.border }]}>
                        <ThemedText type="small" style={styles.flex}>
                          {kindLabel(k.kind)}
                        </ThemedText>
                        <ThemedText type="smallBold">{`${k.matches} ${k.matches === 1 ? 'match' : 'matches'}`}</ThemedText>
                      </View>
                    ))}
                  </View>
                ) : null}
                <Tiles tiles={tiles.fielding} />
              </>
            ) : null}
            <ThemedText type="small" themeColor="textSecondary">
              {SOURCE_COPY.tapturfLine(first)}
            </ThemedText>
          </View>
        </Sheet>
      ) : null}

      {together ? (
        <Card style={styles.row}>
          <Icon name="people" size={20} color={theme.text} />
          <View style={styles.flex}>
            <ThemedText style={styles.rowTitle}>{together === 1 ? 'You played 1 game together' : `You played ${together} games together`}</ThemedText>
            {last ? (
              <ThemedText type="small" themeColor="textSecondary">
                Last on {shortDay(last)}
              </ThemedText>
            ) : null}
          </View>
        </Card>
      ) : null}

      {!activityEmpty(activity) ? (
        <Section title={ACTIVITY_COPY.heading}>
          {activity.scoring.length ? (
            <ThemedText type="smallBold" style={{ color: theme.danger }}>
              {`● ${ACTIVITY_COPY.scoring}`}
            </ThemedText>
          ) : null}
          {activity.scoring.map((x) => (
            <RunRow key={x.code} icon="live" live title={x.sides} line={ACTIVITY_COPY.scoringLine(x)} onPress={() => router.push({ pathname: '/live/[code]', params: { code: x.code } })} />
          ))}
          {activity.tournaments.length ? <ThemedText type="smallBold">{ACTIVITY_COPY.tournaments}</ThemedText> : null}
          {activity.tournaments.map((x) => (
            <RunRow key={x.code} icon="trophy" title={x.name} line={ACTIVITY_COPY.tournamentLine(x)} onPress={() => router.push({ pathname: '/tournament/[code]', params: { code: x.code } })} />
          ))}
          {activity.auctions.length ? <ThemedText type="smallBold">{ACTIVITY_COPY.auctions}</ThemedText> : null}
          {activity.auctions.map((x) => (
            <RunRow key={x.code} icon="gavel" title={x.name} line={ACTIVITY_COPY.auctionLine(x)} onPress={() => router.push({ pathname: '/auction/[code]', params: { code: x.code } })} />
          ))}
        </Section>
      ) : null}

      {trophies.length ? (
        <Section title="Tournament awards" right={String(trophies.length)}>
          {trophies.map((tr) => (
            <Pressable
              key={`${tr.code}:${tr.title}`}
              onPress={() => router.push({ pathname: '/tournament/[code]', params: { code: tr.code } })}
              accessibilityRole="button"
              accessibilityLabel={`${tr.title}, ${tr.tournament}${tr.text ? `, ${tr.text}` : ''}. Open the tournament`}
              style={({ pressed }) => [styles.trophy, { borderColor: theme.border, backgroundColor: tr.champion ? theme.backgroundSelected : theme.backgroundElement }, pressed && { opacity: 0.75 }]}>
              <View style={styles.trophyIcon}>
                <Icon name="trophy" size={22} color="#3A2600" />
              </View>
              <View style={styles.flex}>
                <ThemedText type="smallBold">{tr.title}</ThemedText>
                <ThemedText type="small" numberOfLines={1}>
                  {tr.tournament}
                </ThemedText>
                {tr.text && !tr.champion ? (
                  <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
                    {tr.text}
                  </ThemedText>
                ) : null}
              </View>
              <ThemedText style={{ color: theme.textSecondary, fontSize: 22 }}>›</ThemedText>
            </Pressable>
          ))}
        </Section>
      ) : null}

      {medals.length ? (
        <Section title="Medals" right={String(medals.length)}>
          {(allMedals ? medals : medals.slice(0, MEDALS_SHOWN)).map((m, i) => (
            <View key={m.id} style={[styles.medalRow, { borderColor: theme.border }, i === 0 && top?.id === m.id ? { backgroundColor: theme.backgroundElement } : null]}>
              <MedalCoin id={m.id} size={i === 0 ? 52 : 40} />
              <View style={styles.flex}>
                {i === 0 ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    TOP MEDAL
                  </ThemedText>
                ) : null}
                <ThemedText style={styles.rowTitle}>{m.name}</ThemedText>
                {m.blurb ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    {m.blurb}
                  </ThemedText>
                ) : null}
              </View>
            </View>
          ))}
          {medals.length > MEDALS_SHOWN && !allMedals ? <LinkText label={`Show all ${medals.length} medals`} onPress={() => setAllMedals(true)} /> : null}
        </Section>
      ) : top ? (
        <Card style={styles.row}>
          <MedalCoin id={top.id} size={56} />
          <View style={styles.flex}>
            <ThemedText type="small" themeColor="textSecondary">
              TOP MEDAL
            </ThemedText>
            <ThemedText style={styles.rowTitle}>{top.name}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {top.blurb}
              {medalCount > 1 ? ` · ${medalCount} medals in all` : ''}
            </ThemedText>
          </View>
        </Card>
      ) : null}

      {more.length ? (
        <Section title="On TapTurf">
          <Tiles tiles={more} />
        </Section>
      ) : null}

      {career && hero && tiles ? (
        <Section title={STATS_COPY.heading} right={STATS_COPY.record(career)}>
          {/* Matches, runs and wickets are in the top card (above); the same pick, changeable here too. */}
          <KindSelect kinds={kindOptions} total={x?.career?.matches ?? 0} value={kind} onChange={setKind} align="start" />
          {career.potm ? <ThemedText type="smallBold">{STATS_COPY.potm(career.potm)}</ThemedText> : null}
          <Tiles title={STATS_COPY.batting} tiles={tiles.batting} />
          <Tiles title={STATS_COPY.bowling} tiles={tiles.bowling} />
          <Tiles title={STATS_COPY.fielding} tiles={tiles.fielding} />
          <ThemedText type="small" themeColor="textSecondary">
            {SOURCE_COPY.tapturfLine(first)}
          </ThemedText>
        </Section>
      ) : null}

      {x?.imported && imp ? (
        <Section title={IMPORT_COPY.heading} right={IMPORT_COPY.badge}>
          <ThemedText type="small" themeColor="textSecondary">
            {IMPORT_COPY.line(first)}
          </ThemedText>
          <Tiles tiles={imp.head} />
          <Tiles title={STATS_COPY.batting} tiles={imp.batting} />
          <Tiles title={STATS_COPY.bowling} tiles={imp.bowling} />
          <Tiles title={STATS_COPY.fielding} tiles={imp.fielding} />
          {x.imported.link ? <LinkText label={`${IMPORT_COPY.linkLabel} ›`} onPress={() => void Linking.openURL(x.imported!.link!)} /> : null}
        </Section>
      ) : null}

      {x?.reviewed.length ? (
        <Section title="Turfs reviewed" right={String(x.reviewed.length)}>
          {x.reviewed.map((r) => (
            <Pressable key={r.turfId} onPress={() => router.push({ pathname: '/turf/[id]', params: { id: r.turfId } })} accessibilityRole="button" style={[styles.medalRow, { borderColor: theme.border }]}>
              <Icon name="venue" size={20} color={theme.text} />
              <View style={styles.flex}>
                <ThemedText style={styles.rowTitle} numberOfLines={1}>
                  {r.name}
                </ThemedText>
                {r.cityLabel ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    {r.cityLabel}
                  </ThemedText>
                ) : null}
              </View>
              {r.rating ? (
                <View style={styles.stars} accessibilityLabel={`${r.rating} out of 5`}>
                  {[1, 2, 3, 4, 5].map((k) => (
                    <Icon key={k} name="star" size={13} color={k <= r.rating ? '#E0A23B' : theme.border} filled={k <= r.rating} />
                  ))}
                </View>
              ) : null}
            </Pressable>
          ))}
        </Section>
      ) : null}

      {!x ? (
        <Card style={styles.row}>
          <Icon name="chart" size={20} color={theme.text} />
          <View style={styles.flex}>
            <ThemedText style={styles.rowTitle}>{`${first}'s games, medals and cricket stats`}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              These are on tapturf.in for now and are coming to the app.
            </ThemedText>
            <LinkText label="Open full profile ›" onPress={openFull} />
          </View>
        </Card>
      ) : null}

      <View style={styles.buttons}>
        <Button label="Share profile" variant="secondary" onPress={() => Share.share({ message: `${p.name} on TapTurf: ${profileUrl(p.u)}` }).catch(() => {})} />
        {/* Any player's stats, from their public profile (the site owner, 22 Dec 2026: "we should be able to share stats for other players too"). */}
        <Button
          label="Share stats"
          variant="secondary"
          onPress={() => {
            const c = x?.career ?? null;
            setShareStats({
              mine: mine === p.u,
              name: p.name,
              photo: cardPhoto(p.photo),
              username: p.u,
              public: true,
              kind: null,
              matches: c?.matches ?? 0,
              runs: c?.bat.runs ?? 0,
              wickets: c?.bowl.wickets ?? 0,
              batBest: c?.bat.best ?? null,
              bowlBest: c?.bowl.best ?? null,
              sr: c ? c.bat.sr : null,
              econ: c ? c.bowl.econ : null,
              fours: c?.bat.fours ?? 0,
              sixes: c?.bat.sixes ?? 0,
              catches: c?.field.catches ?? 0,
              games: x?.numbers?.games ?? 0,
              turfers: x?.numbers?.turfers ?? 0,
              medals: x?.medals.length ?? 0,
            });
          }}
        />
      </View>
      {shareStats ? <StatsCardSheet stats={{ ...shareStats, awards: trophies.map((t) => ({ title: t.title, tournament: t.tournament, champion: t.champion })) }} onClose={() => setShareStats(null)} /> : null}
      {session && mine !== undefined && mine !== p.u ? (
        <>
          <Pressable onPress={() => setBlockOpen(true)} accessibilityRole="button" hitSlop={8} style={styles.blockLink}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.underline}>
              {`Block or report ${first}`}
            </ThemedText>
          </Pressable>
          <BlockSheet who={{ username: p.u }} name={first} context="profile" open={blockOpen} onClose={() => setBlockOpen(false)} onBlocked={() => (router.canGoBack() ? router.back() : undefined)} />
        </>
      ) : null}
    </Screen>
  );
}

function Hero({
  p,
  tone,
  medalId,
  streak,
  founding,
  big,
  filter,
  onStat,
}: {
  p: PublicProfile;
  tone: [string, string] | null;
  medalId: string | null;
  streak: number;
  founding: boolean;
  big: { label: string; value: number; key?: StatKey }[];
  /** Which cricket the numbers are for, right above them (KindSelect). */
  filter?: ReactNode;
  /** A tapped number opens its breakdown. */
  onStat?: (k: StatKey) => void;
}) {
  const since = joined(p.since);
  const colors: [string, string, string] = tone ? [tone[0], tone[1], '#17211C'] : ['#4E7A5E', '#2A3B30', '#16211A'];
  return (
    <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
      <View>
        <View style={styles.ring}>
          {p.photo ? (
            <PhotoTap uri={p.photo} name={p.name}>
              <Image source={{ uri: p.photo }} style={styles.photo} contentFit="cover" />
            </PhotoTap>
          ) : (
            <View style={[styles.photo, styles.initialWrap]}>
              <ThemedText style={styles.initial}>{p.name.slice(0, 1).toUpperCase()}</ThemedText>
            </View>
          )}
        </View>
        {medalId ? (
          <View style={styles.corner}>
            <MedalCoin id={medalId} size={34} />
          </View>
        ) : null}
      </View>
      <View style={styles.nameRow}>
        <ThemedText style={styles.name} numberOfLines={2}>
          {p.name}
        </ThemedText>
        {p.verified ? (
          <View style={styles.tick} accessibilityLabel="Verified">
            <ThemedText style={styles.tickText}>✓</ThemedText>
          </View>
        ) : null}
      </View>
      <View style={styles.handleRow}>
        <ThemedText style={styles.handle}>@{p.u}</ThemedText>
        {streak >= 2 ? (
          <View style={styles.chip} accessibilityLabel={`${streak}-week streak: played ${streak} weeks in a row`}>
            <Icon name="flame" size={13} color="#fff" />
            <ThemedText style={styles.chipText}>{`${streak} wk`}</ThemedText>
          </View>
        ) : null}
      </View>
      {since ? <ThemedText style={styles.since}>{since}</ThemedText> : null}
      {founding ? (
        <View style={styles.chip}>
          <Icon name="sparkle" size={13} color="#fff" />
          <ThemedText style={styles.chipText}>Founding player</ThemedText>
        </View>
      ) : null}
      {filter ? <View style={styles.filter}>{filter}</View> : null}
      {big.length ? (
        <View style={[styles.bigRow, filter ? styles.bigRowTight : null]}>
          {big.map((b, i) => (
            <Pressable
              key={b.label}
              onPress={onStat && b.key ? () => onStat(b.key!) : undefined}
              disabled={!onStat || !b.key}
              accessibilityRole={onStat && b.key ? 'button' : undefined}
              accessibilityLabel={`${b.value} ${b.label}${onStat && b.key ? '. Open the breakdown' : ''}`}
              style={({ pressed }) => [styles.bigCell, i > 0 ? styles.bigDivider : null, pressed && { opacity: 0.7 }]}>
              <ThemedText style={styles.bigNum}>{b.value.toLocaleString('en-IN')}</ThemedText>
              <ThemedText style={styles.bigLabel}>{b.label}</ThemedText>
            </Pressable>
          ))}
        </View>
      ) : null}
    </LinearGradient>
  );
}

/** One thing they run: an icon, its name and a line, the whole row a 44 point button. */
function RunRow({ icon, title, line, live, onPress }: { icon: 'live' | 'trophy' | 'gavel'; title: string; line: string; live?: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${line}${live ? ', live now' : ''}. Open it`}
      style={({ pressed }) => [styles.runRow, { borderColor: live ? theme.danger : theme.border, backgroundColor: theme.backgroundElement }, pressed && { opacity: 0.75 }]}>
      <Icon name={icon} size={20} color={live ? theme.danger : theme.link} />
      <View style={styles.flex}>
        <ThemedText type="smallBold" numberOfLines={2}>
          {title}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
          {line}
        </ThemedText>
      </View>
      <ThemedText style={{ color: theme.textSecondary, fontSize: 22 }}>›</ThemedText>
    </Pressable>
  );
}

function Section({ title, right, children }: { title: string; right?: string; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={styles.section}>
      <View style={styles.head}>
        <ThemedText accessibilityRole="header" style={[Type.section, { color: theme.heading }]}>
          {title}
        </ThemedText>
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

function Tiles({ title, tiles }: { title?: string; tiles: StatTile[] }) {
  const theme = useTheme();
  if (!tiles.length) return null;
  return (
    <View style={styles.tilesWrap}>
      {title ? <ThemedText type="smallBold">{title}</ThemedText> : null}
      <View style={styles.grid}>
        {tiles.map((t) => (
          <View key={t.label} style={[styles.tile, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
            <ThemedText style={styles.tileNum}>{t.value}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
              {t.label}
            </ThemedText>
          </View>
        ))}
      </View>
    </View>
  );
}

function LinkText({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" hitSlop={8}>
      <ThemedText type="smallBold" style={{ color: theme.link }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const shadow = { textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } };

const styles = StyleSheet.create({
  runRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 56, paddingHorizontal: Spacing.three, paddingVertical: 10, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth },
  blockLink: { alignSelf: 'center', padding: Spacing.two, minHeight: 44, justifyContent: 'center' },
  underline: { textDecorationLine: 'underline' },
  hero: { borderRadius: 24, paddingVertical: Spacing.five, paddingHorizontal: Spacing.four, alignItems: 'center', gap: 4 },
  ring: { padding: 4, borderRadius: 64, backgroundColor: 'rgba(255,255,255,0.35)', marginBottom: Spacing.two },
  photo: { width: 112, height: 112, borderRadius: 56 },
  initialWrap: { backgroundColor: 'rgba(0,0,0,0.25)', alignItems: 'center', justifyContent: 'center' },
  initial: { color: '#fff', fontSize: 44, lineHeight: 52, fontWeight: 800 },
  corner: { position: 'absolute', right: -2, bottom: 6 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%' },
  name: { color: '#fff', fontSize: 26, lineHeight: 32, fontWeight: 800, textAlign: 'center', flexShrink: 1, ...shadow },
  tick: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#1D9BF0', alignItems: 'center', justifyContent: 'center' },
  tickText: { color: '#fff', fontSize: 13, lineHeight: 16, fontWeight: 900 },
  handleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  handle: { color: '#fff', fontSize: 16, fontWeight: 600, ...shadow },
  since: { color: 'rgba(255,255,255,0.9)', fontSize: 13, ...shadow },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(0,0,0,0.25)', borderRadius: Radius.pill, paddingHorizontal: 10, paddingVertical: 3, marginTop: 2 },
  chipText: { color: '#fff', fontSize: 12, lineHeight: 16, fontWeight: 700 },
  bigRow: { flexDirection: 'row', alignSelf: 'stretch', marginTop: Spacing.three, maxWidth: 320, alignItems: 'stretch', justifyContent: 'center', marginHorizontal: 'auto' },
  bigRowTight: { marginTop: Spacing.two },
  sheetBody: { gap: Spacing.two, paddingBottom: Spacing.two },
  trophy: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, borderWidth: 1, borderRadius: Radius.card, padding: Spacing.three, minHeight: 64 },
  trophyIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#F5C451', alignItems: 'center', justifyContent: 'center' },
  sheetList: { gap: 4 },
  sheetRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 8 },
  filter: { alignSelf: 'stretch', marginTop: Spacing.three },
  bigCell: { flex: 1, alignItems: 'center', paddingHorizontal: 8 },
  bigDivider: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: 'rgba(255,255,255,0.45)' },
  bigNum: { color: '#fff', fontSize: 24, lineHeight: 30, fontWeight: 800, ...shadow },
  bigLabel: { color: 'rgba(255,255,255,0.9)', fontSize: 12, ...shadow },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  rowTitle: { fontSize: 16, fontWeight: 700 },
  flex: { flex: 1, gap: 2 },
  medalRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, borderWidth: 1, borderRadius: Radius.card, padding: Spacing.three },
  stars: { flexDirection: 'row', gap: 1 },
  section: { gap: Spacing.two },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: Spacing.two },
  statHero: { flexDirection: 'row', borderWidth: 1, borderRadius: 16, paddingVertical: Spacing.three },
  statCell: { flex: 1, alignItems: 'center' },
  statNum: { fontSize: 24, lineHeight: 30, fontWeight: 800 },
  tilesWrap: { gap: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { minWidth: '30%', flexGrow: 1, borderWidth: 1, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 },
  tileNum: { fontSize: 18, lineHeight: 24, fontWeight: 800 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
});
