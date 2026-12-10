import { Pressable, StyleSheet, Switch, Text, TextInput, View, type TextInputProps } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type FieldProps = TextInputProps & { label: string; hint?: string; error?: string | null };

/** A labelled text box, with a hint or an error under it. */
export function TextField({ label, hint, error, style, ...rest }: FieldProps) {
  const theme = useTheme();
  return (
    <View style={styles.field}>
      <ThemedText type="smallBold">{label}</ThemedText>
      <TextInput
        placeholderTextColor={theme.textSecondary}
        accessibilityLabel={label}
        style={[
          styles.input,
          { color: theme.text, backgroundColor: theme.background, borderColor: error ? theme.accent : theme.border },
          rest.multiline && styles.multiline,
          style,
        ]}
        {...rest}
      />
      {error ? (
        <ThemedText type="small" style={{ color: theme.accent }}>
          {error}
        </ThemedText>
      ) : hint ? (
        <ThemedText type="small" themeColor="textSecondary">
          {hint}
        </ThemedText>
      ) : null}
    </View>
  );
}

/** Pick one of a few options. */
export function Segmented<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const theme = useTheme();
  return (
    <View style={[styles.segmented, { backgroundColor: theme.background, borderColor: theme.border }]} accessibilityRole="radiogroup">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            style={[styles.segment, on && { backgroundColor: theme.primary }]}>
            <Text style={[styles.segmentText, { color: on ? '#fff' : theme.text }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A number with − and + buttons; null means "no limit" when allowNone is set. */
export function Stepper({
  label,
  value,
  min,
  max,
  onChange,
  allowNone,
  noneLabel = 'No limit',
}: {
  label: string;
  value: number | null;
  min: number;
  max: number;
  onChange: (v: number | null) => void;
  allowNone?: boolean;
  noneLabel?: string;
}) {
  const theme = useTheme();
  const down = () => {
    if (value === null) return;
    if (value <= min) onChange(allowNone ? null : min);
    else onChange(value - 1);
  };
  const up = () => onChange(value === null ? min : Math.min(max, value + 1));
  const btn = (label: string, onPress: () => void, disabled: boolean, a11y: string) => (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      style={({ pressed }) => [styles.stepBtn, { backgroundColor: theme.backgroundSelected }, (pressed || disabled) && { opacity: 0.5 }]}>
      <Text style={[styles.stepBtnText, { color: theme.text }]}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={styles.row}>
      <ThemedText type="small" style={styles.flex}>
        {label}
      </ThemedText>
      {btn('−', down, value === null || (!allowNone && value <= min), `Less ${label}`)}
      <ThemedText type="smallBold" style={styles.stepValue}>
        {value === null ? noneLabel : value}
      </ThemedText>
      {btn('+', up, value !== null && value >= max, `More ${label}`)}
    </View>
  );
}

export function SwitchRow({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  const theme = useTheme();
  return (
    <View style={styles.row}>
      <ThemedText type="small" style={styles.flex}>
        {label}
      </ThemedText>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: theme.primary }} accessibilityLabel={label} />
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: Spacing.one },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: Spacing.three, paddingVertical: 12, fontSize: 16 },
  multiline: { minHeight: 140, textAlignVertical: 'top' },
  segmented: { flexDirection: 'row', borderRadius: Radius.pill, borderWidth: 1, padding: 3 },
  segment: { flex: 1, borderRadius: Radius.pill, paddingVertical: 10, alignItems: 'center' },
  segmentText: { fontSize: 15, fontWeight: 600 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 44 },
  flex: { flex: 1 },
  stepBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  stepBtnText: { fontSize: 22, fontWeight: 600 },
  stepValue: { minWidth: 64, textAlign: 'center' },
});
