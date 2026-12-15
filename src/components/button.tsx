import { Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/app-text';

import { TennisBall } from '@/components/tennis-ball';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  loading?: boolean;
};

/** The red for an action that removes something. */
const DANGER = '#E5484D';

/** A pill button. primary: Soft Lilac with pine text, the screen's main action. danger: a red label, for removing things. */
export function Button({ label, onPress, variant = 'primary', disabled, loading }: Props) {
  const theme = useTheme();
  const primary = variant === 'primary';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!(disabled || loading) }}
      style={({ pressed }) => [styles.button, primary ? { backgroundColor: theme.accent } : { backgroundColor: theme.backgroundSelected }, (pressed || disabled) && { opacity: 0.6 }]}>
      {loading ? <TennisBall size={20} bounce={false} /> : <Text style={[styles.label, { color: primary ? Brand.onAccent : variant === 'danger' ? DANGER : theme.text }]}>{label}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { borderRadius: Radius.pill, paddingVertical: 14, paddingHorizontal: Spacing.four, alignItems: 'center', justifyContent: 'center', minHeight: 50, flex: 1 },
  label: { fontSize: 16, fontWeight: 700 },
});
