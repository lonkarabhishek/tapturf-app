import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';
import { Text } from '@/components/app-text';

import { Photo, teamOf } from '@/components/auction';
import { Amount, AU, BigAmount, Ink, Label, Panel, STAGE, TeamMark } from '@/components/auction-arena';
import { useTheme } from '@/hooks/use-theme';
import { money, squadOf, teamMoney, topBuys, totals } from '@/shared/auction/rules';
import { ROLE_LABEL, type Auction, type Player, type Team } from '@/shared/auction/types';
import { Icon } from '@/components/icons';
import { AuctionLogo } from '@/components/auction-cards';
import { CopySquad } from '@/components/auction-extras';

/**
 * What a finished auction leaves behind (website Results): the headline numbers and the dearest buy,
 * the top buys, every squad with what it spent, and who went unsold. Every number comes from
 * shared/auction/rules, the same sums the website uses.
 */
export function Results({ a, onOpen, plays = [] }: { a: Auction; onOpen?: (p: Player) => void; plays?: readonly number[] }) {
  const unit = a.settings.unit;
  const all = totals(a);
  const buys = topBuys(a, 10);
  const top = buys[0] ?? null;
  const topTeam = top ? teamOf(a, top.team) : null;
  const unsold = a.players.filter((p) => p.status === 'unsold');
  const [allBuys, setAllBuys] = useState(false);
  return (
    <View style={styles.wrap}>
      {/* Hero */}
      <View style={styles.hero}>
        <LinearGradient colors={STAGE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <LinearGradient colors={['rgba(245,196,81,0.22)', 'rgba(245,196,81,0.03)', 'rgba(22,33,26,0)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <View style={styles.heroTop}>
          {(a.logo ?? 0) > 0 ? (
            <AuctionLogo c={{ code: a.code, logo: a.logo ?? 0, name: a.name }} size={52} />
          ) : (
            <LinearGradient colors={[AU.goldLight, AU.gold, AU.goldDeep]} style={styles.trophy}>
              <Icon name="trophy" size={26} color="#3A2600" />
            </LinearGradient>
          )}
          <View style={styles.flex}>
            <Text style={styles.kicker}>AUCTION COMPLETE</Text>
            <Ink style={styles.heroName} lines={2}>
              {a.name}
            </Ink>
            <Text style={styles.heroSub}>
              {a.teams.length} teams · {all.sold + all.pre} players in squads
            </Text>
          </View>
        </View>

        <View style={styles.tiles}>
          <Tile label="Sold" value={String(all.sold)} note={all.pre > 0 ? `+${all.pre} pre-selected` : null} />
          <Tile label="Unsold" value={String(all.unsold)} />
        </View>
        <View style={styles.spent}>
          <Label>Spent in all</Label>
          <BigAmount value={all.spent} unit={unit} size={30} />
        </View>

        {top ? (
          <Pressable onPress={onOpen ? () => onOpen(top) : undefined} style={[styles.dearest, topTeam ? { borderColor: `${topTeam.color}99` } : null]}>
            {topTeam ? <LinearGradient colors={[`${topTeam.color}55`, 'rgba(22,33,26,0)']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} /> : null}
            <Label>Dearest buy</Label>
            <View style={styles.dearRow}>
              <View style={styles.photoRing}>
                <Photo a={a} p={top} size={60} />
              </View>
              <View style={styles.flex}>
                <Ink style={styles.dearName}>{top.name}</Ink>
                {topTeam ? (
                  <View style={styles.teamLine}>
                    <TeamMark code={a.code} team={topTeam} size={20} />
                    <Text style={styles.teamLineText} numberOfLines={1}>
                      {topTeam.name}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>
            <View style={styles.dearAmount}>
              <BigAmount value={top.price} unit={unit} size={36} />
              {timesBase(top) ? <Text style={styles.times}>{timesBase(top)}</Text> : null}
            </View>
          </Pressable>
        ) : null}
      </View>

      {/* Top buys */}
      {buys.length > 1 ? (
        <Panel>
          <View style={styles.pad}>
            <SectionHead title="Top buys" note={`The ${buys.length} dearest`} />
            {(allBuys ? buys : buys.slice(0, 3)).map((p, i) => {
              const t = teamOf(a, p.team);
              return (
                <Pressable key={p.id} onPress={onOpen ? () => onOpen(p) : undefined} style={[styles.buyRow, i > 0 ? styles.rowLine : null]}>
                  {i === 0 ? (
                    <LinearGradient colors={[AU.goldLight, AU.gold]} style={styles.rank}>
                      <Text style={[styles.rankText, { color: '#1a1206' }]}>1</Text>
                    </LinearGradient>
                  ) : (
                    <View style={[styles.rank, i < 3 ? styles.rankSoft : null]}>
                      <Text style={styles.rankText}>{i + 1}</Text>
                    </View>
                  )}
                  <Photo a={a} p={p} size={40} />
                  <View style={styles.flex}>
                    <Ink style={styles.rowName} lines={1}>
                      {p.name}
                    </Ink>
                    {t ? (
                      <View style={styles.teamLine}>
                        <TeamMark code={a.code} team={t} size={18} />
                        <Text style={styles.small} numberOfLines={1}>
                          {t.name}
                          {p.role ? ` · ${ROLE_LABEL[p.role]}` : ''}
                          {p.price != null && p.price === p.base ? ' · at base price' : ''}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <View style={styles.right}>
                    <Amount value={p.price} unit={unit} style={[styles.price, i === 0 ? { color: AU.goldLight } : null]} />
                    {timesBase(p) ? <Text style={styles.timesSmall}>{timesBase(p)}</Text> : null}
                  </View>
                </Pressable>
              );
            })}
            {buys.length > 3 ? (
              <Pressable onPress={() => setAllBuys((v) => !v)} style={styles.more} accessibilityRole="button" accessibilityState={{ expanded: allBuys }}>
                <Text style={styles.moreText}>{allBuys ? 'Show the top 3' : `Show all ${buys.length}`}</Text>
              </Pressable>
            ) : null}
          </View>
        </Panel>
      ) : null}

      {/* Squads */}
      <SectionHead title="Squads" note={`${a.teams.length} teams`} outside />
      {a.teams.map((t) => (
        <SquadCard key={t.id} a={a} team={t} onOpen={onOpen} plays={plays.includes(t.id)} startOpen={a.teams.length <= 2} />
      ))}

      {/* Unsold */}
      {unsold.length ? <Unsold a={a} players={unsold} onOpen={onOpen} /> : null}
      {all.upcoming > 0 ? (
        <Text style={[styles.small, { paddingHorizontal: 4 }]}>{`${all.upcoming} ${all.upcoming === 1 ? 'player was' : 'players were'} ${a.status === 'done' ? 'not put up' : 'still to come'}.`}</Text>
      ) : null}
    </View>
  );
}

/** "3.2x base" from double the base price, never rounded up; nothing below that. */
function timesBase(p: Player): string | null {
  const price = p.price ?? 0;
  if (p.base <= 0 || price < p.base * 2) return null;
  return `${Math.floor((price * 10) / p.base) / 10}x base`;
}

function Tile({ label, value, note }: { label: string; value: string; note?: string | null }) {
  return (
    <View style={styles.tile}>
      <Label>{label}</Label>
      <Text style={styles.tileN}>{value}</Text>
      {note ? <Text style={styles.tileNote}>{note}</Text> : null}
    </View>
  );
}

function SectionHead({ title, note, outside }: { title: string; note?: string; outside?: boolean }) {
  const theme = useTheme();
  return (
    <View style={[styles.sectionHead, outside ? { paddingHorizontal: 4, marginTop: 6 } : null]}>
      <Text style={[styles.sectionTitle, outside && { color: theme.text }]}>{title}</Text>
      {note ? <Text style={[styles.small, outside && { color: theme.textSecondary }]}>{note}</Text> : null}
    </View>
  );
}

const SHOWN = 12;

function SquadCard({ a, team, onOpen, plays = false, startOpen = true }: { a: Auction; team: Team; onOpen?: (p: Player) => void; plays?: boolean; startOpen?: boolean }) {
  // A dropdown (the site owner, 16 Dec 2026: "Everything u think is big can be made a drop down"): the team, its count
  // and its money show; a tap on the head opens the players.
  const [open, setOpen] = useState(startOpen);
  const unit = a.settings.unit;
  const m = teamMoney(team, a.players, a.settings);
  const squad = squadOf(a, team.id);
  const used = team.purse > 0 ? Math.max(0, Math.min(100, (m.spent / team.purse) * 100)) : 0;
  const [all, setAll] = useState(false);
  const shown = all || squad.length <= SHOWN ? squad : squad.slice(0, SHOWN - 1);
  const share = () => {
    const lines = squad.map((p, i) => `${i + 1}. ${p.name}${p.retained ? ' (pre-selected)' : ''} - ${money(p.price, unit)}`);
    const text = [`${team.name} squad · ${a.name}`, ...(team.owner ? [`Owner: ${team.owner}`] : []), '', ...lines, '', `Spent ${money(m.spent, unit)} · ${money(m.left, unit)} left`].join('\n');
    Share.share({ message: text }).catch(() => {});
  };
  return (
    <Panel>
      <View style={[styles.stripe, { backgroundColor: team.color }]} />
      <LinearGradient colors={[`${team.color}33`, 'rgba(22,33,26,0)']} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={styles.squadGlow} />
      <View style={styles.pad}>
        <Pressable
          onPress={() => setOpen((v) => !v)}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={`${team.name}, ${m.squad} players. ${open ? 'Hide' : 'Show'} the squad`}
          style={styles.squadHead}>
          <TeamMark code={a.code} team={team} size={48} />
          <View style={styles.flex}>
            <Ink style={styles.squadName}>{team.name}</Ink>
            {team.owner ? (
              <Text style={styles.small} numberOfLines={1}>
                {team.owner}
              </Text>
            ) : null}
          </View>
          <View style={styles.right}>
            <Text style={styles.count}>
              {m.squad}
              <Text style={styles.countMax}>/{a.settings.maxSquad}</Text>
            </Text>
            <Text style={styles.countLabel}>{`PLAYERS ${open ? '▴' : '▾'}`}</Text>
          </View>
        </Pressable>
        <View style={styles.moneyRow}>
          <Text style={styles.small}>
            Spent <Amount value={m.spent} unit={unit} style={styles.moneyN} />
          </Text>
          <Text style={styles.small}>
            <Amount value={m.left} unit={unit} style={styles.moneyN} /> left
          </Text>
        </View>
        <View style={styles.bar}>
          <View style={[styles.barFill, { width: `${used}%`, backgroundColor: team.color }]} />
        </View>

        {open ? (
          <>
            <View style={styles.squadList}>
              {squad.length === 0 ? <Text style={styles.small}>No players.</Text> : null}
              {shown.map((p, i) => (
                <Pressable key={p.id} onPress={onOpen ? () => onOpen(p) : undefined} style={[styles.playerRow, i > 0 ? styles.rowLine : null]}>
                  <Text style={styles.num}>{i + 1}</Text>
                  <Photo a={a} p={p} size={34} />
                  <View style={styles.flex}>
                    <Ink style={styles.playerName} lines={1}>
                      {p.name}
                    </Ink>
                    {p.role || p.retained ? (
                      <View style={styles.badges}>
                        {p.role ? <Text style={styles.badge}>{ROLE_LABEL[p.role]}</Text> : null}
                        {p.retained ? <Text style={[styles.badge, styles.badgeGold]}>pre-selected</Text> : null}
                      </View>
                    ) : null}
                  </View>
                  <Amount value={p.price} unit={unit} style={styles.price} />
                </Pressable>
              ))}
              {squad.length > SHOWN ? (
                <Pressable onPress={() => setAll((v) => !v)} style={styles.more} accessibilityRole="button">
                  <Text style={styles.moreText}>{all ? 'Show fewer' : `Show all ${squad.length} players`}</Text>
                </Pressable>
              ) : null}
            </View>

            <View style={styles.squadBtns}>
              <Pressable onPress={share} style={[styles.shareBtn, styles.flex]} accessibilityRole="button" accessibilityLabel={`Share ${team.name}'s squad`}>
                <Text style={styles.shareText}>Share squad</Text>
              </Pressable>
              <View style={styles.flex}>
                <CopySquad a={a} team={team} ownerPlays={plays} />
              </View>
            </View>
          </>
        ) : null}
      </View>
    </Panel>
  );
}

function Unsold({ a, players, onOpen }: { a: Auction; players: Player[]; onOpen?: (p: Player) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Panel>
      <View style={styles.pad}>
        <Pressable onPress={() => setOpen((v) => !v)} style={styles.sectionHead} accessibilityRole="button" accessibilityState={{ expanded: open }}>
          <Text style={styles.sectionTitle}>Unsold</Text>
          <Text style={styles.small}>
            {players.length} {players.length === 1 ? 'player' : 'players'} {open ? '▴' : '▾'}
          </Text>
        </Pressable>
        {open
          ? players.map((p, i) => (
              <Pressable key={p.id} onPress={onOpen ? () => onOpen(p) : undefined} style={[styles.playerRow, i > 0 ? styles.rowLine : null]}>
                <Photo a={a} p={p} size={34} />
                <View style={styles.flex}>
                  <Ink style={styles.playerName} lines={1}>
                    {p.name}
                  </Ink>
                  {p.role ? <Text style={styles.small}>{ROLE_LABEL[p.role]}</Text> : null}
                </View>
                <Text style={styles.small}>base {money(p.base, a.settings.unit)}</Text>
              </Pressable>
            ))
          : null}
      </View>
    </Panel>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 14 },
  squadBtns: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  flex: { flex: 1, minWidth: 0 },
  hero: { borderRadius: 24, borderWidth: 1, borderColor: 'rgba(245,196,81,0.35)', backgroundColor: AU.bg, padding: 16, gap: 12, overflow: 'hidden' },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  trophy: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  kicker: { color: AU.gold, fontSize: 13, fontWeight: '900', letterSpacing: 2.6 },
  heroName: { fontSize: 20, lineHeight: 24, fontWeight: '900', marginTop: 2 },
  trophyIcon: { fontSize: 26 },
  heroSub: { color: AU.soft, fontSize: 14, marginTop: 2 },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, borderRadius: 16, borderWidth: 1, borderColor: AU.line, backgroundColor: 'rgba(255,255,255,0.045)', padding: 12, gap: 4 },
  tileN: { color: AU.ink, fontSize: 28, fontWeight: '900', fontVariant: ['tabular-nums'] },
  tileNote: { color: '#fde68a', fontSize: 12, fontWeight: '600' },
  spent: { borderRadius: 16, borderWidth: 1, borderColor: AU.line, backgroundColor: 'rgba(255,255,255,0.045)', padding: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dearest: { borderRadius: 18, borderWidth: 1, borderColor: AU.line, padding: 14, gap: 10, overflow: 'hidden' },
  dearRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  photoRing: { borderRadius: 34, borderWidth: 2, borderColor: AU.gold, padding: 2 },
  dearName: { fontSize: 19, fontWeight: '900' },
  dearAmount: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  times: { color: '#fde68a', fontSize: 13, fontWeight: '800' },
  timesSmall: { color: '#fde68a', fontSize: 11, fontWeight: '700', marginTop: 2 },
  teamLine: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  teamLineText: { color: AU.soft, fontSize: 14, fontWeight: '600', flexShrink: 1 },
  pad: { padding: 14 },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 6 },
  sectionTitle: { color: AU.ink, fontSize: 18, fontWeight: '800' },
  small: { color: AU.dim, fontSize: 13 },
  buyRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.08)' },
  rank: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  rankSoft: { backgroundColor: 'rgba(255,255,255,0.15)' },
  rankText: { color: AU.soft, fontSize: 13, fontWeight: '800' },
  rowName: { fontSize: 15, fontWeight: '700' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  right: { alignItems: 'flex-end' },
  price: { color: AU.ink, fontSize: 15, fontWeight: '800' },
  stripe: { position: 'absolute', left: 0, right: 0, top: 0, height: 4, zIndex: 1 },
  squadGlow: { position: 'absolute', left: 0, right: 0, top: 0, height: 120 },
  squadHead: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4 },
  squadName: { fontSize: 18, fontWeight: '900' },
  count: { color: AU.ink, fontSize: 22, fontWeight: '900', fontVariant: ['tabular-nums'] },
  countMax: { color: 'rgba(255,255,255,0.6)', fontSize: 14, fontWeight: '700' },
  countLabel: { color: AU.dim, fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
  moneyRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  moneyN: { color: AU.ink, fontSize: 15, fontWeight: '800' },
  bar: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.1)', overflow: 'hidden', marginTop: 6 },
  barFill: { height: 6, borderRadius: 3 },
  squadList: { marginTop: 8 },
  playerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  num: { width: 18, textAlign: 'right', color: 'rgba(255,255,255,0.45)', fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  playerName: { fontSize: 14.5, fontWeight: '700' },
  badges: { flexDirection: 'row', gap: 6, marginTop: 3 },
  badge: { color: AU.soft, fontSize: 11, fontWeight: '700', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1, overflow: 'hidden' },
  badgeGold: { color: '#fde68a', borderColor: 'rgba(252,211,77,0.5)', backgroundColor: 'rgba(252,211,77,0.1)' },
  more: { minHeight: 44, justifyContent: 'center' },
  moreText: { color: AU.soft, fontSize: 13, fontWeight: '600', textDecorationLine: 'underline' },
  shareBtn: { marginTop: 10, minHeight: 44, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)', backgroundColor: 'rgba(255,255,255,0.05)', alignItems: 'center', justifyContent: 'center' },
  shareText: { color: AU.ink, fontSize: 14, fontWeight: '700' },
});
