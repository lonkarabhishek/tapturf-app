import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { keepPaused, pauseState, type PauseState } from '@/lib/auctionApi';
import { haptic } from '@/lib/haptics';

/**
 * The desk's note on a paused auction (the site owner, 15 Dec 2026: paused more than 24 hours, warn the organiser,
 * else finish it; the database does both, 20270117_auction_pause_watch.sql). Says when it would be marked finished,
 * with Resume and Keep paused (the 24 hours start again). Loud once the organiser has been warned, quiet before.
 */
const when = (iso: string) => {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  return d.toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
};

export function AuctionPauseBanner({ code, secret, rev, busy, onResume }: { code: string; secret: string; rev: number; busy: boolean; onResume: () => void }) {
  const theme = useTheme();
  const [s, setS] = useState<PauseState | null>(null);
  const [keeping, setKeeping] = useState(false);
  const [kept, setKept] = useState(false);
  useEffect(() => {
    let live = true;
    void pauseState(code, secret).then((x) => live && setS(x));
    return () => {
      live = false;
    };
  }, [code, secret, rev]);
  if (!s || !s.paused || !s.watched) return null;
  const keep = async () => {
    setKeeping(true);
    const ok = await keepPaused(code, secret);
    setKeeping(false);
    if (ok) {
      haptic.success();
      setKept(true);
      setS(await pauseState(code, secret));
    }
  };
  return (
    <Card style={s.warned ? { borderColor: theme.warning, borderWidth: 1.5 } : undefined}>
      <ThemedText type="smallBold">{s.warned ? 'This auction will be marked finished' : 'Paused'}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {s.warned
          ? `It has been paused for a day. If nothing changes, it is marked finished on ${when(s.finishAt)}. Players nobody bought stay unsold.`
          : `If it stays paused with no change, you get a reminder on ${when(s.warnAt)}, and it is marked finished a day after that.`}
      </ThemedText>
      {kept ? (
        <ThemedText type="small" style={{ color: theme.link }}>
          Kept paused. The 24 hours start again.
        </ThemedText>
      ) : null}
      <View style={styles.row}>
        <View style={styles.flex}>
          <Button label="Resume" onPress={onResume} disabled={busy} />
        </View>
        <View style={styles.flex}>
          <Button label={keeping ? 'Keeping…' : 'Keep paused'} variant="secondary" onPress={() => void keep()} disabled={keeping || busy} />
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.two },
  flex: { flex: 1 },
});
