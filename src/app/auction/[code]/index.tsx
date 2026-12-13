import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Share, StyleSheet, Text, View } from 'react-native';

import { PlayerCard, useAuctionTags } from '@/components/player-card';
import { Block, Feed, PlayerLine, SoundButton, Teams } from '@/components/auction';
import { ArenaTabs, AU, Label, LivePill, Panel, STAGE } from '@/components/auction-arena';
import { AuctionLogo } from '@/components/auction-cards';
import { ThemedText } from '@/components/themed-text';
import { LinearGradient } from 'expo-linear-gradient';
import { Results } from '@/components/auction-results';
import { Button } from '@/components/button';
import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Spacing } from '@/constants/theme';
import { deskSecret, ownerToken } from '@/lib/auctionStore';
import { useSound, useStageSounds } from '@/lib/auctionSound';
import { useAuction, useAuctionFeel } from '@/lib/useAuction';
import { money, squadOf, totals } from '@/shared/auction/rules';
import { AUCTION_CODE_RE } from '@/shared/auction/types';
import { atLine } from '@/shared/auction/when';

type Tab = 'now' | 'players' | 'squads';
const TABS: { value: Tab; label: string }[] = [
  { value: 'now', label: 'Now' },
  { value: 'players', label: 'Players' },
  { value: 'squads', label: 'Squads' },
];
type List = 'upcoming' | 'sold' | 'unsold';

export const auctionUrl = (code: string, page = '') => `https://www.tapturf.in/auction/${code}${page}`;

export default function AuctionWatchScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const ok = !!code && AUCTION_CODE_RE.test(code);
  const { view: a, gone, offline, read, now } = useAuction(ok ? code : null);
  useAuctionFeel(a);
  const sound = useSound();
  useStageSounds(a, now, sound.play);
  const [tab, setTab] = useState<Tab>('now');
  const [list, setList] = useState<List>('upcoming');
  const [mine, setMine] = useState<{ desk: boolean; owner: boolean }>({ desk: false, owner: false });
  const [refreshing, setRefreshing] = useState(false);
  const tags = useAuctionTags(ok ? code : '', a?.players.length ?? 0);
  const [card, setCard] = useState<number | null>(null);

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
        {offline ? <Notice title="Could not reach TapTurf" body="Check your connection." onRetry={() => read()} /> : <Loading />}
      </Screen>
    );
  }

  const t = totals(a);
  const when = atLine(a.settings.at, a.status, now);
  const shown = a.players.filter((p) => p.status === list);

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
      {/* The action first: status and sound, then what is happening now. The details card is under it. */}
      <View style={[styles.headRow, styles.topBar]}>
        <View style={styles.topLeft}>
          <AuctionLogo c={{ code: a.code, logo: a.logo ?? 0, name: a.name }} size={36} />
          <LivePill
            word={offline ? 'Offline' : a.status === 'live' ? (a.paused ? 'Paused' : 'Live') : a.status === 'done' ? 'Finished' : a.status === 'setup' ? 'Starting soon' : 'Closed'}
            color={offline ? AU.warn : a.status === 'live' ? (a.paused ? AU.warn : AU.urgent) : AU.lilac}
          />
        </View>
        <SoundButton on={sound.on} toggle={sound.toggle} />
      </View>
      {offline ? (
        <ThemedText type="small" themeColor="textSecondary">
          Offline: showing the last update seen.
        </ThemedText>
      ) : null}

      <ArenaTabs options={a.status === 'done' ? TABS.map((x) => (x.value === 'now' ? { ...x, label: 'Results' } : x)) : TABS} value={tab} onChange={setTab} />

      {tab === 'now' && a.status === 'done' ? <Results a={a} onOpen={(x) => setCard(x.id)} /> : null}

      {tab === 'now' && a.status !== 'done' ? (
        <>
          <Block a={a} now={now} />
          <Teams a={a} highlight={a.lot?.team} />
          <Feed a={a} />
        </>
      ) : null}

      {tab === 'players' ? (
        <>
          <ArenaTabs
            options={[
              { value: 'upcoming', label: `Upcoming ${t.upcoming}` },
              { value: 'sold', label: `Sold ${t.sold + t.pre}` },
              { value: 'unsold', label: `Unsold ${t.unsold}` },
            ]}
            value={list}
            onChange={setList}
          />
          <Panel>
            <View style={styles.listPad}>{shown.length ? shown.map((p) => <PlayerLine key={p.id} a={a} p={p} onOpen={(x) => setCard(x.id)} />) : <Text style={styles.meta}>No players here yet.</Text>}</View>
          </Panel>
        </>
      ) : null}

      {tab === 'squads'
        ? a.teams.map((team) => {
            const squad = squadOf(a, team.id);
            const spent = squad.reduce((s, p) => s + (p.price ?? 0), 0);
            return (
              <Panel key={team.id} glow={team.color}>
                <View style={[styles.squadHead, { backgroundColor: `${team.color}22` }]}>
                  <View style={[styles.squadStripe, { backgroundColor: team.color }]} />
                  <View style={styles.flex}>
                    <Text style={styles.squadName} numberOfLines={1}>
                      {team.name}
                    </Text>
                    <Label>
                      {squad.length} players · spent {money(spent, a.settings.unit)}
                    </Label>
                  </View>
                </View>
                <View style={styles.listPad}>{squad.length ? squad.map((p) => <PlayerLine key={p.id} a={a} p={p} onOpen={(x) => setCard(x.id)} />) : <Text style={styles.meta}>No players yet.</Text>}</View>
              </Panel>
            );
          })
        : null}

      <View style={styles.head}>
        <LinearGradient colors={STAGE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <Text style={styles.kicker}>PLAYER AUCTION{a.tournament ? ` · ${a.tournament.name.toUpperCase()}` : ''}</Text>
        <View style={styles.titleRow}>
          <AuctionLogo c={{ code: a.code, logo: a.logo ?? 0, name: a.name }} size={56} />
          <Text style={[styles.title, styles.flex]}>{a.name}</Text>
        </View>
        <View style={styles.statsRow}>
          <Stat n={a.teams.length} label="Teams" />
          <Stat n={t.players} label="Players" />
          <Stat n={t.sold + t.pre} label="In squads" gold />
        </View>
        {when ? <Text style={styles.meta}>{when}</Text> : null}
      </View>

      <View style={styles.actions}>
        {mine.desk ? <Button label="Run this auction" onPress={() => router.push({ pathname: '/auction/[code]/manage', params: { code } })} /> : null}
        {mine.owner ? <Button label="Bid for my team" onPress={() => router.push({ pathname: '/auction/[code]/bid', params: { code } })} /> : null}
        <Button label="Share" variant="secondary" onPress={() => Share.share({ message: `${a.name} on TapTurf: ${auctionUrl(code)}` }).catch(() => {})} />
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {"Team owners: open your team's bid link (the organiser sends it) from the Auctions page to bid from this phone."}
      </ThemedText>
      <PlayerCard a={a} p={card != null ? (a.players.find((x) => x.id === card) ?? null) : null} tag={card != null ? (tags[card] ?? null) : null} onClose={() => setCard(null)} />
    </Screen>
  );
}

function Stat({ n, label, gold }: { n: number; label: string; gold?: boolean }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statN, gold ? { color: AU.lilacLight } : null]}>{n}</Text>
      <Label>{label}</Label>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { gap: Spacing.two, borderRadius: 24, overflow: 'hidden', padding: 18, backgroundColor: AU.bg },
  kicker: { color: AU.dim, fontSize: 12, fontWeight: '800', letterSpacing: 1.6, marginTop: 4 },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  topLeft: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexShrink: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  topBar: { backgroundColor: AU.bg, borderRadius: 22, paddingVertical: 8, paddingLeft: 14, paddingRight: 8 },
  title: { color: AU.ink, fontSize: 30, lineHeight: 34, fontWeight: '900', letterSpacing: -0.8 },
  meta: { color: AU.dim, fontSize: 13, lineHeight: 19 },
  statsRow: { flexDirection: 'row', gap: Spacing.two },
  stat: { flex: 1, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.22)', paddingVertical: 10, paddingHorizontal: 12, gap: 2 },
  statN: { color: AU.ink, fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'] },
  listPad: { padding: 14, gap: 2 },
  flex: { flex: 1 },
  squadHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingRight: 14 },
  squadStripe: { width: 4, alignSelf: 'stretch', borderRadius: 2 },
  squadName: { color: AU.ink, fontSize: 17, fontWeight: '800' },
  actions: { gap: Spacing.two },
});
