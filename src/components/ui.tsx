import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { Colors, Radius, Spacing, Type } from '@/constants/theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/** A scrolling page with TapTurf's padding. */
export function Screen({ children }: { children: ReactNode }) {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.screenContent} contentInsetAdjustmentBehavior="automatic">
      {children}
    </ScrollView>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <Text style={[Type.heading, { marginTop: Spacing.lg, marginBottom: Spacing.sm }]}>{children}</Text>;
}

export function Caption({ children }: { children: ReactNode }) {
  return <Text style={Type.caption}>{children}</Text>;
}

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'primary' | 'accent' }) {
  const bg = tone === 'primary' ? Colors.primarySoft : tone === 'accent' ? '#FFEBEF' : Colors.surface;
  const fg = tone === 'primary' ? Colors.primaryDark : tone === 'accent' ? Colors.accent : Colors.textSecondary;
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={[styles.badgeText, { color: fg }]}>{label}</Text>
    </View>
  );
}

/** One row in a list: icon, title, subtitle, optional badge, optional press. */
export function Row({
  icon,
  title,
  subtitle,
  badge,
  onPress,
}: {
  icon: IconName;
  title: string;
  subtitle?: string;
  badge?: string;
  onPress?: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
      accessibilityRole={onPress ? 'button' : undefined}>
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={22} color={Colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[Type.body, { fontWeight: '600' }]}>{title}</Text>
        {subtitle ? <Text style={Type.caption}>{subtitle}</Text> : null}
      </View>
      {badge ? <Badge label={badge} /> : null}
      {onPress ? <Ionicons name="chevron-forward" size={18} color={Colors.textSecondary} /> : null}
    </Pressable>
  );
}

export function PillButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.pill, (pressed || disabled) && { opacity: 0.6 }]}
      accessibilityRole="button">
      <Text style={styles.pillText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  screenContent: { padding: Spacing.lg, paddingBottom: Spacing.xxl * 2 },
  card: {
    backgroundColor: Colors.background,
    borderRadius: Radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  badge: { borderRadius: Radius.pill, paddingHorizontal: 10, paddingVertical: 3, marginRight: Spacing.sm },
  badgeText: { fontSize: 12, fontWeight: '600' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
    gap: Spacing.md,
  },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: Colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.pill,
    paddingVertical: 12,
    paddingHorizontal: Spacing.xl,
    alignItems: 'center',
  },
  pillText: { color: '#fff', fontWeight: '700', fontSize: 15 },
});
