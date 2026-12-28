import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icons';
import { openScorer, SCORE_SPORTS, ScoreSportGrid } from '@/components/score-sheet';
import { Screen } from '@/components/screen';
import { SearchButton } from '@/components/search-button';
import { ThemedText } from '@/components/themed-text';
import { Brand, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';

/**
 * Score: the tab that takes Turfs' place on a phone outside India (lib/region.ts; the site owner, 28 Dec 2026: "hide
 * Turf Tab if person is outside of India ... instead show our boost Padel scoring or any other sports scoring").
 * Padel first and large, then every other sport the app scores. Each opens the scorer it always opened, with the sport
 * already picked (components/score-sheet.tsx openScorer).
 */
export default function ScoreScreen() {
  const theme = useTheme();
  const others = SCORE_SPORTS.filter((s) => s.key !== 'padel');
  return (
    <Screen title="Score" titleRight={<SearchButton />} subtitle="Score any match on this phone, free. Signed in, share a live link anyone can follow.">
      <Pressable
        onPress={() => {
          haptic.tap();
          openScorer('padel');
        }}
        accessibilityRole="button"
        accessibilityLabel="Score a padel match"
        style={({ pressed }) => pressed && styles.pressed}>
        <LinearGradient colors={['#33493B', '#2A3B30', '#16211A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.card}>
          <View style={styles.cardTop}>
            <View style={styles.flex}>
              <ThemedText style={styles.kicker}>PADEL</ThemedText>
              <ThemedText style={styles.cardTitle}>Score a padel match</ThemedText>
              <ThemedText style={styles.cardBody}>Points, games and sets, with golden point, star point or advantage. Every tap saved on this phone.</ThemedText>
            </View>
            <View style={styles.go}>
              <Icon name="racket" size={26} color={Brand.onAccent} />
            </View>
          </View>
          <View style={styles.cta}>
            <ThemedText style={styles.ctaText}>Start scoring</ThemedText>
          </View>
        </LinearGradient>
      </Pressable>
      <View style={styles.section}>
        <ThemedText accessibilityRole="header" style={[styles.h, { color: theme.heading }]}>
          Other sports
        </ThemedText>
        <ScoreSportGrid sports={others} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.8 },
  section: { gap: Spacing.two },
  h: { ...Type.section },
  card: { borderRadius: 24, padding: Spacing.three, gap: Spacing.three },
  cardTop: { flexDirection: 'row', gap: Spacing.three, alignItems: 'flex-start' },
  kicker: { color: Brand.lilac, fontSize: 11, lineHeight: 14, fontWeight: 800, letterSpacing: 1 },
  cardTitle: { color: Brand.onPrimary, fontSize: 26, lineHeight: 32, fontWeight: 800 },
  cardBody: { color: 'rgba(246,241,231,0.8)', fontSize: 14, lineHeight: 20 },
  go: { width: 52, height: 52, borderRadius: 26, backgroundColor: Brand.lilac, alignItems: 'center', justifyContent: 'center' },
  cta: { backgroundColor: Brand.lilac, borderRadius: Radius.pill, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  ctaText: { color: Brand.onAccent, fontSize: 16, fontWeight: 800 },
});
