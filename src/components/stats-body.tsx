import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { FormDots, loadStats, type StatsData } from '@/components/my-stats';
import { Loading } from '@/components/notice';
import { KindSelect, useMyStatsKind } from '@/components/kind-chips';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { todayIST } from '@/lib/games';
import { careersByKind, careerTiles, dayWords, hasCareer, heroOf, kindLineWords, resWord, rowLine, rowTitle, scorecardHref, STATS_COPY, type KindLine, type StatTile } from '@/shared/stats/career';
import { importedTiles, SOURCE_COPY } from '@/shared/stats/imported';
import { Icon, sportIconName } from '@/components/icons';

/**
 * All your stats: cricket from matches scored ball by ball on TapTurf
 * where you were tagged (batting, bowling, fielding, and every match),
 * the numbers you brought from CricHeroes (your own word, apart and
 * labelled, never added in), and every sport you played on TapTurf with
 * its games, turfs and cities. As the website's Me stats and passport.
 */

/** reload: change it to read again (Me's pull to refresh). Only shown signed in (Me's Stats tab). */
export function StatsBody({ reload = 0 }: { reload?: number }) {
  const theme = useTheme();
  const [data, setData] = useState<StatsData | null>(null);
  const [all, setAll] = useState(false);
  const [kind, setKind] = useMyStatsKind();
  const today = todayIST();

  useEffect(() => {
    let live = true;
    void loadStats().then((d) => live && setData(d));
    return () => {
      live = false;
    };
  }, [reload]);

  if (!data) return <Loading kind="page" />;

  const s = data.stats;
  // The filter (the site owner, 16 Dec 2026: "Instead of this, give nice filter ... For stats"): All cricket, or one type.
  const byKind = s ? (careersByKind(s.rows) ?? []) : [];
  const picked = kind ? byKind.find((x) => x.kind === kind) : undefined;
  const c = picked ? picked.career : s?.career;
  const p = data.passport;
  const tiles = hasCareer(c) ? careerTiles(c) : null;
  const hero = hasCareer(c) ? heroOf(c) : null;
  const rows = s?.rows.filter((r) => !r.hidden) ?? [];
  const imp = s?.imported ? importedTiles(s.imported.n) : null;
  const sports = (p?.sports ?? []).filter((x) => x.games > 0).sort((a, b) => b.games - a.games);

  return (
    <View style={styles.body}>
      <Section title={STATS_COPY.heading} right={hasCareer(c) ? STATS_COPY.record(c) : undefined}>
        {hero && c && tiles ? (
          <>
            <KindSelect kinds={byKind.map((x) => ({ kind: x.kind, matches: x.career.matches }))} total={s?.career?.matches ?? 0} value={kind} onChange={setKind} align="start" />
            <View style={[styles.hero, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
              {hero.big.map((t) => (
                <View key={t.label} style={styles.heroCell}>
                  <ThemedText style={styles.heroNum}>{t.value}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {t.label}
                  </ThemedText>
                </View>
              ))}
            </View>
            <View style={styles.formRow}>
              <ThemedText type="small" themeColor="textSecondary">
                {STATS_COPY.form}
              </ThemedText>
              <FormDots rows={picked ? s!.rows.filter((r) => r.kind === picked.kind) : s!.rows} />
            </View>
            {c.potm ? <ThemedText type="smallBold">{STATS_COPY.potm(c.potm)}</ThemedText> : null}
            <Tiles title={STATS_COPY.batting} tiles={tiles.batting} />
            <Tiles title={STATS_COPY.bowling} tiles={tiles.bowling} />
            <Tiles title={STATS_COPY.fielding} tiles={tiles.fielding} />
            <ThemedText type="small" themeColor="textSecondary">
              {SOURCE_COPY.tapturfLineMine}
            </ThemedText>
          </>
        ) : (
          <View style={[styles.empty, { borderColor: theme.border }]}>
            <ThemedText type="smallBold">{STATS_COPY.none}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {STATS_COPY.how}
            </ThemedText>
            <Pressable onPress={() => router.push('/tools/cricket-scorer')} accessibilityRole="button" hitSlop={8}>
              <ThemedText type="smallBold" style={{ color: theme.link }}>
                Score a match ›
              </ThemedText>
            </Pressable>
          </View>
        )}
      </Section>

      {rows.length ? (
        <Section title={STATS_COPY.matchesHeading} right={String(rows.length)}>
          {(all ? rows : rows.slice(0, 8)).map((r) => {
            const href = scorecardHref(r, today);
            return (
              <Pressable
                key={`${r.code}-${r.match}`}
                disabled={!href}
                onPress={() => href && router.push({ pathname: '/live/[code]', params: { code: r.code } })}
                accessibilityRole={href ? 'button' : undefined}
                style={[styles.match, { borderColor: theme.border }]}>
                <View style={styles.flex}>
                  <ThemedText type="smallBold" numberOfLines={1}>
                    {rowTitle(r)}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {`${dayWords(r.on)}${resWord(r.res) ? ` · ${resWord(r.res)}` : ''}${r.pm ? ' · POTM' : ''}`}
                  </ThemedText>
                </View>
                <ThemedText type="smallBold" style={styles.matchLine}>
                  {rowLine(r)}
                </ThemedText>
              </Pressable>
            );
          })}
          {rows.length > 8 && !all ? (
            <Pressable onPress={() => setAll(true)} accessibilityRole="button" hitSlop={8}>
              <ThemedText type="smallBold" style={{ color: theme.link }}>
                {STATS_COPY.showAll(rows.length)}
              </ThemedText>
            </Pressable>
          ) : null}
          <ThemedText type="small" themeColor="textSecondary">
            {STATS_COPY.matchesNote}
          </ThemedText>
        </Section>
      ) : null}

      {imp && s?.imported ? (
        <Section title="From CricHeroes" right="Self-declared">
          <ThemedText type="small" themeColor="textSecondary">
            Numbers you added yourself. They are shown apart and never added to your TapTurf stats.
          </ThemedText>
          <Tiles title="" tiles={imp.head} />
          <Tiles title={STATS_COPY.batting} tiles={imp.batting} />
          <Tiles title={STATS_COPY.bowling} tiles={imp.bowling} />
          <Tiles title={STATS_COPY.fielding} tiles={imp.fielding} />
          {s.imported.link ? (
            <Pressable onPress={() => void Linking.openURL(s.imported!.link!).catch(() => {})} accessibilityRole="link" hitSlop={8}>
              <ThemedText type="smallBold" style={{ color: theme.link }}>
                See them on CricHeroes ↗
              </ThemedText>
            </Pressable>
          ) : null}
        </Section>
      ) : null}

      <Section title="Every sport you played" right={p ? `${p.numbers.games} ${p.numbers.games === 1 ? 'game' : 'games'}` : undefined}>
        {sports.length ? (
          <View style={styles.grid}>
            {sports.map((x) => (
              <View key={x.key} style={[styles.sport, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
                <Icon name={sportIconName(x.label)} size={22} color={theme.text} />
                <View style={styles.flex}>
                  <ThemedText type="smallBold">{x.label}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {`${x.games} ${x.games === 1 ? 'game' : 'games'}${x.first ? ` · since ${dayWords(x.first).split(' ').slice(2).join(' ')}` : ''}`}
                  </ThemedText>
                </View>
              </View>
            ))}
          </View>
        ) : (
          <ThemedText type="small" themeColor="textSecondary">
            Games you join or host on TapTurf show here, sport by sport.
          </ThemedText>
        )}
        {p ? (
          <Tiles
            title=""
            tiles={[
              { label: 'Hosted', value: String(p.numbers.hosted) },
              { label: 'Turfs', value: String(p.numbers.turfs) },
              { label: 'Cities', value: String(p.numbers.cities) },
              { label: 'Turfers', value: String(p.turfers) },
            ]}
          />
        ) : null}
        <Pressable onPress={() => router.push('/passport')} accessibilityRole="button" hitSlop={8}>
          <ThemedText type="smallBold" style={{ color: theme.link }}>
            Your passport: turfs, cities, people ›
          </ThemedText>
        </Pressable>
      </Section>
    </View>
  );
}

function Section({ title, right, children }: { title: string; right?: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.head}>
        <ThemedText style={styles.h2}>{title}</ThemedText>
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

/** By type of cricket (the website's StatsHero): only once a counted match has a type. */
export function KindBreakdown({ lines }: { lines?: KindLine[] }) {
  const theme = useTheme();
  if (!lines?.length) return null;
  return (
    <View style={styles.tilesWrap}>
      <ThemedText style={styles.h3}>{STATS_COPY.byKind}</ThemedText>
      {lines.map((k) => (
        <View key={k.kind ?? 'none'} style={[styles.kindRow, { borderColor: theme.border }]}>
          <ThemedText type={k.kind ? 'smallBold' : 'small'} themeColor={k.kind ? undefined : 'textSecondary'} style={styles.flex}>
            {k.label}
          </ThemedText>
          <ThemedText type="small">{kindLineWords(k)}</ThemedText>
        </View>
      ))}
    </View>
  );
}

function Tiles({ title, tiles }: { title: string; tiles: StatTile[] }) {
  const theme = useTheme();
  if (!tiles.length) return null;
  return (
    <View style={styles.tilesWrap}>
      {title ? <ThemedText style={styles.h3}>{title}</ThemedText> : null}
      <View style={styles.grid}>
        {tiles.map((t) => (
          <View key={t.label} style={[styles.tile, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
            <ThemedText style={styles.tileNum}>{t.value}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
              {t.label}
            </ThemedText>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { gap: Spacing.four },
  white: { color: '#fff', fontWeight: '800' },
  btn: { borderRadius: Radius.pill, paddingVertical: 12, alignItems: 'center' },
  section: { gap: Spacing.two },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: Spacing.two },
  h2: { fontSize: 20, lineHeight: 26, fontWeight: '800', flexShrink: 1 },
  h3: { fontSize: 15, fontWeight: '800' },
  hero: { flexDirection: 'row', borderWidth: 1, borderRadius: 20, paddingVertical: Spacing.three },
  heroCell: { flex: 1, alignItems: 'center' },
  heroNum: { fontSize: 30, lineHeight: 36, fontWeight: '800' },
  formRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  tilesWrap: { gap: Spacing.one },
  kindRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: Spacing.two, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  tile: { flexBasis: '22%', flexGrow: 1, borderWidth: 1, borderRadius: 14, paddingVertical: Spacing.two, paddingHorizontal: 6, alignItems: 'center' },
  tileNum: { fontSize: 18, fontWeight: '800' },
  empty: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 18, padding: Spacing.three, gap: Spacing.one },
  match: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: Spacing.two },
  matchLine: { maxWidth: '45%', textAlign: 'right' },
  sport: { flexBasis: '47%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: 1, borderRadius: 16, padding: Spacing.two },
  sportIcon: { fontSize: 24, lineHeight: 30 },
});
