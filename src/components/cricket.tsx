import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/app-text';

import { Card } from '@/components/card';
import { openPlayerStats } from '@/components/player-stats-sheet';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { BallChip, InningsView } from '@/shared/cricket/scoring';

const CHIP_COLORS: Record<BallChip['tone'], string | null> = { dot: null, run: null, four: '#2E7D32', six: '#6A1B9A', wicket: '#B33535', extra: '#B26A00' };

/** One ball of an over: ".", "4", "W", "Wd". */
export function Chip({ c }: { c: BallChip }) {
  const theme = useTheme();
  const bg = CHIP_COLORS[c.tone] ?? theme.backgroundSelected;
  const fg = CHIP_COLORS[c.tone] ? '#fff' : theme.text;
  return (
    <View style={[styles.chip, { backgroundColor: bg }]}>
      <Text style={[styles.chipText, { color: fg }]}>{c.chip}</Text>
    </View>
  );
}

export function Chips({ balls }: { balls: BallChip[] }) {
  return (
    <View style={styles.chips}>
      {balls.map((c, i) => (
        <Chip key={i} c={c} />
      ))}
    </View>
  );
}

/** A table row: a name, then numbers on the right. */
export function Row({ cells, bold, dim, tag }: { cells: string[]; bold?: boolean; dim?: boolean; /** A tagged player's username: the name opens their stats. */ tag?: string }) {
  const theme = useTheme();
  return (
    <View style={styles.tr}>
      {cells.map((c, i) =>
        i === 0 && tag ? (
          <Pressable key={i} onPress={() => openPlayerStats(tag)} accessibilityRole="button" accessibilityLabel={`${c}. Open their stats`} hitSlop={6} style={styles.tdName}>
            <ThemedText type={bold ? 'smallBold' : 'small'} style={[styles.tagged, { color: theme.primary }]} numberOfLines={1}>
              {c}
            </ThemedText>
          </Pressable>
        ) : (
          <ThemedText key={i} type={bold ? 'smallBold' : 'small'} themeColor={dim ? 'textSecondary' : undefined} style={i === 0 ? styles.tdName : styles.tdNum} numberOfLines={1}>
            {c}
          </ThemedText>
        ),
      )}
    </View>
  );
}

/** One innings' batting and bowling cards. */
export function InningsCard({ inn }: { inn: InningsView }) {
  return (
    <Card>
      <ThemedText type="smallBold">{inn.summary}</ThemedText>
      <Row cells={['Batter', 'R', 'B', '4s', '6s']} dim />
      {inn.batters.map((b) => (
        <View key={b.id}>
          <Row cells={[`${b.name}${b.status === 'batting' && b.onStrike ? '*' : ''}`, String(b.runs), String(b.balls), String(b.fours), String(b.sixes)]} bold={b.status === 'batting'} tag={b.tag?.u} />
          <ThemedText type="small" themeColor="textSecondary" style={styles.howOut}>
            {b.howOut}
          </ThemedText>
        </View>
      ))}
      <ThemedText type="small" themeColor="textSecondary">
        {inn.extrasText}
      </ThemedText>
      {inn.yetToBat.length ? (
        <ThemedText type="small" themeColor="textSecondary">
          Yet to bat: {inn.yetToBat.map((p) => p.name).join(', ')}
        </ThemedText>
      ) : null}
      <View style={styles.gap} />
      <Row cells={['Bowler', 'O', 'M', 'R', 'W']} dim />
      {inn.bowlers.map((b) => (
        <Row key={b.id} cells={[b.name, b.overs, String(b.maidens), String(b.runs), String(b.wickets)]} tag={b.tag?.u} />
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  tagged: { textDecorationLine: 'underline' },
  tr: { flexDirection: 'row', alignItems: 'center', minHeight: 24, gap: Spacing.two },
  tdName: { flex: 1 },
  tdNum: { minWidth: 34, textAlign: 'right' },
  howOut: { marginTop: -2, marginBottom: 4 },
  gap: { height: Spacing.two },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: Spacing.one },
  chip: { minWidth: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  chipText: { fontSize: 13, fontWeight: 700 },
});
