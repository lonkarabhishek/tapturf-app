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
import { KindSelect } from '@/components/kind-chips';
import type { MatchKind } from '@/shared/cricket/kind';
import { IMPORT_COPY, importedTiles, SOURCE_COPY } from '@/shared/stats/imported';

/**
 * A tagged player's stats in a sheet (the site owner, 16 Dec 2026: "when a player is tagged in an auction or score
 * or tournament, show a nice stats, we have upload from cricheroes as well with self declaration so nicely show").
 * Opened from anywhere with openPlayerStats(username); PlayerStatsHost, in the root layout, draws it. What it shows
 * is what the player's public profile shows (profile_get, GET /api/profile/<u>): their TapTurf numbers first, by
 * type of cricket when they have one, then their CricHeroes numbers apart, marked self-declared. A profile that is
 * not public shows nothing about them.
 */
/** A player of one match who is not on TapTurf (or not linked): what that match says about them. */
export type MatchPlayer = { name: string; team: string | null; lines: string[]; match: string };
let open: string | MatchPlayer | null = null;
const listeners = new Set<() => void>();
const set = (u: string | MatchPlayer | null) => {
  open = u;
  listeners.forEach((l) => l());
};

/**
 * A tap on a player's name anywhere a score shows (the site owner, 16 Dec 2026: "if user comes and sees a score, and
 * wants to see the player, he should be able to click and see"). A player with a public TapTurf profile opens that
 * profile; anyone else opens a sheet with what this match says about them.
 */
export function openPlayer(p: { tag?: string | null; name: string; team?: string | null; lines?: string[]; match?: string }) {
  haptic.select();
  if (p.tag && USERNAME_RE.test(p.tag)) {
    router.push({ pathname: '/u/[username]', params: { username: p.tag.toLowerCase() } });
    return;
  }
  set({ name: p.name, team: p.team ?? null, lines: p.lines ?? [], match: p.match ?? '' });
}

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
  if (typeof u !== 'string') return <MatchPlayerSheet p={u} onClose={() => set(null)} />;
  return <PlayerStatsSheet key={u} username={u} onClose={() => set(null)} />;
}

function MatchPlayerSheet({ p, onClose }: { p: MatchPlayer; onClose: () => void }) {
  const theme = useTheme();
  return (
    <Modal transparent animationType="slide" visible onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { backgroundColor: theme.background }]}>
        <ScrollView contentContainerStyle={styles.body}>
          <View style={styles.head}>
            <Avatar name={p.name} size={56} />
            <View style={styles.flex}>
              <ThemedText type="subtitle" numberOfLines={1}>
                {p.name}
              </ThemedText>
              {p.team ? (
                <ThemedText type="small" themeColor="textSecondary">
                  {p.team}
                </ThemedText>
              ) : null}
            </View>
          </View>
          <ThemedText type="smallBold">{p.match ? `In ${p.match}` : 'In this match'}</ThemedText>
          {p.lines.length ? (
            p.lines.map((l) => (
              <View key={l} style={[styles.cellLine, { backgroundColor: theme.backgroundElement }]}>
                <ThemedText>{l}</ThemedText>
              </View>
            ))
          ) : (
            <ThemedText type="small" themeColor="textSecondary">
              Did not bat or bowl in this match.
            </ThemedText>
          )}
          <ThemedText type="small" themeColor="textSecondary">
            {`${p.name.split(' ')[0]} is not on TapTurf with a public profile yet, so this is only what this scorecard says. When a scorer tags a player's TapTurf profile, their name opens their profile and their stats add up.`}
          </ThemedText>
          <View style={styles.buttons}>
            <Button label="Close" variant="secondary" onPress={onClose} />
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

/** A round picture: the photo when there is one, else the name's first letter on a soft colour (a default picture). */
export function Avatar({ name, photo, size = 44 }: { name: string; photo?: string | null; size?: number }) {
  const theme = useTheme();
  if (photo) return <Image source={{ uri: photo }} style={{ width: size, height: size, borderRadius: size / 2 }} contentFit="cover" accessibilityIgnoresInvertColors />;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: theme.backgroundSelected, alignItems: 'center', justifyContent: 'center' }}>
      <ThemedText style={{ fontSize: size * 0.42, lineHeight: size * 0.5, fontWeight: '800', color: theme.textSecondary }}>{(name.trim()[0] ?? '?').toUpperCase()}</ThemedText>
    </View>
  );
}

type Got = { kind: 'loading' } | { kind: 'hidden' } | { kind: 'error' } | { kind: 'ok'; p: PublicProfile; x: ProfileExtras | null };

function PlayerStatsSheet({ username, onClose }: { username: string; onClose: () => void }) {
  const theme = useTheme();
  const [got, setGot] = useState<Got>({ kind: 'loading' });
  const [kind, setKind] = useState<MatchKind | null>(null);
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
  const kinds = got.kind === 'ok' ? (got.x?.careerByKind ?? []) : [];
  const picked = kind ? kinds.find((k) => k.kind === kind) : undefined;
  const c = got.kind === 'ok' ? (picked?.career ?? got.x?.career) : null;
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
              {got.kind === 'ok' && got.x?.career ? (
                <KindSelect kinds={kinds.map((k) => ({ kind: k.kind, matches: k.career.matches }))} total={got.x.career.matches} value={kind} onChange={setKind} align="start" inline />
              ) : null}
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
  cellLine: { borderRadius: Radius.card, paddingVertical: 10, paddingHorizontal: Spacing.three },
});
