import * as Haptics from 'expo-haptics';
import { useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * One line of filters: a row that scrolls sideways, each chip either a
 * toggle or a picker that opens a small sheet from the bottom. A chip is
 * filled when it narrows the list, so what is on shows at a glance.
 * Shared by Games and Turfs.
 */

const tap = () => void Haptics.selectionAsync().catch(() => {});

export function FilterBar({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.row} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

export function FilterChip({ label, on, onPress, picker, accessibilityLabel }: { label: string; on: boolean; onPress: () => void; picker?: boolean; accessibilityLabel?: string }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={picker ? undefined : { selected: on }}
      style={({ pressed }) => [styles.chip, on ? { backgroundColor: theme.primary, borderColor: theme.primary } : { backgroundColor: 'transparent', borderColor: theme.border }, pressed && { opacity: 0.75 }]}>
      <ThemedText type="small" numberOfLines={1} style={{ color: on ? '#fff' : theme.text, fontWeight: on ? 700 : 600 }}>
        {picker ? `${label}  ▾` : label}
      </ThemedText>
    </Pressable>
  );
}

export type Option<T> = { value: T; label: string; sub?: string; group?: string };

/** A chip that opens a sheet of choices. `on` when the choice narrows the list. */
export function FilterPicker<T>({ title, label, on, value, options, onPick }: { title: string; label: string; on: boolean; value: T; options: Option<T>[]; onPick: (v: T) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <FilterChip label={label} on={on} picker onPress={() => setOpen(true)} accessibilityLabel={`${title}: ${label}`} />
      <Sheet title={title} open={open} onClose={() => setOpen(false)}>
        {options.map((o, i) => (
          <View key={`${String(o.value)}-${i}`}>
            {o.group && o.group !== options[i - 1]?.group ? (
              <ThemedText type="small" themeColor="textSecondary" style={styles.group}>
                {o.group}
              </ThemedText>
            ) : null}
            <Choice
              label={o.label}
              sub={o.sub}
              on={o.value === value}
              onPress={() => {
                tap();
                setOpen(false);
                onPick(o.value);
              }}
            />
          </View>
        ))}
      </Sheet>
    </>
  );
}

function Choice({ label, sub, on, onPress }: { label: string; sub?: string; on: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected: on }} style={({ pressed }) => [styles.choice, on && { backgroundColor: theme.backgroundSelected }, pressed && { opacity: 0.7 }]}>
      <View style={styles.flex}>
        <ThemedText style={{ fontWeight: on ? 700 : 500 }}>{label}</ThemedText>
        {sub ? (
          <ThemedText type="small" themeColor="textSecondary">
            {sub}
          </ThemedText>
        ) : null}
      </View>
      {on ? <ThemedText style={{ color: theme.primary, fontWeight: 800 }}>✓</ThemedText> : null}
    </Pressable>
  );
}

export function Sheet({ title, open, onClose, children }: { title: string; open: boolean; onClose: () => void; children: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { backgroundColor: theme.background, paddingBottom: insets.bottom + Spacing.three }]}>
        <View style={[styles.grab, { backgroundColor: theme.border }]} />
        <ThemedText type="smallBold" style={styles.title}>
          {title}
        </ThemedText>
        <ScrollView style={styles.list}>{children}</ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  bleed: { marginHorizontal: -Spacing.three, flexGrow: 0 },
  row: { gap: Spacing.two, paddingHorizontal: Spacing.three, paddingVertical: 2 },
  chip: { borderRadius: Radius.pill, borderWidth: 1, paddingHorizontal: 14, minHeight: 36, justifyContent: 'center' },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: Spacing.two, paddingHorizontal: Spacing.three, maxHeight: '75%' },
  grab: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, marginBottom: Spacing.two },
  title: { fontSize: 17, marginBottom: Spacing.two, textAlign: 'center' },
  list: { flexGrow: 0 },
  group: { marginTop: Spacing.two, marginBottom: 4, marginLeft: Spacing.two, textTransform: 'uppercase', letterSpacing: 0.5 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderRadius: 14, paddingHorizontal: Spacing.three, paddingVertical: 12, minHeight: 48 },
  flex: { flex: 1 },
});
