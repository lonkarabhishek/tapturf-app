import { router, Stack, useLocalSearchParams } from 'expo-router';
import { ReportLink } from '@/components/report-link';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, Share, StyleSheet, TextInput, View } from 'react-native';
import { Text } from '@/components/app-text';

import { PlayerCard, useAuctionTagsAll } from '@/components/player-card';
import { MedalCoin } from '@/components/medal';
import { Icon } from '@/components/icons';
import { Image } from 'expo-image';
import { BidTicker, Block, Feed, PlayerLine, SoundButton, Teams } from '@/components/auction';
import { AuctionExtras, BigScreenSheet, RecentSales } from '@/components/auction-extras';
import { PAUSE_GRACE_MS } from '@/lib/auctionDemo';
import { HighlightsButton } from '@/components/auction-highlights';
import { NotifyButton } from '@/components/notify-button';
import { ArenaTabs, AU, Label, LivePill, Panel, STAGE, TeamMark } from '@/components/auction-arena';
import { AuctionLogo } from '@/components/auction-cards';
import { ThemedText } from '@/components/themed-text';
import { LinearGradient } from 'expo-linear-gradient';
import { Results } from '@/components/auction-results';
import { Button } from '@/components/button';
import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Spacing } from '@/constants/theme';
import { deskSecret, ownerToken, saveOwner } from '@/lib/auctionStore';
import { myTeamLink } from '@/lib/auctionApi';
import { useSession } from '@/lib/auth';
import { useLiveCard } from '@/lib/liveCard';
import { feedAuction } from '@/lib/widgets';
import { fetchHome } from '@/lib/me';
import { useSound, useStageSounds } from '@/lib/auctionSound';
import { useAuction, useAuctionFeel } from '@/lib/useAuction';
import { money, squadOf, teamMoney, totals } from '@/shared/auction/rules';
import { AUCTION_CODE_RE } from '@/shared/auction/types';
import { noteRecentLive } from '@/lib/recentLive';
import { atLine } from '@/shared/auction/when';
import { ViewsLine } from '@/components/views-line';

type Tab = 'now' | 'players' | 'squads';
/** Players listed before Show all (a search always lists every match). */
const PLAYERS_SHOWN = 20;

const TABS: { value: Tab; label: string }[] = [
  { value: 'now', label: 'Now' },
  { value: 'players', label: 'Players' },
  { value: 'squads', label: 'Squads' },
];
type List = 'all' | 'upcoming' | 'sold' | 'unsold';

export const auctionUrl = (code: string, page = '') => `https://www.tapturf.in/auction/${code}${page}`;

export default function AuctionWatchScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const ok = !!code && AUCTION_CODE_RE.test(code);
  const { view: a, gone, offline, read, now } = useAuction(ok ? code : null);
  useAuctionFeel(a);
  const sound = useSound();
  useStageSounds(a, now, sound.play);
  const [tab, setTab] = useState<Tab>('now');
  const aName = a?.name ?? '';
  const aState = a ? (a.status === 'live' ? 'Auction live now' : a.status === 'done' ? 'Auction finished' : 'Auction') : '';
  useEffect(() => {
    if (ok && aName) noteRecentLive({ kind: 'auction', code, title: aName, sub: aState });
  }, [ok, code, aName, aState]);
  const [list, setList] = useState<List>('upcoming');
  const [mine, setMine] = useState<{ desk: boolean; owner: boolean }>({ desk: false, owner: false });
  const [refreshing, setRefreshing] = useState(false);
  const tagsAll = useAuctionTagsAll(ok ? code : '', a?.players.length ?? 0);
  const tags = tagsAll.players;
  const [find, setFind] = useState('');
  const [allPlayers, setAllPlayers] = useState(false);
  const [openTeams, setOpenTeams] = useState<number[]>([]);
  const [big, setBig] = useState(false);
  const [card, setCard] = useState<number | null>(null);
  // The team this account is tagged as the owner of (GET /api/me/home, the website's own read), by name.
  const session = useSession();
  const [ownedName, setOwnedName] = useState<string | null>(null);
  // This account started it (GET /api/me/home organiser): the desk is offered even when this phone has no key yet (it can take it over by signing in).
  const [organiser, setOrganiser] = useState(false);
  const uid = session?.user?.id ?? null;
  useEffect(() => {
    if (!ok || !uid) return;
    let live = true;
    fetchHome().then((h) => {
      if (!live || !h.ok) return;
      const mineHere = h.data.auctions.find((x) => x.code === code);
      setOwnedName(mineHere?.owner?.team ?? null);
      setOrganiser(mineHere?.organiser === true);
      // Tagged as a team's owner and no link on this phone yet: TapTurf hands the signed-in owner their team's link.
      if (mineHere?.owner) {
        void ownerToken(code).then(async (had) => {
          if (had || !live) return;
          const link = await myTeamLink(code);
          if (!link || !live) return;
          await saveOwner(code, link.token);
          setMine((m) => ({ ...m, owner: true }));
        });
      }
    });
    return () => {
      live = false;
    };
  }, [code, ok, uid]);

  useEffect(() => {
    if (!ok) return;
    let live = true;
    Promise.all([deskSecret(code), ownerToken(code)]).then(([d, o]) => {
      if (live) setMine({ desk: !!d, owner: !!o });
    });
    return () => {
      live = false;
    };
  }, [code, ok]);

  // The lock-screen live card (src/lib/liveCard.ts): who is on the block, who leads, the clock.
  const cardState = useMemo(() => {
    if (!a) return null;
    const unit = a.settings.unit;
    const lotPlayer = a.lot ? a.players.find((p) => p.id === a.lot!.player) : null;
    const leader = a.lot?.team != null ? a.teams.find((t) => t.id === a.lot!.team) : null;
    if (a.status === 'done') return { title: `${a.name} has finished`, subtitle: 'Every squad is on the auction page.' };
    if (a.paused) return { title: `${a.name} is paused`, subtitle: lotPlayer ? `${lotPlayer.name} waits on the block` : 'Bidding stopped for now' };
    if (lotPlayer)
      return {
        title: `${lotPlayer.name} on the block`,
        subtitle: leader && a.lot?.bid != null ? `${leader.name} lead · ${money(a.lot.bid, unit)} · ${a.name}` : `Base ${money(lotPlayer.base, unit)} · no bid yet · ${a.name}`,
        endsAt: a.lot?.endsAt ?? null,
      };
    const last = a.last && a.last.k === 'sold' ? a.players.find((p) => p.id === a.last!.player) : null;
    const lastTeam = a.last?.team != null ? a.teams.find((t) => t.id === a.last!.team) : null;
    return { title: a.name, subtitle: last && lastTeam && a.last?.amount != null ? `Sold: ${last.name} to ${lastTeam.name} for ${money(a.last.amount, unit)}` : 'Next player coming up' };
  }, [a]);
  useLiveCard(ok ? `auction:${code}` : null, cardState, a?.status === 'live', `/auction/${code}`);
  // The Live auction widget (src/lib/widgets.ts): the auction last followed.
  useEffect(() => {
    if (!ok || !a) return;
    const unit = a.settings.unit;
    const p = a.lot ? a.players.find((x) => x.id === a.lot!.player) : null;
    const lead = a.lot?.team != null ? a.teams.find((t) => t.id === a.lot!.team) : null;
    feedAuction({
      code,
      name: a.name,
      status: a.status === 'done' ? 'Finished' : a.paused ? 'Paused' : a.status === 'live' ? 'Live' : 'Coming up',
      player: p?.name ?? null,
      bid: a.lot?.bid != null ? money(a.lot.bid, unit) : p ? `Base ${money(p.base, unit)}` : null,
      leader: lead?.name ?? null,
      sold: a.players.filter((x) => x.status === 'sold').length,
      total: a.players.length,
      endsAt: a.lot?.endsAt ?? null,
    });
  }, [ok, code, a]);

  if (!ok || gone) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Auction' }} />
        <Notice title="Auction not found" body={ok ? 'It may have been taken down.' : 'This is not a TapTurf auction link.'} />
      </Screen>
    );
  }
  if (!a) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Auction' }} />
        {offline ? <Notice title="Could not reach TapTurf" body="Check your connection." onRetry={() => read()} /> : <Loading kind="stage" />}
      </Screen>
    );
  }

  const t = totals(a);
  const when = atLine(a.settings.at, a.status, now);
  const needle = find.trim().toLowerCase();
  const shown = a.players.filter((p) => (list === 'all' || p.status === list) && (!needle || p.name.toLowerCase().includes(needle) || (p.set ?? '').toLowerCase().includes(needle)));
  const host = tagsAll.host ?? null;
  const hostMedal = host?.medal ?? null;

  return (
    <Screen
      arena
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await read();
        setRefreshing(false);
      }}>
      <Stack.Screen options={{ title: 'Auction' }} />
      {/* At the very top, on every tab: the auction's name, its status and sound, who organises it. Its numbers and tournament on Now. */}
      <View style={styles.head}>
        <LinearGradient colors={STAGE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <View style={styles.headRow}>
          <LivePill
            word={
              offline
                ? 'Offline'
                : a.status === 'live'
                  ? now - (a.updated ?? 0) >= PAUSE_GRACE_MS
                    ? a.paused
                      ? 'Paused'
                      : 'Quiet 15 min'
                    : a.paused
                      ? 'Paused but active'
                      : 'Live'
                  : a.status === 'done'
                    ? 'Finished'
                    : a.status === 'setup'
                      ? 'Starting soon'
                      : 'Closed'
            }
            color={offline ? AU.warn : a.status === 'live' ? (a.paused ? AU.warn : AU.urgent) : AU.lilac}
          />
          <View style={styles.topBtns}>
            {mine.desk || (uid && organiser) ? (
              <Pressable
                onPress={() => router.push({ pathname: '/auction/[code]/manage', params: { code } })}
                accessibilityRole="button"
                accessibilityLabel="Run this auction: the desk, with its Settings and Take down"
                hitSlop={6}
                style={({ pressed }) => [styles.bigBtn, styles.runBtn, pressed && styles.pressedRow]}>
                <Icon name="settings" size={16} color={AU.bg} />
                <Text style={[styles.bigBtnText, { color: AU.bg }]}>Run</Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => setBig(true)}
              accessibilityRole="button"
              accessibilityLabel="Show on a big screen: cast it or share the link"
              hitSlop={6}
              style={({ pressed }) => [styles.bigBtn, pressed && styles.pressedRow]}>
              <Icon name="board" size={16} color={AU.ink} />
              <Text style={styles.bigBtnText}>Big screen</Text>
            </Pressable>
            <NotifyButton code={code} done={a.status === 'done'} />
            <SoundButton on={sound.on} toggle={sound.toggle} />
          </View>
        </View>
        <View style={styles.headTop}>
          <AuctionLogo c={{ code: a.code, logo: a.logo ?? 0, name: a.name }} size={40} />
          <View style={styles.flex}>
            <Text style={styles.kicker}>PLAYER AUCTION</Text>
            <Text style={styles.title} numberOfLines={3}>
              {a.name}
            </Text>
            <ViewsLine kind="auction" code={code} onDark />
          </View>
          {host ? (
            <Pressable
              onPress={() => router.push({ pathname: '/u/[username]', params: { username: host.username } })}
              accessibilityRole="link"
              accessibilityLabel={`Organised by ${host.name}. Open their profile`}
              style={({ pressed }) => [styles.hostChip, pressed && styles.pressedRow]}>
              <View>
                {host.photo ? (
                  <Image source={{ uri: host.photo }} style={styles.hostPhoto} contentFit="cover" />
                ) : (
                  <View style={[styles.hostPhoto, styles.hostInitial]}>
                    <Text style={styles.hostInitialText}>{host.name.slice(0, 1).toUpperCase()}</Text>
                  </View>
                )}
                {hostMedal ? (
                  <View style={styles.hostMedal}>
                    <MedalCoin id={hostMedal} size={12} />
                  </View>
                ) : null}
              </View>
              <View style={styles.hostWords}>
                <Text style={styles.hostBy}>Organised by</Text>
                <Text style={styles.hostName} numberOfLines={1}>
                  {host.name}
                  {host.verified ? ' ✓' : ''}
                </Text>
              </View>
            </Pressable>
          ) : null}
        </View>
        {tab === 'now' ? (
          <>
            <Text style={styles.statLine}>
              <Text style={styles.statStrong}>{a.teams.length}</Text> teams · <Text style={styles.statStrong}>{t.players}</Text> players ·{' '}
              <Text style={[styles.statStrong, { color: AU.lilacLight }]}>{t.sold + t.pre}</Text> in squads
              {when ? ` · ${when}` : ''}
            </Text>
            {a.tournament ? (
              <Pressable
                onPress={() => router.push({ pathname: '/tournament/[code]', params: { code: a.tournament!.code } })}
                accessibilityRole="link"
                accessibilityLabel={`For the tournament ${a.tournament.name}. Open it`}
                style={({ pressed }) => [styles.tourLink, pressed && styles.pressedRow]}>
                <Icon name="trophy" size={14} color={AU.lilacLight} />
                <Text style={styles.tourText} numberOfLines={1}>
                  {a.tournament.name} ›
                </Text>
              </Pressable>
            ) : a.settings.tournament ? (
              // Linked, but its name could not be read just now: still a way to it.
              <Pressable
                onPress={() => router.push({ pathname: '/tournament/[code]', params: { code: a.settings.tournament! } })}
                accessibilityRole="link"
                style={({ pressed }) => [styles.tourLink, pressed && styles.pressedRow]}>
                <Icon name="trophy" size={14} color={AU.lilacLight} />
                <Text style={styles.tourText}>Its tournament ›</Text>
              </Pressable>
            ) : (
              <Text style={styles.noTour}>No tournament created yet for this auction.</Text>
            )}
          </>
        ) : null}
      </View>

      {offline ? (
        <ThemedText type="small" themeColor="textSecondary">
          Offline: showing the last update seen.
        </ThemedText>
      ) : null}

      {(() => {
        const t = uid && ownedName ? a.teams.find((x) => x.name.toLowerCase() === ownedName.toLowerCase()) : null;
        if (!t) return null;
        const m = teamMoney(t, a.players, a.settings);
        return (
          <Panel glow={t.color} style={styles.minePanel}>
            <Label>YOUR TEAM · YOU ARE TAGGED AS ITS OWNER</Label>
            <View style={styles.mineRow}>
              <TeamMark code={code} team={t} size={44} />
              <View style={styles.flex1}>
                <Text style={styles.mineName}>{t.name}</Text>
                <Text style={styles.mineSub}>
                  {m.squad} in the squad · {money(m.left, a.settings.unit)} left{a.status === 'live' && a.lot?.team === t.id ? ' · leading the bid now' : ''}
                </Text>
              </View>
            </View>
            {mine.owner ? (
              <Button label={a.status === 'done' ? 'Open my team' : 'Bid for my team'} onPress={() => router.push({ pathname: '/auction/[code]/bid', params: { code } })} />
            ) : (
              <>
                <Button label="See my squad" variant="secondary" onPress={() => setTab('squads')} />
                {a.status !== 'done' ? (
                  <Text style={styles.mineSub}>To bid from this phone, open your team&apos;s bid link once (the organiser sends it, or paste it on the Auctions page). The app keeps it after that.</Text>
                ) : null}
              </>
            )}
          </Panel>
        );
      })()}
      <ArenaTabs options={a.status === 'done' ? TABS.map((x) => (x.value === 'now' ? { ...x, label: 'Results' } : x)) : TABS} value={tab} onChange={setTab} />

      {tab === 'now' && a.status === 'done' ? <HighlightsButton a={a} /> : null}
      {tab === 'now' && a.status === 'done' ? <Results a={a} plays={tagsAll.plays} onOpen={(x) => setCard(x.id)} /> : null}
      {tab === 'now' && a.status === 'done' ? <RecentSales a={a} onOpen={(x) => setCard(x.id)} /> : null}

      {tab === 'now' && a.status !== 'done' ? (
        <>
          <Block a={a} now={now} />
          <BidTicker a={a} />
          <Teams a={a} highlight={a.lot?.team} owners={tagsAll.owners} plays={tagsAll.plays} onOpen={() => setTab('squads')} />
          <Feed a={a} />
          <RecentSales a={a} onOpen={(x) => setCard(x.id)} />
          <HighlightsButton a={a} />
        </>
      ) : null}

      {tab === 'now' && (a.status === 'live' || a.status === 'done') ? <AuctionExtras a={a} /> : null}

      {tab === 'players' ? (
        <>
          <ArenaTabs
            options={[
              { value: 'all', label: `All ${a.players.length}` },
              { value: 'upcoming', label: `Upcoming ${t.upcoming}` },
              { value: 'sold', label: `Sold ${t.sold + t.pre}` },
              { value: 'unsold', label: `Unsold ${t.unsold}` },
            ]}
            value={list}
            onChange={setList}
          />
          <TextInput
            value={find}
            onChangeText={setFind}
            placeholder="Find a player"
            placeholderTextColor={AU.dim}
            autoCorrect={false}
            clearButtonMode="while-editing"
            accessibilityLabel="Find a player by name or set"
            style={styles.find}
          />
          <Panel>
            <View style={styles.listPad}>
              {shown.length ? (
                <>
                  {(allPlayers || needle ? shown : shown.slice(0, PLAYERS_SHOWN)).map((p) => (
                    <PlayerLine key={p.id} a={a} p={p} tag={tags[p.id]} onOpen={(x) => setCard(x.id)} />
                  ))}
                  {!needle && shown.length > PLAYERS_SHOWN ? (
                    <Pressable onPress={() => setAllPlayers((v) => !v)} accessibilityRole="button" style={styles.morePlayers}>
                      <Text style={styles.morePlayersText}>{allPlayers ? `Show the first ${PLAYERS_SHOWN}` : `Show all ${shown.length}`}</Text>
                    </Pressable>
                  ) : null}
                </>
              ) : (
                <Text style={styles.meta}>{needle ? 'No player by that name.' : 'No players here yet.'}</Text>
              )}
            </View>
          </Panel>
        </>
      ) : null}

      {tab === 'squads'
        ? a.teams.map((team) => {
            const squad = squadOf(a, team.id);
            const spent = squad.reduce((s, p) => s + (p.price ?? 0), 0);
            const ownerTag = tagsAll.owners[team.id];
            const plays = tagsAll.plays.includes(team.id);
            // Each team a dropdown (the site owner, 16 Dec 2026: "Everything u think is big can be made a drop down").
            const open = a.teams.length <= 2 || openTeams.includes(team.id);
            return (
              <Panel key={team.id} glow={team.color}>
                <Pressable
                  onPress={() => setOpenTeams((l) => (l.includes(team.id) ? l.filter((x) => x !== team.id) : [...l, team.id]))}
                  disabled={a.teams.length <= 2}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: open }}
                  accessibilityLabel={`${team.name}, ${squad.length} players. ${open ? 'Hide' : 'Show'} the squad`}
                  style={[styles.squadHead, { backgroundColor: `${team.color}22` }]}>
                  <View style={[styles.squadStripe, { backgroundColor: team.color }]} />
                  <TeamMark code={a.code} team={team} size={40} />
                  <View style={styles.flex}>
                    <Text style={styles.squadName} numberOfLines={1}>
                      {team.name}
                    </Text>
                    <Label>
                      {squad.length}/{a.settings.maxSquad} players · spent {money(spent, a.settings.unit)} · {money(Math.max(0, team.purse - spent), a.settings.unit)} left
                    </Label>
                    {team.owner || ownerTag ? (
                      <Text style={styles.meta} numberOfLines={1}>
                        {`Owner: ${[team.owner, ownerTag ? `@${ownerTag.u}` : null].filter(Boolean).join(' ')}${plays ? ', also plays' : ''}`}
                      </Text>
                    ) : null}
                  </View>
                  {a.teams.length > 2 ? <Text style={styles.meta}>{open ? '▴' : '▾'}</Text> : null}
                </Pressable>
                {open ? (
                  <View style={styles.listPad}>
                    {squad.length ? squad.map((p) => <PlayerLine key={p.id} a={a} p={p} tag={tags[p.id]} onOpen={(x) => setCard(x.id)} />) : <Text style={styles.meta}>No players yet.</Text>}
                  </View>
                ) : null}
              </Panel>
            );
          })
        : null}

      {big ? <BigScreenSheet a={a} onClose={() => setBig(false)} /> : null}
      <View style={styles.actions}>
        {mine.desk || (uid && organiser) ? <Button label="Run this auction" onPress={() => router.push({ pathname: '/auction/[code]/manage', params: { code } })} /> : null}
        {(mine.desk || (uid && organiser)) && a.status !== 'done' && a.settings.registration ? (
          <Button label="Send registration link" variant="secondary" onPress={() => router.push({ pathname: '/auction/[code]/manage', params: { code, tab: 'share' } })} />
        ) : null}
        {mine.owner ? <Button label="Bid for my team" onPress={() => router.push({ pathname: '/auction/[code]/bid', params: { code } })} /> : null}
        <Button label="Share" variant="secondary" onPress={() => Share.share({ message: `${a.name} on TapTurf: ${auctionUrl(code)}` }).catch(() => {})} />
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {"Team owners: open your team's bid link (the organiser sends it) from the Auctions page to bid from this phone."}
      </ThemedText>
      {/* Said where amounts show (App Review, 15 Dec 2026): no real money is involved. */}
      <ThemedText type="small" themeColor="textSecondary">
        {'A team draft for a local league: purses and bids are points or play money for the auction only. Nothing is paid, bought or won on TapTurf.'}
      </ThemedText>
      <ReportLink what="auction" url={`https://www.tapturf.in/auction/${code}`} />
      <PlayerCard a={a} p={card != null ? (a.players.find((x) => x.id === card) ?? null) : null} tag={card != null ? (tags[card] ?? null) : null} onClose={() => setCard(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  minePanel: { padding: Spacing.three, gap: Spacing.two },
  mineRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex1: { flex: 1, minWidth: 0 },
  mineName: { color: AU.ink, fontSize: 20, fontWeight: '800' },
  mineSub: { color: AU.dim, fontSize: 13, lineHeight: 18, marginTop: 2 },
  topBtns: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', gap: 6, flexShrink: 1 },
  runBtn: { backgroundColor: AU.ink, borderColor: AU.ink },
  bigBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 40, borderRadius: 999, paddingHorizontal: 12, borderWidth: 1, borderColor: AU.line },
  bigBtnText: { color: AU.ink, fontSize: 13, fontWeight: '700' },
  headTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  hostChip: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: 140, backgroundColor: 'rgba(0,0,0,0.25)', borderRadius: 999, paddingVertical: 4, paddingLeft: 4, paddingRight: 10, alignSelf: 'flex-start' },
  hostWords: { flexShrink: 1 },
  hostBy: { color: AU.dim, fontSize: 9, fontWeight: '700', letterSpacing: 0.4 },
  hostName: { color: AU.ink, fontSize: 12, fontWeight: '800' },
  hostInitialText: { color: AU.ink, fontSize: 12, fontWeight: '800' },
  statLine: { color: AU.soft, fontSize: 13, lineHeight: 19 },
  statStrong: { color: AU.ink, fontWeight: '800' },
  noTour: { color: AU.dim, fontSize: 12, fontStyle: 'italic' },
  tourLink: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  tourText: { color: AU.lilacLight, fontSize: 13, fontWeight: '700' },
  head: { gap: 8, borderRadius: 20, overflow: 'hidden', padding: 14, backgroundColor: AU.bg },
  kicker: { color: AU.dim, fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  topLeft: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexShrink: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  find: { borderWidth: 1, borderColor: AU.line, backgroundColor: AU.bg, color: AU.ink, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 11, fontSize: 15 },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: 'rgba(0,0,0,0.22)', borderRadius: 14, paddingHorizontal: 12, minHeight: 48, paddingVertical: 6 },
  pressedRow: { opacity: 0.8 },
  linkText: { color: AU.ink, fontSize: 15, fontWeight: '700' },
  hostPhoto: { width: 28, height: 28, borderRadius: 14 },
  hostInitial: { backgroundColor: '#3D5546', alignItems: 'center', justifyContent: 'center' },
  hostMedal: { position: 'absolute', right: -3, bottom: -3, backgroundColor: '#fff', borderRadius: 8, padding: 1 },
  topBar: { backgroundColor: AU.bg, borderRadius: 22, paddingVertical: 8, paddingLeft: 14, paddingRight: 8 },
  title: { color: AU.ink, fontSize: 19, lineHeight: 23, fontWeight: '900', letterSpacing: -0.3 },
  meta: { color: AU.dim, fontSize: 13, lineHeight: 19 },
  statsRow: { flexDirection: 'row', gap: Spacing.two },
  stat: { flex: 1, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.22)', paddingVertical: 10, paddingHorizontal: 12, gap: 2 },
  statN: { color: AU.ink, fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'] },
  listPad: { padding: 14, gap: 2 },
  morePlayers: { alignItems: 'center', justifyContent: 'center', minHeight: 44 },
  morePlayersText: { color: AU.lilacLight, fontSize: 14, fontWeight: '700' },
  flex: { flex: 1 },
  squadHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingRight: 14 },
  squadStripe: { width: 4, alignSelf: 'stretch', borderRadius: 2 },
  squadName: { color: AU.ink, fontSize: 17, fontWeight: '800' },
  actions: { gap: Spacing.two },
});
