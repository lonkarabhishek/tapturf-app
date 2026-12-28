import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icons';
import { openScorer, SCORE_SPORTS, ScoreSportGrid } from '@/components/score-sheet';
import { Screen } from '@/components/screen';
import { SearchButton } from '@/components/search-button';
import { ThemedText } from '@/components/themed-text';
import { Brand, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { useScorePicks } from '@/lib/useScorePicks';

/**
 * Score: the tab that takes Turfs' place on a phone outside India (lib/region.ts; the site owner, 28 Dec 2026: "hide
 * Turf Tab if person is outside of India ... instead show our boost Padel scoring or any other sports scoring", then
 * "Make it personalised so much"). Made for the person from this phone alone (lib/useScorePicks.ts): a match still
 * going comes first to carry on, then the sport they scored last (else the one picked for where they are, else
 * Padel) large, then every other sport in that order. Each opens the scorer it always opened.
 */
const WHY = {
  recent: 'You scored this last',
  place: 'Picked for where you are',
  default: 'Padel, scored point by point',
} as const;

const BLURB: Record<string, string> = {
  padel: 'Points, games and sets, with golden point, star point or advantage. Every tap saved on this phone.',
  cricket: 'Ball by ball: runs, extras, wickets and overs, with a full scorecard at the end.',
};

export default function ScoreScreen() {
  const theme = useTheme();
  const picks = useScorePicks();
  const order = picks?.order.order ?? SCORE_SPORTS.map((s) => s.key);
  const byKey = new Map(SCORE_SPORTS.map((s) => [s.key, s]));
  const top = byKey.get(order[0]) ?? SCORE_SPORTS[0];
  const others = order.slice(1).flatMap((k) => (byKey.has(k) ? [byKey.get(k)!] : []));
  const going = picks?.going ?? null;
  const name = top.label.toLowerCase();
  return (
    <Screen title="Score" titleRight={<SearchButton />} subtitle="Score any match on this phone, free. Signed in, share a live link anyone can follow.">
      {going ? (
        <Pressable
          onPress={() => {
            haptic.tap();
            router.push(going.sport === 'cricket' ? '/tools/cricket-scorer' : '/tools/sport-scoreboard');
          }}
          accessibilityRole="button"
          accessibilityLabel={`Carry on scoring ${going.label}: ${going.title}, ${going.line}`}
          style={({ pressed }) => [styles.going, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && styles.pressed]}>
          <View style={[styles.goingIcon, { backgroundColor: Brand.lilac }]}>
            <Icon name="live" size={20} color={Brand.onAccent} />
          </View>
          <View style={styles.flex}>
            <ThemedText type="smallBold" themeColor="textSecondary">{`Carry on · ${going.label}`}</ThemedText>
            <ThemedText type="smallBold" numberOfLines={1} style={styles.goingTitle}>
              {going.title}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
              {going.line}
            </ThemedText>
          </View>
          <ThemedText style={[styles.chev, { color: theme.text }]}>›</ThemedText>
        </Pressable>
      ) : null}
      <Pressable
        onPress={() => {
          haptic.tap();
          openScorer(top.key);
        }}
        accessibilityRole="button"
        accessibilityLabel={`Score a ${name} match`}
        style={({ pressed }) => pressed && styles.pressed}>
        <LinearGradient colors={['#33493B', '#2A3B30', '#16211A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.card}>
          <View style={styles.cardTop}>
            <View style={styles.flex}>
              <ThemedText style={styles.kicker}>{(picks ? WHY[picks.order.why] : WHY.default).toUpperCase()}</ThemedText>
              <ThemedText style={styles.cardTitle}>{`Score a ${name} match`}</ThemedText>
              <ThemedText style={styles.cardBody}>{BLURB[top.key] ?? 'Every point saved on this phone, with the score big enough to read from the side.'}</ThemedText>
            </View>
            <View style={styles.go}>
              <Icon name={top.icon} size={26} color={Brand.onAccent} />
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
  going: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, borderRadius: Radius.card, borderWidth: StyleSheet.hairlineWidth, padding: Spacing.three, minHeight: 64 },
  goingIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  chev: { fontSize: 24, fontWeight: 700 },
  goingTitle: { fontSize: 16, lineHeight: 22 },
  card: { borderRadius: 24, padding: Spacing.three, gap: Spacing.three },
  cardTop: { flexDirection: 'row', gap: Spacing.three, alignItems: 'flex-start' },
  kicker: { color: Brand.lilac, fontSize: 11, lineHeight: 14, fontWeight: 800, letterSpacing: 1 },
  cardTitle: { color: Brand.onPrimary, fontSize: 26, lineHeight: 32, fontWeight: 800 },
  cardBody: { color: 'rgba(246,241,231,0.8)', fontSize: 14, lineHeight: 20 },
  go: { width: 52, height: 52, borderRadius: 26, backgroundColor: Brand.lilac, alignItems: 'center', justifyContent: 'center' },
  cta: { backgroundColor: Brand.lilac, borderRadius: Radius.pill, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  ctaText: { color: Brand.onAccent, fontSize: 16, fontWeight: 800 },
});
