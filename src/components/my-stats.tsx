import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { fetchPassport, type Passport } from '@/lib/passport';
import { fetchMyStats, type MyStats } from '@/lib/stats';
import { formOf, hasCareer, heroOf, STATS_COPY, type Res } from '@/shared/stats/career';

/**
 * Your stats on Home: cricket first (from matches scored ball by ball on
 * TapTurf where you were tagged), then every sport you played on TapTurf
 * with its games (the passport). Only real numbers: a sport shows only if
 * you played it, and cricket numbers only if a scored match counts.
 */

export const SPORT_EMOJI: Record<string, string> = {
  cricket: '🏏',
  'box cricket': '🏏',
  football: '⚽',
  '5v5 football': '⚽',
  futsal: '⚽',
  badminton: '🏸',
  pickleball: '🏓',
  tennis: '🎾',
  'table tennis': '🏓',
  basketball: '🏀',
  volleyball: '🏐',
};
export const sportEmoji = (label: string) => SPORT_EMOJI[label.toLowerCase().replace(/_/g, ' ')] ?? '🎯';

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
  const hero = hasCareer(c) ? heroOf(c) : null;
  if (!hero && !sports.length && !imported)
    return (
      <View style={style}>
        {head}
        <ThemedText type="small" themeColor="textSecondary">
          Your stats show here once you play a game on TapTurf, or are tagged in a cricket match scored on the Live Cricket Scorer.
        </ThemedText>
      </View>
    );

  return (
    <View style={style}>
      {head}
      <Pressable onPress={() => router.push('/stats')} accessibilityRole="button" accessibilityLabel="Your stats. See all">
        {hero && c ? (
          <LinearGradient colors={['#16211A', '#2A3B30']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.cricket}>
            <View style={styles.row}>
              <ThemedText style={styles.cricketLabel}>{`🏏  ${STATS_COPY.homeTitle}`}</ThemedText>
              <FormDots rows={data.stats!.rows} />
            </View>
            <View style={styles.big}>
              {hero.big.map((t) => (
                <View key={t.label} style={styles.bigCell}>
                  <ThemedText style={styles.bigNum}>{t.value}</ThemedText>
                  <ThemedText style={styles.bigLabel}>{t.label}</ThemedText>
                </View>
              ))}
            </View>
            {hero.lines.map((l) => (
              <ThemedText key={l.label} style={styles.line} numberOfLines={1}>
                <ThemedText style={styles.lineLabel}>{`${l.label}  `}</ThemedText>
                {l.parts.join(' · ')}
              </ThemedText>
            ))}
            {c.potm ? <ThemedText style={styles.line}>{`🏅 ${STATS_COPY.potm(c.potm)}`}</ThemedText> : null}
          </LinearGradient>
        ) : imported ? (
          <View style={[styles.plain, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
            <ThemedText type="smallBold">{`🏏  Your cricket (from CricHeroes, your own numbers)`}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {[`${imported.n.m} matches`, imported.n.r != null ? `${imported.n.r} runs` : '', imported.n.w != null ? `${imported.n.w} wickets` : ''].filter(Boolean).join(' · ')}
            </ThemedText>
          </View>
        ) : null}
        {sports.length ? (
          <View style={styles.sports}>
            {sports.slice(0, 6).map((s) => (
              <View key={s.key} style={[styles.sport, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
                <ThemedText style={styles.sportIcon}>{sportEmoji(s.label)}</ThemedText>
                <ThemedText style={styles.sportNum}>{String(s.games)}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                  {`${s.label} ${s.games === 1 ? 'game' : 'games'}`}
                </ThemedText>
              </View>
            ))}
          </View>
        ) : null}
        <ThemedText type="smallBold" style={[styles.more, { color: theme.primary }]}>
          {`${STATS_COPY.seeAll} ›`}
        </ThemedText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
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
