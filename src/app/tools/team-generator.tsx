import * as Clipboard from 'expo-clipboard';
import { markStep } from '@/lib/started';
import { useMemo, useState, useEffect } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Segmented, TextField } from '@/components/inputs';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { splitTeams, type SplitMode } from '@/shared/tools/teams';
import { logToolUse } from '@/lib/toolUse';
import { haptic } from '@/lib/haptics';

type Player = { name: string; rating: number };

const MAX_PLAYERS = 40;

/** Names in, fair teams out (the website's TeamGenerator, same split logic). */
export default function TeamGeneratorScreen() {
  useEffect(() => markStep('tool'), []);
  const theme = useTheme();
  const [text, setText] = useState('');
  const [count, setCount] = useState<'2' | '3' | '4'>('2');
  const [mode, setMode] = useState<SplitMode>('random');
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [teams, setTeams] = useState<Player[][] | null>(null);
  const [copied, setCopied] = useState(false);

  const names = useMemo(() => {
    const seen = new Set<string>();
    return text
      .split(/\r?\n|,/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0)
      .filter((s) => {
        const k = s.toLowerCase();
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .slice(0, MAX_PLAYERS);
  }, [text]);

  const n = Number(count);
  const canGo = names.length >= n;

  const generate = () => {
    if (!canGo) return;
    setTeams(
      splitTeams(
        names.map((name) => ({ name, rating: ratings[name] ?? 3 })),
        n,
        mode,
      ),
    );
    haptic.bump();
    setCopied(false);
    logToolUse('team_generator', 'finished');
  };

  const body = teams ? teams.map((t, i) => `Team ${i + 1}: ${t.map((p) => p.name).join(', ')}`).join('\n') : '';
  const copy = async () => {
    await Clipboard.setStringAsync(body);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Screen>
      <TextField
        label="Player names, one per line"
        value={text}
        onChangeText={setText}
        multiline
        placeholder={'Abhishek\nRohan\nOmkar\nShreyas'}
        hint={`${names.length} ${names.length === 1 ? 'player' : 'players'}${names.length >= MAX_PLAYERS ? ` (most ${MAX_PLAYERS})` : ''}. Commas work too.`}
        autoCapitalize="words"
      />
      <ThemedText type="smallBold">Teams</ThemedText>
      <Segmented
        options={[
          { value: '2', label: '2' },
          { value: '3', label: '3' },
          { value: '4', label: '4' },
        ]}
        value={count}
        onChange={setCount}
      />
      <ThemedText type="smallBold">How to split</ThemedText>
      <Segmented
        options={[
          { value: 'random', label: 'Random' },
          { value: 'balanced', label: 'Balanced' },
        ]}
        value={mode}
        onChange={setMode}
      />

      {mode === 'balanced' && names.length ? (
        <Card>
          <ThemedText type="small" themeColor="textSecondary">
            Rate each player 1 to 5. Strong players are spread across the teams.
          </ThemedText>
          {names.map((name) => (
            <View key={name} style={styles.rateRow}>
              <ThemedText type="small" style={styles.flex} numberOfLines={1}>
                {name}
              </ThemedText>
              {[1, 2, 3, 4, 5].map((r) => {
                const on = (ratings[name] ?? 3) === r;
                return (
                  <Pressable
                    key={r}
                    onPress={() => setRatings((x) => ({ ...x, [name]: r }))}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={`${name} rating ${r}`}
                    style={[styles.rate, { backgroundColor: on ? theme.primary : theme.backgroundSelected }]}>
                    <ThemedText type="smallBold" style={{ color: on ? '#fff' : theme.text }}>
                      {r}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </Card>
      ) : null}

      <View style={styles.row}>
        <Button label={teams ? 'Shuffle again' : 'Make teams'} onPress={generate} disabled={!canGo} />
      </View>
      {!canGo && names.length ? (
        <ThemedText type="small" themeColor="textSecondary">
          Add at least {n} players for {n} teams.
        </ThemedText>
      ) : null}

      {teams
        ? teams.map((t, i) => (
            <Card key={i}>
              <ThemedText type="smallBold" style={{ color: theme.link }}>
                Team {i + 1} · {t.length}
              </ThemedText>
              <ThemedText type="small">{t.map((p) => p.name).join(', ')}</ThemedText>
            </Card>
          ))
        : null}
      {teams ? (
        <View style={styles.row}>
          <Button label={copied ? 'Copied' : 'Copy'} variant="secondary" onPress={copy} />
          <Button label="Share" variant="secondary" onPress={() => Share.share({ message: body }).catch(() => {})} />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.two },
  rateRow: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  rate: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
});
