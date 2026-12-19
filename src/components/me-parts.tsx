import { router, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Alert as RNAlert, Platform, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { Icon, type IconName } from '@/components/icons';

/** Pieces shared by the Me tab and the Inbox page (requests and alerts). */

export const LIVE_RED = '#E5484D';

export function ask(title: string, body: string, yes: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(globalThis.confirm?.(`${title}\n\n${body}`) ?? false);
  return new Promise((done) =>
    RNAlert.alert(title, body, [
      { text: 'Cancel', style: 'cancel', onPress: () => done(false) },
      { text: yes, onPress: () => done(true) },
    ]),
  );
}

export function dayWords(day: string): string {
  const d = new Date(`${day}T12:00:00+05:30`);
  return Number.isNaN(d.getTime()) ? day : d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
}

export const cap = (s: string | null) => (s ? s.replace(/_/g, ' ')[0].toUpperCase() + s.replace(/_/g, ' ').slice(1) : '');

export function Section({ title, children, right }: { title: string; children: React.ReactNode; right?: string }) {
  const theme = useTheme();
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <ThemedText style={[styles.sectionTitle, { color: theme.heading }]}>{title}</ThemedText>
        {right ? (
          <ThemedText type="small" themeColor="textSecondary">
            {right}
          </ThemedText>
        ) : null}
      </View>
      {children}
    </View>
  );
}

/**
 * A group that folds (the site owner, 15 Dec 2026: the Me tab's lists "clubbed" by state, like Turf requests): its
 * name and count as a header that shows or hides what is under it. open: how it starts.
 */
export function Fold({ label, count, open = true, children }: { label: string; count: number; open?: boolean; children: React.ReactNode }) {
  const [on, setOn] = useState(open);
  const theme = useTheme();
  if (!count) return null;
  return (
    <View style={styles.fold}>
      <Pressable onPress={() => setOn((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: on }} accessibilityLabel={`${label}, ${count}`} style={styles.foldHead}>
        <ThemedText type="smallBold">{`${label} · ${count}`}</ThemedText>
        <ThemedText type="small" style={{ color: theme.textSecondary }}>
          {on ? 'Hide' : 'Show'}
        </ThemedText>
      </Pressable>
      {on ? children : null}
    </View>
  );
}

export function Empty({ text, icon, action }: { text: string; icon?: IconName; action?: { label: string; onPress: () => void } }) {
  const theme = useTheme();
  return (
    <View style={[styles.empty, { borderColor: theme.border }]}>
      {icon ? <Icon name={icon} size={26} color={theme.textSecondary} /> : null}
      <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
        {text}
      </ThemedText>
      {action ? <Button label={action.label} variant="secondary" onPress={action.onPress} /> : null}
    </View>
  );
}

export function Line({
  title,
  body,
  tag,
  href,
  tagColor,
  icon,
  lead,
  bodyLines = 2,
  onDelete,
}: {
  title: string;
  body?: string;
  tag?: string;
  href?: Href;
  tagColor?: string;
  icon?: IconName;
  /** A picture in the icon's place (a player's photo in Search); the icon shows when there is none. */
  lead?: ReactNode;
  bodyLines?: number;
  /** The scorer's or organiser's own item: a Delete under it (the site owner, 16 Dec 2026: delete "in the same first screen"). */
  onDelete?: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={href ? () => router.push(href) : undefined}
      disabled={!href}
      accessibilityRole={href ? 'button' : undefined}
      accessibilityLabel={title}
      style={({ pressed }) => [styles.line, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && styles.pressed]}>
      {lead ? (
        <View style={styles.lineLead}>{lead}</View>
      ) : icon ? (
        <View style={[styles.lineIcon, { backgroundColor: theme.backgroundSelected }]}>
          <Icon name={icon} size={18} color={theme.text} />
        </View>
      ) : null}
      <View style={styles.flex}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {title}
        </ThemedText>
        {body ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={bodyLines}>
            {body}
          </ThemedText>
        ) : null}
      </View>
      {tag ? (
        <View style={[styles.tag, { backgroundColor: tagColor ?? theme.backgroundSelected }]}>
          <ThemedText style={[styles.tagText, { color: tagColor ? '#fff' : theme.text }]}>{tag}</ThemedText>
        </View>
      ) : href ? (
        <ThemedText style={[styles.chev, { color: theme.textSecondary }]}>›</ThemedText>
      ) : null}
      {onDelete ? (
        <Pressable onPress={onDelete} accessibilityRole="button" accessibilityLabel={`Delete ${title}`} hitSlop={8} style={({ pressed }) => [styles.del, pressed && styles.pressed]}>
          <ThemedText type="small" style={{ color: theme.danger }}>
            Delete
          </ThemedText>
        </Pressable>
      ) : null}
    </Pressable>
  );
}

/** An underlined tab row with red counts, as on Me. */
export function TabBar<T extends string>({ tabs, tab, setTab, counts }: { tabs: { key: T; label: string }[]; tab: T; setTab: (t: T) => void; counts: Partial<Record<T, number>> }) {
  const theme = useTheme();
  return (
    <View style={[styles.tabs, { borderColor: theme.border }]} accessibilityRole="tablist">
      {tabs.map((t) => {
        const on = t.key === tab;
        const count = counts[t.key] ?? 0;
        return (
          <Pressable key={t.key} onPress={() => setTab(t.key)} accessibilityRole="tab" accessibilityLabel={count ? `${t.label}, ${count}` : t.label} accessibilityState={{ selected: on }} style={styles.tab}>
            <View style={styles.tabLabelRow}>
              <ThemedText numberOfLines={1} style={[styles.tabLabel, { color: on ? theme.text : theme.textSecondary, fontWeight: on ? 700 : 500 }]}>
                {t.label}
              </ThemedText>
              {count > 0 ? (
                <View style={[styles.count, { backgroundColor: on ? theme.primary : theme.accent }]}>
                  <ThemedText style={[styles.countText, !on && { color: theme.onAccent }]}>{count > 99 ? '99+' : String(count)}</ThemedText>
                </View>
              ) : null}
            </View>
            <View style={[styles.tabBar, { backgroundColor: on ? theme.primary : 'transparent' }]} />
          </Pressable>
        );
      })}
    </View>
  );
}

export const partStyles = StyleSheet.create({
  fold: { gap: Spacing.two },
  foldHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 },
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  pressed: { opacity: 0.75, transform: [{ scale: 0.99 }] },
  section: { gap: Spacing.two },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: Spacing.one },
  sectionTitle: { fontSize: 20, lineHeight: 26, fontWeight: 800 },
  tabs: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, marginTop: Spacing.one },
  tab: { flex: 1, alignItems: 'center', paddingTop: Spacing.two, minHeight: 44 },
  tabLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingBottom: Spacing.two },
  tabLabel: { fontSize: 14, lineHeight: 20 },
  count: { minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' },
  countText: { color: '#fff', fontSize: 11, lineHeight: 14, fontWeight: 800 },
  tabBar: { height: 3, borderRadius: 2, alignSelf: 'stretch', marginHorizontal: Spacing.three },
  empty: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 20, paddingVertical: Spacing.four, paddingHorizontal: Spacing.three, alignItems: 'center', gap: Spacing.one },
  emptyIcon: { fontSize: 30, lineHeight: 38 },
  line: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: Spacing.three },
  lineIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  lineLead: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  chev: { fontSize: 24, lineHeight: 26 },
  del: { minHeight: 44, minWidth: 52, alignItems: 'center', justifyContent: 'center' },
  lineRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  tag: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  tagText: { fontSize: 12, lineHeight: 16, fontWeight: 700 },
});
const styles = partStyles;
