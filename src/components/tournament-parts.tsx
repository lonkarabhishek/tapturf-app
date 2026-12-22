import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { ThemedText } from '@/components/themed-text';
import { Avatar, openPlayer } from '@/components/player-stats-sheet';
import { fetchPublicProfile } from '@/lib/profile';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { qualifyWord, type Resolution } from '@/shared/tournament/standings';
import { awardRows, NO_LEADERS, type AwardLeaders, type AwardRow } from '@/shared/tournament/awards';
import type { Tournament } from '@/shared/tournament/types';

/** Points table, live score's tournament strip and awards: shared by the tournament page and a live score. */

const nrr = (x: number | null) => (x == null ? '-' : `${x >= 0 ? '+' : ''}${x.toFixed(3)}`);

function TableLine({ cells, bold, dim, mark }: { cells: string[]; bold?: boolean; dim?: boolean; mark?: boolean }) {
  const theme = useTheme();
  return (
    <View style={[styles.tr, mark && { backgroundColor: theme.backgroundSelected }]}>
      {cells.map((c, i) => (
        <ThemedText
          key={i}
          type={bold || mark ? 'smallBold' : 'small'}
          themeColor={dim ? 'textSecondary' : undefined}
          style={i === 0 ? styles.tName : i === cells.length - 1 ? styles.tNrr : styles.tNum}
          numberOfLines={2}>
          {c}
        </ThemedText>
      ))}
    </View>
  );
}

/** The points table. limit: only the top rows with a "Full table" link. mark: team ids to highlight (the two playing). */
export function PointsTable({ res, t, limit, mark, onMore, title }: { res: Resolution; t: Tournament; limit?: number; mark?: number[]; onMore?: () => void; title?: string }) {
  const theme = useTheme();
  const rows = limit ? res.table.slice(0, limit) : res.table;
  // Tie and no-result columns only when some team has one.
  const ties = res.table.some((r) => r.tied > 0);
  const nrs = res.table.some((r) => r.nr > 0);
  if (!rows.length) return null;
  return (
    <Card onPress={onMore} accessibilityLabel={onMore ? 'Open the full points table' : undefined}>
      {title || onMore ? (
        <View style={styles.between}>
          <ThemedText type="smallBold">{title ?? 'Points table'}</ThemedText>
          {onMore ? (
            <ThemedText type="small" style={{ color: theme.link }}>
              Full table ›
            </ThemedText>
          ) : null}
        </View>
      ) : null}
      {res.series ? <ThemedText type="smallBold">{res.series.line}</ThemedText> : null}
      <TableLine cells={['Team', 'P', 'W', 'L', ...(ties ? ['T'] : []), ...(nrs ? ['NR'] : []), 'Pts', 'NRR']} dim />
      {rows.map((row, i) => (
        <TableLine
          key={row.id}
          cells={[`${i + 1}. ${row.team}`, String(row.played), String(row.won), String(row.lost), ...(ties ? [String(row.tied)] : []), ...(nrs ? [String(row.nr)] : []), String(row.points), nrr(row.nrr)]}
          bold={res.qualify > 0 && i < res.qualify}
          mark={mark?.includes(row.id)}
        />
      ))}
      {!limit && res.qualify > 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          Top {res.qualify} {qualifyWord(t.settings.playoffs, res.qualify)}. Ties and no results: {t.settings.points.tie} and {t.settings.points.nr} points.
        </ThemedText>
      ) : null}
    </Card>
  );
}

/** A strip at the top of a live score: which tournament and which match, tap to open it. */
export function TournamentStrip({ code, name, match }: { code: string; name: string; match: string | null }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/tournament/[code]', params: { code } })}
      accessibilityRole="link"
      accessibilityLabel={`${name}${match ? `, ${match}` : ''}. Open the tournament`}
      style={({ pressed }) => [styles.strip, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && styles.pressed]}>
      <View style={[styles.stripMark, { backgroundColor: theme.accent }]} />
      <View style={styles.flex}>
        <ThemedText style={[styles.kicker, { color: theme.textSecondary }]}>TOURNAMENT</ThemedText>
        <ThemedText type="smallBold" numberOfLines={1}>
          {match ? `${name} · ${match}` : name}
        </ThemedText>
      </View>
      <ThemedText style={[styles.chev, { color: theme.textSecondary }]}>›</ThemedText>
    </Pressable>
  );
}

export type AwardCard = { key: string; title: string; name: string | null; sub: string | null; label?: string | null; /** A tagged player's username: the card opens their stats. */ tag?: string | null };

/** A tagged award winner's photo, from their public profile (cached for the app's run). */
const photoCache = new Map<string, string | null>();
export function useProfilePhoto(u: string | null | undefined): string | null {
  const [photo, setPhoto] = useState<string | null>(u ? (photoCache.get(u) ?? null) : null);
  useEffect(() => {
    if (!u || photoCache.has(u)) return;
    let live = true;
    void fetchPublicProfile(u).then((r) => {
      const ph = r.ok && 'profile' in r ? r.profile.photo : null;
      photoCache.set(u, ph);
      if (live) setPhoto(ph);
    });
    return () => {
      live = false;
    };
  }, [u]);
  return photo;
}

/**
 * Awards as cards (the site owner, 16 Dec 2026: "show awards nicely, show user picture if available else show dummy
 * profile pic"): the first one big on lilac, the rest two across, each with the player's picture (their profile photo
 * when they are on TapTurf, else a default picture) and a tap that opens the player. Nothing when there are none.
 */
export function AwardCards({ cards, heading = 'Awards' }: { cards: AwardCard[]; heading?: string }) {
  const theme = useTheme();
  if (!cards.length) return null;
  const [first, ...rest] = cards;
  const open = (c: AwardCard) => (c.name ? openPlayer({ tag: c.tag, name: c.name, lines: c.sub ? [`${c.title}: ${c.sub}`] : [] }) : undefined);
  return (
    <View style={styles.awards}>
      <ThemedText style={styles.h}>{heading}</ThemedText>
      <Pressable
        disabled={!first.name}
        onPress={() => open(first)}
        accessibilityRole={first.name ? 'button' : undefined}
        accessibilityLabel={`${first.title}: ${first.name ?? 'to be named'}${first.name ? '. Open the player' : ''}`}
        style={({ pressed }) => [styles.big, styles.bigRow, pressed && styles.pressed]}>
        <AwardPhoto c={first} size={64} />
        <View style={styles.flex}>
          <ThemedText style={styles.bigKicker}>{first.title.toUpperCase()}</ThemedText>
          <ThemedText style={styles.bigName} numberOfLines={2}>
            {first.name ?? 'To be named'}
          </ThemedText>
          {first.sub ? <ThemedText style={styles.bigSub}>{first.sub}</ThemedText> : null}
          {first.label ? <ThemedText style={styles.bigLabel}>{first.label}</ThemedText> : null}
          {first.tag ? <ThemedText style={styles.bigSub}>{`@${first.tag} ›`}</ThemedText> : null}
        </View>
      </Pressable>
      {rest.length ? (
        <View style={styles.grid}>
          {rest.map((c) => (
            <Pressable
              key={c.key}
              disabled={!c.name}
              onPress={() => open(c)}
              accessibilityRole={c.name ? 'button' : undefined}
              accessibilityLabel={`${c.title}: ${c.name ?? 'to be named'}${c.name ? '. Open the player' : ''}`}
              style={({ pressed }) => [styles.small, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && styles.pressed]}>
              <View style={styles.smallHead}>
                <AwardPhoto c={c} size={36} />
                <ThemedText style={[styles.kicker, styles.flex, { color: theme.textSecondary }]} numberOfLines={2}>
                  {c.title.toUpperCase()}
                </ThemedText>
              </View>
              <ThemedText type="smallBold" numberOfLines={2} style={!c.name ? { color: theme.textSecondary } : undefined}>
                {c.name ?? 'To be named'}
              </ThemedText>
              {c.sub ? (
                <ThemedText type="small" themeColor="textSecondary" numberOfLines={3}>
                  {c.sub}
                </ThemedText>
              ) : null}
              {c.label ? (
                <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
                  {c.label}
                </ThemedText>
              ) : null}
              {c.tag ? <ThemedText type="small" style={{ color: theme.link }}>{`@${c.tag} ›`}</ThemedText> : null}
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function AwardPhoto({ c, size }: { c: AwardCard; size: number }) {
  const photo = useProfilePhoto(c.tag);
  return <Avatar name={c.name ?? '?'} photo={photo} size={size} />;
}

/**
 * A tournament's awards as cards, as the website shows them: the winner the organiser named, else who leads on the
 * scorecards (from tapturf.in's /awards read: "Top of the scorecards" once every match is played, "Leading" before).
 */
export function tournamentAwardCards(t: Tournament, res: Resolution, leaders: AwardLeaders = NO_LEADERS): AwardCard[] {
  const teamName = (id: number | null) => (id == null ? null : (t.teams.find((x) => x.id === id)?.name ?? null));
  const rows: AwardRow[] = awardRows(t.settings.awards, t.settings.format, leaders, { over: res.played === res.total || !!res.champion, teamName });
  return rows.filter((r) => r.key !== 'match').map((r) => ({ key: r.key, title: r.title, name: r.name, sub: [r.team, r.text].filter(Boolean).join(' · ') || null, label: r.label }));
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tr: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: 4, borderRadius: 8 },
  tName: { flex: 1 },
  tNum: { width: 28, textAlign: 'right' },
  tNrr: { width: 56, textAlign: 'right' },
  strip: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderRadius: 16, borderWidth: 1, paddingVertical: 10, paddingRight: Spacing.three, overflow: 'hidden', minHeight: 56 },
  stripMark: { width: 5, alignSelf: 'stretch', borderTopRightRadius: 4, borderBottomRightRadius: 4 },
  pressed: { opacity: 0.7 },
  kicker: { fontSize: 11, lineHeight: 14, fontWeight: 800, letterSpacing: 0.8 },
  chev: { fontSize: 22, lineHeight: 26 },
  awards: { gap: Spacing.two },
  h: { fontSize: 18, lineHeight: 24, fontWeight: 800 },
  big: { backgroundColor: Brand.lilac, borderRadius: 22, padding: Spacing.three, gap: 2 },
  bigRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  smallHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  bigKicker: { color: Brand.onAccent, fontSize: 11, lineHeight: 14, fontWeight: 900, letterSpacing: 1, opacity: 0.75 },
  bigName: { color: Brand.onAccent, fontSize: 24, lineHeight: 30, fontWeight: 900 },
  bigSub: { color: Brand.onAccent, fontSize: 14, lineHeight: 20, fontWeight: 600, opacity: 0.85 },
  bigLabel: { color: Brand.onAccent, fontSize: 12, lineHeight: 16, fontWeight: 700, opacity: 0.7, marginTop: 2 },
  label: { fontSize: 11, lineHeight: 15, fontStyle: 'italic' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  small: { width: '48%', flexGrow: 1, borderRadius: Radius.card, borderWidth: 1, padding: 12, gap: 2 },
});
