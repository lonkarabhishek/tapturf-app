import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { Avatar } from '@/components/player-stats-sheet';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';
import { scoredByLine, toScorer, type Scorer } from '@/shared/live/scorer';

/**
 * "Scored by <name> ›" on a scorecard (the site owner, 16 Dec 2026: "For scores, show who is the scorer on the
 * scorecard"): the scorer's public profile, only when they scored signed in, their profile is public and their switch
 * is on (GET /api/live/<code>/scorer decides). Taps through to the profile. Nothing for anyone else.
 */
export function ScoredBy({ code }: { code: string }) {
  const theme = useTheme();
  const [scorer, setScorer] = useState<Scorer | null>(null);
  useEffect(() => {
    let live = true;
    void api<unknown>(`/api/live/${code}/scorer`).then((r) => live && r.ok && setScorer(toScorer(r.body)));
    return () => {
      live = false;
    };
  }, [code]);
  if (!scorer) return null;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/u/[username]', params: { username: scorer.u } })}
      accessibilityRole="link"
      accessibilityLabel={`${scoredByLine(scorer)}. Open their profile`}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <Avatar name={scorer.name} photo={scorer.photo} size={28} />
      <ThemedText type="small" style={{ color: theme.primary, fontWeight: '700' }}>
        {`${scoredByLine(scorer)} ›`}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 44, alignSelf: 'flex-start' },
  pressed: { opacity: 0.7 },
});
