import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { imageUrl } from '@/lib/auctionApi';
import { clockLeft, money, teamMoney } from '@/shared/auction/rules';
import { ROLE_LABEL, type Auction, type Player, type Team } from '@/shared/auction/types';

/** Shared pieces of the auction screens: the player on the block, the teams' purses, a player line. */

export const teamOf = (a: Auction, id: number | null | undefined): Team | null => (id == null ? null : (a.teams.find((t) => t.id === id) ?? null));
export const playerOf = (a: Auction, id: number | null | undefined): Player | null => (id == null ? null : (a.players.find((p) => p.id === id) ?? null));

export const STATUS_WORD: Record<Auction['status'], string> = { setup: 'Getting ready', live: 'Live', done: 'Finished', removed: 'Taken down' };

export function Dot({ color, size = 10 }: { color: string; size?: number }) {
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />;
}

export function Photo({ a, p, size, radius }: { a: Auction; p: Player; size: number; radius?: number }) {
  const theme = useTheme();
  if (!p.photo) {
    return (
      <View style={[styles.initials, { width: size, height: size, borderRadius: radius ?? size / 2, backgroundColor: theme.backgroundSelected }]}>
        <ThemedText style={{ fontSize: size * 0.38, fontWeight: 800 }}>{p.name.slice(0, 1).toUpperCase()}</ThemedText>
      </View>
    );
  }
  return <Image source={{ uri: imageUrl(a.code, 'p', p.id, p.photo) }} style={{ width: size, height: size, borderRadius: radius ?? size / 2 }} contentFit="cover" />;
}

const statLine = (p: Player) =>
  [p.role ? ROLE_LABEL[p.role] : null, p.stats.matches != null ? `${p.stats.matches} matches` : null, p.stats.runs != null ? `${p.stats.runs} runs` : null, p.stats.wickets != null ? `${p.stats.wickets} wkts` : null, p.stats.note ?? null]
    .filter(Boolean)
    .join(' · ');

/** "0:12" from milliseconds. */
export const secs = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** What is happening now: the player on the block with the bid and the clock, the last hammer, or what comes next. */
export function Block({ a, now }: { a: Auction; now: number }) {
  const theme = useTheme();
  const unit = a.settings.unit;
  const lot = a.lot;
  const p = lot ? playerOf(a, lot.player) : null;
  if (lot && p) {
    const lead = teamOf(a, lot.team);
    const left = clockLeft(lot, a.paused, now);
    return (
      <Card style={styles.center}>
        <ThemedText type="small" themeColor="textSecondary">
          On the block · Lot {lot.no}
          {p.set ? ` · ${p.set}` : ''}
        </ThemedText>
        <Photo a={a} p={p} size={84} />
        <ThemedText style={styles.big}>{p.name}</ThemedText>
        {statLine(p) ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
            {statLine(p)}
          </ThemedText>
        ) : null}
        <ThemedText type="small" themeColor="textSecondary">
          Base {money(p.base, unit)}
        </ThemedText>
        <ThemedText style={[styles.bid, { color: lead ? theme.primary : theme.text }]}>{lot.bid != null ? money(lot.bid, unit) : 'No bid yet'}</ThemedText>
        {lead ? (
          <View style={styles.row}>
            <Dot color={lead.color} />
            <ThemedText type="smallBold">{lead.name}</ThemedText>
          </View>
        ) : null}
        {a.paused ? (
          <ThemedText type="smallBold" style={{ color: theme.accent }}>
            Paused
          </ThemedText>
        ) : left != null ? (
          <ThemedText style={[styles.clock, { color: left < 5000 ? theme.accent : theme.text }]}>{secs(left)}</ThemedText>
        ) : null}
      </Card>
    );
  }
  const last = a.last;
  const lp = last ? playerOf(a, last.player) : null;
  const lt = last ? teamOf(a, last.team) : null;
  const nextIn = a.status === 'live' && !a.paused && a.nextAt ? Math.max(0, a.nextAt - now) : null;
  return (
    <Card style={styles.center}>
      <ThemedText type="small" themeColor="textSecondary">
        {STATUS_WORD[a.status]}
        {a.paused ? ' · Paused' : ''}
      </ThemedText>
      {lp ? (
        <>
          <ThemedText style={styles.big}>{lp.name}</ThemedText>
          <ThemedText type="smallBold" style={{ color: last!.k === 'sold' ? theme.primary : theme.textSecondary }}>
            {last!.k === 'sold' ? `Sold to ${lt?.name ?? 'a team'} for ${money(last!.amount, a.settings.unit)}` : 'Unsold'}
          </ThemedText>
        </>
      ) : (
        <ThemedText type="smallBold">{a.status === 'setup' ? 'The auction has not started yet.' : a.status === 'done' ? 'The auction is over.' : 'Waiting for the next player.'}</ThemedText>
      )}
      {nextIn != null ? (
        <ThemedText type="small" themeColor="textSecondary">
          Next player in {secs(nextIn)}
        </ThemedText>
      ) : null}
    </Card>
  );
}

/** Each team: purse left, squad size, the most it can bid now. */
export function Teams({ a, highlight }: { a: Auction; highlight?: number | null }) {
  const theme = useTheme();
  return (
    <Card>
      <ThemedText type="smallBold">Teams</ThemedText>
      {a.teams.map((t) => {
        const m = teamMoney(t, a.players, a.settings);
        const leads = a.lot?.team === t.id;
        return (
          <View key={t.id} style={[styles.teamRow, highlight === t.id && { backgroundColor: theme.backgroundSelected }]}>
            <Dot color={t.color} />
            <View style={styles.flex}>
              <ThemedText type={leads ? 'smallBold' : 'small'} numberOfLines={1}>
                {t.name}
                {leads ? ' · leading' : ''}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                {m.squad}/{a.settings.maxSquad} players · max bid {money(m.maxBid, a.settings.unit)}
                {t.owner ? ` · ${t.owner}` : ''}
              </ThemedText>
            </View>
            <ThemedText type="smallBold">{money(m.left, a.settings.unit)}</ThemedText>
          </View>
        );
      })}
    </Card>
  );
}

export function PlayerLine({ a, p, onOpen }: { a: Auction; p: Player; onOpen?: (p: Player) => void }) {
  const t = teamOf(a, p.team);
  const Row = onOpen ? Pressable : View;
  return (
    <Row
      {...(onOpen ? { onPress: () => onOpen(p), accessibilityRole: 'button' as const, accessibilityLabel: `${p.name}, open their card` } : {})}
      style={styles.playerRow}>
      <Photo a={a} p={p} size={32} />
      <View style={styles.flex}>
        <ThemedText type="small" numberOfLines={1}>
          {p.name}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {p.status === 'sold' ? `${t?.name ?? ''}${p.retained ? ' · Pre-selected' : ''}` : p.status === 'unsold' ? 'Unsold' : `Base ${money(p.base, a.settings.unit)}`}
          {p.role ? ` · ${ROLE_LABEL[p.role]}` : ''}
        </ThemedText>
      </View>
      {p.status === 'sold' ? <ThemedText type="smallBold">{money(p.price, a.settings.unit)}</ThemedText> : null}
      {onOpen ? <ThemedText style={styles.chev}>›</ThemedText> : null}
    </Row>
  );
}

/** The newest sales and bids. */
export function Feed({ a, max = 8 }: { a: Auction; max?: number }) {
  if (!a.feed.length) return null;
  return (
    <Card>
      <ThemedText type="smallBold">Latest</ThemedText>
      {a.feed.slice(0, max).map((f) => {
        const p = playerOf(a, f.player);
        const t = teamOf(a, f.team);
        const text =
          f.k === 'bid'
            ? `${t?.name ?? 'A team'} bid ${money(f.amount, a.settings.unit)} for ${p?.name ?? 'a player'}`
            : f.k === 'sold'
              ? `${p?.name ?? 'A player'} sold to ${t?.name ?? 'a team'} for ${money(f.amount, a.settings.unit)}`
              : f.k === 'unsold'
                ? `${p?.name ?? 'A player'} unsold`
                : f.k === 'retain'
                  ? `${p?.name ?? 'A player'} pre-selected by ${t?.name ?? 'a team'}`
                  : `${p?.name ?? 'A player'} on the block`;
        return (
          <ThemedText key={f.id} type="small" themeColor={f.k === 'sold' ? undefined : 'textSecondary'}>
            {text}
          </ThemedText>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  chev: { fontSize: 22, lineHeight: 24, opacity: 0.4 },
  center: { alignItems: 'center', gap: Spacing.one },
  centerText: { textAlign: 'center' },
  big: { fontSize: 24, lineHeight: 30, fontWeight: 800, textAlign: 'center' },
  bid: { fontSize: 34, lineHeight: 40, fontWeight: 800 },
  clock: { fontSize: 22, fontWeight: 800, fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
  initials: { alignItems: 'center', justifyContent: 'center' },
  teamRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: 6, paddingHorizontal: 4, borderRadius: Radius.card / 2 },
  sound: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, minHeight: 40, justifyContent: 'center' },
  playerRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: 4 },
});

/** The room's sound switch (website SoundButton): off until tapped. */
export function SoundButton({ on, toggle }: { on: boolean; toggle: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={toggle}
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      accessibilityLabel="Auction sounds"
      style={[styles.sound, { backgroundColor: on ? theme.primary : theme.backgroundSelected }]}>
      <ThemedText type="smallBold" style={{ color: on ? '#fff' : theme.text }}>
        {on ? '🔊 Sound on' : '🔇 Sound off'}
      </ThemedText>
    </Pressable>
  );
}
