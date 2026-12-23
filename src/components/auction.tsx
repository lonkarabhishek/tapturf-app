import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/app-text';

import { Amount, AU, BigAmount, ClockRing, inkOn, Ink, Label, Panel, STAGE, TeamMark } from '@/components/auction-arena';
import { Hammer } from '@/components/auction-hammer';
import { Icon } from '@/components/icons';
import { MedalCoin } from '@/components/medal';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { imageUrl } from '@/lib/auctionApi';
import { clockLeft, lotNext, money, preselectedOf, soldWords, teamMoney, totals } from '@/shared/auction/rules';
import { ownerWords, PLAYS_WORD, type OwnerTags, type PlayerTag } from '@/shared/auction/tags';
import { ROLE_LABEL, type Auction, type Player, type Team } from '@/shared/auction/types';

/** Shared pieces of the auction screens: the player on the block, the teams' purses, a player line. */

export const teamOf = (a: Auction, id: number | null | undefined): Team | null => (id == null ? null : (a.teams.find((t) => t.id === id) ?? null));
export const playerOf = (a: Auction, id: number | null | undefined): Player | null => (id == null ? null : (a.players.find((p) => p.id === id) ?? null));

export const STATUS_WORD: Record<Auction['status'], string> = { setup: 'Getting ready', live: 'Live', done: 'Finished', removed: 'Taken down' };

export function Dot({ color, size = 10 }: { color: string; size?: number }) {
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />;
}

export function Photo({ a, p, size, radius }: { a: Auction; p: Player; size: number; radius?: number }) {
  const r = radius ?? size / 2;
  // The initial always sits underneath, so a photo that is slow or fails to load never leaves an empty hole.
  return (
    <LinearGradient colors={['#3D5546', '#1D2A22']} style={[styles.initials, { width: size, height: size, borderRadius: r, overflow: 'hidden' }]}>
      <Text style={{ fontSize: size * 0.38, fontWeight: '800', color: AU.soft }}>{p.name.slice(0, 1).toUpperCase()}</Text>
      {p.photo ? <Image source={{ uri: imageUrl(a.code, 'p', p.id, p.photo) }} style={[StyleSheet.absoluteFill, { borderRadius: r }]} contentFit="cover" /> : null}
    </LinearGradient>
  );
}

const statLine = (p: Player) =>
  [
    p.role ? ROLE_LABEL[p.role] : null,
    p.stats.matches != null ? `${p.stats.matches} matches` : null,
    p.stats.runs != null ? `${p.stats.runs} runs` : null,
    p.stats.wickets != null ? `${p.stats.wickets} wkts` : null,
    p.stats.note ?? null,
  ]
    .filter(Boolean)
    .join(' · ');

/** "0:12" from milliseconds. */
export const secs = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** How long a hammer's moment (SOLD / UNSOLD) holds the stage, as the website's useMoment. */
const MOMENT_MS = 5_500;
/** A sale or a new lot seen within this long of it happening plays the gavel. */
const FALL_MS = 2_500;
const KNOCK_MS = 2_500;

/** What is happening now (website Stage): the player on the block, the hammer's moment, or what the room waits for. */
export function Block({ a, now }: { a: Auction; now: number }) {
  const moment = a.last && a.status === 'live' && now - a.last.at >= 0 && now - a.last.at < MOMENT_MS ? a.last : null;
  if (moment) return <Moment a={a} now={now} />;
  const lot = a.lot;
  const p = lot ? playerOf(a, lot.player) : null;
  if (lot && p) return <OnBlock a={a} now={now} />;
  return <Waiting a={a} now={now} />;
}

function OnBlock({ a, now }: { a: Auction; now: number }) {
  const lot = a.lot!;
  const p = playerOf(a, lot.player)!;
  const unit = a.settings.unit;
  const lead = teamOf(a, lot.team);
  const left = a.status === 'live' ? clockLeft(lot, a.paused, now) : null;
  const total = Math.max((lot.bids > 0 ? a.settings.bidTimer : a.settings.timer) * 1000, left ?? 0);
  const glow = lead?.color ?? AU.lilac;
  const stats = statLine(p);
  // The bid pops when it changes.
  const [pop] = useState(() => new Animated.Value(1));
  const bidKey = `${lot.no}:${lot.bid ?? 'base'}`;
  useEffect(() => {
    pop.setValue(1.14);
    Animated.spring(pop, { toValue: 1, friction: 5, tension: 160, useNativeDriver: true }).start();
  }, [bidKey, pop]);
  // A player who has just come up gets two quick knocks of the gavel; opening the page mid-lot does not.
  const [knock] = useState(() => now - lot.openedAt >= 0 && now - lot.openedAt < KNOCK_MS);
  const [knockOut] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!knock) return;
    const t = Animated.sequence([Animated.delay(1000), Animated.timing(knockOut, { toValue: 0, duration: 400, useNativeDriver: true })]);
    t.start();
    return () => t.stop();
  }, [knock, knockOut]);
  return (
    <Panel glow={lead?.color}>
      {knock ? (
        <Animated.View style={[styles.knock, { opacity: knockOut }]} pointerEvents="none">
          <Hammer knock="next" size={104} />
          <Text style={styles.knockText}>NEXT PLAYER</Text>
        </Animated.View>
      ) : null}
      <View style={styles.stage}>
        <View style={styles.who}>
          <View style={styles.photoWrap}>
            <View style={[styles.photoGlow, { backgroundColor: glow, shadowColor: glow }]} />
            <Photo a={a} p={p} size={104} radius={26} />
          </View>
          <View style={styles.flex}>
            <Label>
              On the block · Lot {lot.no}
              {p.set ? ` · ${p.set}` : ''}
            </Label>
            <Ink style={styles.name}>{p.name}</Ink>
            {stats ? <Text style={styles.dim}>{stats}</Text> : null}
          </View>
        </View>

        <View style={styles.bidRow}>
          <View style={styles.flex}>
            <Label>{lot.bid == null ? 'Base price' : 'Highest bid'}</Label>
            <Animated.View style={{ transform: [{ scale: pop }], alignSelf: 'flex-start' }}>
              <BigAmount value={lot.bid ?? p.base} unit={unit} tone={lot.bid != null ? 'lilac' : 'plain'} />
            </Animated.View>
          </View>
          <ClockRing left={left} total={total} paused={a.paused} />
        </View>

        <View style={[styles.leadBar, lead ? { backgroundColor: `${lead.color}26`, borderColor: `${lead.color}88` } : null]}>
          {lead ? (
            <>
              <TeamMark code={a.code} team={lead} size={36} />
              <View style={styles.flex}>
                <Label>Leading</Label>
                <Ink style={styles.leadName} lines={1}>
                  {lead.name}
                </Ink>
              </View>
              <Text style={styles.dim}>
                {lot.bids} {lot.bids === 1 ? 'bid' : 'bids'}
              </Text>
            </>
          ) : (
            <Text style={styles.dim}>{a.paused ? 'Paused.' : 'Waiting for the first bid.'}</Text>
          )}
        </View>
        <Text style={styles.dim}>
          {lot.bid != null ? (
            <>
              Next bid from <Amount value={lotNext(a, lot)} unit={unit} style={styles.strong} /> · Base <Amount value={p.base} unit={unit} />
            </>
          ) : (
            <>
              Bidding opens at <Amount value={p.base} unit={unit} style={styles.strong} />
            </>
          )}
        </Text>
      </View>
    </Panel>
  );
}

function Waiting({ a, now }: { a: Auction; now: number }) {
  const all = totals(a);
  const unit = a.settings.unit;
  const last = a.last;
  const lp = last ? playerOf(a, last.player) : null;
  const lt = last ? teamOf(a, last.team) : null;
  const until = a.status === 'live' && !a.paused && a.nextAt ? Math.max(0, a.nextAt - now) : null;
  let label = 'Next';
  let title = 'Next player coming up';
  let line = `${all.upcoming} ${all.upcoming === 1 ? 'player' : 'players'} still to come`;
  let gold = false;
  if (a.status === 'setup') {
    label = 'TapTurf auction';
    title = a.name;
    line = `${a.teams.length} teams · ${all.players} players${all.pre > 0 ? ` · ${all.pre} pre-selected` : ''} · starting soon`;
    gold = true;
  } else if (a.status === 'done') {
    label = "That's a wrap";
    title = 'Auction complete';
    line = `${soldWords(all)} · ${money(all.spent, unit)} spent${all.unsold ? ` · ${all.unsold} unsold` : ''}`;
    gold = true;
  } else if (a.paused) {
    label = 'Paused';
    title = 'Back in a moment';
  } else if (until != null) {
    title = `Next player in ${Math.ceil(until / 1000)}`;
  } else if (all.upcoming === 0) {
    title = all.unsold ? 'Unsold players may come back' : 'Every player has been through';
    line = `${soldWords(all)}${all.unsold ? ` · ${all.unsold} unsold` : ''}`;
  }
  const top = a.status === 'done' ? all.top : null;
  return (
    <Panel>
      <View style={[styles.stage, styles.waiting]}>
        <Label>{label}</Label>
        <Text style={[styles.waitTitle, gold ? styles.lilacText : null]}>{title}</Text>
        <Text style={[styles.dim, styles.centerText]}>{line}</Text>
        {a.status === 'live' && lp && last ? (
          <Text style={[styles.soft, styles.centerText]}>
            Last: <Text style={styles.strong}>{lp.name}</Text>{' '}
            {last.k === 'sold' && lt ? (
              <>
                to <Text style={{ color: lt.color, fontWeight: '700' }}>{lt.name}</Text> for <Amount value={last.amount} unit={unit} style={styles.strong} />
              </>
            ) : (
              'went unsold'
            )}
          </Text>
        ) : null}
        {top ? (
          <Text style={[styles.soft, styles.centerText]}>
            Top buy: <Text style={styles.strong}>{top.name}</Text> to <Text style={{ color: teamOf(a, top.team)?.color, fontWeight: '700' }}>{teamOf(a, top.team)?.name}</Text> for{' '}
            <Amount value={top.price} unit={unit} style={styles.strong} />
          </Text>
        ) : null}
      </View>
    </Panel>
  );
}

/** The hammer's moment: for a sale the gavel falls, then SOLD in gold on the team's colour; UNSOLD in grey. Then who and for how much. */
function Moment({ a, now }: { a: Auction; now: number }) {
  const m = a.last!;
  const p = playerOf(a, m.player);
  const team = teamOf(a, m.team);
  const sold = m.k === 'sold' && !!team;
  // The gavel only falls for a sale seen as it happens; opening the page a few seconds later shows it resting.
  const [fresh] = useState(() => now - m.at < FALL_MS);
  const [stamp] = useState(() => new Animated.Value(0));
  useEffect(() => {
    stamp.setValue(0);
    const t = Animated.sequence([Animated.delay(sold && fresh ? 330 : 0), Animated.spring(stamp, { toValue: 1, friction: 6, tension: 120, useNativeDriver: true })]);
    t.start();
    return () => t.stop();
  }, [m.id, stamp, sold, fresh]);
  const scale = stamp.interpolate({ inputRange: [0, 1], outputRange: [2.2, 1] });
  return (
    <View style={[styles.moment, { borderColor: sold ? `${team!.color}aa` : AU.line }]} accessibilityLiveRegion="assertive">
      <LinearGradient colors={STAGE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={sold ? [`${team!.color}77`, 'rgba(22,33,26,0)'] : ['rgba(168,178,167,0.3)', 'rgba(22,33,26,0)']} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 0.8 }} style={StyleSheet.absoluteFill} />
      {sold ? <Hammer key={m.id} knock="sold" play={fresh} size={110} /> : null}
      <Animated.View style={{ opacity: stamp, transform: [{ scale }, { rotate: '-6deg' }] }}>
        <Text style={[styles.stamp, sold ? styles.stampSold : styles.stampUnsold]}>{sold ? 'SOLD' : 'UNSOLD'}</Text>
      </Animated.View>
      <Ink style={[styles.name, styles.centerText, { marginTop: 18 }]}>{p?.name ?? 'Player'}</Ink>
      {sold ? (
        <>
          <View style={styles.soldTo}>
            <Text style={styles.dim}>to</Text>
            <TeamMark code={a.code} team={team!} size={32} />
            <Ink style={styles.leadName}>{team!.name}</Ink>
          </View>
          <BigAmount value={m.amount} unit={a.settings.unit} size={46} />
        </>
      ) : (
        <Text style={styles.soft}>No bids this time.</Text>
      )}
    </View>
  );
}

/** Each team (website TeamsRail list): its mark, purse used, squad, what it can still bid; the leader marked. */
export function Teams({ a, highlight, owners, plays, onOpen }: { a: Auction; highlight?: number | null; owners?: OwnerTags; plays?: readonly number[]; onOpen?: (teamId: number) => void }) {
  const unit = a.settings.unit;
  return (
    <Panel>
      <View style={styles.listPad}>
        <Label>Teams</Label>
        {a.teams.map((t) => {
          const m = teamMoney(t, a.players, a.settings);
          const leads = a.lot?.team === t.id;
          const used = t.purse > 0 ? Math.min(100, Math.round((m.spent / t.purse) * 100)) : 0;
          const pre = preselectedOf(a, t.id);
          const own = ownerWords(t.owner, owners?.[t.id], plays?.includes(t.id) ?? false);
          const ownLine = own ? [own.name, own.handle].filter(Boolean).join(' ') + (own.plays ? `, ${PLAYS_WORD}` : '') : null;
          const Row = onOpen ? Pressable : View;
          return (
            <Row
              key={t.id}
              {...(onOpen ? { onPress: () => onOpen(t.id), accessibilityRole: 'button' as const, accessibilityLabel: `${t.name}, open its squad` } : {})}
              style={[styles.teamRow, (leads || highlight === t.id) && { backgroundColor: `${t.color}22`, borderColor: `${t.color}77` }]}>
              <TeamMark code={a.code} team={t} size={38} />
              <View style={styles.flex}>
                <View style={styles.teamTop}>
                  <Ink style={styles.teamName} lines={1}>
                    {t.name}
                  </Ink>
                  {leads ? (
                    <View style={[styles.leadPill, { backgroundColor: t.color }]}>
                      <Text style={[styles.leadPillText, { color: inkOn(t.color) }]}>LEADING</Text>
                    </View>
                  ) : null}
                </View>
                <View style={styles.bar}>
                  <View style={[styles.barFill, { width: `${used}%`, backgroundColor: t.color }]} />
                </View>
                <Text style={styles.small} numberOfLines={1}>
                  {m.squad}/{a.settings.maxSquad} players{m.needed > 0 ? ` · needs ${m.needed}` : ''}
                </Text>
                {ownLine ? (
                  <Text style={styles.small} numberOfLines={1}>
                    {`Owner: ${ownLine}`}
                  </Text>
                ) : null}
                {pre.length ? (
                  <Text style={[styles.small, styles.lilacText]} numberOfLines={1}>
                    {`★ ${pre.map((x) => x.name).join(', ')}`}
                  </Text>
                ) : null}
              </View>
              <View style={styles.right}>
                <Amount value={m.left} unit={unit} style={styles.purse} />
                {/* "Max Bid" (the site owner, 23 Dec 2026: "Can we rename it to Max Bid"), without "pts", on one line, as on the website. */}
                <Text style={styles.small} numberOfLines={1}>
                  {m.slots === 0 ? 'Squad full' : `Max Bid ${money(m.maxBid, unit).replace(/ pts$/, '')}`}
                </Text>
              </View>
              {onOpen ? <Text style={styles.chev}>›</Text> : null}
            </Row>
          );
        })}
      </View>
    </Panel>
  );
}

export function PlayerLine({ a, p, onOpen, tag }: { a: Auction; p: Player; onOpen?: (p: Player) => void; tag?: PlayerTag | null }) {
  const t = teamOf(a, p.team);
  const onBlock = a.lot?.player === p.id && a.status === 'live';
  const more = [p.set, statLine({ ...p, role: null })].filter(Boolean).join(' · ');
  const Row = onOpen ? Pressable : View;
  return (
    <Row {...(onOpen ? { onPress: () => onOpen(p), accessibilityRole: 'button' as const, accessibilityLabel: `${p.name}, open their card` } : {})} style={styles.playerRow}>
      <View>
        <Photo a={a} p={p} size={38} radius={12} />
        {tag?.medal ? (
          <View style={styles.medalPin}>
            <MedalCoin id={tag.medal} size={18} />
          </View>
        ) : null}
      </View>
      <View style={styles.flex}>
        <View style={styles.nameRow}>
          <Ink style={[styles.playerName, styles.shrink]} lines={1}>
            {p.name}
          </Ink>
          {onBlock ? (
            <View style={styles.blockChip}>
              <Text style={styles.blockChipText}>ON THE BLOCK</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.small} numberOfLines={1}>
          {p.status === 'sold' ? (
            <Text style={{ color: t?.color ?? AU.dim, fontWeight: '700' }}>{`${t?.name ?? ''}${p.retained ? ' · Pre-selected' : ''}`}</Text>
          ) : p.status === 'unsold' ? (
            'Unsold'
          ) : (
            `Base ${money(p.base, a.settings.unit)}`
          )}
          {p.role ? ` · ${ROLE_LABEL[p.role]}` : ''}
        </Text>
        {more ? (
          <Text style={styles.small} numberOfLines={1}>
            {more}
          </Text>
        ) : null}
      </View>
      {p.status === 'sold' ? <Amount value={p.price} unit={a.settings.unit} style={styles.goldStrong} /> : null}
      {onOpen ? <Text style={styles.chev}>›</Text> : null}
    </Row>
  );
}

/**
 * Paddles up: every team as a tile, while a player is on the block. The
 * team with the latest bid is lit in its colour with a bat raised over its
 * mark (it springs up each time the lead changes) and its bid on it; teams
 * that bid on this player show their last bid, the rest wait dimmed. The
 * price is on top.
 */
export function BidTicker({ a }: { a: Auction }) {
  const lot = a.lot;
  if (!lot || a.status !== 'live') return null;
  const bids = a.feed.filter((f) => f.k === 'bid' && f.lot === lot.no);
  const last = new Map<number, number>();
  // feed is newest first: the first bid seen for a team is its latest.
  for (const b of bids) if (b.team != null && b.amount != null && !last.has(b.team)) last.set(b.team, b.amount);
  const leader = lot.team ?? bids[0]?.team ?? null;
  const price = lot.bid;
  const unit = a.settings.unit;
  return (
    <Panel glow={teamOf(a, leader)?.color}>
      <View style={styles.listPad}>
        <View style={styles.paddleHead}>
          <View style={styles.flex}>
            <Label>{price != null ? 'Paddle up at' : 'Waiting for the first paddle'}</Label>
            {price != null ? <BigAmount value={price} unit={unit} size={36} /> : <Text style={styles.dim}>Opens at {money(lot.bid ?? a.players.find((p) => p.id === lot.player)?.base ?? 0, unit)}</Text>}
          </View>
          {bids.length ? <Text style={styles.small}>{`${bids.length} ${bids.length === 1 ? 'bid' : 'bids'}`}</Text> : null}
        </View>
        <View style={styles.paddleGrid}>
          {a.teams.map((t) => (
            <Paddle key={t.id} a={a} t={t} up={t.id === leader} bid={last.get(t.id) ?? null} lotKey={`${lot.no}:${price ?? 0}`} />
          ))}
        </View>
      </View>
    </Panel>
  );
}

function Paddle({ a, t, up, bid, lotKey }: { a: Auction; t: Team; up: boolean; bid: number | null; lotKey: string }) {
  // The bat springs up when this team takes the lead (and on each new bid of theirs).
  const [lift] = useState(() => new Animated.Value(up ? 1 : 0));
  useEffect(() => {
    if (up) {
      lift.setValue(0);
      Animated.spring(lift, { toValue: 1, friction: 4, tension: 140, useNativeDriver: true }).start();
    } else {
      Animated.timing(lift, { toValue: 0, duration: 200, useNativeDriver: true }).start();
    }
  }, [up, lotKey, lift]);
  const unit = a.settings.unit;
  return (
    <View style={[styles.paddle, up ? { backgroundColor: `${t.color}40`, borderColor: t.color } : null, !up && bid == null ? styles.paddleIdle : null]}>
      <View style={styles.paddleMarkWrap}>
        <Animated.View
          pointerEvents="none"
          style={[
            styles.bat,
            {
              opacity: lift,
              transform: [{ translateY: lift.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }, { rotate: lift.interpolate({ inputRange: [0, 1], outputRange: ['50deg', '-12deg'] }) }],
            },
          ]}>
          <Icon name="bat" size={40} color={up ? AU.goldLight : AU.dim} />
        </Animated.View>
        <TeamMark code={a.code} team={t} size={44} />
      </View>
      <Text style={[styles.paddleName, up && styles.strong]} numberOfLines={2}>
        {t.name}
      </Text>
      {up && bid != null ? (
        <View style={[styles.paddleBid, { backgroundColor: t.color }]}>
          <Text style={[styles.paddleBidText, { color: inkOn(t.color) }]}>{money(bid, unit)}</Text>
        </View>
      ) : bid != null ? (
        <Text style={styles.paddleLast}>{money(bid, unit)}</Text>
      ) : (
        <Text style={styles.paddleLast}> </Text>
      )}
    </View>
  );
}

/** The newest sales and bids. */
export function Feed({ a, max = 8 }: { a: Auction; max?: number }) {
  if (!a.feed.length) return null;
  const unit = a.settings.unit;
  return (
    <Panel>
      <View style={styles.listPad}>
        <Label>Latest</Label>
        {a.feed.slice(0, max).map((f) => {
          const p = playerOf(a, f.player);
          const t = teamOf(a, f.team);
          const who = <Text style={styles.strong}>{p?.name ?? 'A player'}</Text>;
          const team = t ? <Text style={{ color: t.color, fontWeight: '700' }}>{t.name}</Text> : <Text>a team</Text>;
          const amt = <Amount value={f.amount} unit={unit} style={f.k === 'sold' ? styles.goldStrong : styles.strong} />;
          return (
            <View key={f.id} style={styles.feedRow}>
              <View style={[styles.feedDot, { backgroundColor: f.k === 'sold' ? AU.gold : f.k === 'unsold' ? AU.dim : (t?.color ?? AU.dim) }]} />
              <Text style={[styles.soft, styles.flex]}>
                {f.k === 'bid' ? (
                  <>
                    {team} bid {amt} for {who}
                  </>
                ) : f.k === 'sold' ? (
                  <>
                    {who} sold to {team} for {amt}
                  </>
                ) : f.k === 'unsold' ? (
                  <>{who} unsold</>
                ) : f.k === 'retain' ? (
                  <>
                    {who} pre-selected by {team}
                  </>
                ) : (
                  <>{who} on the block</>
                )}
              </Text>
            </View>
          );
        })}
      </View>
    </Panel>
  );
}

const styles = StyleSheet.create({
  stage: { padding: 18, gap: 14 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  photoWrap: { width: 104, height: 104 },
  photoGlow: { position: 'absolute', top: -4, left: -4, right: -4, bottom: -4, borderRadius: 30, opacity: 0.55, shadowOpacity: 0.9, shadowRadius: 16, shadowOffset: { width: 0, height: 0 } },
  name: { fontSize: 26, lineHeight: 30, fontWeight: '800', letterSpacing: -0.5, marginTop: 4 },
  dim: { color: AU.dim, fontSize: 14, lineHeight: 20 },
  soft: { color: AU.soft, fontSize: 14, lineHeight: 21 },
  small: { color: AU.dim, fontSize: 12, lineHeight: 17 },
  strong: { color: '#fff', fontWeight: '700' },
  goldStrong: { color: AU.goldLight, fontWeight: '800' },
  lilacText: { color: AU.lilacLight },
  knock: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 2, alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: 'rgba(22,33,26,0.78)' },
  knockText: { color: AU.lilacLight, fontSize: 13, fontWeight: '900', letterSpacing: 2 },
  bidRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  leadBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 58,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: AU.line,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  leadName: { fontSize: 18, fontWeight: '800' },
  waiting: { alignItems: 'center', minHeight: 200, justifyContent: 'center', gap: 8 },
  waitTitle: { color: AU.ink, fontSize: 28, lineHeight: 34, fontWeight: '800', textAlign: 'center', letterSpacing: -0.5 },
  moment: { minHeight: 330, borderRadius: 20, borderWidth: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', padding: 20, gap: 8 },
  stamp: { fontSize: 64, fontWeight: '900', letterSpacing: -1, borderWidth: 5, borderRadius: 16, paddingHorizontal: 16, overflow: 'hidden' },
  stampSold: { color: AU.goldLight, borderColor: AU.gold, textShadowColor: 'rgba(245,196,81,0.6)', textShadowRadius: 20, textShadowOffset: { width: 0, height: 0 } },
  stampUnsold: { color: AU.soft, borderColor: AU.dim },
  soldTo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  listPad: { padding: 14, gap: 8 },
  teamRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 14, borderWidth: 1, borderColor: 'transparent', backgroundColor: 'rgba(255,255,255,0.03)' },
  teamTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  teamName: { fontSize: 15, fontWeight: '700', flexShrink: 1 },
  leadPill: { borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 },
  leadPillText: { fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  bar: { height: 5, borderRadius: 3, backgroundColor: 'rgba(246,241,231,0.12)', overflow: 'hidden', marginVertical: 5 },
  barFill: { height: 5, borderRadius: 3 },
  right: { alignItems: 'flex-end', gap: 2 },
  purse: { color: '#fff', fontSize: 16, fontWeight: '800' },
  feedRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 3 },
  feedDot: { width: 8, height: 8, borderRadius: 4, marginTop: 7 },
  chev: { fontSize: 22, lineHeight: 24, color: AU.dim },
  playerName: { fontSize: 15, fontWeight: '700' },
  center: { alignItems: 'center', gap: Spacing.one },
  centerText: { textAlign: 'center' },
  big: { fontSize: 24, lineHeight: 30, fontWeight: 800, textAlign: 'center' },
  bid: { fontSize: 34, lineHeight: 40, fontWeight: 800 },
  clock: { fontSize: 22, fontWeight: 800, fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
  initials: { alignItems: 'center', justifyContent: 'center' },
  sound: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 6, minHeight: 36 },
  medalPin: { position: 'absolute', right: -5, bottom: -5, backgroundColor: '#fff', borderRadius: 12, padding: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  shrink: { flexShrink: 1 },
  blockChip: { backgroundColor: AU.urgent, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 },
  blockChipText: { color: '#fff', fontSize: 9, fontWeight: '900', letterSpacing: 0.8 },
  paddleHead: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginBottom: 6 },
  paddleGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  paddle: { width: '31.5%', alignItems: 'center', gap: 4, paddingTop: 18, paddingBottom: 8, paddingHorizontal: 4, borderRadius: 14, borderWidth: 1, borderColor: 'transparent', backgroundColor: 'rgba(255,255,255,0.04)' },
  paddleIdle: { opacity: 0.55 },
  paddleMarkWrap: { alignItems: 'center', justifyContent: 'flex-end', height: 52 },
  bat: { position: 'absolute', top: -30, right: -24 },
  paddleName: { color: AU.soft, fontSize: 11, fontWeight: '700', textAlign: 'center', minHeight: 28 },
  paddleBid: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  paddleBidText: { fontSize: 12, fontWeight: '900' },
  paddleLast: { color: AU.dim, fontSize: 11, fontWeight: '600' },
  tickRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, paddingHorizontal: 8, borderRadius: 10 },
  playerRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: 7 },
});

/** The room's sound switch (website SoundButton): off until tapped. Sits on the page, in the page's colours. */
export function SoundButton({ on, toggle, label = 'Auction sounds' }: { on: boolean; toggle: () => void; label?: string }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={toggle}
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      hitSlop={6}
      style={[styles.sound, on ? { backgroundColor: theme.accent, borderColor: theme.accent } : { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      <Icon name="megaphone" size={15} color={on ? theme.onAccent : theme.textSecondary} />
      <Text style={{ color: on ? theme.onAccent : theme.textSecondary, fontWeight: '700', fontSize: 13 }}>{on ? 'Sound on' : 'Sound off'}</Text>
    </Pressable>
  );
}
