import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { canManage, setMode, useMode, type Mode } from '@/lib/owner';

const MODES: { value: Mode; label: string; icon: string }[] = [
  { value: 'play', label: 'Play', icon: '⚽' },
  { value: 'manage', label: 'Manage', icon: '🏟️' },
];

/**
 * Play | Manage, at the top of Home. Shown only to an account TapTurf has
 * approved to manage at least one turf (or the admin); everyone else never
 * sees it. The choice is kept on this phone.
 */
export function ModeSwitch() {
  const theme = useTheme();
  const { mode, owner } = useMode();
  if (!canManage(owner)) return null;
  return (
    <View style={[styles.wrap, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]} accessibilityRole="radiogroup" accessibilityLabel="Play or manage your turfs">
      {MODES.map((m) => {
        const on = m.value === mode;
        return (
          <Pressable
            key={m.value}
            onPress={() => {
              if (on) return;
              void Haptics.selectionAsync().catch(() => {});
              setMode(m.value);
            }}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={m.label}
            style={[styles.seg, on && { backgroundColor: theme.primary }]}>
            <ThemedText style={[styles.label, { color: on ? '#fff' : theme.textSecondary }]}>{`${m.icon}  ${m.label}`}</ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignSelf: 'center', borderRadius: Radius.pill, borderWidth: 1, padding: 4, gap: 4 },
  seg: { borderRadius: Radius.pill, paddingHorizontal: Spacing.four, paddingVertical: 8, minHeight: 38, justifyContent: 'center' },
  label: { fontWeight: '700', fontSize: 15 },
});
