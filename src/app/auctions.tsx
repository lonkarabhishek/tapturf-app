import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Segmented, TextField } from '@/components/inputs';
import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';
import { useSession } from '@/lib/auth';
import { myAuctions } from '@/lib/auctionApi';
import { myDesks, readAuctionLink, saveOwner } from '@/lib/auctionStore';
import { cardFacts, cardWhen, readAuctionBrowse, type BrowseAuction } from '@/shared/auction/browse';
import type { MineItem } from '@/shared/auction/types';

/**
 * Auctions (website /auctions): the public list, the ones this phone runs
 * or this account keeps, opening any auction link (follow, bid, register,
 * run), and starting a new one.
 */

type Filter = 'all' | 'live' | 'setup' | 'done';
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'live', label: 'Live' },
  { value: 'setup', label: 'Soon' },
  { value: 'done', label: 'Done' },
];
const clock = () => Date.now();

function AuctionCard({ c, now }: { c: BrowseAuction; now: number }) {
  const theme = useTheme();
  const when = cardWhen(c, now);
  return (
    <Card onPress={() => router.push({ pathname: '/auction/[code]', params: { code: c.code } })} accessibilityLabel={c.name}>
      <View style={styles.between}>
        <ThemedText type="smallBold" style={styles.flex} numberOfLines={1}>
          {c.name}
        </ThemedText>
        {c.status === 'live' ? <ThemedText style={[styles.badge, { color: theme.accent }]}>{c.paused ? 'PAUSED' : 'LIVE'}</ThemedText> : null}
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {cardFacts(c)}
        {when ? ` · ${when}` : ''}
        {c.host ? ` · by ${c.host.name}` : ''}
      </ThemedText>
    </Card>
  );
}

export default function AuctionsScreen() {
  const theme = useTheme();
  const session = useSession();
  const [list, setList] = useState<BrowseAuction[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [desks, setDesks] = useState<{ code: string; name: string }[]>([]);
  const [mine, setMine] = useState<MineItem[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [link, setLink] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [now, setNow] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const signedIn = !!session;

  const load = useCallback(async () => {
    const [r, d, m] = await Promise.all([api<unknown>('/api/auction/browse'), myDesks(), signedIn ? myAuctions() : Promise.resolve(null)]);
    setNow(clock());
    setDesks(d);
    setMine(m ?? []);
    if (r.ok) {
      const b = readAuctionBrowse(r.body);
      setList(b?.list ?? []);
      setError(null);
    } else {
      setError(r.error);
    }
  }, [signedIn]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const open = async () => {
    const l = readAuctionLink(link);
    if (!l) {
      setLinkError('That is not a TapTurf auction link.');
      return;
    }
    setLinkError(null);
    setLink('');
    if (l.page === 'bid') {
      if (l.token) await saveOwner(l.code, l.token);
      router.push({ pathname: '/auction/[code]/bid', params: l.token ? { code: l.code, t: l.token } : { code: l.code } });
    } else if (l.page === 'register') router.push({ pathname: '/auction/[code]/register', params: { code: l.code } });
    else if (l.page === 'manage') router.push({ pathname: '/auction/[code]/manage', params: { code: l.code } });
    else router.push({ pathname: '/auction/[code]', params: { code: l.code } });
  };

  const shown = (list ?? []).filter((c) => filter === 'all' || c.status === filter);
  const runHere = new Set(desks.map((d) => d.code));
  const kept = mine.filter((m) => !runHere.has(m.code));

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}>
      <Stack.Screen options={{ title: 'Auctions' }} />
      <ThemedText type="small" themeColor="textSecondary">
        Player auctions for local tournaments: follow one live, bid for your team, put your name in, or run your own. Nothing is paid on TapTurf.
      </ThemedText>
      <View style={styles.row}>
        <Button label="Start an auction" onPress={() => router.push('/auction/new')} />
      </View>

      <Card>
        <TextField label="Have a link? Paste it here" value={link} onChangeText={setLink} autoCapitalize="none" autoCorrect={false} placeholder="tapturf.in/auction/..." />
        {linkError ? <ThemedText style={{ color: theme.accent }}>{linkError}</ThemedText> : null}
        <View style={styles.row}>
          <Button label="Open" variant="secondary" onPress={open} disabled={!link.trim()} />
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          Works with a follow link, a team owner&apos;s bid link or a registration link.
        </ThemedText>
      </Card>

      {desks.length || kept.length ? (
        <>
          <ThemedText type="smallBold">Yours</ThemedText>
          {desks.map((d) => (
            <Card key={d.code} onPress={() => router.push({ pathname: '/auction/[code]/manage', params: { code: d.code } })} accessibilityLabel={`Run ${d.name}`}>
              <ThemedText type="smallBold">{d.name || d.code}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Run from this phone
              </ThemedText>
            </Card>
          ))}
          {kept.map((m) => (
            <Card key={m.code} onPress={() => router.push({ pathname: '/auction/[code]/manage', params: { code: m.code } })} accessibilityLabel={`Run ${m.name}`}>
              <ThemedText type="smallBold">{m.name}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {m.teams} teams · {m.players} players{m.waiting ? ` · ${m.waiting} waiting` : ''} · kept with your account
              </ThemedText>
            </Card>
          ))}
        </>
      ) : null}

      <ThemedText type="smallBold">On TapTurf</ThemedText>
      <Segmented options={FILTERS} value={filter} onChange={setFilter} />
      {!list && !error ? <Loading /> : null}
      {error && !list ? <Notice title="Could not load auctions" body={error} onRetry={load} /> : null}
      {list && !shown.length ? <Notice title="No auctions here" /> : null}
      {shown.map((c) => (
        <AuctionCard key={c.code} c={c} now={now} />
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.two },
  between: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
  badge: { fontSize: 12, fontWeight: 800 },
});
