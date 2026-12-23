import { Image } from 'expo-image';
import * as Sharing from 'expo-sharing';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Alert, Modal, Platform, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import { Text } from '@/components/app-text';
import { Button } from '@/components/button';
import { Icon } from '@/components/icons';
import { LoginTurf } from '@/components/login-turf';
import { Brand, Spacing } from '@/constants/theme';
import { haptic } from '@/lib/haptics';

/**
 * "My stats" as a picture (the site owner, 22 Dec 2026: "Bro a user should be able to share his stats easily / Give an
 * option in the me tab to share profile as well as stats"): a portrait card in the sign-in screen's colours, from the
 * account's own numbers only (never made up): cricket totals as the Me tab shows them, best figures, and Turfers and
 * medals; a number that is 0 or not known is left out. Shared through the phone's share sheet as a picture, with the
 * profile link as text beside it when the profile is public. Nothing is uploaded.
 */
export type StatsShare = {
  /** The player's own stats (Me tab), or another player's (their public profile). Default: their own. */
  mine?: boolean;
  name: string;
  /** Their profile photo when they have one (the site owner, 23 Dec 2026: "In share stats, can we include profile photo as well if available?"). */
  photo?: string | null;
  username: string | null;
  /** The profile is public ("Let others find and tag me" on), so its link opens for anyone. */
  public: boolean;
  /** "Box cricket" when the Me tab's numbers are for one kind of cricket, else null (all of it). */
  kind: string | null;
  matches: number;
  runs: number;
  wickets: number;
  batBest: string | null;
  bowlBest: string | null;
  sr: string | null;
  econ: string | null;
  fours: number;
  sixes: number;
  catches: number;
  games: number;
  turfers: number;
  medals: number;
  /** Their tournament awards as their public profile shows them (the site owner, 23 Dec 2026: "Also include any tournament awards while sharing the stats"); undefined while still being read. */
  awards?: { title: string; tournament: string; champion: boolean }[];
};

/** Awards drawn on the card; more than this is "+N more". */
export const AWARDS_SHOWN = 3;
const AWARD_LINE = 22;
/** The awards block's height (its heading and lines), so the card grows by exactly that. */
const awardsHeight = (n: number) => (n > 0 ? 30 + AWARD_LINE * (Math.min(n, AWARDS_SHOWN) + (n > AWARDS_SHOWN ? 1 : 0)) : 0);

const FOREST = '#17241C';
const CREAM = '#F6F1E7';
const MUTED = '#9DB8A4';
const GOLD = '#F5C451';
const W = 320;
const H = 548;

export const profileLink = (u: string) => `https://www.tapturf.in/u/${encodeURIComponent(u)}`;

/** The words that go with the picture, and the whole share where a picture cannot go (the web). */
export function statsText(s: StatsShare): string {
  const cricket = s.matches > 0 ? `${s.matches} ${s.matches === 1 ? 'match' : 'matches'}, ${s.runs} ${s.runs === 1 ? 'run' : 'runs'}, ${s.wickets} ${s.wickets === 1 ? 'wicket' : 'wickets'}` : null;
  const whose = s.mine === false ? `${s.name}'s` : 'My';
  const lines = [`${whose} ${s.kind ? `${s.kind.toLowerCase()} ` : ''}stats on TapTurf${cricket ? `: ${cricket}` : ''}.`];
  if (s.batBest || s.bowlBest) lines.push([s.batBest ? `Best batting ${s.batBest}` : null, s.bowlBest ? `best bowling ${s.bowlBest}` : null].filter(Boolean).join(', ') + '.');
  const aw = s.awards ?? [];
  if (aw.length)
    lines.push(
      `Tournament awards: ${aw
        .slice(0, AWARDS_SHOWN)
        .map((a) => `${a.title}, ${a.tournament}`)
        .join('; ')}${aw.length > AWARDS_SHOWN ? ` and ${aw.length - AWARDS_SHOWN} more` : ''}.`,
    );
  if (s.public && s.username) lines.push(profileLink(s.username));
  return lines.join(' ');
}

const n0 = (x: number) => (Number.isFinite(x) && x > 0 ? x : 0);

/** A https photo only; a Google one asked at 256 px (it usually comes at 96, soft at this size), as the website keeps it. */
export function cardPhoto(url: string | null | undefined): string | null {
  if (!url || !/^https:\/\/[^\s]+$/.test(url)) return null;
  return /^https:\/\/lh3\.googleusercontent\.com\//.test(url) ? url.replace(/=s\d+(-c)?$/, '=s256-c') : url;
}

function Card({ s, onPhoto }: { s: StatsShare; onPhoto?: () => void }) {
  const big =
    s.matches > 0
      ? [
          { n: s.matches, label: s.matches === 1 ? 'Match' : 'Matches' },
          { n: s.runs, label: s.runs === 1 ? 'Run' : 'Runs' },
          { n: s.wickets, label: s.wickets === 1 ? 'Wicket' : 'Wickets' },
        ]
      : [
          { n: n0(s.games), label: s.games === 1 ? 'Game' : 'Games' },
          { n: n0(s.turfers), label: s.turfers === 1 ? 'Turfer' : 'Turfers' },
          { n: n0(s.medals), label: s.medals === 1 ? 'Medal' : 'Medals' },
        ].filter((x) => x.n > 0);
  const rows =
    s.matches > 0
      ? [
          s.batBest ? ['Best batting', `${s.batBest}${s.sr && s.sr !== '-' ? `  ·  SR ${s.sr}` : ''}`] : null,
          s.bowlBest ? ['Best bowling', `${s.bowlBest}${s.econ && s.econ !== '-' ? `  ·  Econ ${s.econ}` : ''}`] : null,
          n0(s.fours) || n0(s.sixes) ? ['Boundaries', [n0(s.fours) ? `${s.fours} fours` : null, n0(s.sixes) ? `${s.sixes} sixes` : null].filter(Boolean).join('  ·  ')] : null,
          n0(s.catches) ? ['Fielding', `${s.catches} ${s.catches === 1 ? 'catch' : 'catches'}`] : null,
          n0(s.turfers) || n0(s.medals)
            ? ['On TapTurf', [n0(s.turfers) ? `${s.turfers} ${s.turfers === 1 ? 'Turfer' : 'Turfers'}` : null, n0(s.medals) ? `${s.medals} ${s.medals === 1 ? 'medal' : 'medals'}` : null].filter(Boolean).join('  ·  ')]
            : null,
        ].filter((r): r is string[] => !!r)
      : [];
  const awards = s.awards ?? [];
  return (
    <View style={[styles.card, { height: H + awardsHeight(awards.length) }]}>
      <View style={styles.pic}>
        <LoginTurf width={W} height={120} />
      </View>
      {s.photo ? (
        // Over the turf's lower edge, on the right, so the name keeps its line.
        <View style={styles.photoRing}>
          <Image source={{ uri: s.photo }} style={styles.photo} contentFit="cover" cachePolicy="memory-disk" onLoad={onPhoto} onError={onPhoto} accessibilityLabel={`${s.name}'s photo`} />
        </View>
      ) : null}
      <View style={styles.body}>
        <Text style={[styles.kicker, s.photo ? styles.besidePhoto : null]}>
          {s.matches > 0 ? `${s.mine === false ? 'PLAYER' : 'MY'} ${s.kind ? `${s.kind.toUpperCase()} ` : ''}STATS` : s.mine === false ? 'ON TAPTURF' : 'MY TAPTURF'}
        </Text>
        <Text style={styles.name} numberOfLines={2}>
          {s.name}
        </Text>
        {s.username ? <Text style={styles.handle}>{`@${s.username}`}</Text> : null}
        {big.length ? (
          <View style={styles.big}>
            {big.map((x) => (
              <View key={x.label} style={styles.bigCell}>
                <Text style={styles.bigN}>{x.n}</Text>
                <Text style={styles.bigL}>{x.label}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {rows.map(([k, v]) => (
          <View key={k} style={styles.row}>
            <Text style={styles.rowK}>{k}</Text>
            <Text style={styles.rowV} numberOfLines={1}>
              {v}
            </Text>
          </View>
        ))}
        {awards.length ? (
          <View style={[styles.awards, { height: awardsHeight(awards.length) }]}>
            <Text style={styles.awardsHead}>{awards.length === 1 ? 'TOURNAMENT AWARD' : `TOURNAMENT AWARDS · ${awards.length}`}</Text>
            {awards.slice(0, AWARDS_SHOWN).map((a) => (
              <View key={`${a.tournament}:${a.title}`} style={styles.award}>
                <View style={[styles.awardDot, a.champion && styles.awardDotChamp]}>
                  <Icon name="trophy" size={11} color="#3A2600" />
                </View>
                <Text style={styles.awardText} numberOfLines={1}>
                  <Text style={styles.awardTitle}>{a.title}</Text>
                  {`  ·  ${a.tournament}`}
                </Text>
              </View>
            ))}
            {awards.length > AWARDS_SHOWN ? <Text style={styles.awardMore}>{`+${awards.length - AWARDS_SHOWN} more on tapturf.in`}</Text> : null}
          </View>
        ) : null}
        <Text style={styles.foot}>{s.public && s.username ? `tapturf.in/u/${s.username}` : 'tapturf.in'}</Text>
      </View>
    </View>
  );
}

/** The card in a sheet, with Share. */
export function StatsCardSheet({ stats, onClose }: { stats: StatsShare; onClose: () => void }) {
  const shot = useRef<ComponentRef<typeof View>>(null);
  const [busy, setBusy] = useState(false);
  // The photo must be drawn, and the awards read, before the picture is taken: Share waits for both (4 s at most; then
  // the card is shared as it is, without what did not come).
  const [photoReady, setPhotoReady] = useState(!stats.photo);
  const [waited, setWaited] = useState(false);
  const ready = waited || (photoReady && stats.awards !== undefined);
  useEffect(() => {
    if (ready) return;
    const t = setTimeout(() => setWaited(true), 4000);
    return () => clearTimeout(t);
  }, [ready]);
  const share = async () => {
    setBusy(true);
    try {
      if (Platform.OS === 'web') {
        await Share.share({ message: statsText(stats) });
        return;
      }
      const uri = shot.current ? await captureRef(shot, { format: 'png', quality: 1, result: 'tmpfile' }) : null;
      if (!uri || !(await Sharing.isAvailableAsync())) throw new Error('no share');
      haptic.tap();
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: stats.mine === false ? `${stats.name}'s TapTurf stats` : 'My TapTurf stats' });
    } catch {
      Alert.alert('Could not share it', 'Take a screenshot of the card instead.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.scrim}>
        <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
          <ScrollView contentContainerStyle={styles.sheet} showsVerticalScrollIndicator={false}>
            <View ref={shot} collapsable={false}>
              <Card s={stats} onPhoto={() => setPhotoReady(true)} />
            </View>
            <View style={styles.buttons}>
              <Button label={busy || !ready ? 'Getting it ready…' : 'Share'} onPress={() => void share()} disabled={busy || !ready} />
              {stats.public && stats.username ? (
                <Button
                  label="Share the words and link instead"
                  variant="secondary"
                  onPress={() => {
                    haptic.tap();
                    void Share.share({ message: statsText(stats) }).catch(() => {});
                  }}
                />
              ) : null}
              <Pressable onPress={onClose} accessibilityRole="button" style={styles.close} hitSlop={8}>
                <Text style={styles.closeText}>Close</Text>
              </Pressable>
            </View>
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(5,9,6,0.85)', alignItems: 'center', justifyContent: 'center' },
  safe: { flex: 1, alignSelf: 'stretch' },
  sheet: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.three, paddingVertical: Spacing.three },
  card: { width: W, borderRadius: 28, overflow: 'hidden', backgroundColor: FOREST },
  pic: { height: 120, overflow: 'hidden' },
  photoRing: { position: 'absolute', top: 72, right: Spacing.four, width: 92, height: 92, borderRadius: 46, padding: 3, backgroundColor: CREAM, zIndex: 1 },
  photo: { width: 86, height: 86, borderRadius: 43 },
  // The header line stops short of the photo (a long match type wraps under it instead of running behind it).
  besidePhoto: { paddingRight: 104 },
  body: { flex: 1, padding: Spacing.four, gap: 6 },
  kicker: { color: MUTED, fontSize: 11, fontWeight: '800', letterSpacing: 2 },
  name: { color: CREAM, fontSize: 28, lineHeight: 32, fontWeight: '900', letterSpacing: -0.6 },
  handle: { color: 'rgba(246,241,231,0.75)', fontSize: 14, fontWeight: '700' },
  big: { flexDirection: 'row', marginTop: Spacing.two, marginBottom: Spacing.one, backgroundColor: 'rgba(0,0,0,0.22)', borderRadius: 18, paddingVertical: 12 },
  bigCell: { flex: 1, alignItems: 'center' },
  bigN: { color: Brand.lilac, fontSize: 30, lineHeight: 34, fontWeight: '900' },
  bigL: { color: MUTED, fontSize: 12, fontWeight: '700' },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.two, paddingVertical: 4, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(246,241,231,0.18)' },
  rowK: { color: MUTED, fontSize: 13, fontWeight: '700' },
  rowV: { color: CREAM, fontSize: 13, fontWeight: '800', flexShrink: 1, textAlign: 'right' },
  awards: { marginTop: Spacing.two, gap: 2 },
  awardsHead: { color: GOLD, fontSize: 10, fontWeight: '800', letterSpacing: 1.6, height: 26, lineHeight: 26 },
  award: { flexDirection: 'row', alignItems: 'center', gap: 8, height: AWARD_LINE - 2 },
  awardDot: { width: 18, height: 18, borderRadius: 9, backgroundColor: '#E9D9A6', alignItems: 'center', justifyContent: 'center' },
  awardDotChamp: { backgroundColor: GOLD },
  awardText: { color: 'rgba(246,241,231,0.82)', fontSize: 13, fontWeight: '600', flexShrink: 1 },
  awardTitle: { color: CREAM, fontWeight: '800' },
  awardMore: { color: MUTED, fontSize: 12, fontWeight: '700', height: AWARD_LINE - 2, lineHeight: AWARD_LINE - 2, paddingLeft: 26 },
  foot: { color: 'rgba(246,241,231,0.6)', fontSize: 12, fontWeight: '700', marginTop: 'auto' },
  buttons: { width: W, gap: Spacing.two, alignItems: 'stretch' },
  close: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 16 },
  closeText: { color: CREAM, fontSize: 15, fontWeight: '700' },
});
