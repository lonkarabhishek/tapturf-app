import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { fetchPassport, type Passport } from '@/lib/passport';
import { fetchMyStats, type MyStats } from '@/lib/stats';
import { formOf, hasCareer, STATS_COPY, type Res } from '@/shared/stats/career';
import { Icon, sportIconName } from '@/components/icons';

/**
 * Your stats on Home: cricket first (from matches scored ball by ball on
 * TapTurf where you were tagged), then every sport you played on TapTurf
 * with its games (the passport). Only real numbers: a sport shows only if
 * you played it, and cricket numbers only if a scored match counts.
 */

export type StatsData = { stats: MyStats | null; passport: Passport | null };

export async function loadStats(): Promise<StatsData> {
  const [s, p] = await Promise.all([fetchMyStats().catch(() => null), fetchPassport().catch(() => null)]);
  return { stats: s && s.ok ? s.data : null, passport: p && p.ok ? p.data : null };
}

const RES_COLOR: Record<Res, string> = { w: '#4E7A5E', l: '#E5484D', t: '#E0A23B', n: '#8A8F98' };
const RES_WORD: Record<Res, string> = { w: 'W', l: 'L', t: 'T', n: '–' };

export function FormDots({ rows }: { rows: MyStats['rows'] }) {
  const form = formOf(rows);
  if (!form.length) return null;
  return (
    <View style={styles.form} accessibilityLabel={`${STATS_COPY.formLabel}: ${form.map((r) => RES_WORD[r]).join(' ')}`}>
      {form.map((r, i) => (
        <View key={i} style={[styles.dot, { backgroundColor: RES_COLOR[r] }]}>
          <ThemedText style={styles.dotText}>{RES_WORD[r]}</ThemedText>
        </View>
      ))}
    </View>
  );
}

export function MyStatsCard({ head, style }: { head: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  const [data, setData] = useState<StatsData | null>(null);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      void loadStats().then((d) => live && setData(d));
      return () => {
        live = false;
      };
    }, []),
  );

  if (!data) return null;
  const c = data.stats?.career;
  const sports = (data.passport?.sports ?? []).filter((s) => s.games > 0).sort((a, b) => b.games - a.games);
  const imported = data.stats?.imported;
  if (!hasCareer(c) && !sports.length && !imported)
    return (
      <View style={style}>
        {head}
        <ThemedText type="small" themeColor="textSecondary">
          Your stats show here once you play a game on TapTurf, or are tagged in a cricket match scored on the Live Cricket Scorer.
        </ThemedText>
      </View>
    );

  // One line of the numbers that matter most: cricket when a scored match counts, else the CricHeroes numbers (labelled), and the games by sport.
  const n = (x: number) => x.toLocaleString('en-IN');
  const cricket = hasCareer(c)
    ? [`${n(c.matches)} ${c.matches === 1 ? 'match' : 'matches'}`, `${n(c.bat.runs)} runs`, `${n(c.bowl.wickets)} ${c.bowl.wickets === 1 ? 'wkt' : 'wkts'}`].join(' · ')
    : imported
      ? [`${n(imported.n.m)} matches`, imported.n.r != null ? `${n(imported.n.r)} runs` : '', imported.n.w != null ? `${n(imported.n.w)} wkts` : ''].filter(Boolean).join(' · ')
      : null;
  const games = sports.reduce((t, s) => t + s.games, 0);
  const played = sports.length
    ? `${n(games)} ${games === 1 ? 'game' : 'games'} · ${sports
        .slice(0, 3)
        .map((s) => `${s.label} ${s.games}`)
        .join(', ')}${sports.length > 3 ? ` +${sports.length - 3}` : ''}`
    : null;

  return (
    <View style={style}>
      {head}
      <Pressable
        onPress={() => router.push({ pathname: '/me', params: { tab: 'stats' } })}
        accessibilityRole="button"
        accessibilityLabel={['Your stats', cricket ? `Cricket: ${cricket}` : '', played ?? '', 'See all in Me'].filter(Boolean).join('. ')}
        style={({ pressed }) => [styles.strip, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && styles.pressed]}>
        {cricket ? (
          <View style={styles.stripRow}>
            <Icon name="bat" size={18} color={theme.text} />
            <View style={styles.flex}>
              <ThemedText type="smallBold" numberOfLines={2}>
                {cricket}
              </ThemedText>
              {!hasCareer(c) ? (
                <ThemedText type="small" themeColor="textSecondary">
                  From CricHeroes, your own numbers
                </ThemedText>
              ) : null}
            </View>
            {hasCareer(c) ? <FormDots rows={data.stats!.rows} /> : null}
          </View>
        ) : null}
        {played ? (
          <View style={styles.stripRow}>
            <Icon name={sportIconName(sports[0].label)} size={18} color={theme.text} />
            <ThemedText type="small" style={styles.flex} numberOfLines={2}>
              {played}
            </ThemedText>
          </View>
        ) : null}
        <ThemedText type="smallBold" style={{ color: theme.primary }}>
          See all in Me ›
        </ThemedText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { borderWidth: 1, borderRadius: Radius.card, padding: Spacing.three, gap: Spacing.two },
  stripRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
  pressed: { opacity: 0.85 },
  cricket: { borderRadius: 24, padding: Spacing.three, gap: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  cricketLabel: { color: '#fff', fontWeight: '800', fontSize: 16 },
  big: { flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.18)', borderRadius: 18, paddingVertical: Spacing.two },
  bigCell: { flex: 1, alignItems: 'center' },
  bigNum: { color: '#fff', fontSize: 28, lineHeight: 34, fontWeight: '800' },
  bigLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  line: { color: 'rgba(255,255,255,0.92)', fontSize: 14 },
  lineLabel: { color: '#B8F23E', fontWeight: '800', fontSize: 14 },
  form: { flexDirection: 'row', gap: 4 },
  dot: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  dotText: { color: '#fff', fontSize: 11, fontWeight: '800', lineHeight: 14 },
  plain: { borderWidth: 1, borderRadius: 18, padding: Spacing.three, gap: 4 },
  sports: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, marginTop: Spacing.two },
  sport: { flexBasis: '30%', flexGrow: 1, borderWidth: 1, borderRadius: Radius.card, padding: Spacing.two, alignItems: 'center', gap: 2 },
  sportIcon: { fontSize: 22, lineHeight: 28 },
  sportNum: { fontSize: 20, fontWeight: '800' },
  more: { marginTop: Spacing.two },
});
