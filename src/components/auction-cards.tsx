import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/app-text';

import { AU, LivePill, STAGE } from '@/components/auction-arena';
import { Icon } from '@/components/icons';
import { ThemedText } from '@/components/themed-text';
import { API_BASE } from '@/config';
import { useTheme } from '@/hooks/use-theme';
import { readAuction } from '@/lib/auctionApi';
import { haptic } from '@/lib/haptics';
import { money } from '@/shared/auction/rules';
import { cardFacts, cardWhen, type BrowseAuction } from '@/shared/auction/browse';
import type { Unit } from '@/shared/auction/types';
import { ViewsLine } from '@/components/views-line';

/** Auction cards shared by the Auctions page and the Live page. */

/** What a live auction's stage shows now, read from its public view. */
export type OnBlock = { player: string; amount: number | null; bid: boolean; unit: Unit } | null;

/** The player on the block in each live auction (up to 4, as public GETs). */
export async function readBlocks(codes: string[]): Promise<Record<string, OnBlock>> {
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

/**
 * The shared list (GET /api/auction/browse) is kept up to half a minute and can be handed out a minute more while it
 * is fetched again, so an auction resumed a moment ago can still read as paused for up to about 90 seconds (his
 * report, 15 Dec 2026: "paused auction is live but didnt move to live ... I have to refresh twice or thrice"). The
 * auctions it shows as paused or quiet (the 8 changed last) are read again from their own state, kept one second, and their
 * status, pause and last change taken from there. Anything that cannot be read keeps what the list said.
 */
export async function freshenPaused(list: BrowseAuction[], quietMs: number): Promise<BrowseAuction[]> {
  const now = Date.now();
  // The ones changed most recently first: a short break that just ended is the usual case (an auction paused for days
  // is warned and then finished by the website's 24-hour rule).
  const doubt = list
    .filter((c) => c.status === 'live' && (c.paused || now - c.updated >= quietMs - 60_000))
    .sort((x, y) => y.updated - x.updated)
    .slice(0, 8);
  if (!doubt.length) return list;
  const fresh = new Map<string, { status: BrowseAuction['status']; paused: boolean; updated: number } | 'removed'>();
  await Promise.all(
    doubt.map(async (c) => {
      const v = await readAuction(c.code).catch(() => null);
      if (!v) return;
      if (v === 'gone' || v.status === 'removed') return void fresh.set(c.code, 'removed');
      fresh.set(c.code, { status: v.status, paused: v.paused, updated: Math.max(c.updated, v.updated) });
    }),
  );
  return list.flatMap((c) => {
    const f = fresh.get(c.code);
    return f === 'removed' ? [] : f ? [{ ...c, ...f }] : [c];
  });
}

/** The auction's own logo (the website's lib/logo/logo.ts logoUrl), served by tapturf.in; only for a version over 0. */
export const auctionLogoUrl = (code: string, v: number) => `${API_BASE}/api/auction/${encodeURIComponent(code)}/logo?v=${v}`;

export function AuctionLogo({ c, size }: { c: Pick<BrowseAuction, 'code' | 'logo' | 'name'>; size: number }) {
  if (c.logo <= 0) return null;
  return <Image source={{ uri: auctionLogoUrl(c.code, c.logo) }} style={{ width: size, height: size, borderRadius: size * 0.28, backgroundColor: '#fff' }} contentFit="cover" accessibilityLabel={`${c.name} logo`} />;
}

/** stamp: the Live list's 'Created ... · updated ...' line; the Auctions page leaves it out. */
/** views: its views under the stamp, as a live match card's (only on the Live page's lists, to keep the reads few). */
export function LiveCard({ c, block, stamp, longPaused = false, views }: { c: BrowseAuction; block: OnBlock | undefined; stamp?: string | null; longPaused?: boolean; views?: boolean }) {
  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        router.push({ pathname: '/auction/[code]', params: { code: c.code } });
      }}
      accessibilityRole="button"
      accessibilityLabel={`${c.name}, ${longPaused ? (c.paused ? 'paused' : 'no updates for 15 minutes') : c.paused ? 'paused but active' : 'live'}${block ? `, ${block.player} on the block` : ''}`}
      style={({ pressed }) => [styles.live, pressed && styles.pressed]}>
      <LinearGradient colors={STAGE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={styles.between}>
        <LivePill word={longPaused ? (c.paused ? 'Paused' : 'Quiet 15 min') : c.paused ? 'Paused but active' : 'Live'} color={longPaused || c.paused ? AU.warn : AU.urgent} />
        <Icon name="gavel" size={20} color={AU.lilac} />
      </View>
      <View style={styles.nameRow}>
        <AuctionLogo c={c} size={48} />
        <Text style={[styles.liveName, styles.flex]} numberOfLines={2}>
          {c.name}
        </Text>
      </View>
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
      {stamp ? <Text style={styles.liveStamp}>{stamp}</Text> : null}
      {views ? <ViewsLine kind="auction" code={c.code} onDark /> : null}
    </Pressable>
  );
}

export function SoonCard({ c, now, stamp }: { c: BrowseAuction; now: number; stamp?: string | null }) {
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
      {c.logo > 0 ? (
        <AuctionLogo c={c} size={40} />
      ) : (
        <View style={[styles.rowIcon, { backgroundColor: c.status === 'done' ? theme.backgroundSelected : theme.accent }]}>
          <Icon name={c.status === 'done' ? 'trophy' : c.status === 'live' ? 'gavel' : 'calendar'} size={18} color={c.status === 'done' ? theme.text : theme.onAccent} />
        </View>
      )}
      <View style={styles.flex}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {c.name}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
          {[when, cardFacts(c), c.host ? `by ${c.host.name}` : null].filter(Boolean).join(' · ')}
        </ThemedText>
        {stamp ? (
          <ThemedText themeColor="textSecondary" style={styles.stamp}>
            {stamp}
          </ThemedText>
        ) : null}
      </View>
      <ThemedText themeColor="textSecondary" style={styles.chev}>
        ›
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  right: { alignItems: 'flex-end' },
  kicker: { color: AU.dim, fontSize: 11, fontWeight: '800', letterSpacing: 1.5 },
  chev: { fontSize: 22, lineHeight: 26 },
  live: { borderRadius: 22, overflow: 'hidden', padding: 16, gap: 10, backgroundColor: AU.bg },
  liveName: { color: AU.ink, fontSize: 20, lineHeight: 25, fontWeight: '900' },
  liveFacts: { color: AU.dim, fontSize: 13, lineHeight: 18 },
  liveStamp: { color: AU.dim, fontSize: 12, lineHeight: 16, marginTop: -4 },
  stamp: { fontSize: 12, lineHeight: 16, marginTop: 2 },
  block: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, padding: 12, backgroundColor: 'rgba(0,0,0,0.22)' },
  blockName: { color: AU.ink, fontSize: 17, fontWeight: '800', marginTop: 2 },
  blockAmount: { color: AU.ink, fontSize: 20, fontWeight: '900', fontVariant: ['tabular-nums'], marginTop: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 18, padding: 12, minHeight: 64 },
  rowIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
