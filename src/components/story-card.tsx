import * as Sharing from 'expo-sharing';
import { useRef, useState, type ComponentRef } from 'react';
import { Alert, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import { Text } from '@/components/app-text';
import { Button } from '@/components/button';
import { LoginTurf } from '@/components/login-turf';
import { Spacing } from '@/constants/theme';
import { haptic } from '@/lib/haptics';

/**
 * "My TapTurf story so far" (the site owner, 15 Dec 2026, for people who were on tapturf.in before the app: "a shareable
 * picture card of their TapTurf story so far"). A portrait card in the sign-in screen's colours, from the account's
 * real numbers only (never made up): the name, since when, games, Turfers, medals; a number that is 0 is left out.
 * Shared as a picture through the phone's share sheet (Instagram story, WhatsApp...). Nothing is uploaded.
 */
export type Story = { name: string; username: string | null; since: string; games: number; people: number; medals: number };

const FOREST = '#17241C';
const CREAM = '#F6F1E7';
const MUTED = '#9DB8A4';
const W = 320;
const H = 480;

const sinceWords = (iso: string) => {
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }) : null;
};

function Card({ s }: { s: Story }) {
  const since = sinceWords(s.since);
  const stats = [
    { n: s.games, label: s.games === 1 ? 'game' : 'games' },
    { n: s.people, label: s.people === 1 ? 'Turfer' : 'Turfers' },
    { n: s.medals, label: s.medals === 1 ? 'medal' : 'medals' },
  ].filter((x) => x.n > 0);
  return (
    <View style={styles.card}>
      <View style={styles.pic}>
        <LoginTurf width={W} height={200} />
      </View>
      <View style={styles.body}>
        <Text style={styles.kicker}>MY TAPTURF STORY</Text>
        <Text style={styles.name} numberOfLines={2}>
          {s.name}
        </Text>
        {since ? <Text style={styles.since}>{`On TapTurf since ${since}`}</Text> : null}
        {stats.length ? (
          <View style={styles.stats}>
            {stats.map((x) => (
              <View key={x.label} style={styles.stat}>
                <Text style={styles.statN}>{x.n}</Text>
                <Text style={styles.statL}>{x.label}</Text>
              </View>
            ))}
          </View>
        ) : null}
        <Text style={styles.foot}>{s.username ? `tapturf.in/u/${s.username}` : 'tapturf.in'}</Text>
      </View>
    </View>
  );
}

/** The card in a sheet, with Share. */
export function StoryCardSheet({ story, onClose }: { story: Story; onClose: () => void }) {
  const shot = useRef<ComponentRef<typeof View>>(null);
  const [busy, setBusy] = useState(false);
  const share = async () => {
    setBusy(true);
    try {
      const uri = shot.current ? await captureRef(shot, { format: 'png', quality: 1, result: 'tmpfile' }) : null;
      if (!uri) throw new Error('no picture');
      if (Platform.OS === 'web' || !(await Sharing.isAvailableAsync())) throw new Error('no share');
      haptic.tap();
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'My TapTurf story' });
    } catch {
      Alert.alert('Could not share it', 'Take a screenshot of the card instead.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.scrim}>
        <SafeAreaView style={styles.sheet} edges={['top', 'bottom']}>
          <View ref={shot} collapsable={false}>
            <Card s={story} />
          </View>
          <View style={styles.buttons}>
            <Button label={busy ? 'Getting it ready…' : 'Share'} onPress={() => void share()} disabled={busy} />
            <Pressable onPress={onClose} accessibilityRole="button" style={styles.close} hitSlop={8}>
              <Text style={styles.closeText}>Close</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(5,9,6,0.85)', alignItems: 'center', justifyContent: 'center' },
  sheet: { alignItems: 'center', gap: Spacing.three },
  card: { width: W, height: H, borderRadius: 28, overflow: 'hidden', backgroundColor: FOREST },
  pic: { height: 200, overflow: 'hidden' },
  body: { flex: 1, padding: Spacing.four, gap: 6 },
  kicker: { color: MUTED, fontSize: 11, fontWeight: '800', letterSpacing: 2 },
  name: { color: CREAM, fontSize: 30, lineHeight: 34, fontWeight: '900', letterSpacing: -0.8 },
  since: { color: 'rgba(246,241,231,0.75)', fontSize: 14 },
  stats: { flexDirection: 'row', gap: Spacing.four, marginTop: Spacing.two },
  stat: { gap: 0 },
  statN: { color: CREAM, fontSize: 30, lineHeight: 34, fontWeight: '900' },
  statL: { color: MUTED, fontSize: 12, fontWeight: '700' },
  foot: { color: 'rgba(246,241,231,0.6)', fontSize: 12, fontWeight: '700', marginTop: 'auto' },
  buttons: { width: W, gap: Spacing.two, alignItems: 'stretch' },
  close: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 16 },
  closeText: { color: CREAM, fontSize: 15, fontWeight: '700' },
});
