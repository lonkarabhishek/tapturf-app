import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/app-text';

import { Card } from '@/components/card';
import { openPlayer } from '@/components/player-stats-sheet';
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

/** A table row: a name, then numbers on the right. `onName`: the name is a button (it opens the player). `linked`: they have a TapTurf profile. */
export function Row({ cells, bold, dim, onName, linked }: { cells: string[]; bold?: boolean; dim?: boolean; onName?: () => void; linked?: boolean }) {
  const theme = useTheme();
  return (
    <View style={styles.tr}>
      {cells.map((c, i) =>
        i === 0 && onName ? (
          <Pressable key={i} onPress={onName} accessibilityRole="button" accessibilityLabel={`${c}. Open the player`} hitSlop={8} style={({ pressed }) => [styles.tdName, pressed && styles.pressed]}>
            <ThemedText type={bold ? 'smallBold' : 'small'} style={[styles.tagged, { color: linked ? theme.primary : theme.text }]} numberOfLines={1}>
              {c}
              {linked ? ' ›' : ''}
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

/** What one innings says about a player, in plain words: "Batting: 23 (9), 2 fours, 1 six. c Amit b Rushab". */
export function inningsLines(inn: InningsView, id: string): string[] {
  const out: string[] = [];
  const b = inn.batters.find((x) => x.id === id);
  if (b) out.push(`Batting: ${b.runs} (${b.balls})${b.fours ? `, ${b.fours} four${b.fours === 1 ? '' : 's'}` : ''}${b.sixes ? `, ${b.sixes} six${b.sixes === 1 ? '' : 'es'}` : ''}${b.howOut ? `. ${b.howOut}` : ''}`);
  const w = inn.bowlers.find((x) => x.id === id);
  if (w) out.push(`Bowling: ${w.overs} overs, ${w.maidens} maiden${w.maidens === 1 ? '' : 's'}, ${w.runs} runs, ${w.wickets} wicket${w.wickets === 1 ? '' : 's'}`);
  return out;
}

export type PlayerTap = (p: { id: string; name: string; tag?: string | null; side: 'bat' | 'bowl' }) => void;

/**
 * One innings' batting and bowling cards. Every name is a button (the site owner, 16 Dec 2026): `onPlayer` decides
 * what it opens; without one, a linked player opens their profile and anyone else what this innings says about them.
 */
export function InningsCard({ inn, onPlayer, plain }: { inn: InningsView; onPlayer?: PlayerTap; /** No card around it (inside a switch). */ plain?: boolean }) {
  const tap: PlayerTap = onPlayer ?? ((p) => openPlayer({ tag: p.tag, name: p.name, lines: inningsLines(inn, p.id) }));
  const body = (
    <>
      <ThemedText type="smallBold">{inn.summary}</ThemedText>
      <Row cells={['Batter', 'R', 'B', '4s', '6s']} dim />
      {inn.batters.map((b) => (
        <View key={b.id}>
          <Row
            cells={[`${b.name}${b.status === 'batting' && b.onStrike ? '*' : ''}`, String(b.runs), String(b.balls), String(b.fours), String(b.sixes)]}
            bold={b.status === 'batting'}
            linked={!!b.tag?.u}
            onName={() => tap({ id: b.id, name: b.name, tag: b.tag?.u, side: 'bat' })}
          />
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
        <Row key={b.id} cells={[b.name, b.overs, String(b.maidens), String(b.runs), String(b.wickets)]} linked={!!b.tag?.u} onName={() => tap({ id: b.id, name: b.name, tag: b.tag?.u, side: 'bowl' })} />
      ))}
    </>
  );
  return plain ? <View style={styles.plain}>{body}</View> : <Card>{body}</Card>;
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.6 },
  plain: { gap: 4 },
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
