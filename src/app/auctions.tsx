import { LinearGradient } from 'expo-linear-gradient';
import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { AU, LivePill, STAGE } from '@/components/auction-arena';
import { Button } from '@/components/button';
import { Icon } from '@/components/icons';
import { Line, Section } from '@/components/me-parts';
import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';
import { useSession } from '@/lib/auth';
import { myAuctions, readAuction } from '@/lib/auctionApi';
import { haptic } from '@/lib/haptics';
import { money } from '@/shared/auction/rules';
import { myDesks, readAuctionLink, saveOwner } from '@/lib/auctionStore';
import { cardFacts, cardWhen, readAuctionBrowse, type BrowseAuction } from '@/shared/auction/browse';
import type { MineItem, Unit } from '@/shared/auction/types';

/**
 * Auctions (website /auctions), laid out like the Live page: a pine hero to
 * start one or open any auction link (follow, bid, register, run), a search,
 * the ones this phone runs or this account keeps, live auctions as stage
 * cards with the player on the block, those coming up, and finished ones
 * folded away.
 */

const clock = () => Date.now();

/** What a live auction's stage shows now, read from its public view. */
type OnBlock = { player: string; amount: number | null; bid: boolean; unit: Unit } | null;

/** The player on the block in each live auction (up to 4, as public GETs). */
async function readBlocks(codes: string[]): Promise<Record<string, OnBlock>> {
  const out: Record<string, OnBlock> = {};
  await Promise.all(
    codes.slice(0, 4).map(async (code) => {
      const v = await readAuction(code).catch(() => null);
      if (!v || v === 'gone' || !v.lot) return;
      const p = v.players.find((x) => x.id === v.lot!.player);
      if (!p) return;
      out[code] = { player: p.name, amount: v.lot.bid ?? p.base, bid: v.lot.bid != null, unit: v.settings.unit };
    }),
  );
  return out;
}

function LiveCard({ c, block }: { c: BrowseAuction; block: OnBlock | undefined }) {
  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        router.push({ pathname: '/auction/[code]', params: { code: c.code } });
      }}
      accessibilityRole="button"
      accessibilityLabel={`${c.name}, ${c.paused ? 'paused' : 'live'}${block ? `, ${block.player} on the block` : ''}`}
      style={({ pressed }) => [styles.live, pressed && styles.pressed]}>
      <LinearGradient colors={STAGE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={styles.between}>
        <LivePill word={c.paused ? 'Paused' : 'Live'} color={c.paused ? AU.warn : AU.urgent} />
        <Icon name="gavel" size={20} color={AU.lilac} />
      </View>
      <Text style={styles.liveName} numberOfLines={2}>
        {c.name}
      </Text>
      {block ? (
        <View style={styles.block}>
          <View style={styles.flex}>
            <Text style={styles.kicker}>ON THE BLOCK</Text>
            <Text style={styles.blockName} numberOfLines={1}>
              {block.player}
            </Text>
          </View>
          <View style={styles.right}>
            <Text style={styles.kicker}>{block.bid ? 'HIGHEST BID' : 'BASE'}</Text>
            <Text style={[styles.blockAmount, block.bid && { color: AU.lilacLight }]}>{money(block.amount, block.unit)}</Text>
          </View>
        </View>
      ) : null}
      <Text style={styles.liveFacts}>
        {cardFacts(c)}
        {c.host ? ` · by ${c.host.name}` : ''}
      </Text>
    </Pressable>
  );
}

function SoonCard({ c, now }: { c: BrowseAuction; now: number }) {
  const theme = useTheme();
  const when = cardWhen(c, now);
  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        router.push({ pathname: '/auction/[code]', params: { code: c.code } });
      }}
      accessibilityRole="button"
      accessibilityLabel={[c.name, when, cardFacts(c)].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.row, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && styles.pressed]}>
      <View style={[styles.rowIcon, { backgroundColor: c.status === 'done' ? theme.backgroundSelected : theme.accent }]}>
        <Icon name={c.status === 'done' ? 'trophy' : 'calendar'} size={18} color={c.status === 'done' ? theme.text : theme.onAccent} />
      </View>
      <View style={styles.flex}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {c.name}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
          {[when, cardFacts(c), c.host ? `by ${c.host.name}` : null].filter(Boolean).join(' · ')}
        </ThemedText>
      </View>
      <ThemedText themeColor="textSecondary" style={styles.chev}>
        ›
      </ThemedText>
    </Pressable>
  );
}

export default function AuctionsScreen() {
  const theme = useTheme();
  const session = useSession();
  const [list, setList] = useState<BrowseAuction[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [desks, setDesks] = useState<{ code: string; name: string }[]>([]);
  const [mine, setMine] = useState<MineItem[]>([]);
  const [blocks, setBlocks] = useState<Record<string, OnBlock>>({});
  const [link, setLink] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [showDone, setShowDone] = useState(false);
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
      const all = b?.list ?? [];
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
  const all = (list ?? []).filter(hit);
  const live = all.filter((c) => c.status === 'live');
  const soon = all.filter((c) => c.status === 'setup');
  const done = all.filter((c) => c.status === 'done');
  const doneOpen = showDone || searching;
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

      {desks.length || kept.length ? (
        <Section title="Yours">
          {desks.map((d) => (
            <Line key={d.code} icon="gavel" title={d.name || d.code} body="Run from this phone" href={{ pathname: '/auction/[code]/manage', params: { code: d.code } }} />
          ))}
          {kept.map((m) => (
            <Line
              key={m.code}
              icon="gavel"
              title={m.name}
              body={`${m.teams} teams · ${m.players} players${m.waiting ? ` · ${m.waiting} waiting` : ''} · kept with your account`}
              href={{ pathname: '/auction/[code]/manage', params: { code: m.code } }}
            />
          ))}
        </Section>
      ) : null}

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

      {!list && !error ? <Loading /> : null}
      {error && !list ? <Notice title="Could not load auctions" body={error} onRetry={load} /> : null}
      {list && searching && !all.length ? <Notice title="No auctions match" body="Try another name." /> : null}

      {live.length ? (
        <Section title="Live now" right={String(live.length)}>
          {live.map((c) => (
            <LiveCard key={c.code} c={c} block={blocks[c.code]} />
          ))}
        </Section>
      ) : list && !searching ? (
        <ThemedText type="small" themeColor="textSecondary">
          No auction is live right now.
        </ThemedText>
      ) : null}

      {soon.length ? (
        <Section title="Coming up" right={String(soon.length)}>
          {soon.map((c) => (
            <SoonCard key={c.code} c={c} now={now} />
          ))}
        </Section>
      ) : null}

      {done.length ? (
        <View>
          <Pressable
            onPress={() => {
              haptic.select();
              setShowDone(!showDone);
            }}
            accessibilityRole="button"
            accessibilityState={{ expanded: doneOpen }}
            style={({ pressed }) => [styles.drop, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && styles.pressed]}>
            <Icon name="archive" size={20} color={theme.textSecondary} />
            <View style={styles.flex}>
              <ThemedText type="smallBold">{`Finished · ${done.length}`}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {searching ? 'Matching your search' : 'Results and squads'}
              </ThemedText>
            </View>
            <ThemedText themeColor="textSecondary" style={styles.chev}>
              {doneOpen ? '⌃' : '⌄'}
            </ThemedText>
          </Pressable>
          {doneOpen ? (
            <View style={styles.doneList}>
              {done.map((c) => (
                <SoonCard key={c.code} c={c} now={now} />
              ))}
            </View>
          ) : null}
        </View>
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
  live: { borderRadius: 22, overflow: 'hidden', padding: 16, gap: 10, backgroundColor: AU.bg },
  liveName: { color: AU.ink, fontSize: 20, lineHeight: 25, fontWeight: '900' },
  liveFacts: { color: AU.dim, fontSize: 13, lineHeight: 18 },
  block: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, padding: 12, backgroundColor: 'rgba(0,0,0,0.22)' },
  blockName: { color: AU.ink, fontSize: 17, fontWeight: '800', marginTop: 2 },
  blockAmount: { color: AU.ink, fontSize: 20, fontWeight: '900', fontVariant: ['tabular-nums'], marginTop: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 18, padding: 12, minHeight: 64 },
  rowIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  chev: { fontSize: 22, lineHeight: 26 },
  drop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: 1, borderRadius: 18, padding: Spacing.three, minHeight: 56 },
  doneList: { gap: Spacing.two, marginTop: Spacing.two },
});
