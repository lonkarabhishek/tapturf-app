import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/icons';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import type { Step } from '@/lib/started';

/** Home's "Get started" card (src/lib/started.ts): real first steps, ticked as they happen. The photo step is for signed-in accounts. */
const STEPS: { step: Step; icon: IconName; title: string; body: string; href: Href; account?: boolean }[] = [
  { step: 'photo', icon: 'camera', title: 'Add a photo of you', body: "Players feel easier joining a game when they can see who's coming.", href: '/edit-profile', account: true },
  { step: 'game', icon: 'people', title: 'Join or host a game', body: 'Open spots near you, or post your own', href: '/games' },
  { step: 'turf', icon: 'venue', title: 'Find a turf near you', body: 'Prices, hours and a Call button', href: '/turfs' },
  { step: 'tool', icon: 'bat', title: 'Try a free tool', body: 'Toss a coin, split teams or score a match', href: '/tools' },
];

/** The steps shown: all of them signed in, the photo step only then. */
export function stepsFor(signedIn: boolean) {
  return STEPS.filter((s) => signedIn || !s.account);
}

export function GetStarted({ done, onClose, signedIn }: { done: Record<Step, boolean>; onClose: () => void; signedIn: boolean }) {
  const theme = useTheme();
  const steps = stepsFor(signedIn);
  const n = steps.filter((s) => done[s.step]).length;
  const total = steps.length;
  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      <View style={styles.head}>
        <View style={styles.flex}>
          <ThemedText accessibilityRole="header" style={styles.title}>
            Get started
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {n === 0 ? `${total} things to try first` : `${n} of ${total} done`}
          </ThemedText>
        </View>
        <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Hide Get started" style={styles.close}>
          <Icon name="close" size={18} color={theme.textSecondary} />
        </Pressable>
      </View>
      <View style={[styles.track, { backgroundColor: theme.backgroundSelected }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={[styles.fill, { width: `${(n / total) * 100}%`, backgroundColor: theme.accent }]} />
      </View>
      {steps.map((s) => {
        const on = done[s.step];
        return (
          <Pressable
            key={s.step}
            onPress={() => {
              haptic.select();
              router.push(s.href);
            }}
            accessibilityRole="button"
            accessibilityLabel={`${s.title}${on ? ', done' : ''}`}
            accessibilityHint={s.body}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <View style={[styles.mark, on ? { backgroundColor: theme.primary, borderColor: theme.primary } : { borderColor: theme.tileBorder, backgroundColor: theme.background }]}>
              {on ? <Icon name="check" size={16} color="#F6F1E7" strokeWidth={2.6} /> : <Icon name={s.icon} size={16} color={theme.text} />}
            </View>
            <View style={styles.flex}>
              <ThemedText type="smallBold" style={on && { textDecorationLine: 'line-through', color: theme.textSecondary }}>
                {s.title}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
                {s.body}
              </ThemedText>
            </View>
            <ThemedText themeColor="textSecondary">›</ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.card, borderWidth: 1, padding: Spacing.three, gap: Spacing.two },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  title: { fontSize: 18, lineHeight: 24, fontWeight: 800 },
  close: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, minHeight: 52 },
  mark: { width: 32, height: 32, borderRadius: 16, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  flex: { flex: 1 },
});
