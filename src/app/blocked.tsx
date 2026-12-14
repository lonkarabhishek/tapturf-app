import { Image } from 'expo-image';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Empty } from '@/components/me-parts';
import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { BLOCK_COPY, fetchBlocks, setBlock, type Blocked } from '@/lib/blocks';

/** The people I block, newest first, each with Unblock (Settings, Blocked players). */
export default function BlockedScreen() {
  const theme = useTheme();
  const [list, setList] = useState<Blocked[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await fetchBlocks();
    if (r.ok) {
      setList(r.blocks);
      setError(null);
    } else setError(r.error);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  const unblock = async (b: Blocked) => {
    setBusy(b.id);
    const r = await setBlock({ id: b.id }, false);
    setBusy(null);
    if (r.ok) setList((l) => (l ?? []).filter((x) => x.id !== b.id));
    else setError(r.error);
  };

  if (error && !list) return <Notice title="Couldn't open your blocked players" body={error} onRetry={() => void load()} />;
  if (!list) return <Loading kind="list" />;
  return (
    <Screen>
      <ThemedText type="small" themeColor="textSecondary">
        {BLOCK_COPY.what}
      </ThemedText>
      {list.length ? (
        list.map((b) => (
          <View key={b.id} style={[styles.row, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
            {b.photo ? (
              <Image source={{ uri: b.photo }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatar, styles.initial, { backgroundColor: theme.backgroundSelected }]}>
                <ThemedText type="smallBold">{b.name[0]?.toUpperCase() ?? '?'}</ThemedText>
              </View>
            )}
            <View style={styles.flex}>
              <ThemedText type="smallBold" numberOfLines={1}>
                {b.name}
              </ThemedText>
              {b.u ? (
                <ThemedText type="small" themeColor="textSecondary">
                  {`@${b.u}`}
                </ThemedText>
              ) : null}
            </View>
            <View style={styles.button}>
              <Button label="Unblock" variant="secondary" onPress={() => void unblock(b)} loading={busy === b.id} disabled={!!busy} />
            </View>
          </View>
        ))
      ) : (
        <Empty text="You haven't blocked anyone." />
      )}
      {error ? (
        <ThemedText type="small" style={{ color: theme.danger }}>
          {error}
        </ThemedText>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, padding: Spacing.three, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth },
  avatar: { width: 44, height: 44, borderRadius: 22 },
  initial: { alignItems: 'center', justifyContent: 'center' },
  button: { width: 120 },
});
