import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { AppState, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Photo, teamOf } from '@/components/auction';
import { TeamMark } from '@/components/auction-arena';
import { MEDAL_BY_ID, MedalCoin } from '@/components/medal';
import { ThemedText } from '@/components/themed-text';
import { openPlayerStats } from '@/components/player-stats-sheet';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { readAuctionTags } from '@/lib/auctionApi';
import { money } from '@/shared/auction/rules';
import type { AuctionHost } from '@/shared/auction/host';
import type { OwnerTags, PlayerTag, PlayerTags } from '@/shared/auction/tags';
import { ROLE_LABEL, type Auction, type Player } from '@/shared/auction/types';

/**
 * A player's card, as the website's (components/auction/PlayerCard.tsx):
 * the photo large, role and set, where they stand in the auction, the note
 * and numbers the organiser or the player gave, and, for a player tagged
 * with a public TapTurf profile, their best medal and a link to the profile.
 */

const TAGS_EVERY_MS = 5 * 60_000;

/** The auction's player tags (GET /api/auction/<code>/tags), read once and every 5 minutes while the app is in front. */
/** Everything the tags read answers: players' profiles, owners' profiles, teams whose owner plays, and the organiser (undefined: not asked yet or could not be). */
export type AuctionTagsAll = { players: PlayerTags; owners: OwnerTags; plays: number[]; host: AuctionHost | null | undefined };
const NO_TAGS: AuctionTagsAll = { players: {}, owners: {}, plays: [], host: undefined };

export function useAuctionTags(code: string, players: number): PlayerTags {
  return useAuctionTagsAll(code, players).players;
}

export function useAuctionTagsAll(code: string, players: number): AuctionTagsAll {
  const [tags, setTags] = useState<AuctionTagsAll>(NO_TAGS);
  useEffect(() => {
    if (!code) return;
    let off = false;
    const load = () => {
      if (AppState.currentState !== 'active') return;
      void readAuctionTags(code).then((t) => {
        if (!off && t) setTags((was) => ({ ...t, host: t.host === undefined ? was.host : t.host }));
      });
    };
    const first = setTimeout(load, 300);
    const again = setInterval(load, TAGS_EVERY_MS);
    return () => {
      off = true;
      clearTimeout(first);
      clearInterval(again);
    };
  }, [code, players]);
  return tags;
}

function standing(a: Auction, p: Player): { line: string; tone: 'gold' | 'team' | 'plain' } {
  const unit = a.settings.unit;
  const team = teamOf(a, p.team);
  if (a.lot?.player === p.id) return { line: a.lot.bid !== null ? `On the block now · highest bid ${money(a.lot.bid, unit)}` : `On the block now · base price ${money(p.base, unit)}`, tone: 'gold' };
  if (p.status === 'sold' && team) {
    if (p.retained) return { line: `Pre-selected for ${team.name}${(p.price ?? 0) > 0 ? ` · ${money(p.price ?? 0, unit)}` : ''}`, tone: 'team' };
    return { line: `Sold to ${team.name} for ${money(p.price ?? 0, unit)}`, tone: 'team' };
  }
  if (p.status === 'unsold') return { line: `Unsold · base price ${money(p.base, unit)}`, tone: 'plain' };
  return { line: `${a.status === 'done' ? 'Did not come up' : 'Still to come'} · base price ${money(p.base, unit)}`, tone: 'plain' };
}

export function PlayerCard({ a, p, tag, onClose }: { a: Auction; p: Player | null; tag: PlayerTag | null; onClose: () => void }) {
  const theme = useTheme();
  if (!p) return null;
  const where = standing(a, p);
  const team = teamOf(a, p.team);
  const medal = tag?.medal ? MEDAL_BY_ID.get(tag.medal) : null;
  const s = p.stats;
  const numbers = (
    [
      ['Matches', s.matches],
      ['Runs', s.runs],
      ['Wickets', s.wickets],
    ] as [string, number | undefined][]
  ).filter((n): n is [string, number] => n[1] !== undefined);
  const standColors: [string, string] = where.tone === 'gold' ? ['#CDBEEB', '#B5A2DC'] : where.tone === 'team' ? [team?.color ?? '#4E7A5E', '#16211A'] : [theme.backgroundSelected, theme.backgroundSelected];
  const standText = where.tone === 'gold' ? '#1F2B23' : where.tone === 'team' ? '#fff' : theme.text;

  return (
    <Modal transparent animationType="slide" visible onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { backgroundColor: theme.background }]}>
        <View style={[styles.grab, { backgroundColor: theme.border }]} />
        <ScrollView contentContainerStyle={styles.content} bounces={false}>
          <View style={styles.top}>
            <View>
              <View style={[styles.photoRing, { borderColor: theme.primary }]}>
                <Photo a={a} p={p} size={112} radius={28} />
              </View>
              {medal ? (
                <View style={[styles.medalPin, { backgroundColor: theme.background }]}>
                  <MedalCoin id={medal.id} size={38} />
                </View>
              ) : null}
            </View>
            <View style={styles.flex}>
              <ThemedText style={styles.name}>{p.name}</ThemedText>
              <View style={styles.chips}>
                {p.role ? (
                  <View style={[styles.chip, { backgroundColor: theme.primary }]}>
                    <ThemedText style={[styles.chipText, { color: '#fff' }]}>{ROLE_LABEL[p.role]}</ThemedText>
                  </View>
                ) : null}
                {p.set ? (
                  <View style={[styles.chip, { backgroundColor: theme.backgroundSelected }]}>
                    <ThemedText style={[styles.chipText, { color: theme.text }]}>{p.set}</ThemedText>
                  </View>
                ) : null}
              </View>
            </View>
          </View>

          <LinearGradient colors={standColors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.stand, styles.standRow]}>
            {team && where.tone === 'team' ? <TeamMark code={a.code} team={team} size={28} /> : null}
            <ThemedText style={[styles.standText, styles.flex, { color: standText }]}>{where.line}</ThemedText>
          </LinearGradient>

          {s.note ? <ThemedText style={styles.note}>{`“${s.note}”`}</ThemedText> : null}

          {numbers.length ? (
            <View style={styles.numbers}>
              {numbers.map(([label, n]) => (
                <View key={label} style={[styles.num, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
                  <ThemedText style={styles.numValue}>{String(n)}</ThemedText>
                  <ThemedText style={[styles.numLabel, { color: theme.textSecondary }]}>{label.toUpperCase()}</ThemedText>
                </View>
              ))}
            </View>
          ) : null}

          {!s.note && !numbers.length && !p.role ? (
            <ThemedText type="small" themeColor="textSecondary">
              No details were added for this player.
            </ThemedText>
          ) : null}

          {tag ? (
            <Pressable
              onPress={() => {
                // The player's stats in a sheet over the auction (TapTurf's apart from their CricHeroes numbers); it links on to the profile.
                onClose();
                // After the card's own sheet has gone: iOS drops a second modal presented while the first animates out.
                setTimeout(() => openPlayerStats(tag.u), 400);
              }}
              accessibilityRole="link"
              style={({ pressed }) => [styles.profile, { borderColor: theme.border, backgroundColor: theme.backgroundElement }, pressed && { opacity: 0.8 }]}>
              {medal ? (
                <MedalCoin id={medal.id} size={44} />
              ) : (
                <View style={[styles.at, { backgroundColor: theme.backgroundSelected }]}>
                  <ThemedText style={styles.atText}>@</ThemedText>
                </View>
              )}
              <View style={styles.flex}>
                <ThemedText type="smallBold" numberOfLines={1}>
                  {medal ? medal.name : `@${tag.u}`}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                  {medal ? `${tag.medals} ${tag.medals === 1 ? 'medal' : 'medals'} on TapTurf · @${tag.u}` : 'On TapTurf'}
                </ThemedText>
              </View>
              <ThemedText type="smallBold" style={{ color: theme.link }}>
                Profile ›
              </ThemedText>
            </Pressable>
          ) : null}

          <Pressable onPress={onClose} accessibilityRole="button" style={({ pressed }) => [styles.close, { backgroundColor: theme.backgroundSelected }, pressed && { opacity: 0.8 }]}>
            <ThemedText style={styles.closeText}>Close</ThemedText>
          </Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: '88%' },
  grab: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginTop: 10 },
  content: { padding: Spacing.four, paddingBottom: Spacing.five, gap: Spacing.three },
  top: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  photoRing: { borderWidth: 2, borderRadius: 32, padding: 2 },
  medalPin: { position: 'absolute', right: -8, bottom: -8, borderRadius: 24, padding: 3 },
  name: { fontSize: 26, lineHeight: 31, fontWeight: 800 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: Spacing.two },
  chip: { borderRadius: Radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  chipText: { fontSize: 12, lineHeight: 16, fontWeight: 700 },
  stand: { borderRadius: 18, paddingHorizontal: 14, paddingVertical: 12 },
  standRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  standText: { fontSize: 15, lineHeight: 21, fontWeight: 700 },
  note: { fontSize: 16, lineHeight: 23, fontStyle: 'italic' },
  numbers: { flexDirection: 'row', gap: Spacing.two },
  num: { flex: 1, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, paddingVertical: 12, alignItems: 'center' },
  numValue: { fontSize: 24, lineHeight: 30, fontWeight: 800 },
  numLabel: { fontSize: 11, lineHeight: 14, fontWeight: 800, letterSpacing: 1 },
  profile: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 12 },
  at: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  atText: { fontSize: 18, lineHeight: 22, fontWeight: 800 },
  close: { borderRadius: Radius.pill, paddingVertical: 14, alignItems: 'center' },
  closeText: { fontSize: 16, lineHeight: 20, fontWeight: 700 },
});
