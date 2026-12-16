import { LinearGradient } from 'expo-linear-gradient';
import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Text } from '@/components/app-text';

import { AU, STAGE } from '@/components/auction-arena';
import { Button } from '@/components/button';
import { useNow } from '@/components/game-parts';
import { Icon, type IconName } from '@/components/icons';
import { Segmented } from '@/components/inputs';
import { freshenPaused, LiveCard, readBlocks, SoonCard, type OnBlock } from '@/components/auction-cards';
import { Line, Section } from '@/components/me-parts';
import { useDeleteItem } from '@/components/delete-sheet';
import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';
import { useSession } from '@/lib/auth';
import { myAuctions } from '@/lib/auctionApi';
import { longPaused, PAUSE_GRACE_MS, splitDemos } from '@/lib/auctionDemo';
import { haptic } from '@/lib/haptics';
import { stampText } from '@/lib/live';
import { myDesks, readAuctionLink, saveOwner } from '@/lib/auctionStore';
import { readAuctionBrowse, type BrowseAuction } from '@/shared/auction/browse';
import type { MineItem } from '@/shared/auction/types';

/**
 * Auctions (website /auctions), laid out like the Live page: a pine hero to
 * start one or open any auction link (follow, bid, register, run), a search,
 * the ones this phone runs or this account keeps, live auctions as stage
 * cards with the player on the block, those coming up, and finished ones
 * folded away.
 */

const clock = () => Date.now();

type Order = 'new' | 'old';
type Group = 'paused' | 'done' | 'demo';

/** A group's heading that opens and closes it. */
function Fold({ title, count, sub, icon, open, onToggle, children }: { title: string; count: number; sub: string; icon: IconName; open: boolean; onToggle: () => void; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View>
      <Pressable
        onPress={() => {
          haptic.select();
          onToggle();
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [styles.drop, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && styles.pressed]}>
        <Icon name={icon} size={20} color={theme.textSecondary} />
        <View style={styles.flex}>
          <ThemedText type="smallBold">{`${title} · ${count}`}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {sub}
          </ThemedText>
        </View>
        <ThemedText themeColor="textSecondary" style={styles.chev}>
          {open ? '⌃' : '⌄'}
        </ThemedText>
      </Pressable>
      {open ? <View style={styles.doneList}>{children}</View> : null}
    </View>
  );
}

export default function AuctionsScreen() {
  const theme = useTheme();
  const session = useSession();
  const [list, setList] = useState<BrowseAuction[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [desks, setDesks] = useState<{ code: string; name: string }[]>([]);
  const [mine, setMine] = useState<MineItem[]>([]);
  // Delete on the same first screen (the site owner, 16 Dec 2026); the server checks it is yours.
  const del = useDeleteItem((_k, code) => {
    setDesks((d) => d.filter((x) => x.code !== code));
    setMine((m) => m.filter((x) => x.code !== code));
  });
  const [blocks, setBlocks] = useState<Record<string, OnBlock>>({});
  const [link, setLink] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [opened, setOpened] = useState<Record<Group, boolean>>({ paused: true, done: false, demo: false });
  const [order, setOrder] = useState<Order>('new');
  const [now, setNow] = useState(0);
  /** Server clock minus this phone's, from the list's own time, so "updated 2 min ago" is right on a phone whose clock is off. */
  const [skew, setSkew] = useState(0);
  const tick = useNow();
  const [refreshing, setRefreshing] = useState(false);
  const signedIn = !!session;

  const load = useCallback(async () => {
    const [r, d, m] = await Promise.all([api<unknown>('/api/auction/browse'), myDesks(), signedIn ? myAuctions() : Promise.resolve(null)]);
    setNow(clock());
    setDesks(d);
    setMine(m ?? []);
    if (r.ok) {
      const b = readAuctionBrowse(r.body);
      const at = (r.body as { at?: unknown } | null)?.at;
      if (typeof at === 'number' && Number.isFinite(at)) setSkew(at - clock());
      // An auction resumed a moment ago is checked against its own fresh state (components/auction-cards.tsx).
      const all = await freshenPaused(b?.list ?? [], PAUSE_GRACE_MS);
      setList(all);
      setError(null);
      setBlocks(await readBlocks(all.filter((c) => c.status === 'live' && !c.paused).map((c) => c.code)));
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

  const needle = query.trim().toLowerCase();
  const searching = needle.length > 0;
  const hit = (c: BrowseAuction) => !searching || [c.name, c.host?.name].some((x) => typeof x === 'string' && x.toLowerCase().includes(needle));
  // Last updated, newest or oldest first, in every group.
  const sorted = [...(list ?? [])].sort((x, y) => (order === 'new' ? y.updated - x.updated : x.updated - y.updated));
  const split = splitDemos(sorted);
  const keep = (xs: BrowseAuction[]) => sorted.filter((c) => xs.includes(c) && hit(c));
  const real = keep(split.real);
  const demos = keep(split.demos);
  const all = [...real, ...demos];
  const at = (tick || now) + skew;
  const live = real.filter((c) => c.status === 'live' && !longPaused(c, at));
  const paused = real.filter((c) => longPaused(c, at));
  const soon = real.filter((c) => c.status === 'setup');
  const done = real.filter((c) => c.status === 'done');
  const isOpen = (g: Group) => opened[g] || searching;
  const toggle = (g: Group) => setOpened((o) => ({ ...o, [g]: !o[g] }));
  const stamp = (c: BrowseAuction) => stampText(c.created, c.updated, at);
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

      {/* Mine first (his ask, 16 Dec 2026: "Same for auctions"): yours, then the Start button, then the rest. */}
      {desks.length || kept.length ? (
        <Section title="Yours">
          {desks.map((d) => (
            <Line key={d.code} icon="gavel" title={d.name || d.code} body="Run from this phone" href={{ pathname: '/auction/[code]/manage', params: { code: d.code } }} onDelete={() => del.start('auction', d.code)} />
          ))}
          {kept.map((m) => (
            <Line
              key={m.code}
              icon="gavel"
              title={m.name}
              body={`${m.teams} teams · ${m.players} players${m.waiting ? ` · ${m.waiting} waiting` : ''} · kept with your account`}
              href={{ pathname: '/auction/[code]/manage', params: { code: m.code } }}
              onDelete={() => del.start('auction', m.code)}
            />
          ))}
          {del.sheet}
        </Section>
      ) : null}

      <View style={styles.hero}>
        <LinearGradient colors={STAGE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <Text style={styles.kicker}>PLAYER AUCTIONS</Text>
        <Text style={styles.heroTitle}>Run the room. Bid live.</Text>
        <Text style={styles.heroBody}>For local tournaments: follow one live, bid for your team, put your name in, or run your own. Nothing is paid on TapTurf.</Text>
        <Button label="Start an auction" onPress={() => router.push('/auction/new')} />
        <View style={styles.linkRow}>
          <TextInput
            value={link}
            onChangeText={(v) => {
              setLink(v);
              if (linkError) setLinkError(null);
            }}
            placeholder="Paste an auction link"
            placeholderTextColor={AU.dim}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="go"
            onSubmitEditing={() => void open()}
            accessibilityLabel="Paste an auction link: follow, bid or registration"
            style={styles.linkInput}
          />
          <Pressable onPress={() => void open()} disabled={!link.trim()} accessibilityRole="button" accessibilityLabel="Open the link" style={[styles.linkBtn, !link.trim() && styles.dim]}>
            <Text style={styles.linkBtnText}>Open</Text>
          </Pressable>
        </View>
        {linkError ? <Text style={styles.linkError}>{linkError}</Text> : <Text style={styles.heroNote}>A follow link, a team owner&apos;s bid link or a registration link.</Text>}
      </View>

      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search auctions or organisers"
        placeholderTextColor={theme.textSecondary}
        autoCorrect={false}
        returnKeyType="search"
        clearButtonMode="while-editing"
        accessibilityLabel="Search auctions or organisers"
        style={[styles.search, { color: theme.text, backgroundColor: theme.backgroundElement, borderColor: theme.border }]}
      />

      {list && list.length ? (
        <View style={styles.sortRow}>
          <ThemedText type="small" themeColor="textSecondary">
            Last updated
          </ThemedText>
          <View style={styles.flex}>
            <Segmented<Order>
              options={[
                { value: 'new', label: 'Newest first' },
                { value: 'old', label: 'Oldest first' },
              ]}
              value={order}
              onChange={(v) => {
                haptic.select();
                setOrder(v);
              }}
            />
          </View>
        </View>
      ) : null}

      {!list && !error ? <Loading /> : null}
      {error && !list ? <Notice title="Could not load auctions" body={error} onRetry={load} /> : null}
      {list && searching && !all.length ? <Notice title="No auctions match" body="Try another name." /> : null}

      {live.length ? (
        <Section title="Active now" right={String(live.length)}>
          {live.map((c) => (
            <LiveCard key={c.code} c={c} block={blocks[c.code]} stamp={stamp(c)} />
          ))}
        </Section>
      ) : list && !searching ? (
        <ThemedText type="small" themeColor="textSecondary">
          No auction is live right now.
        </ThemedText>
      ) : null}

      {paused.length ? (
        <Fold title="Paused" count={paused.length} sub="No update for 15 minutes or more" icon="hourglass" open={isOpen('paused')} onToggle={() => toggle('paused')}>
          {paused.map((c) => (
            <LiveCard key={c.code} c={c} block={undefined} stamp={stamp(c)} longPaused />
          ))}
        </Fold>
      ) : null}

      {soon.length ? (
        <Section title="Coming up" right={String(soon.length)}>
          {soon.map((c) => (
            <SoonCard key={c.code} c={c} now={now} stamp={stamp(c)} />
          ))}
        </Section>
      ) : null}

      {done.length ? (
        <Fold title="Finished" count={done.length} sub={searching ? 'Matching your search' : 'Results and squads'} icon="archive" open={isOpen('done')} onToggle={() => toggle('done')}>
          {done.map((c) => (
            <SoonCard key={c.code} c={c} now={now} stamp={stamp(c)} />
          ))}
        </Fold>
      ) : null}

      {demos.length ? (
        <Fold title="Demos and tests" count={demos.length} sub="Look like practice runs: a test name, very few players or a repeat" icon="tag" open={isOpen('demo')} onToggle={() => toggle('demo')}>
          {demos.map((c) => (c.status === 'live' ? <LiveCard key={c.code} c={c} block={undefined} stamp={stamp(c)} /> : <SoonCard key={c.code} c={c} now={now} stamp={stamp(c)} />))}
        </Fold>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
  dim: { opacity: 0.45 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  right: { alignItems: 'flex-end' },
  hero: { borderRadius: 24, overflow: 'hidden', padding: 18, gap: 10, backgroundColor: AU.bg },
  kicker: { color: AU.dim, fontSize: 11, fontWeight: '800', letterSpacing: 1.5 },
  heroTitle: { color: AU.ink, fontSize: 26, lineHeight: 31, fontWeight: '900', letterSpacing: -0.5 },
  heroBody: { color: AU.soft, fontSize: 14, lineHeight: 20, marginBottom: 4 },
  heroNote: { color: AU.dim, fontSize: 12, lineHeight: 17 },
  linkRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  linkInput: { flex: 1, minWidth: 0, minHeight: 46, borderRadius: 999, paddingHorizontal: 16, fontSize: 15, color: AU.ink, backgroundColor: 'rgba(0,0,0,0.25)', borderWidth: 1, borderColor: AU.line },
  linkBtn: { flexShrink: 0, minHeight: 46, borderRadius: 999, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(246,241,231,0.14)', borderWidth: 1, borderColor: AU.line },
  linkBtnText: { color: AU.ink, fontWeight: '800', fontSize: 15 },
  linkError: { color: AU.urgent, fontSize: 13, fontWeight: '700' },
  search: { borderWidth: 1, borderRadius: 999, paddingHorizontal: Spacing.three, paddingVertical: 12, fontSize: 16 },
  chev: { fontSize: 22, lineHeight: 26 },
  drop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: 1, borderRadius: 18, padding: Spacing.three, minHeight: 56 },
  sortRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  doneList: { gap: Spacing.two, marginTop: Spacing.two },
});
