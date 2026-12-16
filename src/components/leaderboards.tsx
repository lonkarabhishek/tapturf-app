import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Avatar, openPlayer } from '@/components/player-stats-sheet';
import { ThemedText } from '@/components/themed-text';
import { useProfilePhoto } from '@/components/tournament-parts';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { tagForName, type Squads } from '@/lib/squadLinks';
import type { Board, BoardRow } from '@/lib/tournamentBoards';
import { AWARDS_DEFAULT, awardName, END_AWARDS, type AwardLeaders, type EndAward } from '@/shared/tournament/awards';
import type { Tournament } from '@/shared/tournament/types';

/**
 * Leaderboards on a tournament's page (the site owner, 16 Dec 2026: "when a tournament is Running ... show Awards
 * leaderboards. And also show other stats leaderboard as well"). One list at a time, picked from a row of chips, so
 * the page stays short; the leader leads in bold. Every name opens the player: their profile when they are on TapTurf
 * (tagged in a scorecard or linked through the tournament's auction), else what the tournament says about them.
 */

type Row = { key: string; name: string; team: string; tag: string | null; value: string; sub: string | null; lines: string[] };

function Person({ r, rank }: { r: Row; rank: number }) {
  const theme = useTheme();
  const photo = useProfilePhoto(r.tag);
  const lead = rank === 1;
  return (
    <Pressable
      onPress={() => openPlayer({ tag: r.tag, name: r.name, team: r.team, lines: r.lines })}
      accessibilityRole="button"
      accessibilityLabel={`${rank}. ${r.name}, ${r.team}, ${r.value}${r.sub ? `, ${r.sub}` : ''}. Open the player`}
      style={({ pressed }) => [styles.row, lead && { backgroundColor: theme.backgroundElement }, pressed && styles.pressed]}>
      <ThemedText style={[styles.rank, { color: lead ? theme.primary : theme.textSecondary }]}>{rank}</ThemedText>
      <Avatar name={r.name} photo={photo} size={lead ? 40 : 32} />
      <View style={styles.flex}>
        <ThemedText type="smallBold" numberOfLines={1} style={r.tag ? { color: theme.primary } : null}>
          {`${r.name}${r.tag ? ' ›' : ''}`}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={r.value ? 1 : 2}>
          {[r.team, r.sub].filter(Boolean).join(' · ')}
        </ThemedText>
      </View>
      {r.value ? <ThemedText style={[styles.value, lead && { color: theme.primary }]}>{r.value}</ThemedText> : null}
    </Pressable>
  );
}

function Picker({ items, value, onChange }: { items: { id: string; title: string }[]; value: string; onChange: (id: string) => void }) {
  const theme = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} accessibilityRole="tablist">
      {items.map((it) => {
        const on = it.id === value;
        return (
          <Pressable
            key={it.id}
            onPress={() => {
              haptic.select();
              onChange(it.id);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={[styles.chip, { backgroundColor: on ? theme.primary : theme.backgroundElement, borderColor: on ? theme.primary : theme.border }]}>
            <ThemedText style={[styles.chipText, { color: on ? '#F6F1E7' : theme.text }]}>{it.title}</ThemedText>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function List({ rows }: { rows: Row[] }) {
  const theme = useTheme();
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, 3);
  return (
    <View style={[styles.card, { borderColor: theme.border, backgroundColor: theme.background }]}>
      {shown.map((r, i) => (
        <Person key={r.key} r={r} rank={i + 1} />
      ))}
      {rows.length > 3 ? (
        <Pressable onPress={() => setAll((v) => !v)} accessibilityRole="button" style={({ pressed }) => [styles.more, pressed && styles.pressed]}>
          <ThemedText type="small" style={{ color: theme.primary, fontWeight: '700' }}>
            {all ? 'Show top 3' : `Show top ${rows.length}`}
          </ThemedText>
        </Pressable>
      ) : null}
    </View>
  );
}

/** The race for each award the tournament gives, from GET /api/tournament/<code>/awards (the same count as the awards). */
export function AwardRaces({ t, leaders, squads }: { t: Tournament; leaders: AwardLeaders; squads: Squads | null }) {
  const has = (t.settings.awards?.has ?? AWARDS_DEFAULT).filter((k): k is EndAward => (END_AWARDS as readonly string[]).includes(k));
  const races = has
    .map((k) => ({
      id: k,
      title: awardName(t.settings.awards, k, t.settings.format),
      rows: (leaders.ranks[k] ?? (leaders[k] ? [leaders[k]!] : [])).slice(0, 5).map(
        (l, i): Row => ({
          key: `${k}:${i}:${l.name}`,
          name: l.name,
          team: l.team,
          tag: tagForName(squads, l.name),
          value: '',
          sub: l.text || null,
          lines: l.text ? [`${awardName(t.settings.awards, k, t.settings.format)} race: ${l.text}`] : [],
        }),
      ),
    }))
    .filter((r) => r.rows.length);
  const [pick, setPick] = useState<string | null>(null);
  if (!races.length) return null;
  const on = races.find((r) => r.id === pick) ?? races[0];
  return (
    <View style={styles.block}>
      <View style={styles.head}>
        <ThemedText style={styles.h}>Award race</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">{`After ${leaders.matches} ${leaders.matches === 1 ? 'match' : 'matches'}`}</ThemedText>
      </View>
      <Picker items={races} value={on.id} onChange={setPick} />
      <List rows={on.rows} />
    </View>
  );
}

/** Most runs, wickets, sixes and the rest (src/lib/tournamentBoards.ts). null boards: still reading. */
export function StatBoards({ boards, first }: { boards: Board[] | null; first?: string }) {
  const theme = useTheme();
  const [pick, setPick] = useState<string | null>(first ?? null);
  if (boards === null)
    return (
      <ThemedText type="small" themeColor="textSecondary">
        Adding up the scorecards...
      </ThemedText>
    );
  if (!boards.length)
    return (
      <ThemedText type="small" themeColor="textSecondary">
        Leaderboards start once a match is scored live on TapTurf.
      </ThemedText>
    );
  const on = boards.find((b) => b.id === pick) ?? boards[0];
  return (
    <View style={styles.block}>
      <View style={styles.head}>
        <ThemedText style={styles.h}>Leaderboards</ThemedText>
        <ThemedText type="small" style={{ color: theme.textSecondary }}>
          From the live scorecards
        </ThemedText>
      </View>
      <Picker items={boards} value={on.id} onChange={setPick} />
      <List rows={on.rows.map((r: BoardRow) => ({ ...r }))} />
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.two },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: Spacing.two },
  h: { fontSize: 18, lineHeight: 24, fontWeight: '800' },
  chips: { gap: 8, paddingVertical: 2 },
  chip: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 14, minHeight: 36, justifyContent: 'center' },
  chipText: { fontSize: 14, fontWeight: '700' },
  card: { borderWidth: 1, borderRadius: Radius.card, padding: 6, gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: 8, paddingHorizontal: 8, borderRadius: 14, minHeight: 52 },
  rank: { width: 18, textAlign: 'center', fontSize: 15, fontWeight: '900' },
  flex: { flex: 1 },
  value: { fontSize: 20, fontWeight: '900', fontVariant: ['tabular-nums'] },
  more: { alignItems: 'center', justifyContent: 'center', minHeight: 44 },
  pressed: { opacity: 0.7 },
});
