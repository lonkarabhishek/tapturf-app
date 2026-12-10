import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';

import { PlayerCard, useAuctionTags } from '@/components/player-card';
import { Block, Feed, PlayerLine, SoundButton, Teams } from '@/components/auction';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Segmented } from '@/components/inputs';
import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { deskSecret, ownerToken } from '@/lib/auctionStore';
import { useSound, useStageSounds } from '@/lib/auctionSound';
import { useAuction } from '@/lib/useAuction';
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
  const { view: a, gone, offline, read, serverNow } = useAuction(ok ? code : null);
  const sound = useSound();
  useStageSounds(a, serverNow(), sound.play);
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

  const now = serverNow();
  const t = totals(a);
  const when = atLine(a.settings.at, a.status, now);
  const shown = a.players.filter((p) => p.status === list);

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await read();
        setRefreshing(false);
      }}>
      <Stack.Screen options={{ title: 'Auction' }} />
      <View style={styles.head}>
        <ThemedText type="subtitle">{a.name}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {a.teams.length} teams · {t.players} players · {t.sold + t.pre} in squads{when ? ` · ${when}` : ''}
          {a.tournament ? ` · ${a.tournament.name}` : ''}
        </ThemedText>
        {offline ? (
          <ThemedText type="small" themeColor="textSecondary">
            Offline: showing the last score seen.
          </ThemedText>
        ) : null}
      </View>

      <Segmented options={TABS} value={tab} onChange={setTab} />
      <SoundButton on={sound.on} toggle={sound.toggle} />

      {tab === 'now' ? (
        <>
          <Block a={a} now={now} />
          <Teams a={a} highlight={a.lot?.team} />
          <Feed a={a} />
        </>
      ) : null}

      {tab === 'players' ? (
        <>
          <Segmented
            options={[
              { value: 'upcoming', label: `Upcoming ${t.upcoming}` },
              { value: 'sold', label: `Sold ${t.sold + t.pre}` },
              { value: 'unsold', label: `Unsold ${t.unsold}` },
            ]}
            value={list}
            onChange={setList}
          />
          <Card>{shown.length ? shown.map((p) => <PlayerLine key={p.id} a={a} p={p} onOpen={(x) => setCard(x.id)} />) : <ThemedText type="small">No players here yet.</ThemedText>}</Card>
        </>
      ) : null}

      {tab === 'squads'
        ? a.teams.map((team) => {
            const squad = squadOf(a, team.id);
            const spent = squad.reduce((s, p) => s + (p.price ?? 0), 0);
            return (
              <Card key={team.id}>
                <ThemedText type="smallBold">
                  {team.name} · {squad.length} players · spent {money(spent, a.settings.unit)}
                </ThemedText>
                {squad.length ? squad.map((p) => <PlayerLine key={p.id} a={a} p={p} onOpen={(x) => setCard(x.id)} />) : <ThemedText type="small">No players yet.</ThemedText>}
              </Card>
            );
          })
        : null}

      <View style={styles.actions}>
        {mine.desk ? <Button label="Run this auction" onPress={() => router.push({ pathname: '/auction/[code]/manage', params: { code } })} /> : null}
        {mine.owner ? (
          <Button label="Bid for my team" onPress={() => router.push({ pathname: '/auction/[code]/bid', params: { code } })} />
        ) : null}
        {a.settings.registration && a.status !== 'done' && a.status !== 'removed' ? (
          <Button label="Register as a player" variant="secondary" onPress={() => router.push({ pathname: '/auction/[code]/register', params: { code } })} />
        ) : null}
        <Button label="Share" variant="secondary" onPress={() => Share.share({ message: `${a.name} on TapTurf: ${auctionUrl(code)}` }).catch(() => {})} />
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {"Team owners: open your team's bid link (the organiser sends it) from the Auctions page to bid from this phone."}
      </ThemedText>
      <PlayerCard a={a} p={card != null ? (a.players.find((x) => x.id === card) ?? null) : null} tag={card != null ? (tags[card] ?? null) : null} onClose={() => setCard(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: Spacing.one },
  actions: { gap: Spacing.two },
});
