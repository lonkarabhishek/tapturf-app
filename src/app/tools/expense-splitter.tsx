import * as Clipboard from 'expo-clipboard';
import { markStep } from '@/lib/started';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Stepper, TextField } from '@/components/inputs';
import { ResumedNote, resumedText } from '@/components/resumed-note';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { readKey, writeKey } from '@/lib/store';
import { DRAFT_KEY, EXPENSE_COPY as C, extraLine, freshSplit, headline, LIMITS, nameOf, paidLines, readDraft, settle, splitLink, summaryText, transferLines, withPlayers, type Split } from '@/shared/tools/expenses';

/** Who played and what was paid in, who pays whom out (the website's ExpenseSplitter, same maths). */
export default function ExpenseSplitterScreen() {
  useEffect(() => markStep('tool'), []);
  const theme = useTheme();
  const [split, setSplit] = useState<Split | null>(null);
  const [copied, setCopied] = useState(false);
  /** Set when the screen opened on a split kept from last time; gone after the first change. */
  const [resumed, setResumed] = useState<string | null>(null);

  useEffect(() => {
    readKey(DRAFT_KEY).then((raw) => {
      const kept = readDraft(raw);
      setSplit(kept ?? freshSplit());
      const used = kept && (kept.title.trim() || kept.players.some((p) => p.trim()) || kept.expenses.some((e) => e.amount > 0));
      if (used) setResumed(resumedText(kept.title.trim() || null, null, C.reset));
    });
  }, []);

  const settled = useMemo(() => (split ? settle(split) : null), [split]);

  if (!split) return <Screen>{null}</Screen>;

  const save = (next: Split) => {
    setSplit(next);
    setResumed(null);
    setCopied(false);
    writeKey(DRAFT_KEY, JSON.stringify(next));
  };
  const setPlayer = (i: number, name: string) => save({ ...split, players: split.players.map((p, j) => (j === i ? name.slice(0, LIMITS.name) : p)) });
  const setExpense = (i: number, patch: Partial<Split['expenses'][number]>) => save({ ...split, expenses: split.expenses.map((e, j) => (j === i ? { ...e, ...patch } : e)) });
  const addExpense = (what = '') => save({ ...split, expenses: [...split.expenses, { what, amount: 0, by: 0 }] });
  const removeExpense = (i: number) => save({ ...split, expenses: split.expenses.filter((_, j) => j !== i) });
  const reset = () =>
    Alert.alert(C.reset, 'Clear the names and amounts on this phone?', [
      { text: 'Keep it', style: 'cancel' },
      { text: C.reset, style: 'destructive', onPress: () => save(freshSplit()) },
    ]);

  const text = settled ? summaryText(split, settled, splitLink(split)) : '';
  const copy = async () => {
    await Clipboard.setStringAsync(text);
    setCopied(true);
  };

  return (
    <Screen>
      {resumed ? <ResumedNote text={resumed} /> : null}
      <ThemedText type="small" themeColor="textSecondary">
        {C.lead}
      </ThemedText>
      <TextField label={C.matchName} value={split.title} onChangeText={(v) => save({ ...split, title: v.slice(0, LIMITS.title) })} placeholder={C.matchHint} />

      <Card>
        <Stepper label={C.players} value={split.players.length} min={2} max={LIMITS.players} onChange={(v) => save(withPlayers(split, v ?? 2))} />
        <View style={styles.players}>
          {split.players.map((p, i) => (
            <View key={i} style={styles.playerCell}>
              <TextField label={`Player ${i + 1}`} value={p} onChangeText={(v) => setPlayer(i, v)} placeholder={`Player ${i + 1}`} autoCapitalize="words" />
            </View>
          ))}
        </View>
      </Card>

      <ThemedText type="smallBold">{C.expenses}</ThemedText>
      {split.expenses.map((e, i) => (
        <Card key={i}>
          <View style={styles.row}>
            <View style={styles.flex}>
              <TextField label={C.what} value={e.what} onChangeText={(v) => setExpense(i, { what: v.slice(0, LIMITS.what) })} placeholder={C.whatHint} />
            </View>
            <View style={styles.amount}>
              <TextField
                label={`${C.amount} (₹)`}
                value={e.amount ? String(e.amount) : ''}
                onChangeText={(v) => {
                  // Whole rupees: a pasted "250.50" keeps 250 (never 25050); commas and spaces are dropped.
                  const n = Number(
                    v
                      .split('.')[0]
                      .replace(/[^0-9]/g, '')
                      .slice(0, 6),
                  );
                  setExpense(i, { amount: Math.min(LIMITS.amount, n || 0) });
                }}
                keyboardType="number-pad"
                placeholder="0"
              />
            </View>
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            {C.paidBy}
          </ThemedText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {split.players.map((_, p) => {
              const on = e.by === p;
              return (
                <Pressable
                  key={p}
                  onPress={() => setExpense(i, { by: p })}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  style={[styles.chip, { backgroundColor: on ? theme.primary : theme.backgroundSelected }]}>
                  <ThemedText type="small" style={{ color: on ? '#fff' : theme.text }}>
                    {nameOf(split, p)}
                  </ThemedText>
                </Pressable>
              );
            })}
          </ScrollView>
          {split.expenses.length > 1 ? (
            <Pressable onPress={() => removeExpense(i)} accessibilityRole="button">
              <ThemedText type="small" style={{ color: theme.danger }}>
                {C.remove}
              </ThemedText>
            </Pressable>
          ) : null}
        </Card>
      ))}
      {split.expenses.length < LIMITS.expenses ? (
        <View style={styles.chips}>
          {C.quick.map((q) => (
            <Pressable key={q} onPress={() => addExpense(q)} accessibilityRole="button" style={[styles.chip, { backgroundColor: theme.backgroundSelected }]}>
              <ThemedText type="small">+ {q}</ThemedText>
            </Pressable>
          ))}
          <Pressable onPress={() => addExpense()} accessibilityRole="button" style={[styles.chip, { backgroundColor: theme.backgroundSelected }]}>
            <ThemedText type="small">+ {C.addExpense}</ThemedText>
          </Pressable>
        </View>
      ) : null}

      <Card>
        <ThemedText type="smallBold">{C.result}</ThemedText>
        {settled ? (
          <>
            <ThemedText style={styles.headline}>{headline(split, settled)}</ThemedText>
            {extraLine(split, settled) ? <ThemedText type="small">{extraLine(split, settled)}</ThemedText> : null}
            <ThemedText type="smallBold" style={styles.gap}>
              {C.paid}
            </ThemedText>
            {paidLines(split, settled).map((l) => (
              <ThemedText key={l} type="small">
                {l}
              </ThemedText>
            ))}
            <ThemedText type="smallBold" style={styles.gap}>
              {C.settle}
            </ThemedText>
            {settled.transfers.length ? (
              transferLines(split, settled).map((l) => (
                <ThemedText key={l} type="small" style={{ color: theme.link }}>
                  {l}
                </ThemedText>
              ))
            ) : (
              <ThemedText type="small">{C.settled}</ThemedText>
            )}
          </>
        ) : (
          <ThemedText type="small" themeColor="textSecondary">
            {C.empty}
          </ThemedText>
        )}
      </Card>
      {settled ? (
        <View style={styles.row}>
          <Button label={C.share} onPress={() => Share.share({ message: text }).catch(() => {})} />
          <Button label={copied ? C.copied : C.copy} variant="secondary" onPress={copy} />
        </View>
      ) : null}
      <View style={styles.row}>
        <Button label={C.reset} variant="secondary" onPress={reset} />
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {C.kept}
      </ThemedText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.two },
  flex: { flex: 1 },
  amount: { width: 120 },
  players: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  playerCell: { width: '48%' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { borderRadius: Radius.pill, paddingHorizontal: 14, paddingVertical: 8 },
  headline: { fontSize: 18, fontWeight: 700 },
  gap: { marginTop: Spacing.two },
});
