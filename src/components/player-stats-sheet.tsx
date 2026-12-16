import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { fetchProfileExtras, fetchPublicProfile, USERNAME_RE, type ProfileExtras, type PublicProfile } from '@/lib/profile';
import { kindLineWords, STATS_COPY } from '@/shared/stats/career';
import { IMPORT_COPY, importedTiles, SOURCE_COPY } from '@/shared/stats/imported';

/**
 * A tagged player's stats in a sheet (the site owner, 16 Dec 2026: "when a player is tagged in an auction or score
 * or tournament, show a nice stats, we have upload from cricheroes as well with self declaration so nicely show").
 * Opened from anywhere with openPlayerStats(username); PlayerStatsHost, in the root layout, draws it. What it shows
 * is what the player's public profile shows (profile_get, GET /api/profile/<u>): their TapTurf numbers first, by
 * type of cricket when they have one, then their CricHeroes numbers apart, marked self-declared. A profile that is
 * not public shows nothing about them.
 */
let open: string | null = null;
const listeners = new Set<() => void>();
const set = (u: string | null) => {
  open = u;
  listeners.forEach((l) => l());
};

/** Open the stats sheet for a tagged player. */
export function openPlayerStats(username: string) {
  if (!USERNAME_RE.test(username)) return;
  haptic.select();
  set(username.toLowerCase());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function PlayerStatsHost() {
  const u = useSyncExternalStore(
    subscribe,
    () => open,
    () => null,
  );
  if (!u) return null;
  return <PlayerStatsSheet key={u} username={u} onClose={() => set(null)} />;
}

type Got = { kind: 'loading' } | { kind: 'hidden' } | { kind: 'error' } | { kind: 'ok'; p: PublicProfile; x: ProfileExtras | null };

function PlayerStatsSheet({ username, onClose }: { username: string; onClose: () => void }) {
  const theme = useTheme();
  const [got, setGot] = useState<Got>({ kind: 'loading' });
  useEffect(() => {
    let live = true;
    void (async () => {
      let r = await fetchPublicProfile(username);
      if (r.ok && 'movedTo' in r) r = await fetchPublicProfile(r.movedTo);
      if (!live) return;
      if (!r.ok) return setGot(r.missing ? { kind: 'hidden' } : { kind: 'error' });
      if (!('profile' in r)) return setGot({ kind: 'hidden' });
      const x = await fetchProfileExtras(r.profile.u);
      if (live) setGot({ kind: 'ok', p: r.profile, x });
    })();
    return () => {
      live = false;
    };
  }, [username]);

  const first = got.kind === 'ok' ? got.p.name.split(' ')[0] || got.p.name : '';
  const c = got.kind === 'ok' ? got.x?.career : null;
  const imp = got.kind === 'ok' && got.x?.imported ? importedTiles(got.x.imported.n) : null;
  const cell = (n: string | number, label: string) => (
    <View style={[styles.cell, { backgroundColor: theme.backgroundElement }]}>
      <ThemedText style={styles.num}>{typeof n === 'number' ? n.toLocaleString('en-IN') : n}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
    </View>
  );

  return (
    <Modal transparent animationType="slide" visible onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { backgroundColor: theme.background }]}>
        <ScrollView contentContainerStyle={styles.body}>
          {got.kind === 'loading' ? <ActivityIndicator style={styles.pad} /> : null}
          {got.kind === 'hidden' ? <ThemedText style={styles.pad}>This player&apos;s profile isn&apos;t public, so their stats aren&apos;t shown.</ThemedText> : null}
          {got.kind === 'error' ? <ThemedText style={styles.pad}>Could not load this player. Try again in a moment.</ThemedText> : null}
          {got.kind === 'ok' ? (
            <>
              <View style={styles.head}>
                {got.p.photo ? <Image source={{ uri: got.p.photo }} style={styles.photo} contentFit="cover" /> : <View style={[styles.photo, { backgroundColor: theme.backgroundSelected }]} />}
                <View style={styles.flex}>
                  <ThemedText type="subtitle" numberOfLines={1}>
                    {got.p.name}
                    {got.p.verified ? ' ✓' : ''}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">{`@${got.p.u}`}</ThemedText>
                </View>
              </View>

              <View style={styles.titleRow}>
                <ThemedText type="smallBold">{SOURCE_COPY.tapturf}</ThemedText>
              </View>
              <View style={styles.row}>
                {cell(c?.matches ?? 0, 'Matches')}
                {cell(c?.bat.runs ?? 0, 'Runs')}
                {cell(c?.bowl.wickets ?? 0, 'Wickets')}
              </View>
              {c ? (
                <View style={styles.row}>
                  {cell(c.bat.best ?? '-', 'Best score')}
                  {cell(c.bat.sr ?? '-', 'Strike rate')}
                  {cell(c.bowl.best ?? '-', 'Best bowling')}
                </View>
              ) : null}
              {c?.byKind?.length ? (
                <View style={styles.kinds}>
                  <ThemedText type="small" themeColor="textSecondary">
                    {STATS_COPY.byKind}
                  </ThemedText>
                  {c.byKind.map((k) => (
                    <View key={k.kind ?? 'none'} style={[styles.kindRow, { borderColor: theme.border }]}>
                      <ThemedText type={k.kind ? 'smallBold' : 'small'} style={styles.flex}>
                        {k.label}
                      </ThemedText>
                      <ThemedText type="small">{kindLineWords(k)}</ThemedText>
                    </View>
                  ))}
                </View>
              ) : null}
              <ThemedText type="small" themeColor="textSecondary">
                {c ? SOURCE_COPY.tapturfLine(first) : `No matches scored on TapTurf with ${first} tagged yet.`}
              </ThemedText>

              {got.x?.imported && imp ? (
                <View style={[styles.imported, { borderColor: theme.border }]}>
                  <View style={styles.titleRow}>
                    <ThemedText type="smallBold">{IMPORT_COPY.heading}</ThemedText>
                    <View style={[styles.badge, { backgroundColor: theme.backgroundSelected }]}>
                      <ThemedText type="small">{IMPORT_COPY.badge}</ThemedText>
                    </View>
                  </View>
                  <View style={styles.row}>
                    {[...imp.head, ...imp.batting, ...imp.bowling].slice(0, 6).map((t) => (
                      <View key={t.label} style={[styles.cellSmall, { backgroundColor: theme.backgroundElement }]}>
                        <ThemedText style={styles.numSmall}>{t.value}</ThemedText>
                        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                          {t.label}
                        </ThemedText>
                      </View>
                    ))}
                  </View>
                  <ThemedText type="small" themeColor="textSecondary">
                    {IMPORT_COPY.line(first)}
                  </ThemedText>
                </View>
              ) : null}

              <View style={styles.buttons}>
                <Button
                  label="Open full profile"
                  onPress={() => {
                    const u = got.p.u;
                    onClose();
                    router.push({ pathname: '/u/[username]', params: { username: u } });
                  }}
                />
              </View>
            </>
          ) : null}
          <View style={styles.buttons}>
            <Button label="Close" variant="secondary" onPress={onClose} />
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { maxHeight: '85%', borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  body: { padding: Spacing.four, gap: Spacing.three },
  pad: { paddingVertical: Spacing.four, textAlign: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  photo: { width: 56, height: 56, borderRadius: 28 },
  flex: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  cell: { flexGrow: 1, flexBasis: '30%', borderRadius: Radius.card, paddingVertical: Spacing.two, alignItems: 'center' },
  num: { fontSize: 24, lineHeight: 30, fontWeight: '800' },
  cellSmall: { flexGrow: 1, flexBasis: '30%', borderRadius: Radius.card, paddingVertical: 6, paddingHorizontal: 4, alignItems: 'center' },
  numSmall: { fontSize: 17, lineHeight: 22, fontWeight: '700' },
  kinds: { gap: 2 },
  kindRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: Spacing.two, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  imported: { borderWidth: 1, borderStyle: 'dashed', borderRadius: Radius.card, padding: Spacing.three, gap: Spacing.two },
  badge: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  buttons: { flexDirection: 'row' },
});
