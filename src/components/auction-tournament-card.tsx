import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { TextField } from '@/components/inputs';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { hostedTournaments } from '@/lib/tournamentHost';
import type { Auction, Op } from '@/shared/auction/types';

/**
 * The auction's tournament, on the desk's Settings tab (the site owner, 15 Dec 2026: "no start a tournament option",
 * "an option of linking an auction to a tournament later"). Start a tournament with these teams (the website's
 * /tournament/new?auction=<code>: the new one is linked to this auction), or link one that exists: one this phone runs,
 * or any tournament by its code. Both are the website's own auction op `link`.
 */
const CODE = /^[a-z0-9]{12}$/;

export function AuctionTournamentCard({ a, code, busy, run }: { a: Auction; code: string; busy: boolean; run: (op: Op) => Promise<boolean> }) {
  const theme = useTheme();
  const [mine, setMine] = useState<{ code: string; name: string }[]>([]);
  const [typed, setTyped] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const linked = a.settings.tournament;
  const linkedName = a.tournament?.name ?? null;

  useEffect(() => {
    let live = true;
    void hostedTournaments().then((l) => live && setMine(l.map((x) => ({ code: x.code, name: x.entry.name }))));
    return () => {
      live = false;
    };
  }, []);

  const link = async (t: string | null) => {
    setNote(null);
    if (await run({ op: 'link', tournament: t })) setNote(t ? 'Linked.' : 'Unlinked.');
  };

  return (
    <Card>
      <ThemedText type="smallBold" accessibilityRole="header">
        Tournament
      </ThemedText>
      {linked ? (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            This auction picks the teams for {linkedName ?? 'a tournament'}. Its squads show on the tournament&apos;s page.
          </ThemedText>
          <View style={styles.row}>
            <View style={styles.flex}>
              <Button label="Open the tournament" variant="secondary" onPress={() => router.push({ pathname: '/tournament/[code]', params: { code: linked } })} />
            </View>
            <View style={styles.flex}>
              <Button label="Unlink" variant="secondary" onPress={() => void link(null)} disabled={busy} />
            </View>
          </View>
        </>
      ) : (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            Start a tournament with these {a.teams.length} teams, or link one you already run. The squads then show on the tournament&apos;s page.
          </ThemedText>
          <Button label="Start a tournament with these teams" onPress={() => router.push({ pathname: '/tournament/new', params: { auction: code } })} disabled={busy || a.teams.length < 2} />
          {mine.length ? <ThemedText type="smallBold">Link one you run</ThemedText> : null}
          {mine.slice(0, 8).map((t) => (
            <Pressable
              key={t.code}
              onPress={() => void link(t.code)}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={`Link ${t.name}`}
              style={({ pressed }) => [styles.pick, { borderColor: theme.border, backgroundColor: theme.background }, pressed && { opacity: 0.7 }]}>
              <ThemedText type="small" style={styles.flex} numberOfLines={1}>
                {t.name}
              </ThemedText>
              <ThemedText type="smallBold" style={{ color: theme.link }}>
                Link
              </ThemedText>
            </Pressable>
          ))}
          <View style={styles.row}>
            <View style={styles.grow}>
              <TextField
                label="Or its code"
                value={typed}
                onChangeText={(v) =>
                  setTyped(
                    v
                      .trim()
                      .toLowerCase()
                      .replace(/^.*\/tournament\//, '')
                      .slice(0, 12),
                  )
                }
                placeholder="12 letters and digits"
                autoCapitalize="none"
              />
            </View>
          </View>
          <Button label="Link this code" variant="secondary" onPress={() => (CODE.test(typed) ? void link(typed) : setNote('A tournament code is 12 letters and digits, from its link.'))} disabled={busy || !typed} />
        </>
      )}
      {note ? (
        <ThemedText type="small" themeColor="textSecondary" accessibilityLiveRegion="polite">
          {note}
        </ThemedText>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.two },
  pick: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: 1, borderRadius: 12, paddingHorizontal: Spacing.three, minHeight: 44 },
  flex: { flex: 1 },
  grow: { flex: 1 },
});
