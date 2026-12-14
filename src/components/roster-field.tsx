import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { TextField } from '@/components/inputs';
import { OwnerTagField } from '@/components/owner-tag-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { PlayerHit } from '@/lib/gameEdit';

/**
 * A team's players for a scoring setup, one at a time (the site owner, 14 Dec 2026: "Instead of one line per
 * player, give a nice add player ability with tagging ability here? For any scoring"). Type a name and Add, or tag
 * a TapTurf player (signed in; only people who let others find them show up). Rows are in batting order: move one
 * up or down, or take it off. A tagged player comes in under their profile name and the match shows on their profile.
 */

export type RosterPlayer = { name: string; tag?: { u: string } };

export function RosterField({ label, players, onChange, max, signedIn, taken }: { label: string; players: RosterPlayer[]; onChange: (p: RosterPlayer[]) => void; max: number; signedIn: boolean; taken: string[] }) {
  const theme = useTheme();
  const [name, setName] = useState('');
  const full = players.length >= max;
  const add = () => {
    const n = name.replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!n || full) return;
    onChange([...players, { name: n }]);
    setName('');
  };
  const move = (i: number, by: -1 | 1) => {
    const j = i + by;
    if (j < 0 || j >= players.length) return;
    const next = [...players];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  return (
    <View style={[styles.box, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      <View style={styles.head}>
        <ThemedText type="smallBold" style={styles.flex}>
          {label}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">{`${players.length} of ${max}`}</ThemedText>
      </View>
      {players.length ? (
        players.map((p, i) => (
          <View key={`${p.tag?.u ?? p.name}-${i}`} style={[styles.row, { borderColor: theme.border }]}>
            <ThemedText style={styles.num}>{i + 1}</ThemedText>
            <View style={styles.flex}>
              <ThemedText type="smallBold" numberOfLines={1}>
                {p.name}
              </ThemedText>
              {p.tag ? (
                <ThemedText type="small" style={{ color: theme.primary }}>
                  {`@${p.tag.u}`}
                </ThemedText>
              ) : null}
            </View>
            <Pressable onPress={() => move(i, -1)} disabled={i === 0} accessibilityRole="button" accessibilityLabel={`Move ${p.name} up`} hitSlop={6} style={[styles.icon, i === 0 && styles.off]}>
              <ThemedText style={styles.iconText}>↑</ThemedText>
            </Pressable>
            <Pressable
              onPress={() => move(i, 1)}
              disabled={i === players.length - 1}
              accessibilityRole="button"
              accessibilityLabel={`Move ${p.name} down`}
              hitSlop={6}
              style={[styles.icon, i === players.length - 1 && styles.off]}>
              <ThemedText style={styles.iconText}>↓</ThemedText>
            </Pressable>
            <Pressable onPress={() => onChange(players.filter((_, j) => j !== i))} accessibilityRole="button" accessibilityLabel={`Take ${p.name} off`} hitSlop={6} style={styles.icon}>
              <ThemedText style={[styles.iconText, { color: theme.danger }]}>×</ThemedText>
            </Pressable>
          </View>
        ))
      ) : (
        <ThemedText type="small" themeColor="textSecondary">
          Optional. Add them now in batting order, or as they come in during the match.
        </ThemedText>
      )}
      {full ? (
        <ThemedText type="small" themeColor="textSecondary">{`That's all ${max}. Raise "Players a side" to add more.`}</ThemedText>
      ) : (
        <>
          <View style={styles.addRow}>
            <View style={styles.flex}>
              <TextField label="Add a player" value={name} onChangeText={setName} placeholder="Name" autoCapitalize="words" onSubmitEditing={add} returnKeyType="done" />
            </View>
            <View style={styles.addBtn}>
              <Button label="Add" onPress={add} disabled={!name.trim()} />
            </View>
          </View>
          <OwnerTagField
            tag={null}
            signedIn={signedIn}
            taken={taken}
            label="Or tag a TapTurf player"
            hint="They come in under their profile name, and the match shows on their profile."
            tagged="tagged"
            onPick={(h: PlayerHit) => onChange([...players, { name: h.name.trim().slice(0, 40) || h.u, tag: { u: h.u } }])}
            onClear={() => {}}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, padding: Spacing.three, gap: Spacing.two },
  head: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  num: { width: 22, fontWeight: '800', textAlign: 'center' },
  icon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  iconText: { fontSize: 18, fontWeight: '700' },
  off: { opacity: 0.25 },
  addRow: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.two },
  addBtn: { width: 90 },
});
