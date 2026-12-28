import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Sheet } from '@/components/filter-bar';
import { Icon, sportIconName, type IconName } from '@/components/icons';
import { ThemedText } from '@/components/themed-text';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { SPORT_LIST } from '@/shared/board/sports';

/** Every sport TapTurf scores live: cricket ball by ball, the rest on the scoreboard. */
export const SCORE_SPORTS: { key: string; label: string; icon: IconName }[] = [
  { key: 'cricket', label: 'Cricket', icon: 'bat' },
  ...SPORT_LIST.map((s) => ({ key: s.sport, label: s.label, icon: s.sport === 'other' ? ('board' as IconName) : sportIconName(s.sport) })),
];

export function openScorer(key: string) {
  if (key === 'cricket') router.push('/tools/cricket-scorer');
  else router.push({ pathname: '/tools/sport-scoreboard', params: { sport: key } });
}

/** The sports as a grid of tiles; a tap opens that sport's scorer (onPick runs first, e.g. to close a sheet). */
export function ScoreSportGrid({ sports = SCORE_SPORTS, onPick }: { sports?: typeof SCORE_SPORTS; onPick?: () => void }) {
  const theme = useTheme();
  return (
    <View style={styles.grid}>
      {sports.map((s) => (
        <Pressable
          key={s.key}
          onPress={() => {
            haptic.tap();
            onPick?.();
            openScorer(s.key);
          }}
          accessibilityRole="button"
          accessibilityLabel={`Score ${s.label}`}
          style={({ pressed }) => [styles.cell, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && styles.pressed]}>
          <View style={[styles.cellIcon, { backgroundColor: theme.backgroundSelected }]}>
            <Icon name={s.icon} size={24} color={theme.text} />
          </View>
          <ThemedText type="smallBold" numberOfLines={1} style={styles.cellText}>
            {s.label}
          </ThemedText>
        </Pressable>
      ))}
    </View>
  );
}

/** Pick a sport, then score it on this phone; the live link is shared from the scorer. */
export function ScoreSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet title="Score a match" open={open} onClose={onClose}>
      <ThemedText type="small" themeColor="textSecondary" style={styles.sheetNote}>
        Score on this phone. Signed in, turn on the live link so anyone can follow it.
      </ThemedText>
      <ScoreSportGrid onPick={onClose} />
    </Sheet>
  );
}

/** The top of Tools: one big way in to scoring any sport. */
export function ScoreMatchCard() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        onPress={() => {
          haptic.tap();
          setOpen(true);
        }}
        accessibilityRole="button"
        accessibilityLabel="Score a match. Any sport, with a live link"
        style={({ pressed }) => pressed && styles.pressed}>
        <LinearGradient colors={['#33493B', '#2A3B30', '#16211A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.card}>
          <View style={styles.cardTop}>
            <View style={styles.flex}>
              <ThemedText style={styles.kicker}>LIVE SCORING</ThemedText>
              <ThemedText style={styles.cardTitle}>Score a match</ThemedText>
              <ThemedText style={styles.cardBody}>Any sport on this phone. Share a live link anyone can follow.</ThemedText>
            </View>
            <View style={styles.go}>
              <Icon name="live" size={24} color={Brand.onAccent} />
            </View>
          </View>
          <View style={styles.icons}>
            {SCORE_SPORTS.slice(0, 7).map((s) => (
              <View key={s.key} style={styles.mini}>
                <Icon name={s.icon} size={18} color={Brand.onPrimary} />
              </View>
            ))}
          </View>
          <View style={styles.cta}>
            <ThemedText style={styles.ctaText}>Pick a sport</ThemedText>
          </View>
        </LinearGradient>
      </Pressable>
      <ScoreSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.8 },
  sheetNote: { marginBottom: Spacing.two, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, paddingBottom: Spacing.two },
  cell: { flexBasis: '30%', flexGrow: 1, alignItems: 'center', gap: 6, borderRadius: Radius.card, borderWidth: StyleSheet.hairlineWidth, paddingVertical: Spacing.three, paddingHorizontal: 4 },
  cellIcon: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  cellText: { fontSize: 13, textAlign: 'center' },

  card: { borderRadius: 24, padding: Spacing.three, gap: Spacing.three },
  cardTop: { flexDirection: 'row', gap: Spacing.three, alignItems: 'flex-start' },
  kicker: { color: Brand.lilac, fontSize: 11, lineHeight: 14, fontWeight: 800, letterSpacing: 1 },
  cardTitle: { color: Brand.onPrimary, fontSize: 26, lineHeight: 32, fontWeight: 800 },
  cardBody: { color: 'rgba(246,241,231,0.8)', fontSize: 14, lineHeight: 20 },
  go: { width: 48, height: 48, borderRadius: 24, backgroundColor: Brand.lilac, alignItems: 'center', justifyContent: 'center' },
  icons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  mini: { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(246,241,231,0.12)', alignItems: 'center', justifyContent: 'center' },
  cta: { backgroundColor: Brand.lilac, borderRadius: Radius.pill, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  ctaText: { color: Brand.onAccent, fontSize: 16, fontWeight: 800 },
});
